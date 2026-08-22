use {
    anchor_lang::{
        solana_program::{instruction::Instruction, system_program},
        AccountDeserialize, InstructionData, ToAccountMetas,
    },
    litesvm::LiteSVM,
    solana_keypair::Keypair,
    solana_signer::Signer,
    x402_solana::{PublisherOriginPDA, ACCOUNT_VERSION, PUBLISHER_ORIGIN_SEED},
};

mod common;

use common::{publisher_origin_pda, register_publisher_origin, send_ix, setup, update_publisher_origin};

#[test]
fn test_register_publisher_origin_happy_path() {
    let (mut svm, owner) = setup();
    let origin = "https://api.example.com".to_string();
    let pda = register_publisher_origin(&mut svm, &owner, origin.clone());

    let account = svm.get_account(&pda).unwrap();
    let parsed = PublisherOriginPDA::try_deserialize(&mut account.data.as_slice()).unwrap();

    assert_eq!(parsed.owner, owner.pubkey());
    assert_eq!(parsed.origin, origin);
    assert_eq!(parsed.version, ACCOUNT_VERSION);
    assert!(parsed.updated_at >= 0);
}

#[test]
fn test_update_publisher_origin_happy_path() {
    let (mut svm, owner) = setup();
    let pda = register_publisher_origin(&mut svm, &owner, "https://old.example.com".to_string());

    update_publisher_origin(&mut svm, &owner, pda, "https://new.example.com".to_string())
        .expect("update should succeed");

    let account = svm.get_account(&pda).unwrap();
    let parsed = PublisherOriginPDA::try_deserialize(&mut account.data.as_slice()).unwrap();
    assert_eq!(parsed.origin, "https://new.example.com");
}

#[test]
fn test_register_publisher_origin_rejects_path() {
    let (mut svm, owner) = setup();
    let program_id = x402_solana::id();
    let pda = publisher_origin_pda(&owner.pubkey());

    let ix = Instruction::new_with_bytes(
        program_id,
        &x402_solana::instruction::RegisterPublisherOrigin {
            origin: "https://api.example.com/weather".to_string(),
        }
        .data(),
        x402_solana::accounts::RegisterPublisherOrigin {
            owner: owner.pubkey(),
            publisher_origin: pda,
            system_program: system_program::ID,
        }
        .to_account_metas(None),
    );

    let res = send_ix(&mut svm, ix, &owner, &[]);
    assert!(res.is_err());
}

#[test]
fn test_update_publisher_origin_wrong_owner() {
    let (mut svm, owner) = setup();
    let pda = register_publisher_origin(&mut svm, &owner, "https://api.example.com".to_string());
    let impostor = Keypair::new();
    svm.airdrop(&impostor.pubkey(), 1_000_000_000).unwrap();

    let res = update_publisher_origin(
        &mut svm,
        &impostor,
        pda,
        "https://evil.example.com".to_string(),
    );
    assert!(res.is_err());
}

#[test]
fn test_register_publisher_origin_twice_fails() {
    let (mut svm, owner) = setup();
    register_publisher_origin(&mut svm, &owner, "https://api.example.com".to_string());

    let program_id = x402_solana::id();
    let pda = publisher_origin_pda(&owner.pubkey());
    let ix = Instruction::new_with_bytes(
        program_id,
        &x402_solana::instruction::RegisterPublisherOrigin {
            origin: "https://other.example.com".to_string(),
        }
        .data(),
        x402_solana::accounts::RegisterPublisherOrigin {
            owner: owner.pubkey(),
            publisher_origin: pda,
            system_program: system_program::ID,
        }
        .to_account_metas(None),
    );

    let res = send_ix(&mut svm, ix, &owner, &[]);
    assert!(res.is_err());
}
