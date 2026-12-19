// The seal: Plumb's testnet contract (contracts/seal, D-006). Server only: the sealer's key never reaches
// the browser, and the browser never calls RPC. Reading lives in the engine (engine/seal.ts), so the
// recompute command can verify a seal without the app.
import { contract, Keypair, StrKey } from "@stellar/stellar-sdk";
import { isFingerprint, readSeal as readOnChain, SEAL_PASSPHRASE, SEAL_RPC, withTimeout, type StoredSeal } from "../../engine/seal";
import type { Seal } from "../../engine/types";

type Sealer = contract.Client & {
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

export function readSeal(cfg: SealConfig, fingerprint: string): Promise<Seal | null> {
  return readOnChain(fingerprint, { contractId: cfg.contractId, rpcUrl: SEAL_RPC });
}

const sealers = new Map<string, Promise<Sealer>>();
function sealer(cfg: SealConfig, signer: Keypair): Promise<Sealer> {
  const key = `${cfg.contractId}:${signer.publicKey()}`;
  let c = sealers.get(key);
  if (!c) {
    c = contract.Client.from({
      contractId: cfg.contractId,
      networkPassphrase: SEAL_PASSPHRASE,
      rpcUrl: SEAL_RPC,
      publicKey: signer.publicKey(),
      ...contract.basicNodeSigner(signer, SEAL_PASSPHRASE),
    }) as Promise<Sealer>;
    c.catch(() => sealers.delete(key));
    sealers.set(key, c);
  }
  return c;
}

export type SealOutcome = { ok: true; seal: Seal; already: boolean } | { ok: false; message: string };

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
  const c = await withTimeout(sealer(cfg, signer), "Loading the seal contract");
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
