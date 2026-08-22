"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  assessResourceDiscovery,
  explainDiscoveryMismatch,
  fetchDiscoveryDocument,
  originFromInput,
  toastAndDetail,
  verifyDiscoveryForResource,
  type ResourceDiscoveryStatus,
} from "@/lib/discovery";
import { readPublisherOrigin } from "@/lib/solana";
import type { UnbundledDiscoveryDocument } from "@20thcenturyboys/unbundled-x402-types";

type Props = {
  slug: string;
  owner: string;
  endpointUrl: string;
};

type Status = "idle" | "loading" | "ok" | "error";

function statusBadge(check: ResourceDiscoveryStatus | null) {
  if (!check || check.kind === "checking") {
    return <Badge variant="secondary">Checking…</Badge>;
  }
  switch (check.kind) {
    case "bound":
      return <Badge variant="success">On-chain match</Badge>;
    case "no_on_chain":
      return <Badge variant="warning">No PDA</Badge>;
    case "not_listed":
      return <Badge variant="warning">Not listed</Badge>;
    case "origin_mismatch":
      return <Badge variant="warning">Mismatch</Badge>;
    case "unreachable":
      return <Badge variant="muted">Unreachable</Badge>;
    case "no_endpoint":
      return <Badge variant="muted">No endpoint URL</Badge>;
  }
}

function DiscoveryInventory({
  doc,
  slug,
  owner,
}: {
  doc: UnbundledDiscoveryDocument;
  slug: string;
  owner: string;
}) {
  const match = doc.resources.find((r) => r.slug === slug && r.owner === owner);
  return (
    <div className="space-y-2 rounded-md border bg-muted/40 px-3 py-2">
      <p className="text-[11px] font-medium text-foreground">
        This page: <span className="font-mono">{slug}</span>
        {match ? (
          <span className="text-emerald-700"> · listed as {match.path}</span>
        ) : (
          <span className="text-amber-800"> · not in this API’s discovery</span>
        )}
      </p>
      <div className="space-y-1">
        <p className="text-[11px] text-muted-foreground">
          API origin <span className="font-mono">{doc.origin}</span> currently lists:
        </p>
        {doc.resources.length === 0 ? (
          <p className="font-mono text-[11px] text-muted-foreground">(empty)</p>
        ) : (
          <ul className="space-y-0.5 font-mono text-[11px] text-muted-foreground">
            {doc.resources.map((r) => (
              <li key={`${r.owner}:${r.slug}`}>
                {r.slug === slug && r.owner === owner ? "→ " : "  "}
                {r.slug} {r.path}
                {r.slug !== slug && r.owner === owner ? (
                  <>
                    {" "}
                    <Link
                      href={`/resources/${encodeURIComponent(r.slug)}`}
                      className="text-primary underline-offset-2 hover:underline"
                    >
                      open
                    </Link>
                  </>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export function EndpointAttestation({ slug, owner, endpointUrl }: Props) {
  const [baseUrl, setBaseUrl] = useState(() => {
    try {
      return endpointUrl ? originFromInput(endpointUrl) : "";
    } catch {
      return endpointUrl;
    }
  });
  const [doc, setDoc] = useState<UnbundledDiscoveryDocument | null>(null);
  const [check, setCheck] = useState<ResourceDiscoveryStatus | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [detail, setDetail] = useState<string>("");

  const discoveryUrlPreview = useMemo(() => {
    try {
      return baseUrl.trim() ? `${originFromInput(baseUrl)}/.well-known/unbundled.json` : "";
    } catch {
      return "";
    }
  }, [baseUrl]);

  async function applyAssessment(
    nextDoc: UnbundledDiscoveryDocument,
    assessed: ResourceDiscoveryStatus,
  ) {
    setDoc(nextDoc);
    setCheck(assessed);
    if (assessed.kind === "bound") {
      setStatus("ok");
      setDetail("Discovery origin matches your on-chain publisher origin for this slug.");
      return;
    }
    if (assessed.kind === "no_on_chain") {
      setStatus("ok");
      setDetail(
        "Resource is listed. Save your API origin on-chain from the Resources page, then Verify again.",
      );
      return;
    }
    if (assessed.kind === "not_listed") {
      setStatus("error");
      setDetail(assessed.detail);
      return;
    }
    if (assessed.kind === "origin_mismatch") {
      setStatus("error");
      setDetail(assessed.detail);
      return;
    }
    if (assessed.kind === "unreachable") {
      setStatus("error");
      setDetail(assessed.detail);
      return;
    }
    setStatus("idle");
  }

  useEffect(() => {
    void (async () => {
      try {
        if (!baseUrl.trim()) {
          setCheck({ kind: "no_endpoint" });
          return;
        }
        setStatus("loading");
        const nextDoc = await fetchDiscoveryDocument(baseUrl);
        const assessed = await assessResourceDiscovery({
          endpointUrl: baseUrl,
          owner,
          slug,
        });
        await applyAssessment(nextDoc, assessed);
      } catch (e) {
        showError(e);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, owner, endpointUrl]);

  function showError(error: unknown) {
    const { toast: toastMsg, detail: detailMsg } = toastAndDetail(error);
    console.error("[discovery]", error);
    setStatus("error");
    setDetail(detailMsg);
    toast.error(toastMsg);
  }

  async function handleFetch() {
    setStatus("loading");
    setDetail("");
    try {
      const next = await fetchDiscoveryDocument(baseUrl);
      const assessed = await assessResourceDiscovery({
        endpointUrl: baseUrl,
        owner,
        slug,
      });
      await applyAssessment(next, assessed);
      if (assessed.kind === "bound") {
        toast.success("On-chain binding verified");
      } else if (assessed.kind === "no_on_chain") {
        toast.message("Listed — set origin on-chain on Resources");
      } else if (assessed.kind === "not_listed") {
        toast.message("Discovery loaded — this slug is not listed by that API");
      } else {
        toast.error("Discovery check failed");
      }
    } catch (e) {
      setDoc(null);
      showError(e);
    }
  }

  async function handleVerify() {
    setStatus("loading");
    try {
      const next = await fetchDiscoveryDocument(baseUrl);
      setDoc(next);
      const mismatch = !next.resources.some((r) => r.slug === slug && r.owner === owner);
      if (mismatch) {
        const err = explainDiscoveryMismatch({ doc: next, owner, slug });
        setCheck({ kind: "not_listed", detail: err.message });
        setStatus("error");
        setDetail(err.message);
        toast.error(err.toast);
        return;
      }

      const onChain = await readPublisherOrigin(owner);
      const result = verifyDiscoveryForResource({
        doc: next,
        owner,
        slug,
        publisherOrigin: onChain ? { owner, origin: onChain } : null,
      });
      if (!result.ok) {
        setStatus("error");
        setDetail(result.reason);
        setCheck(
          onChain
            ? { kind: "origin_mismatch", detail: result.reason }
            : { kind: "no_on_chain" },
        );
        toast.error(onChain ? "Origin mismatch" : "No on-chain origin");
        return;
      }
      setCheck({ kind: "bound" });
      setStatus("ok");
      setDetail("Discovery origin matches on-chain publisher origin.");
      toast.success("Binding verified");
    } catch (e) {
      showError(e);
    }
  }

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-base">Endpoint discovery</CardTitle>
          {statusBadge(check)}
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-xs text-muted-foreground">
          Discovery lists every route your API registered with{" "}
          <code>withX402(..., {"{ path }"})</code>. Strong binding uses your{" "}
          <Link href="/resources" className="text-primary underline-offset-2 hover:underline">
            on-chain publisher origin
          </Link>
          .
        </p>

        <div className="space-y-1.5">
          <Label htmlFor="discovery-origin">API origin</Label>
          <Input
            id="discovery-origin"
            placeholder="http://localhost:3000"
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
            className="font-mono text-xs"
          />
          {discoveryUrlPreview ? (
            <p className="font-mono text-[11px] text-muted-foreground break-all">
              GET {discoveryUrlPreview}
            </p>
          ) : null}
        </div>

        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant="outline" onClick={() => void handleFetch()}>
            Fetch discovery
          </Button>
          <Button type="button" size="sm" onClick={() => void handleVerify()}>
            Verify binding
          </Button>
        </div>

        {doc && <DiscoveryInventory doc={doc} slug={slug} owner={owner} />}

        {status !== "idle" && detail && (
          <div
            className={
              status === "error"
                ? "rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2"
                : check?.kind === "bound"
                  ? "rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2"
                  : "rounded-md border px-3 py-2"
            }
          >
            {status === "error" && (
              <p className="text-xs font-medium text-destructive">Couldn’t continue</p>
            )}
            {check?.kind === "bound" && status === "ok" && (
              <p className="text-xs font-medium text-emerald-800">On-chain match</p>
            )}
            <p
              className={
                status === "error"
                  ? "text-xs text-destructive/90 break-words leading-relaxed"
                  : check?.kind === "bound"
                    ? "text-xs text-emerald-900/80 break-words leading-relaxed"
                    : "text-xs text-muted-foreground break-words"
              }
            >
              {detail}
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
