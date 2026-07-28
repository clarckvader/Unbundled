use anchor_lang::prelude::*;

use crate::constants::MAX_ENDPOINT_URL_LEN;
use crate::error::ErrorCode;
use crate::state::{validate_recipients, RecipientInput, ResourcePDA};

#[derive(Accounts)]
pub struct UpdateResource<'info> {
    pub owner: Signer<'info>,

    #[account(mut, has_one = owner)]
    pub resource: Account<'info, ResourcePDA>,
}

pub(crate) fn handler(
    ctx: Context<UpdateResource>,
    new_price: Option<u64>,
    new_recipients: Option<Vec<RecipientInput>>,
    new_active: Option<bool>,
    new_endpoint_url: Option<String>,
) -> Result<()> {
    require!(
        new_price.is_some()
            || new_recipients.is_some()
            || new_active.is_some()
            || new_endpoint_url.is_some(),
        ErrorCode::NoUpdatesProvided
    );

    let resource = &mut ctx.accounts.resource;

    if let Some(price) = new_price {
        require!(price > 0, ErrorCode::InvalidPrice);
        resource.price = price;
    }

    if let Some(recipients) = new_recipients {
        let (fixed_recipients, recipient_count) = validate_recipients(&recipients)?;
        resource.recipients = fixed_recipients;
        resource.recipient_count = recipient_count;
    }

    if let Some(active) = new_active {
        resource.active = active;
    }

    if let Some(endpoint_url) = new_endpoint_url {
        require!(
            endpoint_url.len() <= MAX_ENDPOINT_URL_LEN,
            ErrorCode::EndpointUrlTooLong
        );
        resource.endpoint_url = endpoint_url;
    }

    resource.updated_at = Clock::get()?.unix_timestamp;

    Ok(())
}
