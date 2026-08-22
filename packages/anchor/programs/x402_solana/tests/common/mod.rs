// Cada archivo de `tests/` es su propio crate y compila este módulo entero, así
// que los helpers que un test no usa disparan dead_code sin ser un problema.
#![allow(dead_code)]

use anchor_lang::{
    prelude::{Clock, Pubkey},
    solana_program::instruction::{AccountMeta, Instruction},
    InstructionData, ToAccountMetas,
};
use litesvm::LiteSVM;
use litesvm_token::{
    get_spl_account, spl_token::state::Account as SplTokenAccount, CreateAccount, CreateMint, MintTo,
};
use solana_keypair::Keypair;
use solana_message::{Message, VersionedMessage};
use solana_signer::Signer;
use solana_transaction::versioned::VersionedTransaction;
use x402_solana::{RecipientInput, PERPETUAL_ACCESS, PUBLISHER_ORIGIN_SEED, RECEIPT_SEED, RESOURCE_SEED};

pub const TOKEN_PROGRAM_ID: Pubkey = anchor_spl::token::ID;

pub fn setup() -> (LiteSVM, Keypair) {
    let program_id = x402_solana::id();
    let mut svm = LiteSVM::new();
    let bytes = include_bytes!("../../../../target/deploy/x402_solana.so");
    svm.add_program(program_id, bytes).unwrap();

    let payer = Keypair::new();
    svm.airdrop(&payer.pubkey(), 10_000_000_000).unwrap();

    (svm, payer)
}

pub fn send_ix(
    svm: &mut LiteSVM,
    ix: Instruction,
    payer: &Keypair,
    extra_signers: &[&Keypair],
) -> Result<litesvm::types::TransactionMetadata, litesvm::types::FailedTransactionMetadata> {
    let blockhash = svm.latest_blockhash();
    let mut signers = vec![payer];
    signers.extend_from_slice(extra_signers);

    let msg = Message::new_with_blockhash(&[ix], Some(&payer.pubkey()), &blockhash);
    let tx = VersionedTransaction::try_new(VersionedMessage::Legacy(msg), &signers).unwrap();

    svm.send_transaction(tx)
}

/// Registra un recurso de acceso perpetuo (`access_duration == 0`).
pub fn register_resource(
    svm: &mut LiteSVM,
    owner: &Keypair,
    slug: &str,
    mint: Pubkey,
    price: u64,
    recipients: Vec<RecipientInput>,
) -> Pubkey {
    register_resource_with_duration(
        svm,
        owner,
        slug,
        mint,
        price,
        PERPETUAL_ACCESS,
        recipients,
    )
}

/// Registra un recurso vía `register_resource` y devuelve la dirección de su PDA.
pub fn register_resource_with_duration(
    svm: &mut LiteSVM,
    owner: &Keypair,
    slug: &str,
    mint: Pubkey,
    price: u64,
    access_duration: i64,
    recipients: Vec<RecipientInput>,
) -> Pubkey {
    let program_id = x402_solana::id();
    let (resource_pda, _bump) = Pubkey::find_program_address(
        &[RESOURCE_SEED, owner.pubkey().as_ref(), slug.as_bytes()],
        &program_id,
    );

    let ix = Instruction::new_with_bytes(
        program_id,
        &x402_solana::instruction::RegisterResource {
            slug: slug.to_string(),
            mint,
            price,
            access_duration,
            recipients,
            endpoint_url: "https://example.com/api".to_string(),
        }
        .data(),
        x402_solana::accounts::RegisterResource {
            owner: owner.pubkey(),
            resource: resource_pda,
            system_program: anchor_lang::solana_program::system_program::ID,
        }
        .to_account_metas(None),
    );

    send_ix(svm, ix, owner, &[]).expect("register_resource should succeed");

    resource_pda
}

pub struct TokenSetup {
    pub mint: Pubkey,
    pub buyer: Keypair,
    pub buyer_token_account: Pubkey,
    pub treasury_token_account: Pubkey,
}

pub fn setup_token_world(svm: &mut LiteSVM, payer: &Keypair, buyer_balance: u64) -> TokenSetup {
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

pub fn create_token_account(svm: &mut LiteSVM, payer: &Keypair, mint: &Pubkey, owner: &Pubkey) -> Pubkey {
    CreateAccount::new(svm, payer, mint)
        .owner(owner)
        .send()
        .unwrap()
}

pub fn purchase_ix(
    resource_pda: Pubkey,
    world: &TokenSetup,
    receipt_pda: Pubkey,
    recipient_token_accounts: &[Pubkey],
) -> Instruction {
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
        x402_solana::id(),
        &x402_solana::instruction::PurchaseResource {}.data(),
        accounts,
    )
}

pub fn renew_ix(
    resource_pda: Pubkey,
    world: &TokenSetup,
    receipt_pda: Pubkey,
    recipient_token_accounts: &[Pubkey],
) -> Instruction {
    let mut accounts = x402_solana::accounts::RenewAccess {
        buyer: world.buyer.pubkey(),
        resource: resource_pda,
        receipt: receipt_pda,
        buyer_token_account: world.buyer_token_account,
        treasury_token_account: world.treasury_token_account,
        token_program: TOKEN_PROGRAM_ID,
    }
    .to_account_metas(None);

    for recipient_ata in recipient_token_accounts {
        accounts.push(AccountMeta::new(*recipient_ata, false));
    }

    Instruction::new_with_bytes(
        x402_solana::id(),
        &x402_solana::instruction::RenewAccess {}.data(),
        accounts,
    )
}

pub fn receipt_pda_for(resource_pda: Pubkey, buyer: Pubkey) -> Pubkey {
    Pubkey::find_program_address(
        &[RECEIPT_SEED, resource_pda.as_ref(), buyer.as_ref()],
        &x402_solana::id(),
    )
    .0
}

pub fn balance_of(svm: &LiteSVM, token_account: Pubkey) -> u64 {
    let account: SplTokenAccount = get_spl_account(svm, &token_account).unwrap();
    account.amount
}

pub fn unix_timestamp(svm: &LiteSVM) -> i64 {
    svm.get_sysvar::<Clock>().unix_timestamp
}

/// Adelanta el reloj on-chain. LiteSVM no avanza el tiempo solo entre
/// transacciones, así que sin esto no se puede testear el vencimiento.
pub fn advance_clock(svm: &mut LiteSVM, seconds: i64) {
    let mut clock = svm.get_sysvar::<Clock>();
    clock.unix_timestamp += seconds;
    svm.set_sysvar(&clock);
}

pub fn publisher_origin_pda(owner: &Pubkey) -> Pubkey {
    Pubkey::find_program_address(&[PUBLISHER_ORIGIN_SEED, owner.as_ref()], &x402_solana::id()).0
}

pub fn register_publisher_origin(svm: &mut LiteSVM, owner: &Keypair, origin: String) -> Pubkey {
    let program_id = x402_solana::id();
    let pda = publisher_origin_pda(&owner.pubkey());

    let ix = Instruction::new_with_bytes(
        program_id,
        &x402_solana::instruction::RegisterPublisherOrigin { origin }.data(),
        x402_solana::accounts::RegisterPublisherOrigin {
            owner: owner.pubkey(),
            publisher_origin: pda,
            system_program: anchor_lang::solana_program::system_program::ID,
        }
        .to_account_metas(None),
    );

    send_ix(svm, ix, owner, &[]).expect("register_publisher_origin should succeed");
    pda
}

pub fn update_publisher_origin(
    svm: &mut LiteSVM,
    owner: &Keypair,
    publisher_origin: Pubkey,
    origin: String,
) -> Result<litesvm::types::TransactionMetadata, litesvm::types::FailedTransactionMetadata> {
    let ix = Instruction::new_with_bytes(
        x402_solana::id(),
        &x402_solana::instruction::UpdatePublisherOrigin { origin }.data(),
        x402_solana::accounts::UpdatePublisherOrigin {
            owner: owner.pubkey(),
            publisher_origin,
        }
        .to_account_metas(None),
    );

    send_ix(svm, ix, owner, &[])
}
