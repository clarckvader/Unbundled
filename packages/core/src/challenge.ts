import { X402_SOLANA_PROGRAM_ADDRESS, type ResourcePDA } from "@20thcenturyboys/unbundled-x402-types";
import type { Address } from "@solana/kit";

/**
 * Por qué se pide pago. `no_receipt` es un comprador que nunca pagó este
 * recurso; `access_expired` es uno que ya tiene `ReceiptPDA` pero se le venció.
 * La distinción importa porque cada caso se resuelve con una instrucción
 * distinta: `purchase_resource` falla sobre un recibo que ya existe, y
 * `renew_access` falla si no existe.
 */
export type ChallengeReason = "no_receipt" | "access_expired";

/**
 * Body del 402. Forma inspirada en el schema oficial de x402 (`accepts[]`
 * con scheme/network/asset/price), pero `scheme` es propio
 * ("unbundled-purchase-resource") porque la verificación NO pasa por un
 * facilitador estándar — el "pago" es una llamada directa a una instrucción
 * del programa, que hace el revenue split atómico.
 * Ver la nota de arquitectura en claude.md antes de asumir compatibilidad
 * con clientes x402 genéricos.
 */
export function buildChallenge(
  resourceAddress: Address,
  resource: ResourcePDA,
  reason: ChallengeReason,
) {
  const isRenewal = reason === "access_expired";
  const instruction = isRenewal ? "renew_access" : "purchase_resource";

  return {
    x402Version: 1,
    error: "payment_required",
    reason,
    resource: resourceAddress,
    accepts: [
      {
        scheme: isRenewal ? "unbundled-renew-access" : "unbundled-purchase-resource",
        network: "solana-devnet",
        program: X402_SOLANA_PROGRAM_ADDRESS,
        instruction,
        mint: resource.mint,
        price: resource.price.toString(),
        // 0 = acceso perpetuo: se paga una vez y no hay renovación posible.
        accessDuration: resource.accessDuration.toString(),
        description:
          `Call ${instruction} on the Unbundled program, then retry this request with header ` +
          "X-PAYMENT: base64(JSON.stringify({ payer: <your Solana pubkey> }))",
      },
    ],
  };
}
