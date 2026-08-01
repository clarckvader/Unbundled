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
} from "@20thcenturyboys/unbundled-x402-types";
import { loadOrCreateKeypair, rpc, sendInstructions } from "./lib/solana.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const packageRoot = path.join(__dirname, "..");
const keysDir = path.join(packageRoot, "keys");

const MINT_DECIMALS = 6;
const PRICE = 1_000_000n; // 1.0 token de prueba (6 decimales)
const BUYER_INITIAL_BALANCE = 10_000_000n; // 10 tokens de prueba
// v3: agregar `access_duration`/`expires_at` cambió el layout de las cuentas y
// Anchor no hace realloc fuera de `init`, así que el `ResourcePDA` de
// "weather-api-v2" ya no decodifica. En Devnet, sin usuarios reales, la salida
// es re-registrar bajo un slug nuevo (no hay instrucción close_resource).
const RESOURCE_SLUG = "weather-api-v3";
const ENDPOINT_URL = "http://localhost:3000/weather";
// 60 segundos para que la demo pueda mostrar el ciclo completo de vencimiento y
// renovación en una sola corrida. Un recurso real usaría 30 días.
const ACCESS_DURATION = 60n;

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
    const needsEndpointUpdate = existing.data.endpointUrl !== ENDPOINT_URL;
    const needsDurationUpdate = existing.data.accessDuration !== ACCESS_DURATION;

    if (needsEndpointUpdate || needsDurationUpdate) {
      console.log("Updating endpoint_url / access_duration...");
      await sendInstructions(devWallet, [
        getUpdateResourceInstruction({
          owner: devWallet,
          resource: resourceAddress,
          newPrice: null,
          newRecipients: null,
          newActive: null,
          newEndpointUrl: needsEndpointUpdate ? ENDPOINT_URL : null,
          newAccessDuration: needsDurationUpdate ? ACCESS_DURATION : null,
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
      accessDuration: Number(ACCESS_DURATION),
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
    accessDuration: ACCESS_DURATION,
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
    accessDuration: Number(ACCESS_DURATION),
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
