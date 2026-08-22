pub mod constants;
pub mod error;
pub mod instructions;
pub mod origin;
pub mod payment;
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
        access_duration: i64,
        recipients: Vec<RecipientInput>,
        endpoint_url: String,
    ) -> Result<()> {
        register_resource::handler(
            ctx,
            slug,
            mint,
            price,
            access_duration,
            recipients,
            endpoint_url,
        )
    }

    pub fn update_resource(
        ctx: Context<UpdateResource>,
        new_price: Option<u64>,
        new_recipients: Option<Vec<RecipientInput>>,
        new_active: Option<bool>,
        new_endpoint_url: Option<String>,
        new_access_duration: Option<i64>,
    ) -> Result<()> {
        update_resource::handler(
            ctx,
            new_price,
            new_recipients,
            new_active,
            new_endpoint_url,
            new_access_duration,
        )
    }

    pub fn purchase_resource<'info>(
        ctx: Context<'info, PurchaseResource<'info>>,
    ) -> Result<()> {
        purchase_resource::handler(ctx)
    }

    pub fn renew_access<'info>(ctx: Context<'info, RenewAccess<'info>>) -> Result<()> {
        renew_access::handler(ctx)
    }

    pub fn register_publisher_origin(
        ctx: Context<RegisterPublisherOrigin>,
        origin: String,
    ) -> Result<()> {
        register_publisher_origin::handler(ctx, origin)
    }

    pub fn update_publisher_origin(
        ctx: Context<UpdatePublisherOrigin>,
        origin: String,
    ) -> Result<()> {
        update_publisher_origin::handler(ctx, origin)
    }

    pub fn close_resource(ctx: Context<CloseResource>) -> Result<()> {
        close_resource::handler(ctx)
    }
}
