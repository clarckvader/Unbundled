/** Circle USDC on Solana Devnet (official mint). */
export const USDC_DEVNET_MINT = "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU";

export const USDC_DECIMALS = 6;

export type AppNetwork = "devnet" | "mainnet-beta";

export function getNetwork(): AppNetwork {
  const value = process.env.NEXT_PUBLIC_NETWORK ?? "devnet";
  return value === "mainnet-beta" ? "mainnet-beta" : "devnet";
}

export function getRpcUrl(): string {
  return (
    process.env.NEXT_PUBLIC_RPC_URL ??
    (getNetwork() === "mainnet-beta"
      ? "https://api.mainnet-beta.solana.com"
      : "https://api.devnet.solana.com")
  );
}

export function getUsdcMint(): string {
  return process.env.NEXT_PUBLIC_USDC_MINT ?? USDC_DEVNET_MINT;
}

export function explorerTxUrl(signature: string, network: AppNetwork = getNetwork()): string {
  const cluster = network === "mainnet-beta" ? "" : `?cluster=${network}`;
  return `https://explorer.solana.com/tx/${signature}${cluster}`;
}

export function explorerAddressUrl(address: string, network: AppNetwork = getNetwork()): string {
  const cluster = network === "mainnet-beta" ? "" : `?cluster=${network}`;
  return `https://explorer.solana.com/address/${address}${cluster}`;
}
