import {
  UNBUNDLED_DISCOVERY_PATH,
  buildDiscoveryDocument,
  type DiscoveryAttestation,
} from "@20thcenturyboys/unbundled-x402-types";
import type { Express, Request, Response } from "express";
import { listDiscoveryResources } from "./discoveryRegistry.js";

export type MountUnbundledDiscoveryOptions = {
  /** Public origin of this API, e.g. https://api.example.com or http://localhost:3000 */
  origin: string;
  programId?: string;
  /**
   * @deprecated Legacy off-chain attestation (ed25519 in discovery JSON).
   * Prefer on-chain `PublisherOriginPDA` — register origin once from the dashboard.
   * Still accepted when no PDA exists (transition period).
   */
  attestation?: {
    owner: string;
    signature: string;
    signedAt: number;
    message?: string;
  };
};

function setDiscoveryCors(res: Response): void {
  // Dashboard (and agents) fetch this cross-origin; free ngrok also needs a
  // custom skip-interstitial header which triggers an OPTIONS preflight.
  res.setHeader("access-control-allow-origin", "*");
  res.setHeader("access-control-allow-methods", "GET, OPTIONS");
  res.setHeader(
    "access-control-allow-headers",
    "accept, content-type, ngrok-skip-browser-warning",
  );
}

/**
 * Serves `GET /.well-known/unbundled.json` listing resources registered via
 * `withX402(..., { path })` or `registerResourceForDiscovery`.
 */
export function mountUnbundledDiscovery(
  app: Express,
  options: MountUnbundledDiscoveryOptions,
): void {
  app.options(UNBUNDLED_DISCOVERY_PATH, (_req: Request, res: Response) => {
    setDiscoveryCors(res);
    res.status(204).end();
  });

  app.get(UNBUNDLED_DISCOVERY_PATH, (_req: Request, res: Response) => {
    const resources = listDiscoveryResources();
    let attestation: Omit<DiscoveryAttestation, "message"> & { message?: string } | undefined;
    if (options.attestation) {
      attestation = {
        owner: options.attestation.owner,
        signature: options.attestation.signature,
        signedAt: options.attestation.signedAt,
        message: options.attestation.message,
      };
    }

    const doc = buildDiscoveryDocument({
      origin: options.origin,
      resources,
      programId: options.programId,
      attestation,
    });

    setDiscoveryCors(res);
    res.setHeader("cache-control", "no-store");
    res.json(doc);
  });
}
