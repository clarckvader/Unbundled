import { protectResource } from "@20thcenturyboys/unbundled-x402-core";
import { parseX402Config } from "@20thcenturyboys/unbundled-x402-types";
import type { NextFunction, Request, Response } from "express";
import { registerResourceForDiscovery } from "./discoveryRegistry.js";

export type WithX402Options = {
  /**
   * HTTP path this middleware protects (e.g. `/weather`). When set, the route
   * is listed on `GET /.well-known/unbundled.json` after you call
   * `mountUnbundledDiscovery(app, { origin })`.
   */
  path?: string;
};

/**
 * Middleware Express para proteger una ruta con x402. Envoltorio delgado:
 * toda la lógica de negocio vive en @20thcenturyboys/unbundled-x402-core, este adapter solo
 * traduce req/res de Express al contrato agnóstico de protectResource().
 */
export function withX402(configInput: unknown, options?: WithX402Options) {
  const config = parseX402Config(configInput);

  if (options?.path) {
    registerResourceForDiscovery({
      slug: config.resource,
      owner: config.owner,
      path: options.path,
      network: config.network,
    });
  }

  return async function x402Middleware(req: Request, res: Response, next: NextFunction) {
    const result = await protectResource({
      method: req.method,
      headers: req.headers as Record<string, string | string[] | undefined>,
      config,
    });

    if (result.allow) {
      next();
      return;
    }

    res.status(result.status).set(result.headers).json(result.body);
  };
}

export {
  registerResourceForDiscovery,
  listDiscoveryResources,
  clearDiscoveryRegistry,
} from "./discoveryRegistry.js";
export { mountUnbundledDiscovery } from "./mountDiscovery.js";
export type { MountUnbundledDiscoveryOptions } from "./mountDiscovery.js";
