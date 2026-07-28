mod common;

use anchor_lang::{
    prelude::Pubkey, solana_program::instruction::Instruction, AccountDeserialize, InstructionData,
    ToAccountMetas,
};
use litesvm::LiteSVM;
use solana_keypair::Keypair;
use solana_signer::Signer;
use x402_solana::{RecipientInput, ReceiptPDA, ResourcePDA};

use common::{
    advance_clock, balance_of, create_token_account, purchase_ix, receipt_pda_for,
    register_resource, register_resource_with_duration, renew_ix, send_ix, setup,
    setup_token_world, unix_timestamp, TokenSetup,
};

const THIRTY_DAYS: i64 = 30 * 24 * 60 * 60;
const PRICE: u64 = 1_000_000;

struct World {
    svm: LiteSVM,
    tokens: TokenSetup,
    owner: Keypair,
    resource: Pubkey,
    receipt: Pubkey,
    recipient_atas: Vec<Pubkey>,
}

/// Registra un recurso con `access_duration`, compra el acceso, y devuelve todo
/// lo necesario para renovarlo. El split es 80/20 para poder verificar que la
/// renovación reparte igual que la compra inicial.
fn world_with_purchase(slug: &str, access_duration: i64) -> World {
    let (mut svm, payer) = setup();
    let tokens = setup_token_world(&mut svm, &payer, PRICE * 10);

    let owner = Keypair::new();
    svm.airdrop(&owner.pubkey(), 10_000_000_000).unwrap();

    let recipient1 = Keypair::new();
    let recipient2 = Keypair::new();
    let recipient_atas = vec![
        create_token_account(&mut svm, &payer, &tokens.mint, &recipient1.pubkey()),
        create_token_account(&mut svm, &payer, &tokens.mint, &recipient2.pubkey()),
    ];

    let resource = register_resource_with_duration(
        &mut svm,
        &owner,
        slug,
        tokens.mint,
        PRICE,
        access_duration,
        vec![
            RecipientInput { wallet: recipient1.pubkey(), basis_points: 8_000 },
            RecipientInput { wallet: recipient2.pubkey(), basis_points: 2_000 },
        ],
    );

    let receipt = receipt_pda_for(resource, tokens.buyer.pubkey());
    let ix = purchase_ix(resource, &tokens, receipt, &recipient_atas);
    send_ix(&mut svm, ix, &tokens.buyer, &[]).expect("initial purchase should succeed");

    World { svm, tokens, owner, resource, receipt, recipient_atas }
}

fn read_receipt(svm: &LiteSVM, receipt: Pubkey) -> ReceiptPDA {
    let account = svm.get_account(&receipt).unwrap();
    ReceiptPDA::try_deserialize(&mut account.data.as_slice()).unwrap()
}

fn read_resource(svm: &LiteSVM, resource: Pubkey) -> ResourcePDA {
    let account = svm.get_account(&resource).unwrap();
    ResourcePDA::try_deserialize(&mut account.data.as_slice()).unwrap()
}

fn deactivate_ix(resource: Pubkey, owner: Pubkey) -> Instruction {
    Instruction::new_with_bytes(
        x402_solana::id(),
        &x402_solana::instruction::UpdateResource {
            new_price: None,
            new_recipients: None,
            new_active: Some(false),
            new_endpoint_url: None,
            new_access_duration: None,
        }
        .data(),
        x402_solana::accounts::UpdateResource { owner, resource }.to_account_metas(None),
    )
}

#[test]
fn test_renew_access_after_expiry_extends_from_now() {
    let mut w = world_with_purchase("renewable-api", THIRTY_DAYS);
    let expires_after_purchase = read_receipt(&w.svm, w.receipt).expires_at;

    // Vence el acceso: pasa la duración completa más un día.
    advance_clock(&mut w.svm, THIRTY_DAYS + 24 * 60 * 60);
    let now = unix_timestamp(&w.svm);
    assert!(now > expires_after_purchase, "el acceso debería estar vencido");

    let ix = renew_ix(w.resource, &w.tokens, w.receipt, &w.recipient_atas);
    let res = send_ix(&mut w.svm, ix, &w.tokens.buyer, &[]);
    assert!(res.is_ok(), "renew_access failed: {:?}", res);

    // Ya vencido, el nuevo vencimiento arranca desde ahora, no desde el pasado.
    let receipt = read_receipt(&w.svm, w.receipt);
    assert_eq!(receipt.expires_at, now + THIRTY_DAYS);
    assert_eq!(receipt.renewals, 1);
    assert_eq!(receipt.amount_paid, PRICE * 2, "amount_paid acumula compra + renovación");
    assert_eq!(receipt.last_paid_at, now);
    assert!(receipt.paid_at < receipt.last_paid_at, "paid_at no se toca al renovar");

    // El split y el fee se cobran igual que en la compra inicial: dos pagos de
    // 1_000_000 dan 50_000 de fee, 1_560_000 al 80% y 390_000 al 20%.
    assert_eq!(balance_of(&w.svm, w.tokens.treasury_token_account), 50_000);
    assert_eq!(balance_of(&w.svm, w.recipient_atas[0]), 1_560_000);
    assert_eq!(balance_of(&w.svm, w.recipient_atas[1]), 390_000);

    let resource = read_resource(&w.svm, w.resource);
    assert_eq!(resource.total_revenue, PRICE * 2);
    assert_eq!(resource.total_purchases, 1, "renovar no crea un comprador nuevo");
    assert_eq!(resource.total_renewals, 1);
}

#[test]
fn test_renew_access_before_expiry_stacks_remaining_time() {
    let mut w = world_with_purchase("early-renewal-api", THIRTY_DAYS);
    let expires_after_purchase = read_receipt(&w.svm, w.receipt).expires_at;

    // Renueva a los 10 días, con 20 todavía por delante.
    advance_clock(&mut w.svm, 10 * 24 * 60 * 60);
    let now = unix_timestamp(&w.svm);
    assert!(now < expires_after_purchase, "el acceso debería estar vigente");

    let ix = renew_ix(w.resource, &w.tokens, w.receipt, &w.recipient_atas);
    send_ix(&mut w.svm, ix, &w.tokens.buyer, &[]).expect("early renewal should succeed");

    // Los 20 días restantes se conservan: se suma sobre expires_at, no sobre now.
    let receipt = read_receipt(&w.svm, w.receipt);
    assert_eq!(receipt.expires_at, expires_after_purchase + THIRTY_DAYS);
    assert_ne!(
        receipt.expires_at,
        now + THIRTY_DAYS,
        "renovar temprano no debe quemar el tiempo que quedaba"
    );
}

#[test]
fn test_renew_access_can_be_called_repeatedly() {
    let mut w = world_with_purchase("multi-renewal-api", THIRTY_DAYS);
    let expires_after_purchase = read_receipt(&w.svm, w.receipt).expires_at;

    for expected_renewals in 1..=3u32 {
        // Sin esto las tres renovaciones serían transacciones byte a byte
        // idénticas (mismo ix, mismo blockhash, mismo firmante), o sea la misma
        // firma, y LiteSVM las rechaza con AlreadyProcessed.
        w.svm.expire_blockhash();

        let ix = renew_ix(w.resource, &w.tokens, w.receipt, &w.recipient_atas);
        send_ix(&mut w.svm, ix, &w.tokens.buyer, &[])
            .unwrap_or_else(|e| panic!("renewal {expected_renewals} should succeed: {e:?}"));

        let receipt = read_receipt(&w.svm, w.receipt);
        assert_eq!(receipt.renewals, expected_renewals);
        assert_eq!(
            receipt.expires_at,
            expires_after_purchase + THIRTY_DAYS * expected_renewals as i64
        );
    }

    // A diferencia de purchase_resource, que falla en la segunda compra porque
    // el ReceiptPDA ya existe, renew_access es idempotente en su estructura.
    let resource = read_resource(&w.svm, w.resource);
    assert_eq!(resource.total_renewals, 3);
    assert_eq!(resource.total_purchases, 1);
}

#[test]
fn test_renew_access_fails_on_perpetual_resource() {
    let (mut svm, payer) = setup();
    let tokens = setup_token_world(&mut svm, &payer, PRICE * 10);

    let owner = Keypair::new();
    svm.airdrop(&owner.pubkey(), 10_000_000_000).unwrap();

    let recipient = Keypair::new();
    let recipient_ata = create_token_account(&mut svm, &payer, &tokens.mint, &recipient.pubkey());

    // Sin access_duration: acceso perpetuo, no hay nada que renovar.
    let resource = register_resource(
        &mut svm,
        &owner,
        "perpetual-api",
        tokens.mint,
        PRICE,
        vec![RecipientInput { wallet: recipient.pubkey(), basis_points: 10_000 }],
    );

    let receipt = receipt_pda_for(resource, tokens.buyer.pubkey());
    let ix = purchase_ix(resource, &tokens, receipt, &[recipient_ata]);
    send_ix(&mut svm, ix, &tokens.buyer, &[]).expect("purchase should succeed");

    let balance_before = balance_of(&svm, tokens.buyer_token_account);

    let ix = renew_ix(resource, &tokens, receipt, &[recipient_ata]);
    let res = send_ix(&mut svm, ix, &tokens.buyer, &[]);
    let err = res.expect_err("renewing perpetual access should fail");
    let logs = err.meta.logs.join("\n");
    assert!(
        logs.contains("AccessNotRenewable"),
        "expected AccessNotRenewable, got logs: {logs}"
    );

    // Lo importante: no cobró nada a cambio de nada.
    assert_eq!(balance_of(&svm, tokens.buyer_token_account), balance_before);
}

#[test]
fn test_renew_access_fails_when_resource_inactive() {
    let mut w = world_with_purchase("paused-api", THIRTY_DAYS);

    let deactivate = deactivate_ix(w.resource, w.owner.pubkey());
    send_ix(&mut w.svm, deactivate, &w.owner, &[]).expect("update_resource should succeed");

    advance_clock(&mut w.svm, THIRTY_DAYS + 1);
    let balance_before = balance_of(&w.svm, w.tokens.buyer_token_account);

    let ix = renew_ix(w.resource, &w.tokens, w.receipt, &w.recipient_atas);
    let res = send_ix(&mut w.svm, ix, &w.tokens.buyer, &[]);
    let err = res.expect_err("renewing an inactive resource should fail");
    let logs = err.meta.logs.join("\n");
    assert!(
        logs.contains("ResourceInactive"),
        "expected ResourceInactive, got logs: {logs}"
    );
    assert_eq!(balance_of(&w.svm, w.tokens.buyer_token_account), balance_before);
}

#[test]
fn test_renew_access_fails_without_existing_receipt() {
    let (mut svm, payer) = setup();
    let tokens = setup_token_world(&mut svm, &payer, PRICE * 10);

    let owner = Keypair::new();
    svm.airdrop(&owner.pubkey(), 10_000_000_000).unwrap();

    let recipient = Keypair::new();
    let recipient_ata = create_token_account(&mut svm, &payer, &tokens.mint, &recipient.pubkey());

    let resource = register_resource_with_duration(
        &mut svm,
        &owner,
        "never-bought-api",
        tokens.mint,
        PRICE,
        THIRTY_DAYS,
        vec![RecipientInput { wallet: recipient.pubkey(), basis_points: 10_000 }],
    );

    // Nunca se llamó purchase_resource, así que el ReceiptPDA no existe.
    let receipt = receipt_pda_for(resource, tokens.buyer.pubkey());
    let ix = renew_ix(resource, &tokens, receipt, &[recipient_ata]);
    let res = send_ix(&mut svm, ix, &tokens.buyer, &[]);
    assert!(
        res.is_err(),
        "renew_access should fail when there is no receipt to extend"
    );
}

#[test]
fn test_renew_access_fails_for_another_buyer_receipt() {
    let mut w = world_with_purchase("impersonation-api", THIRTY_DAYS);

    // Un tercero con saldo intenta renovar el recibo del comprador legítimo.
    // Los seeds del recibo incluyen al buyer firmante, así que la dirección que
    // pasa no coincide con la derivada y Anchor rechaza la constraint.
    let attacker = Keypair::new();
    w.svm.airdrop(&attacker.pubkey(), 10_000_000_000).unwrap();
    let attacker_ata = {
        let payer = Keypair::new();
        w.svm.airdrop(&payer.pubkey(), 10_000_000_000).unwrap();
        create_token_account(&mut w.svm, &payer, &w.tokens.mint, &attacker.pubkey())
    };

    let attacker_tokens = TokenSetup {
        mint: w.tokens.mint,
        buyer: attacker.insecure_clone(),
        buyer_token_account: attacker_ata,
        treasury_token_account: w.tokens.treasury_token_account,
    };

    let ix = renew_ix(w.resource, &attacker_tokens, w.receipt, &w.recipient_atas);
    let res = send_ix(&mut w.svm, ix, &attacker, &[]);
    assert!(
        res.is_err(),
        "renew_access should reject a receipt that does not belong to the signer"
    );
}
