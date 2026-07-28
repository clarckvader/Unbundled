import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { AccountRole, address, createKeyPairSignerFromBytes } from "@solana/kit";
import { findAssociatedTokenPda, TOKEN_PROGRAM_ADDRESS } from "@solana-program/token";
import {
  fetchResourcePDA,
  findResourcePda,
  getPurchaseResourceInstructionAsync,
  TREASURY_ADDRESS,
} from "@unbundled/types";
import { rpc, sendInstructions } from "./lib/solana.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const packageRoot = path.join(__dirname, "..");
const PORT = Number(process.env.PORT ?? 3000);
const BASE_URL = `http://localhost:${PORT}`;

interface DemoConfig {
  owner: string;
  resourceSlug: string;
  mint: string;
  buyerKeypairPath: string;
}

function loadDemoConfig(): DemoConfig {
  return JSON.parse(readFileSync(path.join(packageRoot, "demo.config.json"), "utf-8"));
}

async function main() {
  const demoConfig = loadDemoConfig();
  const buyerBytes = new Uint8Array(JSON.parse(readFileSync(demoConfig.buyerKeypairPath, "utf-8")));
  const buyer = await createKeyPairSignerFromBytes(buyerBytes);

  console.log(`[1/4] Fetching ${BASE_URL}/weather without payment...`);
  const unpaidResponse = await fetch(`${BASE_URL}/weather`);
  console.log(`      Status: ${unpaidResponse.status}`);
  console.log("     ", await unpaidResponse.json());

  console.log("[2/4] Building and sending purchase_resource...");
  const [resourceAddress] = await findResourcePda({
    owner: address(demoConfig.owner),
    slug: demoConfig.resourceSlug,
  });
  const resource = await fetchResourcePDA(rpc, resourceAddress);

  const [buyerTokenAccount] = await findAssociatedTokenPda({
    mint: resource.data.mint,
    owner: buyer.address,
    tokenProgram: TOKEN_PROGRAM_ADDRESS,
  });
  const [treasuryTokenAccount] = await findAssociatedTokenPda({
    mint: resource.data.mint,
    owner: TREASURY_ADDRESS,
    tokenProgram: TOKEN_PROGRAM_ADDRESS,
  });

  const recipients = resource.data.recipients.slice(0, resource.data.recipientCount);
  const recipientTokenAccounts = await Promise.all(
    recipients.map(async (recipient) => {
      const [ata] = await findAssociatedTokenPda({
        mint: resource.data.mint,
        owner: recipient.wallet,
        tokenProgram: TOKEN_PROGRAM_ADDRESS,
      });
      return ata;
    }),
  );

  const baseInstruction = await getPurchaseResourceInstructionAsync({
    buyer,
    resource: resourceAddress,
    buyerTokenAccount,
    treasuryTokenAccount,
  });

  // purchase_resource espera los token accounts de los recipients como
  // remaining_accounts (no son parte del IDL, Codama no los conoce).
  const instruction = {
    ...baseInstruction,
    accounts: [
      ...baseInstruction.accounts,
      ...recipientTokenAccounts.map((ata) => ({ address: ata, role: AccountRole.WRITABLE })),
    ],
  };

  const signature = await sendInstructions(buyer, [instruction]);
  console.log("      Confirmed:", signature);

  console.log("[3/4] Retrying with X-PAYMENT header...");
  const paymentHeader = Buffer.from(JSON.stringify({ payer: buyer.address })).toString("base64");
  const paidResponse = await fetch(`${BASE_URL}/weather`, {
    headers: { "X-PAYMENT": paymentHeader },
  });
  console.log(`      Status: ${paidResponse.status}`);
  console.log("     ", await paidResponse.json());

  console.log("[4/4] Done. Reuse this header to fetch again without paying twice:");
  console.log(`      X-PAYMENT: ${paymentHeader}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
