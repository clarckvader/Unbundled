"use client";

import { PROTOCOL_FEE_BPS, MAX_BASIS_POINTS } from "@20thcenturyboys/unbundled-x402-types";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { truncateAddress } from "@/lib/format";

export type SplitRow = {
  wallet: string;
  percent: number;
};

type Props = {
  rows: SplitRow[];
  onChange: (rows: SplitRow[]) => void;
  connectedWallet?: string;
  missingAtas?: string[];
  onCreateAta?: (wallet: string) => void;
  creatingAta?: string | null;
};

export function SplitEditor({
  rows,
  onChange,
  connectedWallet,
  missingAtas = [],
  onCreateAta,
  creatingAta,
}: Props) {
  const total = rows.reduce((sum, r) => sum + (Number.isFinite(r.percent) ? r.percent : 0), 0);
  const allocated = total === 100;

  function update(index: number, patch: Partial<SplitRow>) {
    const next = rows.map((row, i) => (i === index ? { ...row, ...patch } : row));
    onChange(next);
  }

  function addRow() {
    if (rows.length >= 5) return;
    onChange([...rows, { wallet: "", percent: 0 }]);
  }

  function removeRow(index: number) {
    if (rows.length <= 1) return;
    onChange(rows.filter((_, i) => i !== index));
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <Label>Revenue split</Label>
        <Badge variant={allocated ? "success" : "warning"}>
          {total}% allocated {allocated ? "" : "(must be 100%)"}
        </Badge>
      </div>

      <p className="text-xs text-muted-foreground">
        Up to 5 recipients. Basis points must sum to {MAX_BASIS_POINTS}. Unbundled takes a{" "}
        {PROTOCOL_FEE_BPS / 100}% protocol fee before this split — recipients share the remaining{" "}
        {(10000 - PROTOCOL_FEE_BPS) / 100}%. Rounding dust goes to the last recipient.
      </p>

      <div className="space-y-2">
        {rows.map((row, index) => {
          const missing = row.wallet && missingAtas.includes(row.wallet);
          const isYou = connectedWallet && row.wallet === connectedWallet;
          return (
            <div key={index} className="space-y-1">
              <div className="flex gap-2">
                <Input
                  className="font-mono text-xs"
                  placeholder="Wallet address"
                  value={row.wallet}
                  onChange={(e) => update(index, { wallet: e.target.value.trim() })}
                />
                <Input
                  type="number"
                  className="w-24"
                  min={1}
                  max={100}
                  value={row.percent}
                  onChange={(e) => update(index, { percent: Number(e.target.value) })}
                />
                <span className="flex w-6 items-center text-sm text-muted-foreground">%</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={rows.length <= 1}
                  onClick={() => removeRow(index)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
              {isYou && (
                <p className="text-xs text-muted-foreground">
                  {truncateAddress(row.wallet)} (you)
                </p>
              )}
              {missing && (
                <div className="flex items-center gap-2 text-xs text-amber-800">
                  <span>No ATA for this mint — purchases will fail until one exists.</span>
                  {onCreateAta && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={creatingAta === row.wallet}
                      onClick={() => onCreateAta(row.wallet)}
                    >
                      {creatingAta === row.wallet ? "Creating…" : "Create ATA"}
                    </Button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <Button type="button" variant="outline" size="sm" disabled={rows.length >= 5} onClick={addRow}>
        <Plus className="h-4 w-4" /> Add recipient
      </Button>
    </div>
  );
}

export function splitToBasisPoints(rows: SplitRow[]): { wallet: string; basisPoints: number }[] {
  return rows.map((r) => ({
    wallet: r.wallet,
    basisPoints: Math.round(r.percent * 100),
  }));
}

export function validateSplit(rows: SplitRow[]): string | null {
  if (rows.length === 0) return "At least one recipient is required";
  if (rows.length > 5) return "Maximum 5 recipients";
  for (const row of rows) {
    if (!row.wallet) return "Every recipient needs a wallet";
    if (!Number.isFinite(row.percent) || row.percent <= 0) {
      return "Each share must be greater than 0%";
    }
  }
  const totalBps = rows.reduce((s, r) => s + Math.round(r.percent * 100), 0);
  if (totalBps !== MAX_BASIS_POINTS) {
    return `Shares must sum to exactly 100% (got ${totalBps / 100}%)`;
  }
  return null;
}
