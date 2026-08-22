use anchor_lang::prelude::*;

use crate::constants::{ACCOUNT_VERSION, PUBLISHER_ORIGIN_SEED, PUBLISHER_ORIGIN_RESERVED_BYTES};
use crate::origin::validate_origin;
use crate::state::PublisherOriginPDA;

#[derive(Accounts)]
pub struct RegisterPublisherOrigin<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,

    #[account(
        init,
        payer = owner,
        space = 8 + PublisherOriginPDA::INIT_SPACE,
        seeds = [PUBLISHER_ORIGIN_SEED, owner.key().as_ref()],
        bump,
    )]
    pub publisher_origin: Account<'info, PublisherOriginPDA>,

    pub system_program: Program<'info, System>,
}

pub(crate) fn handler(ctx: Context<RegisterPublisherOrigin>, origin: String) -> Result<()> {
    let origin = validate_origin(&origin)?;
    let clock = Clock::get()?;
    let account = &mut ctx.accounts.publisher_origin;

    account.owner = ctx.accounts.owner.key();
    account.origin = origin;
    account.updated_at = clock.unix_timestamp;
    account.bump = ctx.bumps.publisher_origin;
    account.version = ACCOUNT_VERSION;
    account.reserved = [0u8; PUBLISHER_ORIGIN_RESERVED_BYTES];

    Ok(())
}
