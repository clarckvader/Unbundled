import { readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  createKeyPairSignerFromBytes,
  generateKeyPairSigner,
  lamports,
  type KeyPairSigner,
} from "@solana/kit";
import { getCreateAccountInstruction, getTransferSolInstruction } from "@solana-program/system";
import {
  findAssociatedTokenPda,
  getCreateAssociatedTokenIdempotentInstructionAsync,
  getInitializeMint2Instruction,
  getMintSize,
  getMintToInstruction,
  TOKEN_PROGRAM_ADDRESS,
} from "@solana-program/token";
import {
  fetchMaybeResourcePDA,
  findResourcePda,
  getRegisterResourceInstructionAsync,
  getUpdateResourceInstruction,
  TREASURY_ADDRESS,
} from "@unbundled/types";
import { loadOrCreateKeypair, rpc, sendInstructions } from "./lib/solana.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const packageRoot = path.join(__dirname, "..");
const keysDir = path.join(packageRoot, "keys");

const MINT_DECIMALS = 6;
const PRICE = 1_000_000n; // 1.0 token de prueba (6 decimales)
const BUYER_INITIAL_BALANCE = 10_000_000n; // 10 tokens de prueba
const RESOURCE_SLUG = "weather-api-v2";
const ENDPOINT_URL = "http://localhost:3000/weather";

async function loadDevWallet(): Promise<KeyPairSigner> {
  const keypairPath = path.join(homedir(), ".config", "solana", "id.json");
  const bytes = new Uint8Array(JSON.parse(readFileSync(keypairPath, "utf-8")));
  return createKeyPairSignerFromBytes(bytes);
}

async function main() {
  const devWallet = await loadDevWallet();
  console.log("Owner / mint authority / treasury payer:", devWallet.address);

  const [resourceAddress] = await findResourcePda({
    owner: devWallet.address,
    slug: RESOURCE_SLUG,
  });
  const existing = await fetchMaybeResourcePDA(rpc, resourceAddress);

  if (existing.exists) {
    console.log(`Resource "${RESOURCE_SLUG}" already registered at ${resourceAddress}.`);
    if (existing.data.endpointUrl !== ENDPOINT_URL) {
      console.log("Updating endpoint_url...");
      await sendInstructions(devWallet, [
        getUpdateResourceInstruction({
          owner: devWallet,
          resource: resourceAddress,
          newPrice: null,
          newRecipients: null,
          newActive: null,
          newEndpointUrl: ENDPOINT_URL,
        }),
      ]);
    }

    // El buyer/recipient/mint ya existen de la corrida anterior — no hace
    // falta recrear nada, solo confirmar que demo.config.json sigue
    // apuntando a las mismas rutas de keypair.
    const demoConfig = {
      owner: devWallet.address,
      resourceSlug: RESOURCE_SLUG,
      mint: existing.data.mint,
      buyerKeypairPath: path.join(keysDir, "buyer.json"),
      recipientKeypairPath: path.join(keysDir, "recipient.json"),
    };
    writeFileSync(path.join(packageRoot, "demo.config.json"), JSON.stringify(demoConfig, null, 2));
    console.log("\ndemo.config.json is up to date:");
    console.log(demoConfig);
    return;
  }

  const buyer = await loadOrCreateKeypair(path.join(keysDir, "buyer.json"));
  const recipient = await loadOrCreateKeypair(path.join(keysDir, "recipient.json"));
  console.log("Buyer:", buyer.address);
  console.log("Recipient (20% del split):", recipient.address);

  console.log("Funding buyer with SOL from the dev wallet (devnet airdrop faucet is unreliable)...");
  await sendInstructions(devWallet, [
    getTransferSolInstruction({
      source: devWallet,
      destination: buyer.address,
      amount: lamports(200_000_000n),
    }),
  ]);

  console.log("Creating test mint (UDEMO, 6 decimals)...");
  const mint = await generateKeyPairSigner();
  const mintRent = await rpc.getMinimumBalanceForRentExemption(BigInt(getMintSize())).send();

  await sendInstructions(devWallet, [
    getCreateAccountInstruction({
      payer: devWallet,
      newAccount: mint,
      lamports: mintRent,
      space: getMintSize(),
      programAddress: TOKEN_PROGRAM_ADDRESS,
    }),
    getInitializeMint2Instruction({
      mint: mint.address,
      decimals: MINT_DECIMALS,
      mintAuthority: devWallet.address,
    }),
  ]);
  console.log("Mint:", mint.address);

  console.log("Creating token accounts (treasury, recipient, dev-wallet, buyer)...");
  const [treasuryAta, recipientAta, devWalletAta, buyerAta] = await Promise.all([
    getCreateAssociatedTokenIdempotentInstructionAsync({
      payer: devWallet,
      mint: mint.address,
      owner: TREASURY_ADDRESS,
    }),
    getCreateAssociatedTokenIdempotentInstructionAsync({
      payer: devWallet,
      mint: mint.address,
      owner: recipient.address,
    }),
    getCreateAssociatedTokenIdempotentInstructionAsync({
      payer: devWallet,
      mint: mint.address,
      owner: devWallet.address,
    }),
    getCreateAssociatedTokenIdempotentInstructionAsync({
      payer: devWallet,
      mint: mint.address,
      owner: buyer.address,
    }),
  ]);
  await sendInstructions(devWallet, [treasuryAta, recipientAta, devWalletAta, buyerAta]);

  console.log("Minting test tokens to buyer...");
  const [buyerAtaAddress] = await findAssociatedTokenPda({
    mint: mint.address,
    owner: buyer.address,
    tokenProgram: TOKEN_PROGRAM_ADDRESS,
  });
  await sendInstructions(devWallet, [
    getMintToInstruction({
      mint: mint.address,
      token: buyerAtaAddress,
      mintAuthority: devWallet,
      amount: BUYER_INITIAL_BALANCE,
    }),
  ]);

  console.log(`Registering resource "${RESOURCE_SLUG}"...`);
  const registerIx = await getRegisterResourceInstructionAsync({
    owner: devWallet,
    slug: RESOURCE_SLUG,
    mint: mint.address,
    price: PRICE,
    recipients: [
      { wallet: devWallet.address, basisPoints: 8_000 },
      { wallet: recipient.address, basisPoints: 2_000 },
    ],
    endpointUrl: ENDPOINT_URL,
  });
  await sendInstructions(devWallet, [registerIx]);

  const demoConfig = {
    owner: devWallet.address,
    resourceSlug: RESOURCE_SLUG,
    mint: mint.address,
    buyerKeypairPath: path.join(keysDir, "buyer.json"),
    recipientKeypairPath: path.join(keysDir, "recipient.json"),
  };
  writeFileSync(path.join(packageRoot, "demo.config.json"), JSON.stringify(demoConfig, null, 2));

  console.log("\nDone. Wrote demo.config.json:");
  console.log(demoConfig);
  console.log("\nNext: pnpm --filter @unbundled/demo-server dev");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
