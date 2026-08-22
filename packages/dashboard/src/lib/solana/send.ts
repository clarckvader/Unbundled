import {
  AccountRole,
  type Instruction as KitInstruction,
} from "@solana/kit";
import {
  Connection,
  PublicKey,
  Transaction,
  TransactionInstruction,
  type SendOptions,
} from "@solana/web3.js";
import type { WalletContextState } from "@solana/wallet-adapter-react";
import { getConnection } from "./rpc";
import { explorerTxUrl } from "@/lib/config";

export type TxPhase =
  | "idle"
  | "awaiting_signature"
  | "confirming"
  | "success"
  | "rejected"
  | "failed";

export type TxResult = {
  phase: TxPhase;
  signature?: string;
  explorerUrl?: string;
  error?: string;
};

function isSigner(role: AccountRole | number): boolean {
  return (
    role === AccountRole.READONLY_SIGNER ||
    role === AccountRole.WRITABLE_SIGNER ||
    role === 2 ||
    role === 3
  );
}

function isWritable(role: AccountRole | number): boolean {
  return (
    role === AccountRole.WRITABLE ||
    role === AccountRole.WRITABLE_SIGNER ||
    role === 1 ||
    role === 3
  );
}

export function kitInstructionToWeb3(ix: KitInstruction): TransactionInstruction {
  if (!ix.accounts || !ix.data) {
    throw new Error("Instruction is missing accounts or data");
  }
  return new TransactionInstruction({
    programId: new PublicKey(ix.programAddress),
    keys: ix.accounts.map((meta) => ({
      pubkey: new PublicKey(meta.address),
      isSigner: isSigner(meta.role),
      isWritable: isWritable(meta.role),
    })),
    data: Buffer.from(ix.data),
  });
}

export type SendProgress = (result: TxResult) => void;

function isExpiredBlockhash(message: string): boolean {
  return /expired|block height exceeded/i.test(message);
}

async function confirmOrRecover(
  connection: Connection,
  signature: string,
  blockhash: string,
  lastValidBlockHeight: number,
): Promise<void> {
  try {
    await connection.confirmTransaction(
      { signature, blockhash, lastValidBlockHeight },
      "confirmed",
    );
    return;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (!isExpiredBlockhash(message)) throw err;
    const status = await connection.getSignatureStatus(signature);
    const landed =
      status.value?.confirmationStatus === "confirmed" ||
      status.value?.confirmationStatus === "finalized";
    if (landed) return;
    throw new Error(
      "The wallet took too long to approve — Solana dropped the transaction. Approve Phantom within ~60 seconds and try again.",
    );
  }
}

/**
 * Arma una Transaction web3.js, pide firma al wallet-adapter y confirma.
 */
export async function sendWithWallet(
  wallet: WalletContextState,
  instructions: KitInstruction[],
  onProgress?: SendProgress,
): Promise<TxResult> {
  const report = (result: TxResult) => {
    onProgress?.(result);
    return result;
  };

  if (!wallet.publicKey || !wallet.signTransaction) {
    return report({ phase: "failed", error: "Wallet not connected" });
  }

  const connection: Connection = getConnection();
  const attempts = 2;

  for (let attempt = 1; attempt <= attempts; attempt++) {
    const tx = new Transaction();
    for (const ix of instructions) {
      tx.add(kitInstructionToWeb3(ix));
    }
    tx.feePayer = wallet.publicKey;

    try {
      // `processed` is the newest blockhash — more time before it expires.
      const { blockhash, lastValidBlockHeight } =
        await connection.getLatestBlockhash("processed");
      tx.recentBlockhash = blockhash;

      report({ phase: "awaiting_signature" });
      let signed: Transaction;
      try {
        signed = await wallet.signTransaction(tx);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        if (/reject|cancel|deny/i.test(message)) {
          return report({ phase: "rejected", error: message });
        }
        return report({ phase: "failed", error: message });
      }

      report({ phase: "confirming" });
      const options: SendOptions = {
        skipPreflight: false,
        preflightCommitment: "confirmed",
        maxRetries: 5,
      };
      const signature = await connection.sendRawTransaction(signed.serialize(), options);
      await confirmOrRecover(connection, signature, blockhash, lastValidBlockHeight);

      return report({
        phase: "success",
        signature,
        explorerUrl: explorerTxUrl(signature),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (/reject|cancel|deny/i.test(message)) {
        return report({ phase: "rejected", error: message });
      }
      if (isExpiredBlockhash(message) && attempt < attempts) {
        continue;
      }
      return report({
        phase: "failed",
        error: isExpiredBlockhash(message)
          ? "The wallet took too long to approve — Solana dropped the transaction. Approve Phantom within ~60 seconds and try again."
          : message,
      });
    }
  }

  return report({ phase: "failed", error: "Transaction failed" });
}
