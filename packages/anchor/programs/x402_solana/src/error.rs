use anchor_lang::prelude::*;

#[error_code]
pub enum ErrorCode {
    #[msg("Slug must be between 1 and MAX_SLUG_LEN bytes")]
    InvalidSlugLength,
    #[msg("At least one recipient is required")]
    NoRecipients,
    #[msg("Too many recipients, maximum is MAX_RECIPIENTS")]
    TooManyRecipients,
    #[msg("Recipient basis points must sum to exactly 10,000")]
    InvalidBasisPointsSum,
    #[msg("Recipient basis points must be greater than zero")]
    ZeroBasisPoints,
    #[msg("Price must be greater than zero")]
    InvalidPrice,
    #[msg("Resource is not active")]
    ResourceInactive,
    #[msg("Number of remaining accounts does not match resource.recipient_count")]
    RecipientAccountsMismatch,
    #[msg("Token account owner does not match the expected wallet")]
    InvalidTokenAccountOwner,
    #[msg("Token account mint does not match the resource's mint")]
    MintMismatch,
    #[msg("At least one field must be provided to update_resource")]
    NoUpdatesProvided,
    #[msg("Arithmetic overflow while computing amounts")]
    ArithmeticOverflow,
    #[msg("endpoint_url must be at most MAX_ENDPOINT_URL_LEN bytes")]
    EndpointUrlTooLong,
    #[msg("access_duration must be between 0 (perpetual) and MAX_ACCESS_DURATION seconds")]
    InvalidAccessDuration,
    #[msg("Access cannot be renewed: the resource grants perpetual access")]
    AccessNotRenewable,
    #[msg("origin must be a non-empty http(s) URL without path, query, or fragment")]
    InvalidOrigin,
    #[msg("origin must be at most MAX_ORIGIN_LEN bytes")]
    OriginTooLong,
}
