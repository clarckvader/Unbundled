import { createSolanaRpc, type Rpc, type SolanaRpcApi } from "@solana/kit";
import type { X402Config } from "@unbundled/types";

const DEFAULT_RPC_URLS: Record<X402Config["network"], string> = {
  devnet: "https://api.devnet.solana.com",
  "mainnet-beta": "https://api.mainnet-beta.solana.com",
};

const rpcCache = new Map<string, Rpc<SolanaRpcApi>>();

export function getRpc(config: Pick<X402Config, "network" | "rpcUrl">): Rpc<SolanaRpcApi> {
  const url = config.rpcUrl ?? DEFAULT_RPC_URLS[config.network];
  const cached = rpcCache.get(url);
  if (cached) return cached;

  const rpc = createSolanaRpc(url);
  rpcCache.set(url, rpc);
  return rpc;
}
