"use client";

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

function mintLabel(mint: string): string {
  return mint === getUsdcMint() ? "USDC" : "TOKEN";
}

function decimalsFor(): number {
  // MVP: assume 6 decimals (USDC / demo mints). Custom mints with other decimals
  // still display; raw on-chain value is authoritative.
  return USDC_DECIMALS;
}

export function ResourceTable({ resources }: { resources: ListedResource[] }) {
  return (
    <div className="rounded-lg border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Slug</TableHead>
            <TableHead>Status</TableHead>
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
