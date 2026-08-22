use anchor_lang::prelude::*;

pub const RESOURCE_SEED: &[u8] = b"resource";
pub const RECEIPT_SEED: &[u8] = b"receipt";
pub const PUBLISHER_ORIGIN_SEED: &[u8] = b"publisher_origin";

pub const MAX_SLUG_LEN: usize = 64;
pub const MAX_RECIPIENTS: usize = 5;
pub const MAX_BASIS_POINTS: u16 = 10_000;

/// URL autoreportada por el publisher (ej. "https://mi-api.com/weather") para
/// que el dashboard sepa dónde probar el recurso. No es criptográficamente
/// verificable — es metadata de conveniencia, no algo de lo que dependa la
/// lógica de pago/acceso.
pub const MAX_ENDPOINT_URL_LEN: usize = 200;

/// Canonical API origin (scheme + host + optional port). No path, query, or fragment.
pub const MAX_ORIGIN_LEN: usize = 128;

/// Treasury de Unbundled en Devnet. Wallet fija del programa (no configurable
/// on-chain) que recibe el fee protocolario en cada purchase_resource.
pub const TREASURY: Pubkey = pubkey!("FyUySeMqYMXLyJTKiaK1iVdM2d5qbPdafZ68AsRHRbrt");

/// Fee protocolario: 250 bps (2.5%) descontado antes de repartir entre recipients.
pub const PROTOCOL_FEE_BPS: u16 = 250;

/// Versión del layout de `ResourcePDA`/`ReceiptPDA`. Se escribe en cada cuenta
/// nueva para poder distinguir layouts si en el futuro hay migración.
pub const ACCOUNT_VERSION: u8 = 1;

/// Padding de `ResourcePDA`. Generoso: el rent se paga una sola vez por recurso.
pub const RESOURCE_RESERVED_BYTES: usize = 128;

pub const PUBLISHER_ORIGIN_RESERVED_BYTES: usize = 32;

/// Padding de `ReceiptPDA`. Deliberadamente chico: el rent del recibo lo paga
/// cada comprador en cada compra, así que cada byte se multiplica por todas las
/// compras del protocolo.
pub const RECEIPT_RESERVED_BYTES: usize = 24;

/// Tope de `access_duration` (100 años en segundos). Evita que un publisher
/// setee una duración tan grande que `expires_at` desborde `i64` al sumarla
/// repetidamente en las renovaciones.
pub const MAX_ACCESS_DURATION: i64 = 100 * 365 * 24 * 60 * 60;

/// `access_duration == 0` significa acceso perpetuo (el recibo no vence).
pub const PERPETUAL_ACCESS: i64 = 0;
