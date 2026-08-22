"use client";

import { useCallback, useEffect, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TxStatus } from "@/components/resources/tx-status";
import {
  readPublisherOrigin,
  savePublisherOriginOnChain,
  type TxResult,
} from "@/lib/solana";
import { originFromInput, toastAndDetail } from "@/lib/discovery";

export function PublisherOriginPanel() {
  const wallet = useWallet();
  const connected = wallet.publicKey?.toBase58();
  const [onChainOrigin, setOnChainOrigin] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [tx, setTx] = useState<TxResult | null>(null);

  const refresh = useCallback(async () => {
    if (!connected) {
      setOnChainOrigin(null);
      return;
    }
    setLoading(true);
    try {
      const origin = await readPublisherOrigin(connected);
      setOnChainOrigin(origin);
      setInput((prev) => (prev.trim() ? prev : origin ?? ""));
    } catch (error) {
      toast.error(toastAndDetail(error).toast);
    } finally {
      setLoading(false);
    }
  }, [connected]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function handleSave() {
    if (!connected) {
      toast.error("Connect a wallet first");
      return;
    }
    let normalized: string;
    try {
      normalized = originFromInput(input);
    } catch (error) {
      toast.error(toastAndDetail(error).toast);
      return;
    }

    setTx({ phase: "awaiting_signature" });
    try {
      const result = await savePublisherOriginOnChain({
        wallet,
        owner: connected,
        originInput: normalized,
        onProgress: setTx,
      });
      if (result.phase === "success") {
        toast.success(onChainOrigin ? "Origin updated on-chain" : "Origin saved on-chain");
        await refresh();
      } else if (result.phase === "rejected") {
        toast.message("Signature rejected");
      } else if (result.phase === "failed") {
        toast.error(result.error ?? "Transaction failed");
      }
    } catch (error) {
      toast.error(toastAndDetail(error).toast);
      setTx({ phase: "failed", error: toastAndDetail(error).detail });
    }
  }

  if (!connected) {
    return (
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">API origin (on-chain)</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-xs text-muted-foreground">
            Connect your wallet to register the canonical API origin once per publisher.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-base">API origin (on-chain)</CardTitle>
          {onChainOrigin ? (
            <Badge variant="success">Registered</Badge>
          ) : (
            <Badge variant="warning">Not set</Badge>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-xs text-muted-foreground">
          One origin per wallet — scheme + host + port only (no path). Agents verify discovery
          against this PDA instead of copying attestation env vars.
        </p>

        {onChainOrigin ? (
          <p className="font-mono text-xs text-muted-foreground break-all">
            On-chain: {onChainOrigin}
          </p>
        ) : null}

        <div className="space-y-1.5">
          <Label htmlFor="publisher-origin">API origin</Label>
          <Input
            id="publisher-origin"
            placeholder="https://api.example.com"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            className="font-mono text-xs"
            disabled={loading}
          />
        </div>

        <Button
          type="button"
          size="sm"
          onClick={() => void handleSave()}
          disabled={loading || !input.trim()}
        >
          {onChainOrigin ? "Update on-chain" : "Save on-chain"}
        </Button>

        <TxStatus result={tx} />
      </CardContent>
    </Card>
  );
}
