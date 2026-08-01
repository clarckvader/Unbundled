import { z } from "zod";

/**
 * Default program id (Devnet deploy). Kept as a plain string here so discovery
 * does not import the Codama-generated barrel (extensionless ESM paths).
 * Callers can override via `programId`.
 */
const DEFAULT_PROGRAM_ID = "3AxNSzRxMNrdWARCFyCm5Tq2jzYV5KJdMuFSBGVyQACY";

/** HTTP path served by adapters for agent/publisher discovery. */
export const UNBUNDLED_DISCOVERY_PATH = "/.well-known/unbundled.json";

/** Domain string prefixed on every attestation message (versioned). */
export const UNBUNDLED_ATTESTATION_DOMAIN = "unbundled.endpoint.attest.v1";

export const DiscoveryResourceSchema = z.object({
  slug: z.string().min(1),
  path: z.string().min(1).regex(/^\//, "path must start with /"),
  owner: z.string().min(32).max(44),
  network: z.enum(["devnet", "mainnet-beta"]).optional(),
});

export type DiscoveryResource = z.infer<typeof DiscoveryResourceSchema>;

export const DiscoveryAttestationSchema = z.object({
  owner: z.string().min(32).max(44),
  message: z.string().min(1),
  signature: z.string().min(1),
  signedAt: z.number().int().positive(),
});

export type DiscoveryAttestation = z.infer<typeof DiscoveryAttestationSchema>;

export const UnbundledDiscoveryDocumentSchema = z.object({
  version: z.literal(1),
  programId: z.string().min(1),
  origin: z.string().url(),
  resources: z.array(DiscoveryResourceSchema),
  attestation: DiscoveryAttestationSchema.optional(),
});

export type UnbundledDiscoveryDocument = z.infer<typeof UnbundledDiscoveryDocumentSchema>;

export type AttestationMessageInput = {
  owner: string;
  origin: string;
  signedAt: number;
  resources: Array<{ slug: string; path: string }>;
};

/**
 * Canonical message the publisher wallet signs. Must be rebuilt bit-for-bit
 * when verifying — sort resources by slug so order does not matter.
 */
export function buildAttestationMessage(input: AttestationMessageInput): string {
  const origin = normalizeOrigin(input.origin);
  const lines = input.resources
    .map((r) => ({ slug: r.slug.trim(), path: normalizePath(r.path) }))
    .sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .map((r) => `${r.slug} ${r.path}`);

  return [
    UNBUNDLED_ATTESTATION_DOMAIN,
    `owner:${input.owner.trim()}`,
    `origin:${origin}`,
    `signedAt:${input.signedAt}`,
    "resources:",
    ...lines,
  ].join("\n");
}

export function normalizeOrigin(origin: string): string {
  const url = new URL(origin);
  // Drop default ports and trailing slash for stable attestation.
  const port =
    (url.protocol === "https:" && url.port === "443") ||
    (url.protocol === "http:" && url.port === "80")
      ? ""
      : url.port
        ? `:${url.port}`
        : "";
  return `${url.protocol}//${url.hostname}${port}`;
}

export function normalizePath(path: string): string {
  if (!path.startsWith("/")) return `/${path}`;
  if (path.length > 1 && path.endsWith("/")) return path.slice(0, -1);
  return path;
}

export function discoveryUrl(origin: string): string {
  return `${normalizeOrigin(origin)}${UNBUNDLED_DISCOVERY_PATH}`;
}

export type BuildDiscoveryDocumentInput = {
  origin: string;
  resources: DiscoveryResource[];
  programId?: string;
  attestation?: Omit<DiscoveryAttestation, "message"> & { message?: string };
};

export function buildDiscoveryDocument(
  input: BuildDiscoveryDocumentInput,
): UnbundledDiscoveryDocument {
  const origin = normalizeOrigin(input.origin);
  const resources = input.resources.map((r) => ({
    ...r,
    path: normalizePath(r.path),
    owner: r.owner.trim(),
  }));

  let attestation: DiscoveryAttestation | undefined;
  if (input.attestation) {
    const owner = input.attestation.owner.trim();
    const ownedResources = resources.filter((r) => r.owner === owner);
    const message =
      input.attestation.message ??
      buildAttestationMessage({
        owner,
        origin,
        signedAt: input.attestation.signedAt,
        resources: ownedResources,
      });
    attestation = {
      owner,
      message,
      signature: input.attestation.signature,
      signedAt: input.attestation.signedAt,
    };
  }

  return UnbundledDiscoveryDocumentSchema.parse({
    version: 1,
    programId: input.programId ?? DEFAULT_PROGRAM_ID,
    origin,
    resources,
    attestation,
  });
}

export function parseDiscoveryDocument(input: unknown): UnbundledDiscoveryDocument {
  return UnbundledDiscoveryDocumentSchema.parse(input);
}
