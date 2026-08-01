"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useWallet } from "@solana/wallet-adapter-react";
import { address } from "@solana/kit";
import {
  getUpdateResourceInstruction,
  PROTOCOL_FEE_BPS,
  X402_SOLANA_PROGRAM_ADDRESS,
} from "@20thcenturyboys/unbundled-x402-types";
import { ExternalLink } from "lucide-react";
import { toast } from "sonner";
import type { ListedResource } from "@/lib/solana";
import {
  asTransactionSigner,
  buildCreateAtaInstruction,
  checkAtasForRecipients,
  sendWithWallet,
  type TxResult,
} from "@/lib/solana";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  SplitEditor,
  splitToBasisPoints,
  validateSplit,
  type SplitRow,
} from "./split-editor";
import { TxStatus } from "./tx-status";
import { EndpointAttestation } from "./endpoint-attestation";
import { getNetwork, getUsdcMint, USDC_DECIMALS } from "@/lib/config";
import {
  DURATION_PRESETS,
  formatUnix,
  fromRawAmount,
  isLowPriceWarning,
  toRawAmount,
} from "@/lib/format";

type Props = { resource: ListedResource };

export function EditForm({ resource }: Props) {
  const wallet = useWallet();
  const connected = wallet.publicKey?.toBase58();
  const data = resource.data;
  const decimals = USDC_DECIMALS;
  const unit = data.mint === getUsdcMint() ? "USDC" : "TOKEN";

  const [priceHuman, setPriceHuman] = useState(fromRawAmount(data.price, decimals));
  const [active, setActive] = useState(data.active);
  const [endpointUrl, setEndpointUrl] = useState(data.endpointUrl);
  const [perpetual, setPerpetual] = useState(data.accessDuration === 0n);
  const [durationSeconds, setDurationSeconds] = useState(
    data.accessDuration === 0n ? DURATION_PRESETS[1].seconds : Number(data.accessDuration),
  );
  const [customDuration, setCustomDuration] = useState("");
  const [rows, setRows] = useState<SplitRow[]>(() =>
    data.recipients.slice(0, data.recipientCount).map((r) => ({
      wallet: r.wallet,
      percent: r.basisPoints / 100,
    })),
  );
  const [missingAtas, setMissingAtas] = useState<string[]>([]);
  const [creatingAta, setCreatingAta] = useState<string | null>(null);
  const [tx, setTx] = useState<TxResult | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const refreshAtas = useCallback(async () => {
    const wallets = rows.map((r) => r.wallet).filter(Boolean);
    if (!wallets.length) return;
    try {
      const statuses = await checkAtasForRecipients(data.mint, wallets);
      setMissingAtas(statuses.filter((s) => !s.exists).map((s) => s.owner));
    } catch {
      /* ignore */
    }
  }, [data.mint, rows]);

  useEffect(() => {
    const t = setTimeout(() => void refreshAtas(), 400);
    return () => clearTimeout(t);
  }, [refreshAtas]);

  const accessDuration = useMemo(() => {
    if (perpetual) return 0n;
    if (customDuration.trim()) return BigInt(customDuration.trim());
    return BigInt(durationSeconds);
  }, [perpetual, customDuration, durationSeconds]);

  const challengePreview = {
    x402Version: 1,
    error: "payment_required",
    reason: "no_receipt",
    resource: resource.address,
    accepts: [
      {
        scheme: "unbundled-purchase-resource",
        network: getNetwork() === "mainnet-beta" ? "solana" : "solana-devnet",
        program: X402_SOLANA_PROGRAM_ADDRESS,
        instruction: "purchase_resource",
        mint: data.mint,
        price: data.price.toString(),
        accessDuration: accessDuration.toString(),
      },
    ],
  };

  async function handleCreateAta(ownerWallet: string) {
    if (!connected) return;
    setCreatingAta(ownerWallet);
    try {
      const ix = await buildCreateAtaInstruction({
        payer: connected,
        mint: data.mint,
        owner: ownerWallet,
      });
      const result = await sendWithWallet(wallet, [ix], setTx);
      if (result.phase === "success") {
        toast.success("ATA created");
        await refreshAtas();
      } else if (result.phase === "failed") {
        toast.error(result.error ?? "Failed");
      }
    } finally {
      setCreatingAta(null);
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!connected) {
      toast.error("Connect a wallet first");
      return;
    }
    if (connected !== data.owner) {
      toast.error("Only the resource owner can update it");
      return;
    }
    const splitError = validateSplit(rows);
    if (splitError) {
      toast.error(splitError);
      return;
    }
    if (missingAtas.length > 0) {
      toast.error("Create missing ATAs before saving");
      return;
    }

    let price: bigint;
    try {
      price = toRawAmount(priceHuman, decimals);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Invalid price");
      return;
    }

    setSubmitting(true);
    try {
      const ix = getUpdateResourceInstruction({
        owner: asTransactionSigner(connected),
        resource: resource.address,
        newPrice: price,
        newRecipients: splitToBasisPoints(rows).map((r) => ({
          wallet: address(r.wallet),
          basisPoints: r.basisPoints,
        })),
        newActive: active,
        newEndpointUrl: endpointUrl.trim(),
        newAccessDuration: accessDuration,
      });

      const result = await sendWithWallet(wallet, [ix], setTx);
      if (result.phase === "success") {
        toast.success("Changes saved on-chain");
      } else if (result.phase === "rejected") {
        toast.message("Signature rejected");
      } else {
        toast.error(result.error ?? "Update failed");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  }

  let lowPrice = false;
  try {
    lowPrice = isLowPriceWarning(toRawAmount(priceHuman || "0", decimals), decimals);
  } catch {
    lowPrice = false;
  }

  return (
    <form onSubmit={onSubmit} className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/resources" className="text-sm text-muted-foreground hover:text-foreground">
          ← Resources
        </Link>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-mono text-2xl font-semibold">{data.slug}</h1>
        <Badge variant={active ? "success" : "muted"}>{active ? "Active" : "Inactive"}</Badge>
      </div>

      <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          <div className="space-y-2">
            <Label htmlFor="price">Access price</Label>
            <div className="flex gap-2">
              <Input
                id="price"
                value={priceHuman}
                onChange={(e) => setPriceHuman(e.target.value)}
                className="max-w-xs"
              />
              <Badge variant="secondary" className="self-center">
                {unit}
              </Badge>
            </div>
            {lowPrice && (
              <p className="text-xs text-amber-800">
                Low price relative to receipt rent — buyers pay a large overhead in SOL.
              </p>
            )}
          </div>

          <div className="flex items-center justify-between rounded-md border px-3 py-3">
            <div>
              <Label htmlFor="active">Accepting purchases</Label>
              <p className="mt-1 text-xs text-muted-foreground">
                When off, new purchases and renewals fail on-chain. Today the middleware also
                returns 404 for existing receipts (known issue) — treat pause carefully.
              </p>
            </div>
            <Switch id="active" checked={active} onCheckedChange={setActive} />
          </div>

          <div className="space-y-2">
            <Label htmlFor="endpoint">Endpoint URL</Label>
            <Input
              id="endpoint"
              value={endpointUrl}
              onChange={(e) => setEndpointUrl(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Optional hint for humans. Prefer{" "}
              <code>/.well-known/unbundled.json</code> + a signed attestation (card on the right)
              so agents can verify you control the API.
            </p>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label>Access duration</Label>
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">Perpetual</span>
                <Switch checked={perpetual} onCheckedChange={setPerpetual} />
              </div>
            </div>
            {!perpetual && (
              <>
                <div className="flex flex-wrap gap-2">
                  {DURATION_PRESETS.map((p) => (
                    <Button
                      key={p.seconds}
                      type="button"
                      size="sm"
                      variant={
                        durationSeconds === p.seconds && !customDuration ? "default" : "outline"
                      }
                      onClick={() => {
                        setDurationSeconds(p.seconds);
                        setCustomDuration("");
                      }}
                    >
                      {p.label}
                    </Button>
                  ))}
                </div>
                <Input
                  placeholder="Custom seconds"
                  className="font-mono text-xs"
                  value={customDuration}
                  onChange={(e) => setCustomDuration(e.target.value)}
                />
              </>
            )}
            <p className="text-xs text-muted-foreground">
              Only affects future purchases and renewals. Existing receipts keep their current
              expires_at. Switching to perpetual blocks renewals for timed receipts that later
              expire.
            </p>
          </div>

          <SplitEditor
            rows={rows}
            onChange={setRows}
            connectedWallet={connected}
            missingAtas={missingAtas}
            onCreateAta={handleCreateAta}
            creatingAta={creatingAta}
          />

          <TxStatus result={tx} />

          <Button type="submit" size="lg" disabled={submitting}>
            {submitting ? "Saving…" : "Save Changes"}
          </Button>
          <p className="text-xs text-muted-foreground">
            You&apos;ll be asked to sign a transaction — nothing changes until you approve it in
            your wallet.
          </p>
        </div>

        <aside className="space-y-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Stats</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <Row
                label="Total revenue"
                value={`${fromRawAmount(data.totalRevenue, decimals)} ${unit}`}
              />
              <Row label="Total purchases" value={data.totalPurchases.toString()} />
              <Row label="Total renewals" value={data.totalRenewals.toString()} />
              <Row label="Created" value={formatUnix(data.createdAt)} />
              <Row label="Last updated" value={formatUnix(data.updatedAt)} />
              <p className="pt-2 text-xs text-muted-foreground">
                Revenue is gross (includes the {PROTOCOL_FEE_BPS / 100}% protocol fee).
              </p>
            </CardContent>
          </Card>

          <EndpointAttestation
            slug={data.slug}
            owner={String(data.owner)}
            endpointUrl={endpointUrl}
          />

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Test this endpoint</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-xs text-muted-foreground">
                Example 402 body your middleware returns when access is missing (aligned with
                @20thcenturyboys/unbundled-x402-core):
              </p>
              <pre className="overflow-x-auto rounded-md bg-muted p-3 font-mono text-[11px] leading-relaxed">
                {JSON.stringify(challengePreview, null, 2)}
              </pre>
              {endpointUrl && (
                <a
                  href={endpointUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-sm text-primary hover:underline"
                >
                  Open endpoint <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </CardContent>
          </Card>
        </aside>
      </div>
    </form>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-mono text-right">{value}</span>
    </div>
  );
}
