use {
    anchor_lang::{
        prelude::Pubkey,
        solana_program::{instruction::Instruction, system_program},
        AccountDeserialize, InstructionData, ToAccountMetas,
    },
    litesvm::LiteSVM,
    solana_keypair::Keypair,
    solana_message::{Message, VersionedMessage},
    solana_signer::Signer,
    solana_transaction::versioned::VersionedTransaction,
    x402_solana::{RecipientInput, ResourcePDA, ACCOUNT_VERSION, MAX_ACCESS_DURATION, RESOURCE_SEED},
};

const THIRTY_DAYS: i64 = 30 * 24 * 60 * 60;

#[test]
fn test_register_resource_happy_path() {
    let program_id = x402_solana::id();
    let owner = Keypair::new();
    let mut svm = LiteSVM::new();
    let bytes = include_bytes!("../../../target/deploy/x402_solana.so");
    svm.add_program(program_id, bytes).unwrap();
    svm.airdrop(&owner.pubkey(), 1_000_000_000).unwrap();

    let mint = Pubkey::new_unique();
    let slug = "weather-api".to_string();
    let (resource_pda, _bump) = Pubkey::find_program_address(
        &[RESOURCE_SEED, owner.pubkey().as_ref(), slug.as_bytes()],
        &program_id,
    );

    let recipients = vec![
        RecipientInput {
            wallet: Pubkey::new_unique(),
            basis_points: 8_000,
        },
        RecipientInput {
            wallet: Pubkey::new_unique(),
            basis_points: 2_000,
        },
    ];

    let instruction = Instruction::new_with_bytes(
        program_id,
        &x402_solana::instruction::RegisterResource {
            slug: slug.clone(),
            mint,
            price: 1_000_000,
            access_duration: THIRTY_DAYS,
            recipients: recipients.clone(),
            endpoint_url: "https://example.com/weather".to_string(),
        }
        .data(),
        x402_solana::accounts::RegisterResource {
            owner: owner.pubkey(),
            resource: resource_pda,
            system_program: system_program::ID,
        }
        .to_account_metas(None),
    );

    let blockhash = svm.latest_blockhash();
    let msg = Message::new_with_blockhash(&[instruction], Some(&owner.pubkey()), &blockhash);
    let tx = VersionedTransaction::try_new(VersionedMessage::Legacy(msg), &[&owner]).unwrap();

    let res = svm.send_transaction(tx);
    assert!(res.is_ok(), "tx failed: {:?}", res);

    let account = svm.get_account(&resource_pda).unwrap();
    let resource = ResourcePDA::try_deserialize(&mut account.data.as_slice()).unwrap();

    assert_eq!(resource.owner, owner.pubkey());
    assert_eq!(resource.slug, slug);
    assert_eq!(resource.mint, mint);
    assert_eq!(resource.price, 1_000_000);
    assert_eq!(resource.recipient_count, 2);
    assert_eq!(resource.recipients[0].basis_points, 8_000);
    assert_eq!(resource.recipients[1].basis_points, 2_000);
    assert!(resource.active);
    assert_eq!(resource.total_revenue, 0);
    assert_eq!(resource.total_purchases, 0);
    assert_eq!(resource.created_at, resource.updated_at);
    assert_eq!(resource.endpoint_url, "https://example.com/weather");
    assert_eq!(resource.access_duration, THIRTY_DAYS);
    assert_eq!(resource.total_renewals, 0);
    assert_eq!(resource.version, ACCOUNT_VERSION);
    assert_eq!(resource.reserved, [0u8; x402_solana::RESOURCE_RESERVED_BYTES]);
}

#[test]
fn test_register_resource_rejects_invalid_access_duration() {
    let program_id = x402_solana::id();
    let mut svm = LiteSVM::new();
    let bytes = include_bytes!("../../../target/deploy/x402_solana.so");
    svm.add_program(program_id, bytes).unwrap();

    for (label, access_duration) in [
        ("negative", -1_i64),
        ("above max", MAX_ACCESS_DURATION + 1),
    ] {
        let owner = Keypair::new();
        svm.airdrop(&owner.pubkey(), 1_000_000_000).unwrap();

        let slug = format!("bad-duration-{}", access_duration);
        let (resource_pda, _bump) = Pubkey::find_program_address(
            &[RESOURCE_SEED, owner.pubkey().as_ref(), slug.as_bytes()],
            &program_id,
        );

        let instruction = Instruction::new_with_bytes(
            program_id,
            &x402_solana::instruction::RegisterResource {
                slug,
                mint: Pubkey::new_unique(),
                price: 1_000_000,
                access_duration,
                recipients: vec![RecipientInput {
                    wallet: Pubkey::new_unique(),
                    basis_points: 10_000,
                }],
                endpoint_url: "https://example.com/weather".to_string(),
            }
            .data(),
            x402_solana::accounts::RegisterResource {
                owner: owner.pubkey(),
                resource: resource_pda,
                system_program: system_program::ID,
            }
            .to_account_metas(None),
        );

        let blockhash = svm.latest_blockhash();
        let msg = Message::new_with_blockhash(&[instruction], Some(&owner.pubkey()), &blockhash);
        let tx = VersionedTransaction::try_new(VersionedMessage::Legacy(msg), &[&owner]).unwrap();

        let res = svm.send_transaction(tx);
        let err = res.expect_err(&format!("{label} access_duration should be rejected"));
        let logs = err.meta.logs.join("\n");
        assert!(
            logs.contains("InvalidAccessDuration"),
            "expected InvalidAccessDuration for {label}, got logs: {logs}"
        );
    }
}
