import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as sleep } from "node:timers/promises";
import {
  AccountRole,
  address,
  createKeyPairSignerFromBytes,
  type Address,
  type Instruction,
} from "@solana/kit";
import { findAssociatedTokenPda, TOKEN_PROGRAM_ADDRESS } from "@solana-program/token";
import {
  fetchResourcePDA,
  findResourcePda,
  getPurchaseResourceInstructionAsync,
  getRenewAccessInstructionAsync,
  TREASURY_ADDRESS,
} from "@20thcenturyboys/unbundled-x402-types";
import { rpc, sendInstructions } from "./lib/solana.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const packageRoot = path.join(__dirname, "..");
const PORT = Number(process.env.PORT ?? 3000);
const BASE_URL = `http://localhost:${PORT}`;

interface DemoConfig {
  owner: string;
  resourceSlug: string;
  mint: string;
  accessDuration: number;
  buyerKeypairPath: string;
}

function loadDemoConfig(): DemoConfig {
  return JSON.parse(readFileSync(path.join(packageRoot, "demo.config.json"), "utf-8"));
}

async function get(paymentHeader?: string) {
  const response = await fetch(
    `${BASE_URL}/weather`,
    paymentHeader ? { headers: { "X-PAYMENT": paymentHeader } } : undefined,
  );
  return { status: response.status, body: await response.json() };
}

function logResponse(indent: string, result: { status: number; body: unknown }) {
  console.log(`${indent}Status: ${result.status}`);
  console.log(indent, JSON.stringify(result.body));
}

async function main() {
  const demoConfig = loadDemoConfig();
  const buyerBytes = new Uint8Array(JSON.parse(readFileSync(demoConfig.buyerKeypairPath, "utf-8")));
  const buyer = await createKeyPairSignerFromBytes(buyerBytes);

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

  // Ni `purchase_resource` ni `renew_access` declaran los token accounts de los
  // recipients en el IDL: van como remaining_accounts, así que Codama no los
  // conoce y hay que apilarlos a mano después de las cuentas generadas.
  const withRecipients = (instruction: Instruction, atas: Address[]): Instruction => ({
    ...instruction,
    accounts: [
      ...(instruction.accounts ?? []),
      ...atas.map((ata) => ({ address: ata, role: AccountRole.WRITABLE })),
    ],
  });

  const paymentHeader = Buffer.from(JSON.stringify({ payer: buyer.address })).toString("base64");

  console.log(`[1/6] GET /weather sin pagar...`);
  logResponse("      ", await get());

  console.log("[2/6] Enviando purchase_resource...");
  const purchaseIx = await getPurchaseResourceInstructionAsync({
    buyer,
    resource: resourceAddress,
    buyerTokenAccount,
    treasuryTokenAccount,
  });
  console.log(
    "      Confirmed:",
    await sendInstructions(buyer, [withRecipients(purchaseIx, recipientTokenAccounts)]),
  );

  console.log("[3/6] Reintentando con el header X-PAYMENT...");
  logResponse("      ", await get(paymentHeader));

  const graceSeconds = Number(process.env.DEMO_GRACE_SECONDS ?? 0);
  const waitSeconds = demoConfig.accessDuration + graceSeconds + 5;
  console.log(
    `[4/6] Esperando ${waitSeconds}s a que venza el acceso ` +
      `(access_duration=${demoConfig.accessDuration}s)...`,
  );
  await sleep(waitSeconds * 1000);
  const expired = await get(paymentHeader);
  logResponse("      ", expired);
  if (expired.status !== 402) {
    throw new Error(
      `Se esperaba 402 con el acceso vencido, llegó ${expired.status}. ` +
        "Si el servidor corre con clockSkewGraceSeconds > 0, subí DEMO_GRACE_SECONDS.",
    );
  }

  console.log("[5/6] Enviando renew_access...");
  const renewIx = await getRenewAccessInstructionAsync({
    buyer,
    resource: resourceAddress,
    buyerTokenAccount,
    treasuryTokenAccount,
  });
  console.log(
    "      Confirmed:",
    await sendInstructions(buyer, [withRecipients(renewIx, recipientTokenAccounts)]),
  );

  console.log("[6/6] Reintentando con el mismo header, ya renovado...");
  logResponse("      ", await get(paymentHeader));

  const after = await fetchResourcePDA(rpc, resourceAddress);
  console.log(
    `\nResource: total_purchases=${after.data.totalPurchases} ` +
      `total_renewals=${after.data.totalRenewals} total_revenue=${after.data.totalRevenue}`,
  );
  console.log(`Header reutilizable mientras el acceso siga vigente:\n      X-PAYMENT: ${paymentHeader}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
