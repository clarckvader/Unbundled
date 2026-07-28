use anchor_lang::prelude::*;

use crate::constants::{MAX_BASIS_POINTS, MAX_RECIPIENTS};
use crate::error::ErrorCode;

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Default, InitSpace)]
pub struct Recipient {
    pub wallet: Pubkey,
    pub basis_points: u16,
}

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
}

#[account]
#[derive(InitSpace)]
pub struct ReceiptPDA {
    pub resource: Pubkey,
    pub buyer: Pubkey,
    pub amount_paid: u64,
    pub paid_at: i64,
    pub bump: u8,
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
