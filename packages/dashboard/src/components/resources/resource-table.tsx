"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import type { ListedResource } from "@/lib/solana";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDuration, fromRawAmount } from "@/lib/format";
import { USDC_DECIMALS, getUsdcMint } from "@/lib/config";
import {
  assessResourcesDiscovery,
  type ResourceDiscoveryStatus,
} from "@/lib/discovery";

function mintLabel(mint: string): string {
  return mint === getUsdcMint() ? "USDC" : "TOKEN";
}

function decimalsFor(): number {
  // MVP: assume 6 decimals (USDC / demo mints). Custom mints with other decimals
  // still display; raw on-chain value is authoritative.
  return USDC_DECIMALS;
}

function discoveryBadge(status: ResourceDiscoveryStatus | undefined) {
  if (!status || status.kind === "checking") {
    return <Badge variant="secondary">…</Badge>;
  }
  switch (status.kind) {
    case "bound":
      return (
        <Badge variant="success" title="Discovery origin matches on-chain publisher origin">
          Match
        </Badge>
      );
    case "no_on_chain":
      return (
        <Badge variant="warning" title="Listed in discovery, but no PublisherOrigin PDA yet">
          No PDA
        </Badge>
      );
    case "not_listed":
      return (
        <Badge variant="warning" title={status.detail}>
          Not listed
        </Badge>
      );
    case "origin_mismatch":
      return (
        <Badge variant="warning" title={status.detail}>
          Mismatch
        </Badge>
      );
    case "unreachable":
      return (
        <Badge variant="muted" title={status.detail}>
          Unreachable
        </Badge>
      );
    case "no_endpoint":
      return <Badge variant="muted">No URL</Badge>;
  }
}

export function ResourceTable({ resources }: { resources: ListedResource[] }) {
  const [discovery, setDiscovery] = useState<Record<string, ResourceDiscoveryStatus>>({});

  useEffect(() => {
    let cancelled = false;
    const checking: Record<string, ResourceDiscoveryStatus> = {};
    for (const r of resources) checking[r.data.slug] = { kind: "checking" };
    setDiscovery(checking);

    void (async () => {
      const next = await assessResourcesDiscovery(
        resources.map((r) => ({
          slug: r.data.slug,
          owner: r.data.owner,
          endpointUrl: r.data.endpointUrl,
        })),
      );
      if (!cancelled) setDiscovery(next);
    })();

    return () => {
      cancelled = true;
    };
  }, [resources]);

  return (
    <div className="rounded-lg border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Slug</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Discovery</TableHead>
            <TableHead>Price</TableHead>
            <TableHead>Duration</TableHead>
            <TableHead>Revenue</TableHead>
            <TableHead>Purchases</TableHead>
            <TableHead>Renewals</TableHead>
            <TableHead>Endpoint</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {resources.map((r) => {
            const decimals = decimalsFor();
            const unit = mintLabel(r.data.mint);
            return (
              <TableRow key={r.address}>
                <TableCell>
                  <Link
                    href={`/resources/${encodeURIComponent(r.data.slug)}`}
                    className="font-mono font-medium text-primary hover:underline"
                  >
                    {r.data.slug}
                  </Link>
                </TableCell>
                <TableCell>
                  <Badge variant={r.data.active ? "success" : "muted"}>
                    {r.data.active ? "Active" : "Inactive"}
                  </Badge>
                </TableCell>
                <TableCell>{discoveryBadge(discovery[r.data.slug])}</TableCell>
                <TableCell className="font-mono text-xs">
                  {fromRawAmount(r.data.price, decimals)} {unit}
                </TableCell>
                <TableCell className="text-xs">{formatDuration(r.data.accessDuration)}</TableCell>
                <TableCell className="font-mono text-xs">
                  {fromRawAmount(r.data.totalRevenue, decimals)} {unit}
                </TableCell>
                <TableCell className="font-mono text-xs">
                  {r.data.totalPurchases.toString()}
                </TableCell>
                <TableCell className="font-mono text-xs">
                  {r.data.totalRenewals.toString()}
                </TableCell>
                <TableCell>
                  {r.data.endpointUrl ? (
                    <a
                      href={r.data.endpointUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex max-w-[220px] items-center gap-1 truncate font-mono text-xs text-primary hover:underline"
                    >
                      {r.data.endpointUrl.replace(/^https?:\/\//, "")}
                      <ExternalLink className="h-3 w-3 shrink-0" />
                    </a>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
