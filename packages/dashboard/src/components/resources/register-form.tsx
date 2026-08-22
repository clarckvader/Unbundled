"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useWallet } from "@solana/wallet-adapter-react";
import { address } from "@solana/kit";
import { getRegisterResourceInstructionAsync } from "@20thcenturyboys/unbundled-x402-types";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  SplitEditor,
  splitToBasisPoints,
  validateSplit,
  type SplitRow,
} from "./split-editor";
import { TxStatus } from "./tx-status";
import {
  asTransactionSigner,
  buildCreateAtaInstruction,
  checkAtasForRecipients,
  readPublisherOrigin,
  sendWithWallet,
  type TxResult,
} from "@/lib/solana";
import { getUsdcMint, USDC_DECIMALS } from "@/lib/config";
import {
  DURATION_PRESETS,
  isLowPriceWarning,
  toRawAmount,
} from "@/lib/format";
import { joinOriginAndPath, normalizeResourcePath } from "@/lib/endpoint";

export function RegisterForm() {
  const wallet = useWallet();
  const router = useRouter();
  const connected = wallet.publicKey?.toBase58();

  const [slug, setSlug] = useState("");
  const [mintMode, setMintMode] = useState<"usdc" | "custom">("usdc");
  const [customMint, setCustomMint] = useState("");
  const [priceHuman, setPriceHuman] = useState("10");
  const [perpetual, setPerpetual] = useState(false);
  const [durationSeconds, setDurationSeconds] = useState(DURATION_PRESETS[1].seconds);
  const [customDuration, setCustomDuration] = useState("");
  const [endpointPath, setEndpointPath] = useState("");
  const [origin, setOrigin] = useState<string | null>(null);
  const [originLoading, setOriginLoading] = useState(false);
  const [rows, setRows] = useState<SplitRow[]>([]);
  const [missingAtas, setMissingAtas] = useState<string[]>([]);
  const [creatingAta, setCreatingAta] = useState<string | null>(null);
  const [tx, setTx] = useState<TxResult | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (connected && rows.length === 0) {
      setRows([{ wallet: connected, percent: 100 }]);
    }
  }, [connected, rows.length]);

  useEffect(() => {
    if (!connected) {
      setOrigin(null);
      return;
    }
    let cancelled = false;
    setOriginLoading(true);
    void readPublisherOrigin(connected)
      .then((value) => {
        if (!cancelled) setOrigin(value);
      })
      .catch(() => {
        if (!cancelled) setOrigin(null);
      })
      .finally(() => {
        if (!cancelled) setOriginLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [connected]);

  const previewUrl = useMemo(() => {
    if (!origin || !endpointPath.trim()) return "";
    try {
      return joinOriginAndPath(origin, endpointPath);
    } catch {
      return "";
    }
  }, [origin, endpointPath]);

  const mint = mintMode === "usdc" ? getUsdcMint() : customMint.trim();

  const refreshAtas = useCallback(async () => {
    if (!mint || rows.every((r) => !r.wallet)) {
      setMissingAtas([]);
      return;
    }
    const wallets = rows.map((r) => r.wallet).filter(Boolean);
    try {
      const statuses = await checkAtasForRecipients(mint, wallets);
      setMissingAtas(statuses.filter((s) => !s.exists).map((s) => s.owner));
    } catch {
      // RPC blip — don't block the form
    }
  }, [mint, rows]);

  useEffect(() => {
    const t = setTimeout(() => void refreshAtas(), 400);
    return () => clearTimeout(t);
  }, [refreshAtas]);

  const accessDuration = useMemo(() => {
    if (perpetual) return 0n;
    if (customDuration.trim()) return BigInt(customDuration.trim());
    return BigInt(durationSeconds);
  }, [perpetual, customDuration, durationSeconds]);

  async function handleCreateAta(ownerWallet: string) {
    if (!connected) return;
    setCreatingAta(ownerWallet);
    try {
      const ix = await buildCreateAtaInstruction({
        payer: connected,
        mint,
        owner: ownerWallet,
      });
      const result = await sendWithWallet(wallet, [ix], setTx);
      if (result.phase === "success") {
        toast.success("ATA created");
        await refreshAtas();
      } else if (result.phase === "rejected") {
        toast.message("Signature rejected");
      } else if (result.phase === "failed") {
        toast.error(result.error ?? "Failed to create ATA");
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

    const splitError = validateSplit(rows);
    if (splitError) {
      toast.error(splitError);
      return;
    }
    if (!slug.trim() || !/^[a-z0-9-]+$/i.test(slug.trim())) {
      toast.error("Slug must be alphanumeric with optional hyphens");
      return;
    }
    if (!mint) {
      toast.error("Mint is required");
      return;
    }
    if (!origin) {
      toast.error("Set your API origin on-chain first (Resources page)");
      return;
    }
    let path: string;
    try {
      path = normalizeResourcePath(endpointPath || `/${slug.trim()}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Invalid path");
      return;
    }
    let endpointUrl: string;
    try {
      endpointUrl = joinOriginAndPath(origin, path);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Invalid endpoint");
      return;
    }

    let price: bigint;
    try {
      price = toRawAmount(priceHuman, USDC_DECIMALS);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Invalid price");
      return;
    }
    if (price <= 0n) {
      toast.error("Price must be greater than zero");
      return;
    }

    if (missingAtas.length > 0) {
      toast.error("Create missing ATAs for recipients before registering");
      return;
    }

    setSubmitting(true);
    try {
      const recipients = splitToBasisPoints(rows).map((r) => ({
        wallet: address(r.wallet),
        basisPoints: r.basisPoints,
      }));

      const ix = await getRegisterResourceInstructionAsync({
        owner: asTransactionSigner(connected),
        slug: slug.trim(),
        mint: address(mint),
        price,
        accessDuration,
        recipients,
        endpointUrl: endpointUrl.trim(),
      });

      const result = await sendWithWallet(wallet, [ix], setTx);
      if (result.phase === "success") {
        toast.success("Resource registered");
        router.push(`/resources/${encodeURIComponent(slug.trim())}`);
      } else if (result.phase === "rejected") {
        toast.message("Signature rejected");
      } else {
        toast.error(result.error ?? "Registration failed");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  }

  let lowPrice = false;
  try {
    lowPrice = isLowPriceWarning(toRawAmount(priceHuman || "0", USDC_DECIMALS), USDC_DECIMALS);
  } catch {
    lowPrice = false;
  }

  return (
    <form onSubmit={onSubmit} className="mx-auto max-w-xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Register a new resource</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          This creates an on-chain record. Slug and mint can&apos;t be changed afterward.
        </p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="slug">Slug</Label>
        <Input
          id="slug"
          placeholder="e.g. weather-api"
          value={slug}
          onChange={(e) => {
            const next = e.target.value;
            setSlug(next);
            setEndpointPath((prev) => {
              if (!prev.trim() || prev === `/${slug.trim()}`) {
                return next.trim() ? `/${next.trim()}` : "";
              }
              return prev;
            });
          }}
          className="font-mono"
        />
        <p className="text-xs text-muted-foreground">
          Permanent once registered — it&apos;s derived into this resource&apos;s on-chain address.
        </p>
      </div>

      <div className="space-y-2">
        <Label>Payment token</Label>
        <div className="flex gap-2">
          <Button
            type="button"
            variant={mintMode === "usdc" ? "default" : "outline"}
            onClick={() => setMintMode("usdc")}
          >
            USDC
          </Button>
          <Button
            type="button"
            variant={mintMode === "custom" ? "default" : "outline"}
            onClick={() => setMintMode("custom")}
          >
            Custom mint
          </Button>
        </div>
        {mintMode === "custom" && (
          <Input
            className="font-mono text-xs"
            placeholder="Mint address"
            value={customMint}
            onChange={(e) => setCustomMint(e.target.value.trim())}
          />
        )}
        <p className="text-xs text-muted-foreground">
          Native SOL is not supported — the program only transfers SPL tokens (use USDC or any
          SPL mint, including wSOL).
        </p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="price">Access price</Label>
        <Input
          id="price"
          inputMode="decimal"
          placeholder="0.00"
          value={priceHuman}
          onChange={(e) => setPriceHuman(e.target.value)}
        />
        {lowPrice && (
          <p className="text-xs text-amber-800">
            Prices under ~5 USDC make receipt rent a large share of what the buyer pays. Prefer
            higher-value access / licenses.
          </p>
        )}
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <Label htmlFor="perpetual">Perpetual access</Label>
          <Switch id="perpetual" checked={perpetual} onCheckedChange={setPerpetual} />
        </div>
        {!perpetual && (
          <>
            <div className="flex flex-wrap gap-2">
              {DURATION_PRESETS.map((p) => (
                <Button
                  key={p.seconds}
                  type="button"
                  size="sm"
                  variant={durationSeconds === p.seconds && !customDuration ? "default" : "outline"}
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
              placeholder="Custom duration (seconds)"
              value={customDuration}
              onChange={(e) => setCustomDuration(e.target.value)}
              className="font-mono text-xs"
            />
          </>
        )}
        <p className="text-xs text-muted-foreground">
          How long each purchase lasts. Buyers renew with <code>renew_access</code> when it
          expires. Perpetual access cannot be renewed.
        </p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="endpoint-path">HTTP path</Label>
        <Input
          id="endpoint-path"
          placeholder={`/${slug.trim() || "weather"}`}
          value={endpointPath}
          onChange={(e) => setEndpointPath(e.target.value)}
          className="font-mono"
        />
        {originLoading ? (
          <p className="text-xs text-muted-foreground">Loading on-chain origin…</p>
        ) : origin ? (
          <p className="font-mono text-xs text-muted-foreground break-all">
            Saved as {previewUrl || `${origin}${endpointPath.startsWith("/") ? "" : "/"}${endpointPath || "…"}`}
          </p>
        ) : (
          <p className="text-xs text-amber-800">
            Set your API origin on the{" "}
            <Link href="/resources" className="underline underline-offset-2">
              Resources
            </Link>{" "}
            page first. Path is appended to that origin.
          </p>
        )}
        <p className="text-xs text-muted-foreground">
          Must match the Express route you wrapped with <code>withX402</code>. Metadata only —
          Unbundled does not proxy requests.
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

      <Button type="submit" className="w-full" size="lg" disabled={submitting || !connected || !origin}>
        {submitting ? "Submitting…" : "Register Resource"}
      </Button>
      <p className="text-center text-xs text-muted-foreground">
        You&apos;ll be asked to sign a transaction to create this resource on-chain.
      </p>
    </form>
  );
}
