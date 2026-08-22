import {
  discoveryUrl,
  fetchPublisherOriginForOwner,
  normalizeOrigin,
  parseDiscoveryDocument,
  verifyPublisherBinding,
  type UnbundledDiscoveryDocument,
} from "@20thcenturyboys/unbundled-x402-types";
import { getKitRpc } from "@/lib/solana/rpc";

export async function fetchDiscoveryDocument(
  originOrEndpoint: string,
): Promise<UnbundledDiscoveryDocument> {
  const origin = originFromInput(originOrEndpoint);
  const url = discoveryUrl(origin);
  let res: Response;
  try {
    res = await fetch(url, {
      cache: "no-store",
      headers: {
        accept: "application/json",
        "ngrok-skip-browser-warning": "true",
      },
    });
  } catch (error) {
    throw new DiscoveryUserError(
      "Could not reach discovery URL",
      `Browser blocked or could not fetch ${url} (${formatUnknownError(error)}). ` +
        `If the API is on localhost, open the dashboard on http://localhost too. ` +
        `If you use free ngrok, keep the tunnel up and paste the https://….ngrok-free.dev origin.`,
    );
  }
  if (!res.ok) {
    throw new DiscoveryUserError(
      "Could not reach discovery URL",
      `Request to ${url} failed with HTTP ${res.status}. Check the API origin and that the server is running.`,
    );
  }
  try {
    return parseDiscoveryDocument(await res.json());
  } catch {
    throw new DiscoveryUserError(
      "Invalid discovery document",
      `${url} did not return a valid Unbundled discovery JSON. Open it in a browser and confirm it looks right.`,
    );
  }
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

/** Short toast + longer detail for publisher-facing discovery errors. */
export class DiscoveryUserError extends Error {
  readonly toast: string;

  constructor(toast: string, detail: string) {
    super(detail);
    this.name = "DiscoveryUserError";
    this.toast = toast;
  }
}

function shortPubkey(pubkey: string): string {
  const trimmed = pubkey.trim();
  if (trimmed.length <= 12) return trimmed;
  return `${trimmed.slice(0, 4)}…${trimmed.slice(-4)}`;
}

export function explainDiscoveryMismatch(params: {
  doc: UnbundledDiscoveryDocument;
  owner: string;
  slug: string;
}): DiscoveryUserError {
  const owner = params.owner.trim();
  const forOwner = params.doc.resources.filter((r) => r.owner === owner);
  const listedOwners = [...new Set(params.doc.resources.map((r) => r.owner))];

  if (params.doc.resources.length === 0) {
    return new DiscoveryUserError(
      "This API lists no resources",
      "Discovery is empty. On the API server, protect a route with withX402(..., { path }) and call mountUnbundledDiscovery.",
    );
  }

  if (forOwner.length === 0) {
    return new DiscoveryUserError(
      "Wallet doesn't match this API",
      `Your wallet (${shortPubkey(owner)}) is not who this API advertises (${listedOwners.map(shortPubkey).join(", ")}). ` +
        `Set withX402({ owner }) to your connected Phantom address — the same wallet that owns this resource on-chain.`,
    );
  }

  const listedSlugs = forOwner.map((r) => r.slug).join(", ");
  return new DiscoveryUserError(
    "Resource not listed by this API",
    `Your wallet is listed, but not slug “${params.slug}”. This API currently lists: ${listedSlugs}. ` +
      `Use the matching slug in withX402({ resource }) or open the resource that matches.`,
  );
}

export function formatUnknownError(error: unknown): string {
  if (error instanceof DiscoveryUserError) return error.message;
  if (error instanceof Error) {
    return error.message.trim() || error.name || "Unknown error";
  }
  if (typeof error === "string") return error;
  if (error && typeof error === "object") {
    const record = error as { message?: unknown; error?: unknown; code?: unknown };
    if (typeof record.message === "string" && record.message.trim()) return record.message;
    if (typeof record.error === "string" && record.error.trim()) return record.error;
    if (record.code !== undefined) return `Error code ${String(record.code)}`;
    try {
      return JSON.stringify(error);
    } catch {
      /* fall through */
    }
  }
  return String(error);
}

export function toastAndDetail(error: unknown): { toast: string; detail: string } {
  if (error instanceof DiscoveryUserError) {
    return { toast: error.toast, detail: error.message };
  }
  const detail = formatUnknownError(error);
  return { toast: detail, detail };
}

export function verifyDiscoveryForResource(params: {
  doc: UnbundledDiscoveryDocument;
  owner: string;
  slug: string;
  publisherOrigin: { origin: string; owner: string } | null;
}) {
  return verifyPublisherBinding({
    owner: params.owner,
    slug: params.slug,
    discoveryDoc: params.doc,
    publisherOrigin: params.publisherOrigin
      ? {
          discriminator: new Uint8Array(8),
          owner: params.publisherOrigin.owner as never,
          origin: params.publisherOrigin.origin,
          updatedAt: 0n,
          bump: 0,
          version: 1,
          reserved: new Uint8Array(32),
        }
      : null,
    allowLegacyAttestation: true,
  });
}

export type ResourceDiscoveryStatus =
  | { kind: "no_endpoint" }
  | { kind: "checking" }
  | { kind: "unreachable"; detail: string }
  | { kind: "not_listed"; detail: string }
  | { kind: "no_on_chain" }
  | { kind: "bound" }
  | { kind: "origin_mismatch"; detail: string };

async function assessListedResource(params: {
  doc: UnbundledDiscoveryDocument;
  owner: string;
  slug: string;
  publisherOrigin: Awaited<ReturnType<typeof fetchPublisherOriginForOwner>>;
}): Promise<ResourceDiscoveryStatus> {
  const listed = params.doc.resources.some(
    (r) => r.slug === params.slug && r.owner === params.owner.trim(),
  );
  if (!listed) {
    return {
      kind: "not_listed",
      detail: explainDiscoveryMismatch({
        doc: params.doc,
        owner: params.owner,
        slug: params.slug,
      }).message,
    };
  }

  const verified = verifyPublisherBinding({
    owner: params.owner,
    slug: params.slug,
    discoveryDoc: params.doc,
    publisherOrigin: params.publisherOrigin,
    allowLegacyAttestation: true,
  });

  if (verified.ok) return { kind: "bound" };
  if (!params.publisherOrigin && !params.doc.attestation) {
    return { kind: "no_on_chain" };
  }
  return { kind: "origin_mismatch", detail: verified.reason };
}

/** One-shot status used by the resource list + discovery card. */
export async function assessResourceDiscovery(params: {
  endpointUrl: string;
  owner: string;
  slug: string;
}): Promise<ResourceDiscoveryStatus> {
  const endpoint = params.endpointUrl.trim();
  if (!endpoint) return { kind: "no_endpoint" };

  let doc: UnbundledDiscoveryDocument;
  try {
    doc = await fetchDiscoveryDocument(endpoint);
  } catch (error) {
    return { kind: "unreachable", detail: formatUnknownError(error) };
  }

  const publisherOrigin = await fetchPublisherOriginForOwner(
    getKitRpc(),
    params.owner.trim(),
  );
  return assessListedResource({
    doc,
    owner: params.owner,
    slug: params.slug,
    publisherOrigin,
  });
}

export async function assessResourcesDiscovery(
  resources: Array<{ slug: string; owner: string; endpointUrl: string }>,
): Promise<Record<string, ResourceDiscoveryStatus>> {
  const byOrigin = new Map<
    string,
    { origin: string; items: Array<{ slug: string; owner: string; key: string }> }
  >();
  const out: Record<string, ResourceDiscoveryStatus> = {};
  const ownersToFetch = new Set<string>();

  for (const r of resources) {
    const key = r.slug;
    const endpoint = r.endpointUrl.trim();
    if (!endpoint) {
      out[key] = { kind: "no_endpoint" };
      continue;
    }
    let origin: string;
    try {
      origin = originFromInput(endpoint);
    } catch (error) {
      out[key] = { kind: "unreachable", detail: formatUnknownError(error) };
      continue;
    }
    ownersToFetch.add(r.owner.trim());
    const bucket = byOrigin.get(origin) ?? { origin, items: [] };
    bucket.items.push({ slug: r.slug, owner: r.owner, key });
    byOrigin.set(origin, bucket);
  }

  const rpc = getKitRpc();
  const originsByOwner = new Map<string, Awaited<ReturnType<typeof fetchPublisherOriginForOwner>>>();
  await Promise.all(
    [...ownersToFetch].map(async (owner) => {
      originsByOwner.set(owner, await fetchPublisherOriginForOwner(rpc, owner));
    }),
  );

  await Promise.all(
    [...byOrigin.values()].map(async ({ origin, items }) => {
      let doc: UnbundledDiscoveryDocument;
      try {
        doc = await fetchDiscoveryDocument(origin);
      } catch (error) {
        const detail = formatUnknownError(error);
        for (const item of items) out[item.key] = { kind: "unreachable", detail };
        return;
      }

      for (const item of items) {
        out[item.key] = await assessListedResource({
          doc,
          owner: item.owner,
          slug: item.slug,
          publisherOrigin: originsByOwner.get(item.owner.trim()) ?? null,
        });
      }
    }),
  );

  return out;
}
