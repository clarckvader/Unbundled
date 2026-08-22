mod common;

use anchor_lang::{
    prelude::Pubkey, solana_program::instruction::Instruction, InstructionData, ToAccountMetas,
};
use solana_keypair::Keypair;
use solana_signer::Signer;
use x402_solana::RecipientInput;

use common::{register_resource, send_ix, setup};

fn close_ix(resource: Pubkey, owner: Pubkey) -> Instruction {
    Instruction::new_with_bytes(
        x402_solana::id(),
        &x402_solana::instruction::CloseResource {}.data(),
        x402_solana::accounts::CloseResource { owner, resource }.to_account_metas(None),
    )
}

#[test]
fn test_close_resource_happy_path() {
    let (mut svm, _payer) = setup();
    let owner = Keypair::new();
    svm.airdrop(&owner.pubkey(), 10_000_000_000).unwrap();

    let resource = register_resource(
        &mut svm,
        &owner,
        "to-delete",
        Pubkey::new_unique(),
        1_000_000,
        vec![RecipientInput {
            wallet: Pubkey::new_unique(),
            basis_points: 10_000,
        }],
    );

    assert!(svm.get_account(&resource).is_some());

    let res = send_ix(&mut svm, close_ix(resource, owner.pubkey()), &owner, &[]);
    assert!(res.is_ok(), "close_resource failed: {:?}", res);
    assert!(svm.get_account(&resource).is_none() || svm.get_account(&resource).unwrap().lamports == 0);
}

#[test]
fn test_close_resource_wrong_owner() {
    let (mut svm, _payer) = setup();
    let owner = Keypair::new();
    svm.airdrop(&owner.pubkey(), 10_000_000_000).unwrap();
    let impostor = Keypair::new();
    svm.airdrop(&impostor.pubkey(), 10_000_000_000).unwrap();

    let resource = register_resource(
        &mut svm,
        &owner,
        "to-delete",
        Pubkey::new_unique(),
        1_000_000,
        vec![RecipientInput {
            wallet: Pubkey::new_unique(),
            basis_points: 10_000,
        }],
    );

    let res = send_ix(
        &mut svm,
        close_ix(resource, impostor.pubkey()),
        &impostor,
        &[],
    );
    assert!(res.is_err());
    assert!(svm.get_account(&resource).is_some());
}
