import {
  fetchPublisherOriginForOwner,
  parseDiscoveryDocument,
  verifyPublisherBinding,
  type UnbundledDiscoveryDocument,
  type VerifyAttestationResult,
} from "@20thcenturyboys/unbundled-x402-types";
import type { Rpc, SolanaRpcApi } from "@solana/kit";
import { getRpc } from "./rpc.js";
import type { X402Config } from "@20thcenturyboys/unbundled-x402-types";

export type VerifyPublisherEndpointParams = {
  owner: string;
  slug: string;
  discoveryUrl: string;
  config: Pick<X402Config, "network" | "rpcUrl">;
  allowLegacyAttestation?: boolean;
};

async function fetchDiscoveryJson(url: string): Promise<UnbundledDiscoveryDocument> {
  const res = await fetch(url, {
    cache: "no-store",
    headers: {
      accept: "application/json",
      "ngrok-skip-browser-warning": "true",
    },
  });
  if (!res.ok) {
    throw new Error(`Discovery fetch failed (${res.status}) for ${url}`);
  }
  return parseDiscoveryDocument(await res.json());
}

/**
 * Fetch discovery + read PublisherOrigin PDA + verify binding.
 * Does not check ReceiptPDA access (that remains protectResource's job).
 */
export async function verifyPublisherEndpoint(
  params: VerifyPublisherEndpointParams,
): Promise<VerifyAttestationResult> {
  const doc = await fetchDiscoveryJson(params.discoveryUrl);
  const rpc = getRpc(params.config) as Rpc<SolanaRpcApi>;
  const publisherOrigin = await fetchPublisherOriginForOwner(rpc, params.owner);
  return verifyPublisherBinding({
    owner: params.owner,
    slug: params.slug,
    discoveryDoc: doc,
    publisherOrigin,
    allowLegacyAttestation: params.allowLegacyAttestation,
  });
}
