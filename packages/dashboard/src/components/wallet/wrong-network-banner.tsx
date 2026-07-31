"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import { WalletReadyState } from "@solana/wallet-adapter-base";
import { getNetwork } from "@/lib/config";

/**
 * wallet-adapter no expone chainId de forma uniforme en todos los adapters.
 * En Devnet el riesgo real es conectar una wallet apuntando a Mainnet; avisamos
 * si el endpoint del dashboard es Devnet y el usuario podría estar confundido —
 * el badge de red del top bar es la fuente de verdad de a dónde firman las txs.
 */
export function WrongNetworkBanner() {
  const { connected, wallet } = useWallet();
  const network = getNetwork();

  if (!connected || !wallet) return null;

  // Si la extension no está lista, no molestamos.
  if (wallet.adapter.readyState === WalletReadyState.Unsupported) {
    return (
      <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-sm text-amber-900">
        This wallet is not supported in this browser.
      </div>
    );
  }

  if (network !== "devnet") return null;

  return (
    <div className="border-b border-sky-200 bg-sky-50 px-4 py-2 text-center text-sm text-sky-900">
      Dashboard is on <strong>Devnet</strong>. Make sure your wallet is also set to
      Devnet before signing.
    </div>
  );
}
