"use client";

import { getNetwork } from "@/lib/config";
import { Badge } from "@/components/ui/badge";

export function NetworkBadge() {
  const network = getNetwork();
  const label = network === "mainnet-beta" ? "Mainnet" : "Devnet";
  return (
    <Badge variant="outline" className="font-mono text-xs uppercase tracking-wide">
      {label}
    </Badge>
  );
}
