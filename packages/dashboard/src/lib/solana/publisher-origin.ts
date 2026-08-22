import { address } from "@solana/kit";
import {
  fetchPublisherOriginForOwner,
  findPublisherOriginPda,
  getRegisterPublisherOriginInstructionAsync,
  getUpdatePublisherOriginInstruction,
  normalizeOrigin,
} from "@20thcenturyboys/unbundled-x402-types";
import type { WalletContextState } from "@solana/wallet-adapter-react";
import { getKitRpc } from "./rpc";
import { asTransactionSigner } from "./signer";
import { sendWithWallet, type TxResult } from "./send";

export async function readPublisherOrigin(owner: string): Promise<string | null> {
  const account = await fetchPublisherOriginForOwner(getKitRpc(), owner);
  return account?.origin ?? null;
}

export async function savePublisherOriginOnChain(params: {
  wallet: WalletContextState;
  owner: string;
  originInput: string;
  onProgress?: (result: TxResult) => void;
}): Promise<TxResult> {
  const owner = params.owner.trim();
  const origin = normalizeOrigin(params.originInput.trim());
  const existing = await readPublisherOrigin(owner);

  if (existing) {
    const [publisherOrigin] = await findPublisherOriginPda({ owner: address(owner) });
    const ix = getUpdatePublisherOriginInstruction({
      owner: asTransactionSigner(owner),
      publisherOrigin,
      origin,
    });
    return sendWithWallet(params.wallet, [ix], params.onProgress);
  }

  const ix = await getRegisterPublisherOriginInstructionAsync({
    owner: asTransactionSigner(owner),
    origin,
  });
  return sendWithWallet(params.wallet, [ix], params.onProgress);
}
