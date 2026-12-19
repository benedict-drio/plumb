//! Plumb's seal: the account holder signs their statement.
//!
//! Plumb computes a statement from an account's public history and fingerprints it
//! (SHA-256 over the statement's canonical JSON, see `engine/fingerprint.ts`). Some lines
//! can only be settled by the holder (was this transfer to your own wallet? what did you
//! pay for what you held on 1 January?). Their answers, the declarations, go into the
//! statement and so into its fingerprint.
//!
//! This contract records a fingerprint with the declarations it was computed from, signed
//! by the holder:
//!
//! - `seal` requires the holder's own authorisation. Nobody, Plumb included, can seal a
//!   statement in the name of an account they don't control.
//! - The declarations are stored with the seal, so anyone can recompute the statement from
//!   the chain plus those answers, and check the fingerprint matches.
//! - A fingerprint is sealed once; the first seal stands. `latest` gives a holder's most
//!   recent seal, so a statement page can find the holder's answers from the address alone.
//! - Reading needs no key.
#![no_std]

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, Address, Bytes, BytesN, Env,
};

/// The most declaration bytes one seal can carry (a contract data entry can hold 64 KiB).
pub const MAX_DECLARATIONS: u32 = 16_384;

/// What the contract stores for a sealed fingerprint.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Seal {
    /// The account that signed: the statement is for this account.
    pub holder: Address,
    /// The tax year the statement covers.
    pub year: u32,
    /// The holder's answers the statement was computed with (canonical JSON, UTF-8).
    pub declarations: Bytes,
    /// The ledger the seal was written in.
    pub ledger: u32,
    /// The ledger's close time, in Unix seconds.
    pub timestamp: u64,
}

#[contracttype]
#[derive(Clone)]
enum DataKey {
    Seal(BytesN<32>),
    Latest(Address),
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    /// This fingerprint is already sealed; the first seal stands.
    AlreadySealed = 1,
    /// The declarations are longer than `MAX_DECLARATIONS` bytes.
    DeclarationsTooLarge = 2,
}

/// Published when a holder seals a fingerprint.
#[contractevent(topics = ["sealed"])]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Sealed {
    #[topic]
    pub fingerprint: BytesN<32>,
    #[topic]
    pub holder: Address,
    pub year: u32,
}

#[contract]
pub struct SealContract;

#[contractimpl]
impl SealContract {
    /// Seals a statement's fingerprint with the declarations it was computed from.
    /// Requires the holder's authorisation. Returns the stored seal, as read back from storage.
    pub fn seal(
        env: Env,
        holder: Address,
        fingerprint: BytesN<32>,
        year: u32,
        declarations: Bytes,
    ) -> Result<Seal, Error> {
        holder.require_auth();
        if declarations.len() > MAX_DECLARATIONS {
            return Err(Error::DeclarationsTooLarge);
        }

        let key = DataKey::Seal(fingerprint.clone());
        let store = env.storage().persistent();
        if store.has(&key) {
            return Err(Error::AlreadySealed);
        }

        let seal = Seal {
            holder: holder.clone(),
            year,
            declarations,
            ledger: env.ledger().sequence(),
            timestamp: env.ledger().timestamp(),
        };
        let latest = DataKey::Latest(holder.clone());
        store.set(&key, &seal);
        store.set(&latest, &fingerprint);
        let max = env.storage().max_ttl();
        store.extend_ttl(&key, max, max);
        store.extend_ttl(&latest, max, max);
        env.storage().instance().extend_ttl(max, max);

        Sealed {
            fingerprint,
            holder,
            year,
        }
        .publish(&env);

        Ok(store.get(&key).expect("just written"))
    }

    /// The seal for a fingerprint, if it was sealed.
    pub fn get(env: Env, fingerprint: BytesN<32>) -> Option<Seal> {
        env.storage().persistent().get(&DataKey::Seal(fingerprint))
    }

    /// The fingerprint the holder sealed most recently, if any.
    pub fn latest(env: Env, holder: Address) -> Option<BytesN<32>> {
        env.storage().persistent().get(&DataKey::Latest(holder))
    }
}

#[cfg(test)]
mod test;
