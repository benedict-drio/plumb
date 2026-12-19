// The seal: Plumb's testnet contract (contracts/seal, D-006). Server only: the sealer's key
// never reaches the browser, and the browser never calls RPC.
import { contract, Keypair, Networks, StrKey } from "@stellar/stellar-sdk";
import type { Seal } from "../../engine/types";

export const SEAL_RPC = "https://soroban-testnet.stellar.org";
const PASSPHRASE = Networks.TESTNET;
const TIMEOUT_MS = 30_000;

type StoredSeal = { account: string; year: number; ledger: number; timestamp: bigint | number };
type SealClient = contract.Client & {
  get(args: { fingerprint: Buffer }): Promise<contract.AssembledTransaction<StoredSeal | undefined>>;
  seal(args: { fingerprint: Buffer; account: string; year: number }): Promise<contract.AssembledTransaction<contract.Result<StoredSeal>>>;
};

export type SealConfig = { contractId: string; secret: string | null };

/** The contract id, and the sealer's key if this deployment may seal. Null when sealing isn't configured. */
export function sealConfig(): SealConfig | null {
  const contractId = process.env.PLUMB_SEAL_CONTRACT?.trim();
  if (!contractId || !StrKey.isValidContract(contractId)) return null;
  const secret = process.env.PLUMB_SEALER_SECRET?.trim();
  return { contractId, secret: secret && StrKey.isValidEd25519SecretSeed(secret) ? secret : null };
}

function isFingerprint(hex: string): boolean {
  return /^[0-9a-f]{64}$/.test(hex);
}

function withTimeout<T>(p: Promise<T>, what: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`${what} timed out after ${TIMEOUT_MS / 1000} s`)), TIMEOUT_MS);
    p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}

// The client reads the contract's interface from the network once per process.
const clients = new Map<string, Promise<SealClient>>();
function client(cfg: SealConfig, signer?: Keypair): Promise<SealClient> {
  const key = `${cfg.contractId}:${signer?.publicKey() ?? "read"}`;
  let c = clients.get(key);
  if (!c) {
    c = contract.Client.from({
      contractId: cfg.contractId,
      networkPassphrase: PASSPHRASE,
      rpcUrl: SEAL_RPC,
      ...(signer ? { publicKey: signer.publicKey(), ...contract.basicNodeSigner(signer, PASSPHRASE) } : {}),
    }) as Promise<SealClient>;
    c.catch(() => clients.delete(key));
    clients.set(key, c);
  }
  return c;
}

function toSeal(cfg: SealConfig, fingerprint: string, s: StoredSeal, tx: string | null): Seal {
  return {
    fingerprint,
    account: s.account,
    year: Number(s.year),
    ledger: Number(s.ledger),
    sealedAt: new Date(Number(s.timestamp) * 1000).toISOString(),
    contract: cfg.contractId,
    network: "testnet",
    tx,
  };
}

/** The seal stored for a fingerprint, read from the contract (a simulation: no fee, no key). */
export async function readSeal(cfg: SealConfig, fingerprint: string): Promise<Seal | null> {
  if (!isFingerprint(fingerprint)) throw new Error("A fingerprint is 64 hex characters.");
  const c = await withTimeout(client(cfg), "Reading the seal contract");
  const tx = await withTimeout(c.get({ fingerprint: Buffer.from(fingerprint, "hex") }), "Reading the seal");
  return tx.result ? toSeal(cfg, fingerprint, tx.result, null) : null;
}

export type SealOutcome =
  | { ok: true; seal: Seal; already: boolean }
  | { ok: false; message: string };

/**
 * Seals a statement's fingerprint, then reads the stored value back from the contract.
 * What it returns is what the contract holds, never what was sent.
 */
export async function writeSeal(cfg: SealConfig, fingerprint: string, account: string, year: number): Promise<SealOutcome> {
  if (!cfg.secret) return { ok: false, message: "This deployment can read seals but has no sealer key, so it can't write one." };
  if (!isFingerprint(fingerprint)) return { ok: false, message: "That fingerprint isn't 64 hex characters." };

  const existing = await readSeal(cfg, fingerprint);
  if (existing) return { ok: true, seal: existing, already: true };

  const signer = Keypair.fromSecret(cfg.secret);
  const c = await withTimeout(client(cfg, signer), "Loading the seal contract");
  const assembled = await withTimeout(c.seal({ fingerprint: Buffer.from(fingerprint, "hex"), account, year }), "Preparing the seal");
  const sent = await withTimeout(assembled.signAndSend(), "Sending the seal");
  const hash = sent.getTransactionResponse?.txHash ?? sent.sendTransactionResponse?.hash ?? null;
  if (sent.result.isErr()) {
    // Sealed by someone else between our read and our write: the first seal stands, show it.
    const now = await readSeal(cfg, fingerprint);
    if (now) return { ok: true, seal: now, already: true };
    return { ok: false, message: "The seal contract refused the seal." };
  }

  const stored = await readSeal(cfg, fingerprint);
  if (!stored) return { ok: false, message: `The seal transaction${hash ? ` ${hash}` : ""} was sent, but the contract doesn't hold the seal yet. Try reading it again in a few seconds.` };
  return { ok: true, seal: { ...stored, tx: hash }, already: false };
}
