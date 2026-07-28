import { X402_SOLANA_PROGRAM_ADDRESS, type ResourcePDA } from "@unbundled/types";
import type { Address } from "@solana/kit";

/**
 * Body del 402. Forma inspirada en el schema oficial de x402 (`accepts[]`
 * con scheme/network/asset/price), pero `scheme` es propio
 * ("unbundled-purchase-resource") porque la verificación NO pasa por un
 * facilitador estándar — el "pago" es una llamada directa a la instrucción
 * `purchase_resource` del programa, que hace el revenue split atómico.
 * Ver la nota de arquitectura en claude.md antes de asumir compatibilidad
 * con clientes x402 genéricos.
 */
export function buildChallenge(resourceAddress: Address, resource: ResourcePDA) {
  return {
    x402Version: 1,
    error: "payment_required",
    resource: resourceAddress,
    accepts: [
      {
        scheme: "unbundled-purchase-resource",
        network: "solana-devnet",
        program: X402_SOLANA_PROGRAM_ADDRESS,
        instruction: "purchase_resource",
        mint: resource.mint,
        price: resource.price.toString(),
        description:
          "Call purchase_resource on the Unbundled program, then retry this request with header " +
          "X-PAYMENT: base64(JSON.stringify({ payer: <your Solana pubkey> }))",
      },
    ],
  };
}
