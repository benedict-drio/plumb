// The app's one door to the engine. Server only: Horizon and the CBN are never called from the browser.
import { cacheLife } from "next/cache";
import { memoryCache } from "../../engine/http";
import { DeclarationError, parse, type Declarations } from "../../engine/declare";
import { StatementError, accountFromInput, finish, readBasis, type Basis } from "../../engine/statement";
import type { Seal, Statement } from "../../engine/types";
import { readLatest } from "./seal";

// One process-wide cache for raw responses (Horizon pages, the CBN series, candles), so a reload or a
// second statement doesn't hit public infrastructure again for five minutes.
const responses = memoryCache(5 * 60_000);

/** Names this server instance in the logs, so a statement served without being computed can be seen to come from the shared cache. */
export const INSTANCE = crypto.randomUUID().slice(0, 8);

export type StatementResult =
  | { ok: true; statement: Statement }
  | { ok: false; code: StatementError["code"]; message: string };
type BasisResult = { ok: true; basis: Basis } | { ok: false; code: StatementError["code"]; message: string };

/** Stands in for a pasted secret key on its way to the statement page, so the key itself never reaches a URL, a log or the browser's history. */
export const SECRET_MARK = "-secret-key";

/** Validates without network: the page can answer a mistyped address at once. */
export function checkAddress(input: string): { ok: true; account: string } | { ok: false; message: string } {
  try {
    return { ok: true, account: accountFromInput(input) };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "That isn't a valid Stellar address." };
  }
}

// Errors cross the cache boundary as values: a thrown error loses its code in production.
// "use cache: remote": what was read for the account is shared by every server instance (on Vercel, the
// Runtime Cache of the region), so a cold instance serves it instead of reading the whole year from
// Horizon again. The holder's answers are applied after, per request (engine `finish`: pure and fast).
async function getBasis(account: string): Promise<BasisResult> {
  "use cache: remote";
  const started = Date.now();
  let result: BasisResult;
  try {
    result = { ok: true, basis: await readBasis(account, { cache: responses }) };
  } catch (e) {
    if (e instanceof StatementError) result = { ok: false, code: e.code, message: e.message };
    else result = { ok: false, code: "source-unavailable", message: "Something failed while reading this account. Nothing was computed from partial data; try again in a minute." };
  }
  console.log(JSON.stringify({ event: "statement-read", account: `${account.slice(0, 5)}…${account.slice(-4)}`, ok: result.ok, ms: Date.now() - started, instance: INSTANCE }));
  // One cacheLife per invocation. An unavailable source is retried soon. A statement is refreshed in the
  // background at most every five minutes (Horizon is public infrastructure) and dropped after an hour unused.
  if (!result.ok && result.code === "source-unavailable") cacheLife("seconds");
  else cacheLife({ stale: 300, revalidate: 300, expire: 3600 });
  return result;
}

async function complete(basis: BasisResult, declarations: Declarations | null): Promise<StatementResult> {
  if (!basis.ok) return basis;
  try {
    return { ok: true, statement: await finish(basis.basis, declarations) };
  } catch (e) {
    if (e instanceof StatementError) return { ok: false, code: e.code, message: e.message };
    throw e;
  }
}

/** The account's statement with the given answers (none: computed from the chain alone). */
export async function getStatement(account: string, declarations: Declarations | null = null): Promise<StatementResult> {
  return complete(await getBasis(account), declarations);
}

/** The holder's latest seal, through a short cache; `ok: false` when the contract didn't answer. */
async function latestSeal(account: string): Promise<{ ok: true; seal: Seal | null } | { ok: false }> {
  "use cache";
  cacheLife("seconds");
  try {
    return { ok: true, seal: await readLatest(account) };
  } catch (e) {
    console.error("latest seal read failed", e);
    return { ok: false };
  }
}

/** How long a statement page waits for the seal contract before showing the statement without the holder's answers. */
const SEAL_WAIT_MS = 2_500;

export type Answered = StatementResult & {
  /** The holder's latest seal: its answers are applied. Null when there is none; "unread" when testnet didn't answer in time. */
  seal: Seal | null | "unread";
  /** The sealed answers no longer fit the account's statement (they are then left out). */
  stale?: string;
};

/**
 * The statement as the holder answered it: with the answers of the holder's latest seal, when there is
 * one. Whether it still has the sealed fingerprint is for the page to say (the account may have moved).
 */
export async function getHolderStatement(account: string): Promise<Answered> {
  const [basis, latest] = await Promise.all([
    getBasis(account),
    Promise.race([latestSeal(account), new Promise<{ ok: false }>((done) => setTimeout(() => done({ ok: false }), SEAL_WAIT_MS))]),
  ]);
  if (!latest.ok) return { ...(await complete(basis, null)), seal: "unread" };
  const seal = latest.seal && latest.seal.holder === account ? latest.seal : null;
  if (!seal) return { ...(await complete(basis, null)), seal: null };
  let decl: Declarations | null = null;
  try {
    decl = parse(seal.declarations);
  } catch (e) {
    return { ...(await complete(basis, null)), seal, stale: e instanceof DeclarationError ? e.message : "The sealed answers can't be read." };
  }
  const r = await complete(basis, decl);
  if (!r.ok && r.code === "invalid-answers") return { ...(await complete(basis, null)), seal, stale: r.message };
  return { ...r, seal };
}

/** The public example (D-010): XOXNO's Accumulator, an account XOXNO publishes under its own name. */
export const EXAMPLE = { account: "GAVWFZK5BGCGBWH4O2CXAHXVRIYVAMGCTZJ24IPLVNLT2WQ2LJBDEEBP", name: "XOXNO Accumulator", publisher: "xoxno.com" } as const;

// The home page's example, cached in the page itself ("use cache"), so the statement is in the first HTML.
// It is re-read in the background at most hourly; the page says when it was read.
export async function getExample(): Promise<StatementResult> {
  "use cache";
  let result: StatementResult;
  try {
    result = { ok: true, statement: await finish(await readBasis(EXAMPLE.account, { cache: responses }), null) };
  } catch (e) {
    if (e instanceof StatementError) result = { ok: false, code: e.code, message: e.message };
    else result = { ok: false, code: "source-unavailable", message: "Horizon or the CBN didn't answer, so nothing was computed." };
  }
  if (!result.ok) cacheLife("seconds");
  else cacheLife({ stale: 300, revalidate: 3600, expire: 86400 });
  return result;
}
