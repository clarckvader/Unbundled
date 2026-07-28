import { address, type Address } from "@solana/kit";
import {
  fetchMaybeReceiptPDA,
  fetchMaybeResourcePDA,
  findReceiptPda,
  findResourcePda,
  type ResourcePDA,
  type X402Config,
} from "@unbundled/types";
import { buildChallenge } from "./challenge.js";
import { getCached } from "./cache.js";
import { getRpc } from "./rpc.js";

const RESOURCE_CACHE_TTL_MS = 45_000;

export interface ProtectResourceParams {
  method: string;
  headers: Record<string, string | string[] | undefined>;
  config: X402Config;
}

export type ProtectResult =
  | { allow: true; resource: ResourcePDA }
  | { allow: false; status: 402 | 404; headers: Record<string, string>; body: unknown };

function getHeader(headers: ProtectResourceParams["headers"], name: string): string | undefined {
  const lower = name.toLowerCase();
  for (const key of Object.keys(headers)) {
    if (key.toLowerCase() === lower) {
      const value = headers[key];
      return Array.isArray(value) ? value[0] : value;
    }
  }
  return undefined;
}

// atob/TextDecoder en vez de Buffer: core/ no puede depender de APIs
// Node-only porque corre también dentro de adapters/next en Edge Runtime.
function base64ToUtf8(base64: string): string {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

function parsePaymentHeader(headerValue: string | undefined): { payer: string } | undefined {
  if (!headerValue) return undefined;
  try {
    const parsed = JSON.parse(base64ToUtf8(headerValue)) as { payer?: unknown };
    if (typeof parsed.payer !== "string" || parsed.payer.length === 0) return undefined;
    return { payer: parsed.payer };
  } catch {
    return undefined;
  }
}

export async function protectResource(params: ProtectResourceParams): Promise<ProtectResult> {
  const { config } = params;
  const rpc = getRpc(config);

  const [resourceAddress] = await findResourcePda({
    owner: address(config.owner),
    slug: config.resource,
  });

  const resourceCacheKey = `resource:${resourceAddress}`;
  const maybeResource = await getCached(resourceCacheKey, RESOURCE_CACHE_TTL_MS, () =>
    fetchMaybeResourcePDA(rpc, resourceAddress),
  );

  if (!maybeResource.exists || !maybeResource.data.active) {
    return notFound();
  }

  const resource = maybeResource.data;
  const payment = parsePaymentHeader(getHeader(params.headers, "x-payment"));

  if (!payment) {
    return paymentRequired(resourceAddress, resource);
  }

  let payerAddress: Address;
  try {
    payerAddress = address(payment.payer);
  } catch {
    return paymentRequired(resourceAddress, resource);
  }

  const [receiptAddress] = await findReceiptPda({
    resource: resourceAddress,
    buyer: payerAddress,
  });
  const maybeReceipt = await fetchMaybeReceiptPDA(rpc, receiptAddress);

  if (!maybeReceipt.exists) {
    return paymentRequired(resourceAddress, resource);
  }

  return { allow: true, resource };
}

function notFound(): ProtectResult {
  return {
    allow: false,
    status: 404,
    headers: { "content-type": "application/json" },
    body: { error: "resource_not_found" },
  };
}

function paymentRequired(resourceAddress: Address, resource: ResourcePDA): ProtectResult {
  return {
    allow: false,
    status: 402,
    headers: { "content-type": "application/json" },
    body: buildChallenge(resourceAddress, resource),
  };
}
