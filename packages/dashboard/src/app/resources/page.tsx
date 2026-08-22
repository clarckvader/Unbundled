"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useWallet } from "@solana/wallet-adapter-react";
import { Plus, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyResources } from "@/components/resources/empty-resources";
import { PublisherOriginPanel } from "@/components/resources/publisher-origin-panel";
import { ResourceTable } from "@/components/resources/resource-table";
import { listResourcesByOwner, type ListedResource } from "@/lib/solana";

export default function ResourcesPage() {
  const { publicKey, connected } = useWallet();
  const router = useRouter();
  const [resources, setResources] = useState<ListedResource[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!connected) router.replace("/");
  }, [connected, router]);

  async function load() {
    if (!publicKey) return;
    setLoading(true);
    setError(null);
    try {
      const list = await listResourcesByOwner(publicKey.toBase58());
      setResources(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setResources([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (publicKey) void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [publicKey?.toBase58()]);

  if (!connected) return null;

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 md:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Resources</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Endpoints you&apos;ve registered for paid access. Config lives on-chain.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          <Button asChild>
            <Link href="/resources/new">
              <Plus className="h-4 w-4" /> New Resource
            </Link>
          </Button>
        </div>
      </div>

      {error && (
        <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {error}
        </p>
      )}

      <PublisherOriginPanel />

      {resources === null || loading ? (
        <p className="text-sm text-muted-foreground">Loading resources from Devnet…</p>
      ) : resources.length === 0 ? (
        <EmptyResources />
      ) : (
        <ResourceTable resources={resources} />
      )}
    </div>
  );
}
