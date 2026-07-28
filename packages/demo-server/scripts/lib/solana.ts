import { existsSync, readFileSync } from "node:fs";
import {
  appendTransactionMessageInstructions,
  assertIsTransactionWithBlockhashLifetime,
  assertIsTransactionWithinSizeLimit,
  createKeyPairSignerFromBytes,
  createSolanaRpc,
  createSolanaRpcSubscriptions,
  createTransactionMessage,
  generateKeyPairSigner,
  getSignatureFromTransaction,
  pipe,
  sendAndConfirmTransactionFactory,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  signTransactionMessageWithSigners,
  writeKeyPairSigner,
  type Instruction,
  type KeyPairSigner,
} from "@solana/kit";

export const RPC_URL = "https://api.devnet.solana.com";
export const RPC_WS_URL = "wss://api.devnet.solana.com";

export const rpc = createSolanaRpc(RPC_URL);
export const rpcSubscriptions = createSolanaRpcSubscriptions(RPC_WS_URL);

const sendAndConfirm = sendAndConfirmTransactionFactory({ rpc, rpcSubscriptions });

/** Carga un keypair persistido con writeKeyPairSigner, o genera y guarda uno nuevo. */
export async function loadOrCreateKeypair(filePath: string): Promise<KeyPairSigner> {
  if (existsSync(filePath)) {
    const bytes = new Uint8Array(JSON.parse(readFileSync(filePath, "utf-8")));
    return createKeyPairSignerFromBytes(bytes);
  }
  const signer = await generateKeyPairSigner(/* extractable */ true);
  await writeKeyPairSigner(signer, filePath);
  return signer;
}

export async function sendInstructions(
  feePayer: KeyPairSigner,
  instructions: Instruction[],
): Promise<string> {
  const { value: blockhash } = await rpc.getLatestBlockhash().send();

  const message = pipe(
    createTransactionMessage({ version: 0 }),
    (m) => setTransactionMessageFeePayerSigner(feePayer, m),
    (m) => setTransactionMessageLifetimeUsingBlockhash(blockhash, m),
    (m) => appendTransactionMessageInstructions(instructions, m),
  );

  const signed = await signTransactionMessageWithSigners(message);
  assertIsTransactionWithBlockhashLifetime(signed);
  assertIsTransactionWithinSizeLimit(signed);
  await sendAndConfirm(signed, { commitment: "confirmed" });

  return getSignatureFromTransaction(signed);
}
