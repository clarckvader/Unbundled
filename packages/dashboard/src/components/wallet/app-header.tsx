"use client";

import Link from "next/link";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { NetworkBadge } from "./network-badge";
import { Button } from "@/components/ui/button";
import { truncateAddress } from "@/lib/format";

export function AppHeader() {
  const { publicKey, connected, disconnect } = useWallet();
  const { setVisible } = useWalletModal();

  return (
    <header className="flex h-14 items-center justify-between border-b bg-card px-4 md:px-6">
      <Link href={connected ? "/resources" : "/"} className="text-lg font-semibold tracking-tight">
        Unbundled
      </Link>
      <div className="absolute left-1/2 -translate-x-1/2">
        <NetworkBadge />
      </div>
      <div className="flex items-center gap-2">
        {connected && publicKey ? (
          <>
            <span className="font-mono text-sm text-muted-foreground">
              {truncateAddress(publicKey.toBase58())}
            </span>
            <Button variant="ghost" size="sm" onClick={() => void disconnect()}>
              Disconnect
            </Button>
          </>
        ) : (
          <Button size="sm" onClick={() => setVisible(true)}>
            Connect Wallet
          </Button>
        )}
      </div>
    </header>
  );
}
