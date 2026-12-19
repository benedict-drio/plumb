// The app's one door to the engine. Server only: Horizon and the CBN are never called from the browser.
import { cacheLife } from "next/cache";
import { memoryCache } from "../../engine/http";
import { StatementError, accountFromInput, buildStatement } from "../../engine/statement";
import type { Statement } from "../../engine/types";

// One process-wide cache for raw responses (Horizon pages, the CBN series, candles), so a reload or a
// second statement doesn't hit public infrastructure again for five minutes.
const responses = memoryCache(5 * 60_000);

/** Names this server instance in the logs, so a statement served without being computed can be seen to come from the shared cache. */
export const INSTANCE = crypto.randomUUID().slice(0, 8);

export type StatementResult =
  | { ok: true; statement: Statement }
  | { ok: false; code: StatementError["code"]; message: string };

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
// "use cache: remote": the computed statement is shared by every server instance (on Vercel, the Runtime
// Cache of the region), so a cold instance serves it instead of reading the whole year from Horizon again.
export async function getStatement(account: string): Promise<StatementResult> {
  "use cache: remote";
  const started = Date.now();
  let result: StatementResult;
  try {
    result = { ok: true, statement: await buildStatement(account, { cache: responses }) };
  } catch (e) {
    if (e instanceof StatementError) result = { ok: false, code: e.code, message: e.message };
    else result = { ok: false, code: "source-unavailable", message: "Something failed while reading this account. Nothing was computed from partial data; try again in a minute." };
  }
  console.log(JSON.stringify({ event: "statement-computed", account: `${account.slice(0, 5)}…${account.slice(-4)}`, ok: result.ok, ms: Date.now() - started, instance: INSTANCE }));
  // One cacheLife per invocation. An unavailable source is retried soon. A statement is refreshed in the
  // background at most every five minutes (Horizon is public infrastructure) and dropped after an hour unused.
  if (!result.ok && result.code === "source-unavailable") cacheLife("seconds");
  else cacheLife({ stale: 300, revalidate: 300, expire: 3600 });
  return result;
}

/** The public example (D-010): XOXNO's Accumulator, an account XOXNO publishes under its own name. */
export const EXAMPLE = { account: "GAVWFZK5BGCGBWH4O2CXAHXVRIYVAMGCTZJ24IPLVNLT2WQ2LJBDEEBP", name: "XOXNO Accumulator", publisher: "xoxno.com" } as const;

// The home page's example, cached in the page itself ("use cache"), so the statement is in the first HTML.
// It is re-read in the background at most hourly; the page says when it was read.
export async function getExample(): Promise<StatementResult> {
  "use cache";
  let result: StatementResult;
  try {
    result = { ok: true, statement: await buildStatement(EXAMPLE.account, { cache: responses }) };
  } catch (e) {
    if (e instanceof StatementError) result = { ok: false, code: e.code, message: e.message };
    else result = { ok: false, code: "source-unavailable", message: "Horizon or the CBN didn't answer, so nothing was computed." };
  }
  if (!result.ok) cacheLife("seconds");
  else cacheLife({ stale: 300, revalidate: 3600, expire: 86400 });
  return result;
}
