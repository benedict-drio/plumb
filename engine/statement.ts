// Account -> 2026 statement. The only module that talks to the network, through one client.
import { StrKey, extractBaseAddress } from "@stellar/stellar-sdk/base";
import { balancesAt, feesPaid, liveBalances, type Balance, type Effect, type Tx } from "./balances.ts";
import { parseCbnSeries } from "./cbn.ts";
import { classify, type HorizonOp } from "./classify.ts";
import { fingerprint } from "./fingerprint.ts";
import { computeGains } from "./gains.ts";
import { HttpError, makeGetJson, type HttpOptions } from "./http.ts";
import { candlesUrl, parseCandles } from "./prices.ts";
import type { Line, Statement } from "./types.ts";
import { valueLine, type Market } from "./value.ts";

/**
 * The engine's version, part of every fingerprint: a statement can only be reproduced by the engine that
 * computed it. Bumped whenever the same history would produce a different statement.
 */
export const ENGINE_VERSION = "0.3.0";
export const HORIZON = "https://horizon.stellar.org";
export const CBN_NFEM = "https://www.cbn.gov.ng/api/GetAllNFEM_Rates";
// The tax year in Nigerian time: 2026-01-01 00:00 WAT to 2027-01-01 00:00 WAT.
export const YEAR_START = "2025-12-31T23:00:00Z";
export const YEAR_END = "2026-12-31T23:00:00Z";
const MAX_PAGES = 50; // 10,000 operations

export class StatementError extends Error {
  readonly code: "invalid-address" | "not-found" | "too-large" | "source-unavailable";
  constructor(code: StatementError["code"], message: string) {
    super(message);
    this.code = code;
    this.name = "StatementError";
  }
}

/** A G… account, or the G… account behind an M… muxed address. Throws `invalid-address` otherwise. */
export function accountFromInput(input: string): string {
  const s = input.trim().toUpperCase();
  if (StrKey.isValidEd25519PublicKey(s)) return s;
  if (StrKey.isValidMed25519PublicKey(s)) return extractBaseAddress(s);
  throw new StrKeyError(s);
}
const tooLarge = () => new StatementError("too-large", "This account has more than 10,000 operations or effects since 2026 began, more than this build reads in one statement.");

/** Says what is wrong with something that isn't an account address, specifically enough to fix it. */
export function addressProblem(s: string): string {
  if (/^S[A-Z2-7]{55}$/.test(s)) return "That's a secret key, which signs for the account: never paste it anywhere. Plumb needs the public address, which starts with G.";
  if (s.startsWith("C")) return "That's a contract address. Plumb reads accounts: a G… or M… address.";
  if (!/^[GM]/.test(s)) return `A Stellar account address starts with G (or M for a muxed address); this starts with ${s ? `"${s[0]}"` : "nothing"}.`;
  const want = s.startsWith("G") ? 56 : 69;
  if (s.length !== want) return `That's ${s.length} characters; a Stellar ${s.startsWith("G") ? "G…" : "M…"} address is ${want}. Check for a missing or extra character.`;
  return "That isn't a valid Stellar account address: one character is mistyped (its checksum doesn't match).";
}

class StrKeyError extends StatementError {
  constructor(s: string) {
    super(
      "invalid-address",
      addressProblem(s),
    );
  }
}

type Page = { _embedded: { records: HorizonOp[] }; _links: { next: { href: string } } };

export async function buildStatement(input: string, opts: HttpOptions & { horizon?: string; cbnUrl?: string; now?: () => Date } = {}): Promise<Statement> {
  const account = accountFromInput(input);
  const horizon = opts.horizon ?? HORIZON;
  const get = makeGetJson(opts);
  const wrap = async <T>(p: Promise<T>, what: string): Promise<T> => {
    try {
      return await p;
    } catch (e) {
      if (e instanceof HttpError && e.status === 404 && what === "account") throw new StatementError("not-found", "No account with this address exists on Stellar mainnet.");
      throw new StatementError("source-unavailable", `${what === "account" ? "Horizon" : what} didn't answer (${e instanceof Error ? e.message : "error"}). Nothing was computed from partial data; try again in a minute.`);
    }
  };

  const [root, acct] = await Promise.all([
    wrap(get<Record<string, unknown>>(`${horizon}/`), "Horizon"),
    wrap(get<{ balances: Balance[] }>(`${horizon}/accounts/${account}`), "account"),
  ]);

  // Operations, oldest first, to now: the year's become lines; later ones are still needed to rebuild balances.
  const ops: HorizonOp[] = [];
  const later: HorizonOp[] = [];
  let url = `${horizon}/accounts/${account}/operations?order=asc&limit=200&include_failed=false`;
  let pages = 0;
  for (;;) {
    if (++pages > MAX_PAGES) throw tooLarge();
    const page = await wrap(get<Page>(url), "Horizon");
    const recs = page._embedded.records;
    for (const o of recs) {
      if (o.created_at >= YEAR_END) later.push(o);
      else if (o.created_at >= YEAR_START) ops.push(o);
    }
    if (recs.length < 200) break;
    url = page._links.next.href;
  }

  // Effects and transactions since the year began, newest first: they rebuild the opening balances
  // (live minus everything since, plus fees), and the transactions carry the fees paid.
  const since = async <T extends { created_at: string }>(path: string): Promise<T[]> => {
    const out: T[] = [];
    let u = `${horizon}/accounts/${account}/${path}`;
    for (let p = 0; ; p++) {
      if (p >= MAX_PAGES) throw tooLarge();
      const page = await wrap(get<{ _embedded: { records: T[] }; _links: { next: { href: string } } }>(u), "Horizon");
      const recs = page._embedded.records;
      out.push(...recs.filter((r) => r.created_at >= YEAR_START));
      if (recs.length < 200 || recs[recs.length - 1].created_at < YEAR_START) break;
      u = page._links.next.href;
    }
    return out;
  };
  const [effects, txs] = await Promise.all([
    since<Effect>("effects?order=desc&limit=200"),
    since<Tx>("transactions?order=desc&limit=200&include_failed=true"),
  ]);
  const firstOp = ops[0];

  // Coverage: complete if Horizon's oldest ledger predates the year, or the account was created inside the window.
  const elder = Number(root.history_elder_ledger);
  const elderLedger = await wrap(get<Record<string, unknown>>(`${horizon}/ledgers/${elder}`), "Horizon");
  const createdHere = firstOp?.type === "create_account" && (firstOp as Record<string, unknown>).account === account;
  const complete = String(elderLedger.closed_at) <= YEAR_START || createdHere;

  // Market data: the CBN series and the year's XLM/USDC daily candles (≤ 2 pages).
  const [cbnRows, candles] = await Promise.all([
    wrap(get(opts.cbnUrl ?? CBN_NFEM), "The CBN rates API"),
    (async () => {
      const recs: unknown[] = [];
      let u = candlesUrl(horizon, Date.parse(YEAR_START) - 3_600_000, Date.parse(YEAR_END) + 3_600_000);
      for (let i = 0; i < 3; i++) {
        const p = await wrap(get<{ _embedded: { records: unknown[] }; _links: { next: { href: string } } }>(u), "Horizon");
        recs.push(...p._embedded.records);
        if (p._embedded.records.length < 200) break;
        u = p._links.next.href;
      }
      return recs;
    })(),
  ]);
  const market: Market = { cbn: parseCbnSeries(cbnRows), prices: parseCandles(candles) };

  const valued: Line[] = ops.map((o) => classify(o, account)).filter((l): l is Line => l !== null).map((l) => valueLine(l, market));

  // Opening balances: only when Horizon's history reaches the year's start.
  const live = liveBalances(acct.balances);
  const ownPath = new Set(
    [...ops, ...later].filter((o) => o.type.startsWith("path_payment") && ((o as Record<string, unknown>).from ?? (o as Record<string, unknown>).source_account) === account).map((o) => o.id),
  );
  const opening = complete ? balancesAt(live, effects, txs, account, YEAR_START, ownPath) : null;
  const fees = feesPaid(txs, account, YEAR_START, YEAR_END);
  const g = computeGains(valued, fees, opening, live, market);
  const lines = g.lines;
  const proceedsKobo = lines.reduce((s, l) => s + (l.proceeds?.kobo ?? 0n), 0n);
  const flagged = lines.filter((l) => l.flags.length || l.proceeds?.kind === "flagged" || l.gain?.kind === "flagged").length;

  const body = {
    engine: ENGINE_VERSION,
    account,
    year: 2026 as const,
    lines,
    totals: { proceedsKobo, gainsKobo: g.gainsKobo, lossesKobo: g.lossesKobo, unknownGains: g.unknownGains, flagged, lines: lines.length },
    fees: g.fees,
    coverage: {
      from: YEAR_START,
      to: YEAR_END,
      complete,
    },
  };
  return { ...body, readAt: (opts.now?.() ?? new Date()).toISOString(), readLedger: Number(root.history_latest_ledger) || null, fingerprint: await fingerprint(body) };
}
