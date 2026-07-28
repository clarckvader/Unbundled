mod common;

use anchor_lang::{
    prelude::Pubkey,
    solana_program::instruction::{AccountMeta, Instruction},
    AccountDeserialize, InstructionData, ToAccountMetas,
};
use litesvm_token::{get_spl_account, spl_token::state::Account as SplTokenAccount, CreateAccount, CreateMint, MintTo};
use solana_keypair::Keypair;
use solana_signer::Signer;
use x402_solana::{RecipientInput, ReceiptPDA, ResourcePDA, RECEIPT_SEED};

use common::{register_resource, send_ix, setup};

const TOKEN_PROGRAM_ID: Pubkey = anchor_spl::token::ID;

struct TokenSetup {
    mint: Pubkey,
    buyer: Keypair,
    buyer_token_account: Pubkey,
    treasury_token_account: Pubkey,
}

fn setup_token_world(svm: &mut litesvm::LiteSVM, payer: &Keypair, buyer_balance: u64) -> TokenSetup {
    let mint_authority = Keypair::new();
    let mint = CreateMint::new(svm, payer)
        .authority(&mint_authority.pubkey())
        .send()
        .unwrap();

    let buyer = Keypair::new();
    svm.airdrop(&buyer.pubkey(), 10_000_000_000).unwrap();

    let buyer_token_account = CreateAccount::new(svm, payer, &mint)
        .owner(&buyer.pubkey())
        .send()
        .unwrap();
    MintTo::new(svm, payer, &mint, &buyer_token_account, buyer_balance)
        .owner(&mint_authority)
        .send()
        .unwrap();

    let treasury_token_account = CreateAccount::new(svm, payer, &mint)
        .owner(&x402_solana::TREASURY)
        .send()
        .unwrap();

    TokenSetup {
        mint,
        buyer,
        buyer_token_account,
        treasury_token_account,
    }
}

fn purchase_ix(
    resource_pda: Pubkey,
    world: &TokenSetup,
    receipt_pda: Pubkey,
    recipient_token_accounts: &[Pubkey],
) -> Instruction {
    let program_id = x402_solana::id();
    let mut accounts = x402_solana::accounts::PurchaseResource {
        buyer: world.buyer.pubkey(),
        resource: resource_pda,
        receipt: receipt_pda,
        buyer_token_account: world.buyer_token_account,
        treasury_token_account: world.treasury_token_account,
        token_program: TOKEN_PROGRAM_ID,
        system_program: anchor_lang::solana_program::system_program::ID,
    }
    .to_account_metas(None);

    for recipient_ata in recipient_token_accounts {
        accounts.push(AccountMeta::new(*recipient_ata, false));
    }

    Instruction::new_with_bytes(
        program_id,
        &x402_solana::instruction::PurchaseResource {}.data(),
        accounts,
    )
}

fn receipt_pda_for(resource_pda: Pubkey, buyer: Pubkey) -> Pubkey {
    Pubkey::find_program_address(
        &[RECEIPT_SEED, resource_pda.as_ref(), buyer.as_ref()],
        &x402_solana::id(),
    )
    .0
}

fn balance_of(svm: &litesvm::LiteSVM, token_account: Pubkey) -> u64 {
    let account: SplTokenAccount = get_spl_account(svm, &token_account).unwrap();
    account.amount
}

#[test]
fn test_purchase_resource_happy_path() {
    let (mut svm, payer) = setup();
    let price: u64 = 1_000_000;
    let world = setup_token_world(&mut svm, &payer, price * 10);

    let owner = Keypair::new();
    svm.airdrop(&owner.pubkey(), 10_000_000_000).unwrap();

    let recipient1 = Keypair::new();
    let recipient2 = Keypair::new();
    let recipient1_ata = CreateAccount::new(&mut svm, &payer, &world.mint)
        .owner(&recipient1.pubkey())
        .send()
        .unwrap();
    let recipient2_ata = CreateAccount::new(&mut svm, &payer, &world.mint)
        .owner(&recipient2.pubkey())
        .send()
        .unwrap();

    let registered = register_resource(
        &mut svm,
        &owner,
        "weather-api",
        world.mint,
        price,
        vec![
            RecipientInput { wallet: recipient1.pubkey(), basis_points: 8_000 },
            RecipientInput { wallet: recipient2.pubkey(), basis_points: 2_000 },
        ],
    );

    let receipt_pda = receipt_pda_for(registered, world.buyer.pubkey());
    let ix = purchase_ix(
        registered,
        &world,
        receipt_pda,
        &[recipient1_ata, recipient2_ata],
    );

    let res = send_ix(&mut svm, ix, &world.buyer, &[]);
    assert!(res.is_ok(), "purchase_resource failed: {:?}", res);

    // fee = 2.5% of 1_000_000 = 25_000; remainder = 975_000
    // recipient1 (80%) = 780_000, recipient2 (20%, gets the dust) = 195_000
    assert_eq!(balance_of(&svm, world.treasury_token_account), 25_000);
    assert_eq!(balance_of(&svm, recipient1_ata), 780_000);
    assert_eq!(balance_of(&svm, recipient2_ata), 195_000);
    assert_eq!(balance_of(&svm, world.buyer_token_account), price * 10 - price);

    let resource_account = svm.get_account(&registered).unwrap();
    let resource = ResourcePDA::try_deserialize(&mut resource_account.data.as_slice()).unwrap();
    assert_eq!(resource.total_revenue, price);
    assert_eq!(resource.total_purchases, 1);

    let receipt_account = svm.get_account(&receipt_pda).unwrap();
    let receipt = ReceiptPDA::try_deserialize(&mut receipt_account.data.as_slice()).unwrap();
    assert_eq!(receipt.resource, registered);
    assert_eq!(receipt.buyer, world.buyer.pubkey());
    assert_eq!(receipt.amount_paid, price);
}

#[test]
fn test_purchase_resource_dust_goes_to_last_recipient() {
    let (mut svm, payer) = setup();
    // price chosen so that 33.33% splits don't divide evenly.
    let price: u64 = 1_000_000;
    let world = setup_token_world(&mut svm, &payer, price * 10);

    let owner = Keypair::new();
    svm.airdrop(&owner.pubkey(), 10_000_000_000).unwrap();

    let recipients_kp: Vec<Keypair> = (0..3).map(|_| Keypair::new()).collect();
    let recipient_atas: Vec<Pubkey> = recipients_kp
        .iter()
        .map(|kp| {
            CreateAccount::new(&mut svm, &payer, &world.mint)
                .owner(&kp.pubkey())
                .send()
                .unwrap()
        })
        .collect();

    let registered = register_resource(
        &mut svm,
        &owner,
        "dust-api",
        world.mint,
        price,
        vec![
            RecipientInput { wallet: recipients_kp[0].pubkey(), basis_points: 3_333 },
            RecipientInput { wallet: recipients_kp[1].pubkey(), basis_points: 3_333 },
            RecipientInput { wallet: recipients_kp[2].pubkey(), basis_points: 3_334 },
        ],
    );

    let receipt_pda = receipt_pda_for(registered, world.buyer.pubkey());
    let ix = purchase_ix(registered, &world, receipt_pda, &recipient_atas);
    let res = send_ix(&mut svm, ix, &world.buyer, &[]);
    assert!(res.is_ok(), "purchase_resource failed: {:?}", res);

    // fee = 25_000, remainder = 975_000
    // recipient0 = floor(975_000 * 3333 / 10000) = 324_967
    // recipient1 = floor(975_000 * 3333 / 10000) = 324_967
    // recipient2 (last, gets dust) = 975_000 - 324_967 - 324_967 = 325_066
    let r0 = balance_of(&svm, recipient_atas[0]);
    let r1 = balance_of(&svm, recipient_atas[1]);
    let r2 = balance_of(&svm, recipient_atas[2]);
    assert_eq!(r0, 324_967);
    assert_eq!(r1, 324_967);
    assert_eq!(r2, 325_066);
    // The three shares plus the fee must add up to exactly `price` — no dust
    // left unaccounted for.
    assert_eq!(r0 + r1 + r2 + balance_of(&svm, world.treasury_token_account), price);
}

#[test]
fn test_purchase_resource_fails_when_inactive() {
    let (mut svm, payer) = setup();
    let price: u64 = 1_000_000;
    let world = setup_token_world(&mut svm, &payer, price * 10);

    let owner = Keypair::new();
    svm.airdrop(&owner.pubkey(), 10_000_000_000).unwrap();

    let recipient = Keypair::new();
    let recipient_ata = CreateAccount::new(&mut svm, &payer, &world.mint)
        .owner(&recipient.pubkey())
        .send()
        .unwrap();

    let registered = register_resource(
        &mut svm,
        &owner,
        "inactive-api",
        world.mint,
        price,
        vec![RecipientInput { wallet: recipient.pubkey(), basis_points: 10_000 }],
    );

    // Deactivate via update_resource.
    let update_ix = Instruction::new_with_bytes(
        x402_solana::id(),
        &x402_solana::instruction::UpdateResource {
            new_price: None,
            new_recipients: None,
            new_active: Some(false),
            new_endpoint_url: None,
        }
        .data(),
        x402_solana::accounts::UpdateResource {
            owner: owner.pubkey(),
            resource: registered,
        }
        .to_account_metas(None),
    );
    send_ix(&mut svm, update_ix, &owner, &[]).expect("update_resource should succeed");

    let receipt_pda = receipt_pda_for(registered, world.buyer.pubkey());
    let ix = purchase_ix(registered, &world, receipt_pda, &[recipient_ata]);
    let res = send_ix(&mut svm, ix, &world.buyer, &[]);
    assert!(res.is_err(), "purchase_resource should fail on inactive resource");
    let logs = res.unwrap_err().meta.logs.join("\n");
    assert!(
        logs.contains("ResourceInactive"),
        "expected ResourceInactive error, got logs: {logs}"
    );
}

#[test]
fn test_purchase_resource_fails_on_duplicate_purchase() {
    let (mut svm, payer) = setup();
    let price: u64 = 1_000_000;
    let world = setup_token_world(&mut svm, &payer, price * 10);

    let owner = Keypair::new();
    svm.airdrop(&owner.pubkey(), 10_000_000_000).unwrap();

    let recipient = Keypair::new();
    let recipient_ata = CreateAccount::new(&mut svm, &payer, &world.mint)
        .owner(&recipient.pubkey())
        .send()
        .unwrap();

    let registered = register_resource(
        &mut svm,
        &owner,
        "duplicate-api",
        world.mint,
        price,
        vec![RecipientInput { wallet: recipient.pubkey(), basis_points: 10_000 }],
    );

    let receipt_pda = receipt_pda_for(registered, world.buyer.pubkey());
    let ix = purchase_ix(registered, &world, receipt_pda, &[recipient_ata]);
    send_ix(&mut svm, ix, &world.buyer, &[]).expect("first purchase should succeed");

    let ix2 = purchase_ix(registered, &world, receipt_pda, &[recipient_ata]);
    let res = send_ix(&mut svm, ix2, &world.buyer, &[]);
    assert!(res.is_err(), "second purchase should fail: receipt already exists");
}
