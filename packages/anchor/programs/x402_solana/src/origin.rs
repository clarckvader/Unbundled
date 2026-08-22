use anchor_lang::prelude::*;

use crate::constants::MAX_ORIGIN_LEN;
use crate::error::ErrorCode;

/// Minimal on-chain validation. Clients should normalize with `normalizeOrigin`
/// before sending; we reject obvious path/query mistakes here.
pub fn validate_origin(origin: &str) -> Result<String> {
    let trimmed = origin.trim();
    require!(!trimmed.is_empty(), ErrorCode::InvalidOrigin);
    require!(trimmed.len() <= MAX_ORIGIN_LEN, ErrorCode::OriginTooLong);
    require!(
        !trimmed.contains('?') && !trimmed.contains('#'),
        ErrorCode::InvalidOrigin
    );

    let host_part = if let Some(rest) = trimmed.strip_prefix("https://") {
        rest
    } else if let Some(rest) = trimmed.strip_prefix("http://") {
        rest
    } else {
        return err!(ErrorCode::InvalidOrigin);
    };

    require!(!host_part.is_empty(), ErrorCode::InvalidOrigin);
    require!(!host_part.contains('/'), ErrorCode::InvalidOrigin);

    Ok(trimmed.to_string())
}
