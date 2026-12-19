// USD prices from the Stellar DEX: Horizon `trade_aggregations`, daily candles of XLM against Circle's
// USDC. Labelled everywhere "pending the NRS approved-aggregator list" (¶9.2(2); the list isn't
// published). A day with no trades has no candle, and its lines are flagged `no-price`, never estimated.
import { q, type Q } from "./q.ts";
import type { Source } from "./types.ts";

export const USDC_ISSUER = "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN";
export const PAIR = "XLM/USDC";
const DAY = 86_400_000;

export function candlesUrl(horizon: string, fromMs: number, toMs: number): string {
  const p = new URLSearchParams({
    base_asset_type: "native",
    counter_asset_type: "credit_alphanum4",
    counter_asset_code: "USDC",
    counter_asset_issuer: USDC_ISSUER,
    resolution: String(DAY),
    start_time: String(fromMs),
    end_time: String(toMs),
    order: "asc",
    limit: "200",
  });
  return `${horizon}/trade_aggregations?${p}`;
}

export type DayPrice = { date: string; close: string; closeQ: Q; trades: number };

/** Records from one or more `trade_aggregations` pages to a date-keyed map. Skips malformed rows. */
export function parseCandles(records: unknown[]): Map<string, DayPrice> {
  const out = new Map<string, DayPrice>();
  for (const r of records) {
    if (typeof r !== "object" || r === null) continue;
    const c = r as { timestamp?: string; close?: string; close_r?: { n?: string; d?: string }; trade_count?: string };
    const ts = Number(c.timestamp);
    if (!Number.isFinite(ts) || !c.close || !c.close_r?.n || !c.close_r?.d) continue;
    const trades = Number(c.trade_count ?? 0);
    if (trades <= 0) continue;
    const date = new Date(ts).toISOString().slice(0, 10);
    out.set(date, { date, close: c.close, closeQ: q(BigInt(c.close_r.n), BigInt(c.close_r.d)), trades });
  }
  return out;
}

/** The day's closing price (USD per XLM) and the source a line cites, or null: `no-price`. */
export function xlmUsdFor(prices: Map<string, DayPrice>, date: string): { usdPerXlm: Q; source: Source } | null {
  const p = prices.get(date);
  if (!p) return null;
  return {
    usdPerXlm: p.closeQ,
    source: { kind: "price", source: "stellar-dex", pair: PAIR, interval: "1d", start: `${date}T00:00:00Z`, close: p.close },
  };
}
