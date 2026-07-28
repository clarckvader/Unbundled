use anchor_lang::prelude::*;
use anchor_spl::token::{Token, TokenAccount};

use crate::constants::*;
use crate::error::ErrorCode;
use crate::payment::distribute_payment;
use crate::state::{ReceiptPDA, ResourcePDA};

/// Extiende un acceso ya comprado cobrando `resource.price` de nuevo.
///
/// Es una instrucción aparte en vez de convertir el `init` del recibo en
/// `init_if_needed`: ese flag es un footgun de reinicialización (en el camino
/// "la cuenta ya existía" el bloque de init no corre, así que es fácil dejar
/// campos con valores viejos), y de todos modos los dos caminos difieren —
/// la primera compra paga el rent del recibo y setea `paid_at`, la renovación
/// no toca ninguno de los dos.
#[derive(Accounts)]
pub struct RenewAccess<'info> {
    #[account(mut)]
    pub buyer: Signer<'info>,

    #[account(mut)]
    pub resource: Account<'info, ResourcePDA>,

    /// Los seeds garantizan que este recibo pertenece a este `resource` y a este
    /// `buyer`: nadie puede renovar el acceso de otro ni apuntar a otro recurso.
    #[account(
        mut,
        seeds = [RECEIPT_SEED, resource.key().as_ref(), buyer.key().as_ref()],
        bump = receipt.bump,
    )]
    pub receipt: Account<'info, ReceiptPDA>,

    #[account(
        mut,
        constraint = buyer_token_account.owner == buyer.key() @ ErrorCode::InvalidTokenAccountOwner,
        constraint = buyer_token_account.mint == resource.mint @ ErrorCode::MintMismatch,
    )]
    pub buyer_token_account: Account<'info, TokenAccount>,

    #[account(
        mut,
        constraint = treasury_token_account.owner == TREASURY @ ErrorCode::InvalidTokenAccountOwner,
        constraint = treasury_token_account.mint == resource.mint @ ErrorCode::MintMismatch,
    )]
    pub treasury_token_account: Account<'info, TokenAccount>,

    pub token_program: Program<'info, Token>,
    // remaining_accounts: igual que en `purchase_resource`, la token account de
    // cada recipient en el orden de `resource.recipients`.
}

pub(crate) fn handler<'info>(ctx: Context<'info, RenewAccess<'info>>) -> Result<()> {
    require!(ctx.accounts.resource.active, ErrorCode::ResourceInactive);
    // Un recurso perpetuo no tiene nada que extender: cobrar sin extender nada
    // sería quedarse con el pago a cambio de nada.
    require!(
        ctx.accounts.resource.access_duration != PERPETUAL_ACCESS,
        ErrorCode::AccessNotRenewable
    );
    require!(
        ctx.accounts.receipt.expires_at != PERPETUAL_ACCESS,
        ErrorCode::AccessNotRenewable
    );

    distribute_payment(
        &ctx.accounts.resource,
        &ctx.accounts.buyer.to_account_info(),
        &ctx.accounts.buyer_token_account.to_account_info(),
        &ctx.accounts.treasury_token_account.to_account_info(),
        ctx.remaining_accounts,
    )?;

    let now = Clock::get()?.unix_timestamp;

    let resource = &mut ctx.accounts.resource;
    let price = resource.price;
    let access_duration = resource.access_duration;

    resource.total_revenue = resource
        .total_revenue
        .checked_add(price)
        .ok_or(ErrorCode::ArithmeticOverflow)?;
    resource.total_renewals = resource
        .total_renewals
        .checked_add(1)
        .ok_or(ErrorCode::ArithmeticOverflow)?;
    resource.updated_at = now;

    let receipt = &mut ctx.accounts.receipt;

    // `max(now, expires_at)` es lo que hace que renovar temprano sume tiempo en
    // vez de quemar los días que quedaban. Si ya venció, arranca desde ahora.
    let base = receipt.expires_at.max(now);
    receipt.expires_at = base
        .checked_add(access_duration)
        .ok_or(ErrorCode::ArithmeticOverflow)?;
    receipt.amount_paid = receipt
        .amount_paid
        .checked_add(price)
        .ok_or(ErrorCode::ArithmeticOverflow)?;
    receipt.last_paid_at = now;
    receipt.renewals = receipt
        .renewals
        .checked_add(1)
        .ok_or(ErrorCode::ArithmeticOverflow)?;

    Ok(())
}
