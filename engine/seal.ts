// Reading a seal: anyone can check a fingerprint against Plumb's contract on Stellar testnet (D-006).
// Read-only (a simulation): no key, no fee. Writing a seal stays in the app, which holds the sealer key.
import { contract, Networks, StrKey } from "@stellar/stellar-sdk";
import type { Seal } from "./types.ts";

/** Plumb's seal contract (E-008). */
export const SEAL_CONTRACT = "CAA2LESSKNVM5K7VGJVXYP3UXKFV3MU2LSDJY7M2JVPFYPN4N7CLCSQW";
export const SEAL_RPC = "https://soroban-testnet.stellar.org";
export const SEAL_PASSPHRASE = Networks.TESTNET;
const TIMEOUT_MS = 30_000;

export type StoredSeal = { account: string; year: number; ledger: number; timestamp: bigint | number };
type Reader = contract.Client & { get(args: { fingerprint: Buffer }): Promise<contract.AssembledTransaction<StoredSeal | undefined>> };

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
    account: s.account,
    year: Number(s.year),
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
