import {
  buildAttestationMessage,
  discoveryUrl,
  normalizeOrigin,
  parseDiscoveryDocument,
  verifyResourceDiscovery,
  type UnbundledDiscoveryDocument,
} from "@20thcenturyboys/unbundled-x402-types";
import bs58 from "bs58";

export async function fetchDiscoveryDocument(
  originOrEndpoint: string,
): Promise<UnbundledDiscoveryDocument> {
  const origin = originFromInput(originOrEndpoint);
  const url = discoveryUrl(origin);
  const res = await fetch(url, { headers: { accept: "application/json" } });
  if (!res.ok) {
    throw new Error(`Discovery fetch failed (${res.status}) for ${url}`);
  }
  return parseDiscoveryDocument(await res.json());
}

export function originFromInput(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) throw new Error("Enter your API origin or endpoint URL");
  try {
    return normalizeOrigin(trimmed);
  } catch {
    throw new Error("Invalid URL — use e.g. https://api.example.com or http://localhost:3000");
  }
}

export function attestationEnvSnippet(params: {
  signature: string;
  signedAt: number;
}): string {
  return [
    `UNBUNDLED_ATTESTATION_SIGNATURE=${params.signature}`,
    `UNBUNDLED_ATTESTATION_SIGNED_AT=${params.signedAt}`,
    `# Also set PUBLIC_ORIGIN to your public API origin`,
  ].join("\n");
}

export async function signDiscoveryAttestation(params: {
  doc: UnbundledDiscoveryDocument;
  owner: string;
  signMessage: (message: Uint8Array) => Promise<Uint8Array>;
}): Promise<{ message: string; signature: string; signedAt: number; env: string }> {
  const owner = params.owner.trim();
  const resources = params.doc.resources.filter((r) => r.owner === owner);
  if (resources.length === 0) {
    throw new Error("Discovery document lists no resources for your wallet");
  }

  const signedAt = Math.floor(Date.now() / 1000);
  const message = buildAttestationMessage({
    owner,
    origin: params.doc.origin,
    signedAt,
    resources,
  });
  const sigBytes = await params.signMessage(new TextEncoder().encode(message));
  const signature = bs58.encode(sigBytes);
  return {
    message,
    signature,
    signedAt,
    env: attestationEnvSnippet({ signature, signedAt }),
  };
}

export function verifyDiscoveryForResource(params: {
  doc: UnbundledDiscoveryDocument;
  owner: string;
  slug: string;
}) {
  return verifyResourceDiscovery(params);
}
