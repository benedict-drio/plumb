// The seal: Plumb's contract on Stellar testnet (contracts/seal, D-022). The account holder signs it;
// Plumb holds no key that can seal. Server only: the browser never calls RPC. Reading lives in the
// engine (engine/seal.ts), so the recompute command can verify a seal without the app.
import { Address, contract, rpc, scValToNative, StrKey, TransactionBuilder, type Transaction } from "@stellar/stellar-sdk";
import { readLatest, readSeal, SEAL_CONTRACT, SEAL_PASSPHRASE, SEAL_RPC, withTimeout, type StoredSeal } from "../../engine/seal";
import type { Seal } from "../../engine/types";

export { readLatest, readSeal, SEAL_CONTRACT };

type Sealer = contract.Client & {
  seal(args: { holder: string; fingerprint: Buffer; year: number; declarations: Buffer }): Promise<contract.AssembledTransaction<contract.Result<StoredSeal>>>;
};

export type Prepared = { ok: true; xdr: string } | { ok: true; already: Seal } | { ok: false; message: string };

/**
 * The seal transaction for the holder to sign: the holder is its source, so their signature is both
 * the fee payer's and the `require_auth` the contract asks for. Simulated, ready to sign, unsigned.
 * A holder with no testnet account gets one from friendbot first (testnet only: free, no keys).
 */
export async function prepareSeal(holder: string, fingerprint: string, declarations: Uint8Array): Promise<Prepared> {
  if (!StrKey.isValidEd25519PublicKey(holder)) return { ok: false, message: "That isn't an account address." };
  const already = await readSeal(fingerprint);
  if (already) return { ok: true, already };
  const server = new rpc.Server(SEAL_RPC);
  try {
    await withTimeout(server.getAccount(holder), "Looking up the account on testnet", 15_000);
  } catch {
    try {
      await withTimeout(server.fundAddress(holder), "Opening the account on testnet (friendbot)", 30_000);
    } catch (e) {
      console.error("friendbot failed", e);
      return { ok: false, message: "Stellar testnet's friendbot didn't open this account on testnet, which the seal transaction needs. Try again in a minute." };
    }
  }
  const c = (await withTimeout(
    contract.Client.from({ contractId: SEAL_CONTRACT, networkPassphrase: SEAL_PASSPHRASE, rpcUrl: SEAL_RPC, publicKey: holder }),
    "Loading the seal contract",
  )) as Sealer;
  const tx = await withTimeout(
    c.seal({ holder, fingerprint: Buffer.from(fingerprint, "hex"), year: 2026, declarations: Buffer.from(declarations) }),
    "Preparing the seal",
  );
  if (tx.simulation && rpc.Api.isSimulationError(tx.simulation)) {
    console.error("seal simulation failed", tx.simulation.error);
    return { ok: false, message: "Stellar testnet refused to simulate the seal transaction. Try again in a minute." };
  }
  if (tx.result.isErr()) {
    const now = await readSeal(fingerprint);
    return now ? { ok: true, already: now } : { ok: false, message: "The seal contract refused these answers (they may be over its size limit)." };
  }
  return { ok: true, xdr: tx.toXdr() };
}

export type SealOutcome = { ok: true; seal: Seal; already: boolean } | { ok: false; message: string };

/** Checks a signed transaction is exactly the seal of `fingerprint` with `declarations`, by `holder`. Returns a problem, or null. */
export function checkSigned(tx: Transaction, holder: string, fingerprint: string, declarations: Uint8Array): string | null {
  if (tx.source !== holder) return `The signed transaction's source is ${tx.source}, not this account: the holder signs as the source.`;
  if (tx.operations.length !== 1) return "The signed transaction must hold the one seal call, nothing else.";
  const op = tx.operations[0];
  if (op.type !== "invokeHostFunction" || op.func.type !== "hostFunctionTypeInvokeContract") return "The signed transaction doesn't call the seal contract.";
  const call = op.func.value as { contractAddress: Parameters<typeof Address.fromScAddress>[0]; functionName: { toString(): string }; args: Parameters<typeof scValToNative>[0][] };
  if (Address.fromScAddress(call.contractAddress).toString() !== SEAL_CONTRACT || call.functionName.toString() !== "seal") return "The signed transaction calls a different contract or function.";
  const [h, f, y, d] = call.args.map((a) => scValToNative(a)) as [unknown, unknown, unknown, unknown];
  const hex = (x: unknown) => (x instanceof Uint8Array ? Buffer.from(x).toString("hex") : "");
  if (h !== holder || hex(f) !== fingerprint || Number(y) !== 2026 || hex(d) !== Buffer.from(declarations).toString("hex")) {
    return "The signed transaction seals something other than these answers. Prepare it again and sign the new one.";
  }
  if (!tx.signatures.length) return "The transaction isn't signed yet.";
  return null;
}

/**
 * Sends a seal transaction the holder signed, after checking it is the seal of these answers, then
 * reads the stored value back from the contract. What it returns is what the contract holds.
 */
export async function submitSeal(signedXdr: string, holder: string, fingerprint: string, declarations: Uint8Array): Promise<SealOutcome> {
  let tx: Transaction;
  try {
    const parsed = TransactionBuilder.fromXdr(signedXdr.trim(), SEAL_PASSPHRASE);
    if (!("operations" in parsed) || "innerTransaction" in parsed) return { ok: false, message: "That's a fee-bump transaction; paste the signed seal transaction itself." };
    tx = parsed;
  } catch {
    return { ok: false, message: "That isn't a transaction XDR for Stellar testnet. Paste the whole signed XDR your wallet returned." };
  }
  const problem = checkSigned(tx, holder, fingerprint, declarations);
  if (problem) return { ok: false, message: problem };

  const existing = await readSeal(fingerprint);
  if (existing) return { ok: true, seal: existing, already: true };

  const server = new rpc.Server(SEAL_RPC);
  const sent = await withTimeout(server.sendTransaction(tx), "Sending the seal");
  if (sent.status === "ERROR" || sent.status === "TRY_AGAIN_LATER") {
    const code = sent.status === "ERROR" ? String((sent.errorResult as { result?: { type?: string } } | undefined)?.result?.type ?? "rejected") : "busy";
    const why =
      code === "txBadAuth" ? "the signature isn't this account's, or it signed for another network (sign for Stellar testnet)" : code === "txBadSeq" || code === "txTooLate" ? "it went stale; prepare it again and sign the new one" : code === "busy" ? "testnet is busy; send it again in a minute" : `testnet rejected it (${code})`;
    return { ok: false, message: `The seal wasn't sent: ${why}.` };
  }
  const done = await withTimeout(server.pollTransaction(sent.hash, { attempts: 20 }), "Waiting for testnet to confirm", 60_000);
  if (done.status !== "SUCCESS") {
    const now = await readSeal(fingerprint);
    if (now) return { ok: true, seal: now, already: true };
    return { ok: false, message: `The seal transaction ${sent.hash} ${done.status === "FAILED" ? "failed on testnet" : "wasn't confirmed yet; reload in a minute to see if it went through"}.` };
  }
  const stored = await readSeal(fingerprint);
  if (!stored) return { ok: false, message: `The seal transaction ${sent.hash} went through, but the contract doesn't show the seal yet. Reload in a few seconds.` };
  return { ok: true, seal: { ...stored, tx: sent.hash }, already: false };
}
