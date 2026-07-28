mod common;

use anchor_lang::{
    prelude::Pubkey, solana_program::instruction::Instruction, AccountDeserialize,
    InstructionData, ToAccountMetas,
};
use solana_keypair::Keypair;
use solana_signer::Signer;
use x402_solana::{RecipientInput, ResourcePDA};

use common::{register_resource, send_ix, setup};

fn update_ix(
    resource_pda: Pubkey,
    owner: Pubkey,
    new_price: Option<u64>,
    new_recipients: Option<Vec<RecipientInput>>,
    new_active: Option<bool>,
    new_endpoint_url: Option<String>,
) -> Instruction {
    Instruction::new_with_bytes(
        x402_solana::id(),
        &x402_solana::instruction::UpdateResource {
            new_price,
            new_recipients,
            new_active,
            new_endpoint_url,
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

    let ix = update_ix(registered, attacker.pubkey(), Some(1), None, None, None);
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

    let ix = update_ix(registered, owner.pubkey(), None, None, None, None);
    let res = send_ix(&mut svm, ix, &owner, &[]);
    assert!(res.is_err(), "update_resource should reject an all-None call");
}
