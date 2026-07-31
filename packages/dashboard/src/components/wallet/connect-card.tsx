"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { Layers } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function ConnectCard() {
  const { connected } = useWallet();
  const { setVisible } = useWalletModal();
  const router = useRouter();

  useEffect(() => {
    if (connected) router.replace("/resources");
  }, [connected, router]);

  return (
    <div className="flex min-h-[calc(100vh-3.5rem)] items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="items-center text-center">
          <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Layers className="h-6 w-6" />
          </div>
          <CardTitle>Unbundled</CardTitle>
          <CardDescription className="text-balance">
            Charge for access with on-chain receipts. No subscriptions, no API keys — just your
            wallet.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Button className="w-full" size="lg" onClick={() => setVisible(true)}>
            Connect Wallet
          </Button>
          <p className="text-center text-xs text-muted-foreground">
            Supports Phantom and Backpack. No account is created — connecting the wallet is the only
            sign-in step.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
