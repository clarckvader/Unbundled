import { createSolanaRpc, type Rpc, type SolanaRpcApi } from "@solana/kit";
import { Connection } from "@solana/web3.js";
import { getRpcUrl } from "@/lib/config";

let kitRpc: Rpc<SolanaRpcApi> | undefined;
let web3Connection: Connection | undefined;

export function getKitRpc(): Rpc<SolanaRpcApi> {
  if (!kitRpc) {
    kitRpc = createSolanaRpc(getRpcUrl());
  }
  return kitRpc;
}

/** web3.js Connection for wallet-adapter signing / getProgramAccounts. */
export function getConnection(): Connection {
  if (!web3Connection) {
    web3Connection = new Connection(getRpcUrl(), "confirmed");
  }
  return web3Connection;
}
