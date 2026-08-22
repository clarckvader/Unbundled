import { address, type Address } from "@solana/kit";
import {
  fetchMaybePublisherOriginPDA,
  type PublisherOriginPDA,
} from "./generated/accounts/publisherOriginPDA.js";
import { findPublisherOriginPda } from "./generated/pdas/publisherOrigin.js";
import { normalizeOrigin, type UnbundledDiscoveryDocument } from "./discovery.js";
import { verifyDiscoveryAttestation, type VerifyAttestationResult } from "./attestation.js";

export type { VerifyAttestationResult };

export { findPublisherOriginPda };

export type PublisherOriginAccount = PublisherOriginPDA;

/** Fetch the optional PublisherOrigin PDA for a wallet (null if never registered). */
export async function fetchPublisherOriginForOwner(
  rpc: Parameters<typeof fetchMaybePublisherOriginPDA>[0],
  owner: string,
): Promise<PublisherOriginPDA | null> {
  const ownerAddress = address(owner.trim());
  const [pda] = await findPublisherOriginPda({ owner: ownerAddress });
  const account = await fetchMaybePublisherOriginPDA(rpc, pda);
  if (!account.exists) return null;
  return account.data;
}

export type VerifyPublisherBindingParams = {
  owner: string;
  slug: string;
  discoveryDoc: UnbundledDiscoveryDocument;
  /** Result of `fetchPublisherOriginForOwner`, or inline fetch in core helper. */
  publisherOrigin: PublisherOriginPDA | null;
  /** When true, accept legacy ed25519 attestation if no on-chain PDA exists. */
  allowLegacyAttestation?: boolean;
};

/**
 * Verify that a discovery document matches the publisher's on-chain origin binding.
 * The owner proves control by having written the PublisherOrigin PDA (signed tx).
 */
export function verifyPublisherBinding(
  params: VerifyPublisherBindingParams,
): VerifyAttestationResult {
  const owner = params.owner.trim();
  const listed = params.discoveryDoc.resources.some(
    (r) => r.slug === params.slug && r.owner === owner,
  );
  if (!listed) {
    return {
      ok: false,
      reason: `slug "${params.slug}" not listed for this owner in discovery document`,
    };
  }

  const discoveryOrigin = normalizeOrigin(params.discoveryDoc.origin);

  if (!params.publisherOrigin) {
    if (params.allowLegacyAttestation && params.discoveryDoc.attestation) {
      return verifyDiscoveryAttestation(params.discoveryDoc, owner);
    }
    return {
      ok: false,
      reason:
        "no on-chain publisher origin registered for this wallet — save API origin on-chain first",
    };
  }

  if (params.publisherOrigin.owner !== owner) {
    return { ok: false, reason: "on-chain publisher origin owner mismatch" };
  }

  const onChainOrigin = normalizeOrigin(params.publisherOrigin.origin);
  if (onChainOrigin !== discoveryOrigin) {
    return {
      ok: false,
      reason: `discovery origin (${discoveryOrigin}) does not match on-chain origin (${onChainOrigin})`,
    };
  }

  return { ok: true };
}

export async function fetchPublisherOriginPdaAddress(owner: string): Promise<Address> {
  const [pda] = await findPublisherOriginPda({ owner: address(owner.trim()) });
  return pda;
}
