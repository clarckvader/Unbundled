import { address, type TransactionSigner } from "@solana/kit";

/**
 * Stub de TransactionSigner para builders Codama: solo necesitamos la address
 * en los account metas; la firma real la hace el wallet-adapter en sendWithWallet.
 */
export function asTransactionSigner(pubkey: string): TransactionSigner {
  return {
    address: address(pubkey),
    signAndSendTransactions: async () => {
      throw new Error("Signing is handled by the wallet adapter");
    },
  } as unknown as TransactionSigner;
}
