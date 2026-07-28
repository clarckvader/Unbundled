import { protectResource } from "@unbundled/core";
import { parseX402Config } from "@unbundled/types";
import type { NextFunction, Request, Response } from "express";

/**
 * Middleware Express para proteger una ruta con x402. Envoltorio delgado:
 * toda la lógica de negocio vive en @unbundled/core, este adapter solo
 * traduce req/res de Express al contrato agnóstico de protectResource().
 */
export function withX402(configInput: unknown) {
  const config = parseX402Config(configInput);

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
