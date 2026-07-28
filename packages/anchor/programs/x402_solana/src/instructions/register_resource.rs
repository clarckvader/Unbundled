use anchor_lang::prelude::*;

use crate::constants::*;
use crate::error::ErrorCode;
use crate::state::{validate_recipients, RecipientInput, ResourcePDA};

#[derive(Accounts)]
#[instruction(slug: String)]
pub struct RegisterResource<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,

    #[account(
        init,
        payer = owner,
        space = 8 + ResourcePDA::INIT_SPACE,
        seeds = [RESOURCE_SEED, owner.key().as_ref(), slug.as_bytes()],
        bump,
    )]
    pub resource: Account<'info, ResourcePDA>,

    pub system_program: Program<'info, System>,
}

pub(crate) fn handler(
    ctx: Context<RegisterResource>,
    slug: String,
    mint: Pubkey,
    price: u64,
    access_duration: i64,
    recipients: Vec<RecipientInput>,
    endpoint_url: String,
) -> Result<()> {
    require!(
        !slug.is_empty() && slug.len() <= MAX_SLUG_LEN,
        ErrorCode::InvalidSlugLength
    );
    require!(price > 0, ErrorCode::InvalidPrice);
    require!(
        (PERPETUAL_ACCESS..=MAX_ACCESS_DURATION).contains(&access_duration),
        ErrorCode::InvalidAccessDuration
    );
    require!(
        endpoint_url.len() <= MAX_ENDPOINT_URL_LEN,
        ErrorCode::EndpointUrlTooLong
    );

    let (fixed_recipients, recipient_count) = validate_recipients(&recipients)?;

    let clock = Clock::get()?;
    let resource = &mut ctx.accounts.resource;
    resource.owner = ctx.accounts.owner.key();
    resource.slug = slug;
    resource.mint = mint;
    resource.price = price;
    resource.recipients = fixed_recipients;
    resource.recipient_count = recipient_count;
    resource.active = true;
    resource.total_revenue = 0;
    resource.total_purchases = 0;
    resource.created_at = clock.unix_timestamp;
    resource.updated_at = clock.unix_timestamp;
    resource.bump = ctx.bumps.resource;
    resource.endpoint_url = endpoint_url;
    resource.access_duration = access_duration;
    resource.total_renewals = 0;
    resource.version = ACCOUNT_VERSION;
    resource.reserved = [0u8; RESOURCE_RESERVED_BYTES];

    Ok(())
}
