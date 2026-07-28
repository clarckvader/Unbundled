mod common;

use anchor_lang::{
    prelude::Pubkey, solana_program::instruction::Instruction, AccountDeserialize,
    InstructionData, ToAccountMetas,
};
use solana_keypair::Keypair;
use solana_signer::Signer;
use x402_solana::{RecipientInput, ResourcePDA, MAX_ACCESS_DURATION};

use common::{register_resource, send_ix, setup};

const SEVEN_DAYS: i64 = 7 * 24 * 60 * 60;

fn update_ix(
    resource_pda: Pubkey,
    owner: Pubkey,
    new_price: Option<u64>,
    new_recipients: Option<Vec<RecipientInput>>,
    new_active: Option<bool>,
    new_endpoint_url: Option<String>,
    new_access_duration: Option<i64>,
) -> Instruction {
    Instruction::new_with_bytes(
        x402_solana::id(),
        &x402_solana::instruction::UpdateResource {
            new_price,
            new_recipients,
            new_active,
            new_endpoint_url,
            new_access_duration,
        }
        .data(),
        x402_solana::accounts::UpdateResource {
            owner,
            resource: resource_pda,
        }
        .to_account_metas(None),
    )
}

#[test]
fn test_update_resource_happy_path() {
    let (mut svm, _payer) = setup();
    let owner = Keypair::new();
    svm.airdrop(&owner.pubkey(), 10_000_000_000).unwrap();

    let mint = Pubkey::new_unique();
    let recipient = Pubkey::new_unique();
    let registered = register_resource(
        &mut svm,
        &owner,
        "editable-api",
        mint,
        1_000_000,
        vec![RecipientInput { wallet: recipient, basis_points: 10_000 }],
    );

    let new_recipient_a = Pubkey::new_unique();
    let new_recipient_b = Pubkey::new_unique();
    let ix = update_ix(
        registered,
        owner.pubkey(),
        Some(2_000_000),
        Some(vec![
            RecipientInput { wallet: new_recipient_a, basis_points: 6_000 },
            RecipientInput { wallet: new_recipient_b, basis_points: 4_000 },
        ]),
        Some(false),
        Some("https://updated.example.com/weather".to_string()),
        Some(SEVEN_DAYS),
    );
    let res = send_ix(&mut svm, ix, &owner, &[]);
    assert!(res.is_ok(), "update_resource failed: {:?}", res);

    let account = svm.get_account(&registered).unwrap();
    let resource = ResourcePDA::try_deserialize(&mut account.data.as_slice()).unwrap();
    assert_eq!(resource.price, 2_000_000);
    assert_eq!(resource.recipient_count, 2);
    assert_eq!(resource.recipients[0].wallet, new_recipient_a);
    assert_eq!(resource.recipients[0].basis_points, 6_000);
    assert_eq!(resource.recipients[1].wallet, new_recipient_b);
    assert_eq!(resource.recipients[1].basis_points, 4_000);
    assert!(!resource.active);
    assert_eq!(resource.endpoint_url, "https://updated.example.com/weather");
    assert_eq!(resource.access_duration, SEVEN_DAYS);
}

#[test]
fn test_update_resource_rejects_invalid_access_duration() {
    let (mut svm, _payer) = setup();
    let owner = Keypair::new();
    svm.airdrop(&owner.pubkey(), 10_000_000_000).unwrap();

    let registered = register_resource(
        &mut svm,
        &owner,
        "duration-api",
        Pubkey::new_unique(),
        1_000_000,
        vec![RecipientInput { wallet: Pubkey::new_unique(), basis_points: 10_000 }],
    );

    let ix = update_ix(
        registered,
        owner.pubkey(),
        None,
        None,
        None,
        None,
        Some(MAX_ACCESS_DURATION + 1),
    );
    let res = send_ix(&mut svm, ix, &owner, &[]);
    let err = res.expect_err("update_resource should reject an out-of-range access_duration");
    let logs = err.meta.logs.join("\n");
    assert!(
        logs.contains("InvalidAccessDuration"),
        "expected InvalidAccessDuration, got logs: {logs}"
    );
}

#[test]
fn test_update_resource_fails_for_non_owner() {
    let (mut svm, _payer) = setup();
    let owner = Keypair::new();
    svm.airdrop(&owner.pubkey(), 10_000_000_000).unwrap();

    let attacker = Keypair::new();
    svm.airdrop(&attacker.pubkey(), 10_000_000_000).unwrap();

    let mint = Pubkey::new_unique();
    let recipient = Pubkey::new_unique();
    let registered = register_resource(
        &mut svm,
        &owner,
        "protected-api",
        mint,
        1_000_000,
        vec![RecipientInput { wallet: recipient, basis_points: 10_000 }],
    );

    let ix = update_ix(registered, attacker.pubkey(), Some(1), None, None, None, None);
    let res = send_ix(&mut svm, ix, &attacker, &[]);
    assert!(res.is_err(), "update_resource should reject a non-owner signer");
}

#[test]
fn test_update_resource_fails_with_no_fields() {
    let (mut svm, _payer) = setup();
    let owner = Keypair::new();
    svm.airdrop(&owner.pubkey(), 10_000_000_000).unwrap();

    let mint = Pubkey::new_unique();
    let recipient = Pubkey::new_unique();
    let registered = register_resource(
        &mut svm,
        &owner,
        "no-op-api",
        mint,
        1_000_000,
        vec![RecipientInput { wallet: recipient, basis_points: 10_000 }],
    );

    let ix = update_ix(registered, owner.pubkey(), None, None, None, None, None);
    let res = send_ix(&mut svm, ix, &owner, &[]);
    assert!(res.is_err(), "update_resource should reject an all-None call");
}
