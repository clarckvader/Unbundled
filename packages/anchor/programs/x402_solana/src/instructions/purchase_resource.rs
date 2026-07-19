use anchor_lang::prelude::*;
use anchor_spl::token::{self, Token, TokenAccount, Transfer};

use crate::constants::*;
use crate::error::ErrorCode;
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

    let recipient_count = ctx.accounts.resource.recipient_count as usize;
    require!(
        ctx.remaining_accounts.len() == recipient_count,
        ErrorCode::RecipientAccountsMismatch
    );

    let price = ctx.accounts.resource.price;
    let mint = ctx.accounts.resource.mint;

    let fee_amount: u64 = (price as u128)
        .checked_mul(PROTOCOL_FEE_BPS as u128)
        .and_then(|v| v.checked_div(MAX_BASIS_POINTS as u128))
        .and_then(|v| u64::try_from(v).ok())
        .ok_or(ErrorCode::ArithmeticOverflow)?;
    let remainder = price
        .checked_sub(fee_amount)
        .ok_or(ErrorCode::ArithmeticOverflow)?;

    token::transfer(
        CpiContext::new(
            Token::id(),
            Transfer {
                from: ctx.accounts.buyer_token_account.to_account_info(),
                to: ctx.accounts.treasury_token_account.to_account_info(),
                authority: ctx.accounts.buyer.to_account_info(),
            },
        ),
        fee_amount,
    )?;

    let mut distributed: u64 = 0;
    for i in 0..recipient_count {
        let recipient = ctx.accounts.resource.recipients[i];
        let recipient_account_info = &ctx.remaining_accounts[i];

        let recipient_token_account = Account::<TokenAccount>::try_from(recipient_account_info)
            .map_err(|_| error!(ErrorCode::InvalidTokenAccountOwner))?;
        require!(
            recipient_token_account.owner == recipient.wallet,
            ErrorCode::InvalidTokenAccountOwner
        );
        require!(
            recipient_token_account.mint == mint,
            ErrorCode::MintMismatch
        );

        let amount = if i == recipient_count - 1 {
            remainder
                .checked_sub(distributed)
                .ok_or(ErrorCode::ArithmeticOverflow)?
        } else {
            let share: u64 = (remainder as u128)
                .checked_mul(recipient.basis_points as u128)
                .and_then(|v| v.checked_div(MAX_BASIS_POINTS as u128))
                .and_then(|v| u64::try_from(v).ok())
                .ok_or(ErrorCode::ArithmeticOverflow)?;
            distributed = distributed
                .checked_add(share)
                .ok_or(ErrorCode::ArithmeticOverflow)?;
            share
        };

        token::transfer(
            CpiContext::new(
                Token::id(),
                Transfer {
                    from: ctx.accounts.buyer_token_account.to_account_info(),
                    to: recipient_account_info.clone(),
                    authority: ctx.accounts.buyer.to_account_info(),
                },
            ),
            amount,
        )?;
    }

    let clock = Clock::get()?;
    let resource = &mut ctx.accounts.resource;
    resource.total_revenue = resource
        .total_revenue
        .checked_add(price)
        .ok_or(ErrorCode::ArithmeticOverflow)?;
    resource.total_purchases = resource
        .total_purchases
        .checked_add(1)
        .ok_or(ErrorCode::ArithmeticOverflow)?;
    resource.updated_at = clock.unix_timestamp;

    let receipt = &mut ctx.accounts.receipt;
    receipt.resource = resource.key();
    receipt.buyer = ctx.accounts.buyer.key();
    receipt.amount_paid = price;
    receipt.paid_at = clock.unix_timestamp;
    receipt.bump = ctx.bumps.receipt;

    Ok(())
}
