extern crate std;

use super::*;
use soroban_sdk::testutils::{
    storage::Persistent as _, Address as _, Events as _, Ledger as _, MockAuth, MockAuthInvoke,
};
use soroban_sdk::{BytesN, IntoVal};

fn setup() -> (Env, SealContractClient<'static>) {
    let env = Env::default();
    env.ledger().set_sequence_number(1_000);
    env.ledger().set_timestamp(1_766_102_400);
    let id = env.register(SealContract, ());
    let client = SealContractClient::new(&env, &id);
    (env, client)
}

fn fp(env: &Env, byte: u8) -> BytesN<32> {
    BytesN::from_array(env, &[byte; 32])
}

fn decl(env: &Env, s: &str) -> Bytes {
    Bytes::from_slice(env, s.as_bytes())
}

#[test]
fn holder_seals_and_reads_back() {
    let (env, client) = setup();
    env.mock_all_auths();
    let holder = Address::generate(&env);
    let d = decl(&env, r#"{"v":1}"#);

    let stored = client.seal(&holder, &fp(&env, 7), &2026, &d);
    // the holder, and only the holder, authorised it (auths() covers the last call)
    let auths = env.auths();
    assert_eq!(auths.len(), 1);
    assert_eq!(auths[0].0, holder);

    let expected = Seal {
        holder: holder.clone(),
        year: 2026,
        declarations: d,
        ledger: 1_000,
        timestamp: 1_766_102_400,
    };
    assert_eq!(stored, expected);
    assert_eq!(client.get(&fp(&env, 7)), Some(expected));
    assert_eq!(client.latest(&holder), Some(fp(&env, 7)));
}

#[test]
fn unknown_fingerprint_and_holder_read_none() {
    let (env, client) = setup();
    assert_eq!(client.get(&fp(&env, 1)), None);
    assert_eq!(client.latest(&Address::generate(&env)), None);
}

#[test]
fn sealing_needs_a_signature() {
    let (env, client) = setup();
    let holder = Address::generate(&env);
    // no authorisation at all
    assert!(client
        .try_seal(&holder, &fp(&env, 2), &2026, &decl(&env, "{}"))
        .is_err());
    assert_eq!(client.get(&fp(&env, 2)), None);
}

#[test]
fn nobody_can_seal_for_another_holder() {
    let (env, client) = setup();
    let victim = Address::generate(&env);
    let forger = Address::generate(&env);
    let d = decl(&env, "{}");
    // the forger signs this exact call, naming the victim as holder: the victim's signature is missing
    let r = client
        .mock_auths(&[MockAuth {
            address: &forger,
            invoke: &MockAuthInvoke {
                contract: &client.address,
                fn_name: "seal",
                args: (&victim, fp(&env, 9), 2026u32, d.clone()).into_val(&env),
                sub_invokes: &[],
            },
        }])
        .try_seal(&victim, &fp(&env, 9), &2026, &d);
    assert!(r.is_err());
    assert_eq!(client.get(&fp(&env, 9)), None);
    assert_eq!(client.latest(&victim), None);

    // the same call signed by the victim goes through
    let ok = client
        .mock_auths(&[MockAuth {
            address: &victim,
            invoke: &MockAuthInvoke {
                contract: &client.address,
                fn_name: "seal",
                args: (&victim, fp(&env, 9), 2026u32, d.clone()).into_val(&env),
                sub_invokes: &[],
            },
        }])
        .try_seal(&victim, &fp(&env, 9), &2026, &d);
    assert!(ok.is_ok());
    assert_eq!(client.get(&fp(&env, 9)).unwrap().holder, victim);
}

#[test]
fn first_seal_stands() {
    let (env, client) = setup();
    env.mock_all_auths();
    let first = Address::generate(&env);
    let other = Address::generate(&env);
    let original = client.seal(&first, &fp(&env, 3), &2026, &decl(&env, "{}"));

    env.ledger().set_sequence_number(2_000);
    let again = client.try_seal(&other, &fp(&env, 3), &2027, &decl(&env, "{\"x\":1}"));

    assert_eq!(again, Err(Ok(Error::AlreadySealed)));
    assert_eq!(client.get(&fp(&env, 3)), Some(original));
    assert_eq!(client.latest(&other), None);
}

#[test]
fn latest_follows_the_holders_newest_seal() {
    let (env, client) = setup();
    env.mock_all_auths();
    let a = Address::generate(&env);
    client.seal(&a, &fp(&env, 4), &2026, &decl(&env, "{}"));
    client.seal(&a, &fp(&env, 5), &2026, &decl(&env, "{\"v\":1}"));
    assert!(client.get(&fp(&env, 4)).is_some());
    assert_eq!(client.latest(&a), Some(fp(&env, 5)));
}

#[test]
fn declarations_have_a_size_limit() {
    let (env, client) = setup();
    env.mock_all_auths();
    let a = Address::generate(&env);
    let big = Bytes::from_slice(&env, &[b' '; (MAX_DECLARATIONS + 1) as usize]);
    assert_eq!(
        client.try_seal(&a, &fp(&env, 10), &2026, &big),
        Err(Ok(Error::DeclarationsTooLarge))
    );
    let fits = Bytes::from_slice(&env, &[b' '; MAX_DECLARATIONS as usize]);
    assert!(client.try_seal(&a, &fp(&env, 10), &2026, &fits).is_ok());
}

#[test]
fn publishes_one_event_per_seal() {
    let (env, client) = setup();
    env.mock_all_auths();
    let a = Address::generate(&env);
    client.seal(&a, &fp(&env, 6), &2026, &decl(&env, "{}"));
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
    let (env, client) = setup();
    env.mock_all_auths();
    let a = Address::generate(&env);
    client.seal(&a, &fp(&env, 8), &2026, &decl(&env, "{}"));
    let (ttl, latest, max) = env.as_contract(&client.address, || {
        let p = env.storage().persistent();
        (
            p.get_ttl(&DataKey::Seal(fp(&env, 8))),
            p.get_ttl(&DataKey::Latest(a.clone())),
            env.storage().max_ttl(),
        )
    });
    assert_eq!(ttl, max);
    assert_eq!(latest, max);
}
