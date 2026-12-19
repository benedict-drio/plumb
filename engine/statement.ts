// Account -> 2026 statement. The only module that talks to the network, through one client.
import { StrKey, extractBaseAddress } from "@stellar/stellar-sdk/base";
import { parseCbnSeries } from "./cbn";
import { classify, type HorizonOp } from "./classify";
import { fingerprint } from "./fingerprint";
import { HttpError, makeGetJson, type HttpOptions } from "./http";
import { candlesUrl, parseCandles } from "./prices";
import type { Line, Statement } from "./types";
import { valueLine, type Market } from "./value";

export const HORIZON = "https://horizon.stellar.org";
export const CBN_NFEM = "https://www.cbn.gov.ng/api/GetAllNFEM_Rates";
// The tax year in Nigerian time: 2026-01-01 00:00 WAT to 2027-01-01 00:00 WAT.
export const YEAR_START = "2025-12-31T23:00:00Z";
export const YEAR_END = "2026-12-31T23:00:00Z";
const MAX_PAGES = 50; // 10,000 operations

export class StatementError extends Error {
  constructor(
    readonly code: "invalid-address" | "not-found" | "too-large" | "source-unavailable",
    message: string,
  ) {
    super(message);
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
class StrKeyError extends StatementError {
  constructor(s: string) {
    super(
      "invalid-address",
      s.startsWith("C") ? "That's a contract address. Plumb reads accounts: a G… or M… address." : "That isn't a valid Stellar account address (G… or M…). Check for a missing or mistyped character.",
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

  const [root] = await Promise.all([
    wrap(get<Record<string, unknown>>(`${horizon}/`), "Horizon"),
    wrap(get(`${horizon}/accounts/${account}`), "account"),
  ]);

  // Operations, oldest first, until the end of the tax year.
  const ops: HorizonOp[] = [];
  let url = `${horizon}/accounts/${account}/operations?order=asc&limit=200&include_failed=false`;
  let pages = 0;
  for (;;) {
    if (++pages > MAX_PAGES) throw new StatementError("too-large", "This account has more than 10,000 operations, more than this build reads in one statement.");
    const page = await wrap(get<Page>(url), "Horizon");
    const recs = page._embedded.records;
    ops.push(...recs.filter((o) => o.created_at >= YEAR_START && o.created_at < YEAR_END));
    if (recs.length < 200 || recs[recs.length - 1].created_at >= YEAR_END) break;
    url = page._links.next.href;
  }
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

  const lines: Line[] = ops.map((o) => classify(o, account)).filter((l): l is Line => l !== null).map((l) => valueLine(l, market));
  const proceedsKobo = lines.reduce((s, l) => s + (l.proceeds?.kobo ?? 0n), 0n);
  const flagged = lines.filter((l) => l.flags.length || l.proceeds?.kind === "flagged").length;

  const body = {
    account,
    year: 2026 as const,
    lines,
    totals: { proceedsKobo, flagged, lines: lines.length },
    coverage: {
      from: YEAR_START,
      to: YEAR_END,
      complete,
    },
  };
  return { ...body, readAt: (opts.now?.() ?? new Date()).toISOString(), readLedger: Number(root.history_latest_ledger) || null, fingerprint: await fingerprint(body) };
}
