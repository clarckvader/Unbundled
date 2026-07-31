"use client";

import { ExternalLink, Loader2 } from "lucide-react";
import type { TxResult } from "@/lib/solana";
import { Badge } from "@/components/ui/badge";

const LABELS: Record<TxResult["phase"], string> = {
  idle: "",
  awaiting_signature: "Approve in your wallet…",
  confirming: "Confirming on-chain…",
  success: "Confirmed",
  rejected: "Rejected in wallet",
  failed: "Transaction failed",
};

export function TxStatus({ result }: { result: TxResult | null }) {
  if (!result || result.phase === "idle") return null;

  const pending = result.phase === "awaiting_signature" || result.phase === "confirming";
  const variant =
    result.phase === "success"
      ? "success"
      : result.phase === "rejected" || result.phase === "failed"
        ? "warning"
        : "secondary";

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-md border bg-muted/40 px-3 py-2 text-sm">
      {pending && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
      <Badge variant={variant}>{LABELS[result.phase]}</Badge>
      {result.error && <span className="text-muted-foreground">{result.error}</span>}
      {result.explorerUrl && (
        <a
          href={result.explorerUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 text-primary hover:underline"
        >
          View on Explorer <ExternalLink className="h-3 w-3" />
        </a>
      )}
    </div>
  );
}
