use anchor_lang::prelude::*;

use crate::constants::{
    MAX_BASIS_POINTS, MAX_RECIPIENTS, RECEIPT_RESERVED_BYTES, RESOURCE_RESERVED_BYTES,
};
use crate::error::ErrorCode;

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Default, InitSpace)]
pub struct Recipient {
    pub wallet: Pubkey,
    pub basis_points: u16,
}

/// PDA por publisher: origin canonical de su API (sin path). El owner firma la tx
/// de register/update — eso es la attestation on-chain (no hace falta ed25519 extra).
///
/// IMPORTANTE: `owner` en offset 8 por si en el futuro se descubre vía memcmp.
#[account]
#[derive(InitSpace)]
pub struct PublisherOriginPDA {
    pub owner: Pubkey,
    #[max_len(crate::constants::MAX_ORIGIN_LEN)]
    pub origin: String,
    pub updated_at: i64,
    pub bump: u8,
    pub version: u8,
    pub reserved: [u8; crate::constants::PUBLISHER_ORIGIN_RESERVED_BYTES],
}

/// IMPORTANTE: `owner` tiene que seguir siendo el primer campo (offset 8, justo
/// después del discriminador). El dashboard descubre los recursos de un publisher
/// con `getProgramAccounts` + `memcmp` en offset 8; meter cualquier campo antes
/// rompe ese filtro en silencio. Campos nuevos van siempre al final.
///
/// `slug` es un `String` de longitud variable, así que todos los offsets
/// posteriores ya son variables — offset 8 es el único filtro `memcmp` confiable.
#[account]
#[derive(InitSpace)]
pub struct ResourcePDA {
    pub owner: Pubkey,
    #[max_len(crate::constants::MAX_SLUG_LEN)]
    pub slug: String,
    pub mint: Pubkey,
    pub price: u64,
    pub recipients: [Recipient; MAX_RECIPIENTS],
    pub recipient_count: u8,
    pub active: bool,
    pub total_revenue: u64,
    pub total_purchases: u64,
    pub created_at: i64,
    pub updated_at: i64,
    pub bump: u8,
    #[max_len(crate::constants::MAX_ENDPOINT_URL_LEN)]
    pub endpoint_url: String,
    /// Duración del acceso en segundos. `0` = perpetuo (el acceso no vence
    /// nunca, comportamiento original del programa). Cambiarlo no afecta a los
    /// `ReceiptPDA` ya emitidos: cada recibo conserva su propio `expires_at`.
    pub access_duration: i64,
    /// Renovaciones cobradas. Separado de `total_purchases`, que cuenta
    /// compradores únicos (un buyer solo puede tener un recibo por recurso).
    pub total_renewals: u64,
    pub version: u8,
    /// Espacio reservado para no romper la compatibilidad binaria en el próximo
    /// cambio de campos (Anchor no hace `realloc` fuera de `init`). Barato acá:
    /// se paga una vez por recurso.
    pub reserved: [u8; RESOURCE_RESERVED_BYTES],
}

#[account]
#[derive(InitSpace)]
pub struct ReceiptPDA {
    pub resource: Pubkey,
    pub buyer: Pubkey,
    /// Acumulado de todo lo pagado por este recibo (compra inicial + renovaciones).
    pub amount_paid: u64,
    /// Primer pago. No se toca en las renovaciones.
    pub paid_at: i64,
    pub bump: u8,
    /// Timestamp unix en el que vence el acceso. `0` = perpetuo.
    pub expires_at: i64,
    pub last_paid_at: i64,
    pub renewals: u32,
    pub version: u8,
    /// Reservado, deliberadamente chico: el rent del recibo se paga en cada
    /// compra de cada comprador, así que cada byte acá se multiplica por todas
    /// las compras que ocurran en la vida del protocolo.
    pub reserved: [u8; RECEIPT_RESERVED_BYTES],
}

/// Args planos de instruction para un recipient. Separado de `Recipient` porque
/// vienen de un `Vec` sin acotar hasta validarlo (el on-chain es un array fijo).
#[derive(AnchorSerialize, AnchorDeserialize, Clone)]
pub struct RecipientInput {
    pub wallet: Pubkey,
    pub basis_points: u16,
}

/// Valida una lista de recipients (no vacía, <= MAX_RECIPIENTS, cada bps > 0,
/// suma == MAX_BASIS_POINTS) y la convierte al array fijo + count que vive en
/// `ResourcePDA`. Compartido entre `register_resource` y `update_resource` para
/// no duplicar la regla de negocio del split.
pub fn validate_recipients(recipients: &[RecipientInput]) -> Result<([Recipient; MAX_RECIPIENTS], u8)> {
    require!(!recipients.is_empty(), ErrorCode::NoRecipients);
    require!(
        recipients.len() <= MAX_RECIPIENTS,
        ErrorCode::TooManyRecipients
    );

    let mut sum: u64 = 0;
    for r in recipients.iter() {
        require!(r.basis_points > 0, ErrorCode::ZeroBasisPoints);
        sum += r.basis_points as u64;
    }
    require!(
        sum == MAX_BASIS_POINTS as u64,
        ErrorCode::InvalidBasisPointsSum
    );

    let mut fixed_recipients = [Recipient::default(); MAX_RECIPIENTS];
    for (i, r) in recipients.iter().enumerate() {
        fixed_recipients[i] = Recipient {
            wallet: r.wallet,
            basis_points: r.basis_points,
        };
    }

    Ok((fixed_recipients, recipients.len() as u8))
}
