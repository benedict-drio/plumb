// Reading a seal: anyone can check a fingerprint against Plumb's contract on Stellar testnet (D-006, D-022).
// Read-only (a simulation): no key, no fee. A seal is written by the account holder, who signs it.
import { contract, Networks, StrKey } from "@stellar/stellar-sdk";
import type { Seal } from "./types.ts";

/** Plumb's seal contract, v2: the holder signs (contracts/seal, D-022). v1, sealed by Plumb's key, was CAA2…CSQW (E-008, E-014). */
export const SEAL_CONTRACT = "CDPQAWDXBP6OZ3JCWXKM5FH4RNLZHC67HIAE2LBHNFTZBV4D2RO64KWT";
export const SEAL_RPC = "https://soroban-testnet.stellar.org";
export const SEAL_PASSPHRASE = Networks.TESTNET;
const TIMEOUT_MS = 30_000;

export type StoredSeal = { holder: string; year: number; declarations: Buffer | Uint8Array; ledger: number; timestamp: bigint | number };
type Reader = contract.Client & {
  get(args: { fingerprint: Buffer }): Promise<contract.AssembledTransaction<StoredSeal | undefined>>;
  latest(args: { holder: string }): Promise<contract.AssembledTransaction<Buffer | undefined>>;
};

export const isFingerprint = (hex: string) => /^[0-9a-f]{64}$/.test(hex);

export function withTimeout<T>(p: Promise<T>, what: string, ms = TIMEOUT_MS): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`${what} timed out after ${ms / 1000} s`)), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      },
    );
  });
}

export function toSeal(contractId: string, fingerprint: string, s: StoredSeal, tx: string | null): Seal {
  return {
    fingerprint,
    holder: s.holder,
    year: Number(s.year),
    declarations: new TextDecoder().decode(s.declarations),
    ledger: Number(s.ledger),
    sealedAt: new Date(Number(s.timestamp) * 1000).toISOString(),
    contract: contractId,
    network: "testnet",
    tx,
  };
}

const readers = new Map<string, Promise<Reader>>();
function reader(contractId: string, rpcUrl: string): Promise<Reader> {
  const k = `${contractId}@${rpcUrl}`;
  let r = readers.get(k);
  if (!r) {
    r = contract.Client.from({ contractId, networkPassphrase: SEAL_PASSPHRASE, rpcUrl }) as Promise<Reader>;
    r.catch(() => readers.delete(k));
    readers.set(k, r);
  }
  return r;
}

/** The seal the contract holds for a fingerprint, or null. Throws if the contract can't be read. */
export async function readSeal(fingerprint: string, opts: { contractId?: string; rpcUrl?: string } = {}): Promise<Seal | null> {
  const contractId = opts.contractId ?? SEAL_CONTRACT;
  if (!StrKey.isValidContract(contractId)) throw new Error("Not a contract address.");
  if (!isFingerprint(fingerprint)) throw new Error("A fingerprint is 64 hex characters.");
  const c = await withTimeout(reader(contractId, opts.rpcUrl ?? SEAL_RPC), "Reading the seal contract");
  const tx = await withTimeout(c.get({ fingerprint: Buffer.from(fingerprint, "hex") }), "Reading the seal");
  return tx.result ? toSeal(contractId, fingerprint, tx.result, null) : null;
}

/** The holder's most recent seal, or null. Throws if the contract can't be read. */
export async function readLatest(holder: string, opts: { contractId?: string; rpcUrl?: string } = {}): Promise<Seal | null> {
  const contractId = opts.contractId ?? SEAL_CONTRACT;
  if (!StrKey.isValidEd25519PublicKey(holder)) throw new Error("Not an account address.");
  const c = await withTimeout(reader(contractId, opts.rpcUrl ?? SEAL_RPC), "Reading the seal contract");
  const tx = await withTimeout(c.latest({ holder }), "Reading the holder's latest seal");
  if (!tx.result) return null;
  return readSeal(Buffer.from(tx.result).toString("hex"), opts);
}
