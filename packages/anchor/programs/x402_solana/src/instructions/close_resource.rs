use anchor_lang::prelude::*;

use crate::constants::RESOURCE_SEED;
use crate::state::ResourcePDA;

#[derive(Accounts)]
pub struct CloseResource<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,

    #[account(
        mut,
        has_one = owner,
        close = owner,
        seeds = [RESOURCE_SEED, owner.key().as_ref(), resource.slug.as_bytes()],
        bump = resource.bump,
    )]
    pub resource: Account<'info, ResourcePDA>,
}

pub(crate) fn handler(_ctx: Context<CloseResource>) -> Result<()> {
    Ok(())
}
