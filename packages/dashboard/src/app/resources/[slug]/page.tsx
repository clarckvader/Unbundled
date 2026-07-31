"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useWallet } from "@solana/wallet-adapter-react";
import { EditForm } from "@/components/resources/edit-form";
import { fetchResourceBySlug, type ListedResource } from "@/lib/solana";

export default function EditResourcePage() {
  const params = useParams<{ slug: string }>();
  const slug = decodeURIComponent(params.slug);
  const { publicKey, connected } = useWallet();
  const router = useRouter();
  const [resource, setResource] = useState<ListedResource | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!connected) router.replace("/");
  }, [connected, router]);

  useEffect(() => {
    if (!publicKey) return;
    let cancelled = false;
    (async () => {
      try {
        const found = await fetchResourceBySlug(publicKey.toBase58(), slug);
        if (!cancelled) setResource(found);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : String(err));
          setResource(null);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [publicKey, slug]);

  if (!connected) return null;

  if (resource === undefined) {
    return <p className="p-8 text-sm text-muted-foreground">Loading resource…</p>;
  }

  if (!resource) {
    return (
      <div className="mx-auto max-w-lg space-y-2 p-8">
        <h1 className="text-xl font-semibold">Resource not found</h1>
        <p className="text-sm text-muted-foreground">
          No ResourcePDA for slug <code className="font-mono">{slug}</code> owned by your wallet.
          {error ? ` (${error})` : ""}
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 md:px-6">
      <EditForm resource={resource} />
    </div>
  );
}
