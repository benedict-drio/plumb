//! Plumb's seal.
//!
//! Plumb computes a statement from an account's public history and fingerprints it
//! (SHA-256 over the statement's canonical JSON, see `engine/fingerprint.ts`). This
//! contract records that fingerprint, so anyone handed a statement can check that it
//! is the one Plumb computed: recompute the fingerprint, then call `get`.
//!
//! - Only the sealer set at deployment can seal, so a seal means "Plumb computed this".
//! - A fingerprint is sealed once. The first seal, with its ledger and time, is kept.
//! - Reading a seal needs no key.
#![no_std]

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, Address, BytesN, Env,
};

/// What the contract stores for a sealed fingerprint.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Seal {
    /// The Stellar account the statement is for.
    pub account: Address,
    /// The tax year the statement covers.
    pub year: u32,
    /// The ledger the seal was written in.
    pub ledger: u32,
    /// The ledger's close time, in Unix seconds.
    pub timestamp: u64,
}

#[contracttype]
#[derive(Clone)]
enum DataKey {
    Sealer,
    Seal(BytesN<32>),
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    /// This fingerprint is already sealed; the first seal stands.
    AlreadySealed = 1,
}

/// Published when a fingerprint is sealed.
#[contractevent(topics = ["sealed"])]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Sealed {
    #[topic]
    pub fingerprint: BytesN<32>,
    pub account: Address,
    pub year: u32,
}

#[contract]
pub struct SealContract;

#[contractimpl]
impl SealContract {
    /// Sets the one address allowed to seal.
    pub fn __constructor(env: Env, sealer: Address) {
        env.storage().instance().set(&DataKey::Sealer, &sealer);
    }

    /// The address allowed to seal.
    pub fn sealer(env: Env) -> Address {
        env.storage()
            .instance()
            .get(&DataKey::Sealer)
            .expect("sealer is set at deployment")
    }

    /// Seals a statement's fingerprint. Requires the sealer's authorisation.
    /// Returns the stored seal, as read back from storage.
    pub fn seal(
        env: Env,
        fingerprint: BytesN<32>,
        account: Address,
        year: u32,
    ) -> Result<Seal, Error> {
        Self::sealer(env.clone()).require_auth();

        let key = DataKey::Seal(fingerprint.clone());
        let store = env.storage().persistent();
        if store.has(&key) {
            return Err(Error::AlreadySealed);
        }

        let seal = Seal {
            account: account.clone(),
            year,
            ledger: env.ledger().sequence(),
            timestamp: env.ledger().timestamp(),
        };
        store.set(&key, &seal);
        let max = env.storage().max_ttl();
        store.extend_ttl(&key, max, max);
        env.storage().instance().extend_ttl(max, max);

        Sealed {
            fingerprint,
            account,
            year,
        }
        .publish(&env);

        Ok(store.get(&key).expect("just written"))
    }

    /// The seal for a fingerprint, if it was sealed.
    pub fn get(env: Env, fingerprint: BytesN<32>) -> Option<Seal> {
        env.storage().persistent().get(&DataKey::Seal(fingerprint))
    }
}

#[cfg(test)]
mod test;
