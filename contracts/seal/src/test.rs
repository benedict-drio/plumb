extern crate std;

use super::*;
use soroban_sdk::testutils::{storage::Persistent as _, Address as _, Events as _, Ledger as _};
use soroban_sdk::BytesN;

fn setup() -> (Env, Address, SealContractClient<'static>) {
    let env = Env::default();
    env.ledger().set_sequence_number(1_000);
    env.ledger().set_timestamp(1_766_102_400);
    let sealer = Address::generate(&env);
    let id = env.register(SealContract, (sealer.clone(),));
    let client = SealContractClient::new(&env, &id);
    (env, sealer, client)
}

fn fp(env: &Env, byte: u8) -> BytesN<32> {
    BytesN::from_array(env, &[byte; 32])
}

#[test]
fn seals_and_reads_back() {
    let (env, sealer, client) = setup();
    env.mock_all_auths();
    let account = Address::generate(&env);

    let stored = client.seal(&fp(&env, 7), &account, &2026);
    // the sealer, and only the sealer, authorised it (auths() covers the last call)
    let auths = env.auths();
    assert_eq!(auths.len(), 1);
    assert_eq!(auths[0].0, sealer);

    let expected = Seal {
        account,
        year: 2026,
        ledger: 1_000,
        timestamp: 1_766_102_400,
    };
    assert_eq!(stored, expected);
    assert_eq!(client.get(&fp(&env, 7)), Some(expected));
    assert_eq!(client.sealer(), sealer);
}

#[test]
fn unknown_fingerprint_reads_none() {
    let (env, _, client) = setup();
    assert_eq!(client.get(&fp(&env, 1)), None);
}

#[test]
fn sealing_needs_the_sealer() {
    let (env, _, client) = setup();
    let account = Address::generate(&env);
    // no authorisation mocked: the sealer has not signed
    assert!(client.try_seal(&fp(&env, 2), &account, &2026).is_err());
    assert_eq!(client.get(&fp(&env, 2)), None);
}

#[test]
fn first_seal_stands() {
    let (env, _, client) = setup();
    env.mock_all_auths();
    let first = Address::generate(&env);
    let other = Address::generate(&env);
    let original = client.seal(&fp(&env, 3), &first, &2026);

    env.ledger().set_sequence_number(2_000);
    let again = client.try_seal(&fp(&env, 3), &other, &2027);

    assert_eq!(again, Err(Ok(Error::AlreadySealed)));
    assert_eq!(client.get(&fp(&env, 3)), Some(original));
}

#[test]
fn distinct_fingerprints_are_independent() {
    let (env, _, client) = setup();
    env.mock_all_auths();
    let a = Address::generate(&env);
    client.seal(&fp(&env, 4), &a, &2026);
    client.seal(&fp(&env, 5), &a, &2026);
    assert!(client.get(&fp(&env, 4)).is_some());
    assert!(client.get(&fp(&env, 5)).is_some());
}

#[test]
fn publishes_one_event_per_seal() {
    let (env, _, client) = setup();
    env.mock_all_auths();
    let a = Address::generate(&env);
    client.seal(&fp(&env, 6), &a, &2026);
    assert_eq!(
        env.events()
            .all()
            .filter_by_contract(&client.address)
            .events()
            .len(),
        1
    );
}

#[test]
fn seal_lives_as_long_as_the_network_allows() {
    let (env, _, client) = setup();
    env.mock_all_auths();
    let a = Address::generate(&env);
    client.seal(&fp(&env, 8), &a, &2026);
    let ttl = env.as_contract(&client.address, || {
        env.storage()
            .persistent()
            .get_ttl(&DataKey::Seal(fp(&env, 8)))
    });
    let max = env.as_contract(&client.address, || env.storage().max_ttl());
    assert_eq!(ttl, max);
}
