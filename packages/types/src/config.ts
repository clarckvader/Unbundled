import { z } from "zod";

/**
 * Config mínima que necesita un adapter para proteger un recurso: slug +
 * owner. Todo lo demás (precio, split, activo) vive en el `ResourcePDA` y se
 * lee on-chain — nunca se duplica acá.
 */
export const X402ConfigSchema = z.object({
  resource: z.string().min(1, "resource (slug) is required"),
  owner: z
    .string()
    .min(32, "owner must be a base58-encoded Solana public key")
    .max(44, "owner must be a base58-encoded Solana public key"),
  network: z.enum(["devnet", "mainnet-beta"]).default("devnet"),
  rpcUrl: z.string().url("rpcUrl must be a valid URL").optional(),
  facilitatorUrl: z.string().url("facilitatorUrl must be a valid URL").optional(),
  persistReceipt: z.boolean().default(true),
});

export type X402Config = z.infer<typeof X402ConfigSchema>;

/**
 * Parsea y valida la config de un adapter. Tira un error con el mensaje
 * accionable de Zod en vez de un stack trace genérico (convención del repo).
 */
export function parseX402Config(input: unknown): X402Config {
  const result = X402ConfigSchema.safeParse(input);
  if (!result.success) {
    throw new Error(`Invalid x402 config: ${result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`);
  }
  return result.data;
}
