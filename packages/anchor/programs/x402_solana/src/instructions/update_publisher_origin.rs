use anchor_lang::prelude::*;

use crate::origin::validate_origin;
use crate::state::PublisherOriginPDA;

#[derive(Accounts)]
pub struct UpdatePublisherOrigin<'info> {
    pub owner: Signer<'info>,

    #[account(mut, has_one = owner)]
    pub publisher_origin: Account<'info, PublisherOriginPDA>,
}

pub(crate) fn handler(ctx: Context<UpdatePublisherOrigin>, origin: String) -> Result<()> {
    let origin = validate_origin(&origin)?;
    let account = &mut ctx.accounts.publisher_origin;
    account.origin = origin;
    account.updated_at = Clock::get()?.unix_timestamp;
    Ok(())
}
