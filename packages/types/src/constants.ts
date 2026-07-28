import type { Address } from "@solana/kit";

/**
 * Treasury de Unbundled en Devnet. Constante hardcodeada en el programa
 * (ver packages/anchor/programs/x402_solana/src/constants.rs) — no forma
 * parte del IDL, por eso Codama no la genera y se declara acá a mano.
 */
export const TREASURY_ADDRESS: Address = "FyUySeMqYMXLyJTKiaK1iVdM2d5qbPdafZ68AsRHRbrt" as Address;

/** Fee protocolario: 250 bps (2.5%), descontado antes de repartir entre recipients. */
export const PROTOCOL_FEE_BPS = 250;

export const MAX_BASIS_POINTS = 10_000;
