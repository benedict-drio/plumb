// The app's one door to the engine. Server only: Horizon and the CBN are never called from the browser.
import { cacheLife } from "next/cache";
import { memoryCache } from "../../engine/http";
import { StatementError, accountFromInput, buildStatement } from "../../engine/statement";
import type { Statement } from "../../engine/types";

// One process-wide cache for raw responses (Horizon pages, the CBN series, candles), so a reload or a
// second statement doesn't hit public infrastructure again for five minutes.
const responses = memoryCache(5 * 60_000);

export type StatementResult =
  | { ok: true; statement: Statement }
  | { ok: false; code: StatementError["code"]; message: string };

/** Validates without network: the page can answer a mistyped address at once. */
export function checkAddress(input: string): { ok: true; account: string } | { ok: false; message: string } {
  try {
    return { ok: true, account: accountFromInput(input) };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "That isn't a valid Stellar address." };
  }
}

// Errors cross the cache boundary as values: a thrown error loses its code in production.
export async function getStatement(account: string): Promise<StatementResult> {
  "use cache";
  let result: StatementResult;
  try {
    result = { ok: true, statement: await buildStatement(account, { cache: responses }) };
  } catch (e) {
    if (e instanceof StatementError) result = { ok: false, code: e.code, message: e.message };
    else result = { ok: false, code: "source-unavailable", message: "Something failed while reading this account. Nothing was computed from partial data; try again in a minute." };
  }
  // One cacheLife per invocation: a statement keeps for minutes; an unavailable source is retried soon.
  if (!result.ok && result.code === "source-unavailable") cacheLife("seconds");
  else cacheLife("minutes");
  return result;
}
