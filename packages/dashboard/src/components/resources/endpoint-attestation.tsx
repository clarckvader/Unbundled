"use client";

import { useMemo, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  fetchDiscoveryDocument,
  originFromInput,
  signDiscoveryAttestation,
  verifyDiscoveryForResource,
} from "@/lib/discovery";
import type { UnbundledDiscoveryDocument } from "@20thcenturyboys/unbundled-x402-types";

type Props = {
  slug: string;
  owner: string;
  endpointUrl: string;
};

type Status = "idle" | "loading" | "ok" | "error";

export function EndpointAttestation({ slug, owner, endpointUrl }: Props) {
  const wallet = useWallet();
  const [baseUrl, setBaseUrl] = useState(() => {
    try {
      return endpointUrl ? originFromInput(endpointUrl) : "";
    } catch {
      return endpointUrl;
    }
  });
  const [doc, setDoc] = useState<UnbundledDiscoveryDocument | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [detail, setDetail] = useState<string>("");
  const [envSnippet, setEnvSnippet] = useState("");

  const listed = useMemo(() => {
    if (!doc) return null;
    return doc.resources.find((r) => r.slug === slug && r.owner === owner) ?? null;
  }, [doc, slug, owner]);

  async function handleFetch() {
    setStatus("loading");
    setDetail("");
    setEnvSnippet("");
    try {
      const next = await fetchDiscoveryDocument(baseUrl);
      setDoc(next);
      const match = next.resources.find((r) => r.slug === slug && r.owner === owner);
      if (!match) {
        setStatus("error");
        setDetail(
          `Fetched discovery, but slug "${slug}" for your wallet is not listed. Pass { path } to withX402 and call mountUnbundledDiscovery.`,
        );
        return;
      }
      setStatus("ok");
      setDetail(`Found ${match.path} for ${slug}`);
      toast.success("Discovery document loaded");
    } catch (e) {
      setDoc(null);
      setStatus("error");
      setDetail(e instanceof Error ? e.message : String(e));
      toast.error("Could not fetch discovery");
    }
  }

  async function handleVerify() {
    setStatus("loading");
    try {
      const next = await fetchDiscoveryDocument(baseUrl);
      setDoc(next);
      const result = verifyDiscoveryForResource({ doc: next, owner, slug });
      if (!result.ok) {
        setStatus("error");
        setDetail(result.reason);
        toast.error("Attestation invalid");
        return;
      }
      setStatus("ok");
      setDetail("Attestation signature is valid for this owner and slug.");
      toast.success("Endpoint attested");
    } catch (e) {
      setStatus("error");
      setDetail(e instanceof Error ? e.message : String(e));
      toast.error("Verify failed");
    }
  }

  async function handleSign() {
    if (!wallet.publicKey || !wallet.signMessage) {
      toast.error("Connect a wallet that supports message signing");
      return;
    }
    if (wallet.publicKey.toBase58() !== owner) {
      toast.error("Connected wallet must be the resource owner");
      return;
    }
    setStatus("loading");
    try {
      const current = doc ?? (await fetchDiscoveryDocument(baseUrl));
      setDoc(current);
      const signed = await signDiscoveryAttestation({
        doc: current,
        owner,
        signMessage: wallet.signMessage.bind(wallet),
      });
      setEnvSnippet(signed.env);
      setStatus("ok");
      setDetail(
        "Signed. Add these env vars to your API host and restart so /.well-known/unbundled.json includes the attestation.",
      );
      toast.success("Attestation signed — copy env vars to your server");
    } catch (e) {
      setStatus("error");
      setDetail(e instanceof Error ? e.message : String(e));
      toast.error("Sign failed");
    }
  }

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">Endpoint discovery &amp; attestation</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-xs text-muted-foreground">
          Your API should expose <code>/.well-known/unbundled.json</code> via{" "}
          <code>mountUnbundledDiscovery</code>. Sign with the owner wallet so agents can verify
          you control that origin — not just a pasted URL.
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
        </div>

        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant="outline" onClick={() => void handleFetch()}>
            Fetch discovery
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => void handleSign()}>
            Sign attestation
          </Button>
          <Button type="button" size="sm" onClick={() => void handleVerify()}>
            Verify
          </Button>
        </div>

        {status !== "idle" && (
          <div className="flex items-start gap-2">
            <Badge variant={status === "ok" ? "success" : status === "error" ? "warning" : "secondary"}>
              {status === "loading" ? "…" : status === "ok" ? "ok" : "error"}
            </Badge>
            <p className="text-xs text-muted-foreground">{detail}</p>
          </div>
        )}

        {listed && (
          <p className="font-mono text-[11px] text-muted-foreground">
            listed path: {listed.path}
            {doc?.attestation ? " · attestation present" : " · no attestation yet"}
          </p>
        )}

        {envSnippet && (
          <div className="space-y-1">
            <Label>Server env</Label>
            <pre className="overflow-x-auto rounded-md bg-muted p-3 font-mono text-[11px] leading-relaxed">
              {envSnippet}
            </pre>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={async () => {
                await navigator.clipboard.writeText(envSnippet);
                toast.success("Copied");
              }}
            >
              Copy env
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
