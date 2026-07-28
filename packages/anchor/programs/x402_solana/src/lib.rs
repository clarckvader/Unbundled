pub mod constants;
pub mod error;
pub mod instructions;
pub mod state;

use anchor_lang::prelude::*;

pub use constants::*;
pub use instructions::*;
pub use state::*;

declare_id!("3AxNSzRxMNrdWARCFyCm5Tq2jzYV5KJdMuFSBGVyQACY");

#[program]
pub mod x402_solana {
    use super::*;

    pub fn register_resource(
        ctx: Context<RegisterResource>,
        slug: String,
        mint: Pubkey,
        price: u64,
        recipients: Vec<RecipientInput>,
        endpoint_url: String,
    ) -> Result<()> {
        register_resource::handler(ctx, slug, mint, price, recipients, endpoint_url)
    }

    pub fn update_resource(
        ctx: Context<UpdateResource>,
        new_price: Option<u64>,
        new_recipients: Option<Vec<RecipientInput>>,
        new_active: Option<bool>,
        new_endpoint_url: Option<String>,
    ) -> Result<()> {
        update_resource::handler(ctx, new_price, new_recipients, new_active, new_endpoint_url)
    }

    pub fn purchase_resource<'info>(
        ctx: Context<'info, PurchaseResource<'info>>,
    ) -> Result<()> {
        purchase_resource::handler(ctx)
    }
}
