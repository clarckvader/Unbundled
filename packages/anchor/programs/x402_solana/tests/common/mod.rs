use anchor_lang::{
    prelude::Pubkey, solana_program::instruction::Instruction, InstructionData, ToAccountMetas,
};
use litesvm::LiteSVM;
use solana_keypair::Keypair;
use solana_message::{Message, VersionedMessage};
use solana_signer::Signer;
use solana_transaction::versioned::VersionedTransaction;
use x402_solana::{RecipientInput, RESOURCE_SEED};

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

/// Registra un recurso vía `register_resource` y devuelve la dirección de su PDA.
pub fn register_resource(
    svm: &mut LiteSVM,
    owner: &Keypair,
    slug: &str,
    mint: Pubkey,
    price: u64,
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
