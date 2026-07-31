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
  const tx = new Transaction();
  for (const ix of instructions) {
    tx.add(kitInstructionToWeb3(ix));
  }
  tx.feePayer = wallet.publicKey;

  try {
    const { blockhash, lastValidBlockHeight } =
      await connection.getLatestBlockhash("confirmed");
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
    const options: SendOptions = { skipPreflight: false, preflightCommitment: "confirmed" };
    const signature = await connection.sendRawTransaction(signed.serialize(), options);
    await connection.confirmTransaction(
      { signature, blockhash, lastValidBlockHeight },
      "confirmed",
    );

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
    return report({ phase: "failed", error: message });
  }
}
