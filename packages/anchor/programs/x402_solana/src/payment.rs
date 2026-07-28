use anchor_lang::prelude::*;
use anchor_spl::token::{self, Token, TokenAccount, Transfer};

use crate::constants::{MAX_BASIS_POINTS, PROTOCOL_FEE_BPS};
use crate::error::ErrorCode;
use crate::state::ResourcePDA;

/// Cobra `resource.price` desde la token account del comprador: primero el fee
/// protocolario hacia el treasury, después el resto entre los `recipients` del
/// recurso según sus basis points. El dust del redondeo va al último recipient
/// para que la suma dé exactamente `price`.
///
/// Compartido entre `purchase_resource` y `renew_access`: las dos cobran
/// idéntico, lo único que difiere es qué le hacen al `ReceiptPDA` después.
///
/// `recipient_token_accounts` son los `remaining_accounts` de la instrucción, en
/// el mismo orden que `resource.recipients` y uno por cada `recipient_count`.
/// Deben existir de antemano: esta función no crea ATAs.
pub fn distribute_payment<'info>(
    resource: &ResourcePDA,
    buyer: &AccountInfo<'info>,
    buyer_token_account: &AccountInfo<'info>,
    treasury_token_account: &AccountInfo<'info>,
    recipient_token_accounts: &'info [AccountInfo<'info>],
) -> Result<()> {
    let recipient_count = resource.recipient_count as usize;
    require!(
        recipient_token_accounts.len() == recipient_count,
        ErrorCode::RecipientAccountsMismatch
    );

    let price = resource.price;
    let mint = resource.mint;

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
                from: buyer_token_account.clone(),
                to: treasury_token_account.clone(),
                authority: buyer.clone(),
            },
        ),
        fee_amount,
    )?;

    let mut distributed: u64 = 0;
    for i in 0..recipient_count {
        let recipient = resource.recipients[i];
        let recipient_account_info = &recipient_token_accounts[i];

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
                    from: buyer_token_account.clone(),
                    to: recipient_account_info.clone(),
                    authority: buyer.clone(),
                },
            ),
            amount,
        )?;
    }

    Ok(())
}
