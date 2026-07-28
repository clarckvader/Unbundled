use anchor_lang::prelude::*;
use anchor_spl::token::{Token, TokenAccount};

use crate::constants::*;
use crate::error::ErrorCode;
use crate::payment::distribute_payment;
use crate::state::{ReceiptPDA, ResourcePDA};

#[derive(Accounts)]
pub struct PurchaseResource<'info> {
    #[account(mut)]
    pub buyer: Signer<'info>,

    #[account(mut)]
    pub resource: Account<'info, ResourcePDA>,

    #[account(
        init,
        payer = buyer,
        space = 8 + ReceiptPDA::INIT_SPACE,
        seeds = [RECEIPT_SEED, resource.key().as_ref(), buyer.key().as_ref()],
        bump,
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
    pub system_program: Program<'info, System>,
    // remaining_accounts: token account de cada recipient de `resource.recipients`,
    // en el mismo orden, uno por cada slot de `resource.recipient_count`. Deben
    // existir de antemano (esta instrucción no crea ATAs).
}

pub(crate) fn handler<'info>(ctx: Context<'info, PurchaseResource<'info>>) -> Result<()> {
    require!(ctx.accounts.resource.active, ErrorCode::ResourceInactive);

    distribute_payment(
        &ctx.accounts.resource,
        &ctx.accounts.buyer.to_account_info(),
        &ctx.accounts.buyer_token_account.to_account_info(),
        &ctx.accounts.treasury_token_account.to_account_info(),
        ctx.remaining_accounts,
    )?;

    let clock = Clock::get()?;
    let now = clock.unix_timestamp;

    let resource = &mut ctx.accounts.resource;
    let price = resource.price;
    let access_duration = resource.access_duration;

    resource.total_revenue = resource
        .total_revenue
        .checked_add(price)
        .ok_or(ErrorCode::ArithmeticOverflow)?;
    resource.total_purchases = resource
        .total_purchases
        .checked_add(1)
        .ok_or(ErrorCode::ArithmeticOverflow)?;
    resource.updated_at = now;

    // `access_duration == 0` deja `expires_at` en 0: acceso perpetuo, el
    // comportamiento original del programa antes de que existiera la expiración.
    let expires_at = if access_duration == PERPETUAL_ACCESS {
        PERPETUAL_ACCESS
    } else {
        now.checked_add(access_duration)
            .ok_or(ErrorCode::ArithmeticOverflow)?
    };

    let receipt = &mut ctx.accounts.receipt;
    receipt.resource = resource.key();
    receipt.buyer = ctx.accounts.buyer.key();
    receipt.amount_paid = price;
    receipt.paid_at = now;
    receipt.bump = ctx.bumps.receipt;
    receipt.expires_at = expires_at;
    receipt.last_paid_at = now;
    receipt.renewals = 0;
    receipt.version = ACCOUNT_VERSION;
    receipt.reserved = [0u8; RECEIPT_RESERVED_BYTES];

    Ok(())
}
