use anchor_lang::prelude::*;

pub const RESOURCE_SEED: &[u8] = b"resource";
pub const RECEIPT_SEED: &[u8] = b"receipt";

pub const MAX_SLUG_LEN: usize = 64;
pub const MAX_RECIPIENTS: usize = 5;
pub const MAX_BASIS_POINTS: u16 = 10_000;

/// URL autoreportada por el publisher (ej. "https://mi-api.com/weather") para
/// que el dashboard sepa dónde probar el recurso. No es criptográficamente
/// verificable — es metadata de conveniencia, no algo de lo que dependa la
/// lógica de pago/acceso.
pub const MAX_ENDPOINT_URL_LEN: usize = 200;

/// Treasury de Unbundled en Devnet. Wallet fija del programa (no configurable
/// on-chain) que recibe el fee protocolario en cada purchase_resource.
pub const TREASURY: Pubkey = pubkey!("FyUySeMqYMXLyJTKiaK1iVdM2d5qbPdafZ68AsRHRbrt");

/// Fee protocolario: 250 bps (2.5%) descontado antes de repartir entre recipients.
pub const PROTOCOL_FEE_BPS: u16 = 250;
