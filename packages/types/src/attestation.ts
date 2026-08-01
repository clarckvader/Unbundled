import bs58 from "bs58";
import nacl from "tweetnacl";
import {
  buildAttestationMessage,
  normalizeOrigin,
  type UnbundledDiscoveryDocument,
} from "./discovery.js";

export type VerifyAttestationResult =
  | { ok: true }
  | { ok: false; reason: string };

/**
 * Verify an ed25519 detached signature (Solana wallet `signMessage`) over
 * the canonical attestation message.
 */
export function verifyAttestationSignature(params: {
  message: string;
  signatureBase58: string;
  ownerBase58: string;
}): boolean {
  try {
    const message = new TextEncoder().encode(params.message);
    const signature = bs58.decode(params.signatureBase58);
    const publicKey = bs58.decode(params.ownerBase58);
    if (signature.length !== 64 || publicKey.length !== 32) return false;
    return nacl.sign.detached.verify(message, signature, publicKey);
  } catch {
    return false;
  }
}

/**
 * Full check of a discovery document's attestation against an expected
 * publisher (usually the ResourcePDA owner).
 */
export function verifyDiscoveryAttestation(
  doc: UnbundledDiscoveryDocument,
  expectedOwner: string,
): VerifyAttestationResult {
  if (!doc.attestation) {
    return { ok: false, reason: "discovery document has no attestation" };
  }

  const owner = expectedOwner.trim();
  if (doc.attestation.owner !== owner) {
    return { ok: false, reason: "attestation owner does not match resource owner" };
  }

  const matching = doc.resources.filter((r) => r.owner === owner);
  if (matching.length === 0) {
    return { ok: false, reason: "no resources in document belong to this owner" };
  }

  const expectedMessage = buildAttestationMessage({
    owner,
    origin: normalizeOrigin(doc.origin),
    signedAt: doc.attestation.signedAt,
    resources: matching.map((r) => ({ slug: r.slug, path: r.path })),
  });

  if (doc.attestation.message !== expectedMessage) {
    return {
      ok: false,
      reason: "attestation message does not match canonical rebuild from document",
    };
  }

  const valid = verifyAttestationSignature({
    message: doc.attestation.message,
    signatureBase58: doc.attestation.signature,
    ownerBase58: owner,
  });

  if (!valid) {
    return { ok: false, reason: "invalid attestation signature" };
  }

  return { ok: true };
}

/**
 * Convenience: document must list this slug for the owner and pass attestation.
 */
export function verifyResourceDiscovery(params: {
  doc: UnbundledDiscoveryDocument;
  owner: string;
  slug: string;
}): VerifyAttestationResult {
  const listed = params.doc.resources.some(
    (r) => r.slug === params.slug && r.owner === params.owner.trim(),
  );
  if (!listed) {
    return {
      ok: false,
      reason: `slug "${params.slug}" not listed for this owner in discovery document`,
    };
  }
  return verifyDiscoveryAttestation(params.doc, params.owner);
}
