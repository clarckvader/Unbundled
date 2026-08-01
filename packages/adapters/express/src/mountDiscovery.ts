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
   * Optional owner signature over the canonical attestation message.
   * Typically loaded from env after signing in the dashboard.
   */
  attestation?: {
    owner: string;
    signature: string;
    signedAt: number;
    message?: string;
  };
};

/**
 * Serves `GET /.well-known/unbundled.json` listing resources registered via
 * `withX402(..., { path })` or `registerResourceForDiscovery`.
 */
export function mountUnbundledDiscovery(
  app: Express,
  options: MountUnbundledDiscoveryOptions,
): void {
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

    // Dashboard (and agents) may fetch this cross-origin.
    res.setHeader("access-control-allow-origin", "*");
    res.setHeader("cache-control", "public, max-age=30");
    res.json(doc);
  });
}
