// Value a disposal line in naira: dollar FMV (¶9.1.2) × the CBN NFEM rate on the disposal date (¶9.1),
// rounded half up to the kobo once. Every result is a Figure: traced, or flagged with its reason.
import { rateForDate, type CbnRate } from "./cbn.ts";
import { figure } from "./figure.ts";
import { xlmUsdFor, type DayPrice, USDC_ISSUER } from "./prices.ts";
import { fromStroops, mul, parseDecimal, q, toKobo, type Q } from "./q.ts";
import type { Flag, Line, Move, Source } from "./types.ts";

export type Market = { prices: Map<string, DayPrice>; cbn: CbnRate[] };

/** The calendar date in Nigeria (WAT, UTC+1): the "disposal date" the CBN rate is taken for. */
export const watDate = (iso: string) => new Date(Date.parse(iso) + 3_600_000).toISOString().slice(0, 10);
const utcDate = (iso: string) => iso.slice(0, 10);

const isUsdc = (m: Move) => m.asset.code === "USDC" && m.asset.issuer === USDC_ISSUER;
const isXlm = (m: Move) => m.asset.issuer === null;

/** Dollar FMV of a move on a date, with its source, or null (no price). */
export function usdOf(m: Move, at: string, market: Market): { usd: Q; source: Source } | null {
  if (isUsdc(m)) return { usd: fromStroops(m.stroops), source: { kind: "peg", asset: "USDC" } };
  if (isXlm(m)) {
    const p = xlmUsdFor(market.prices, utcDate(at));
    return p ? { usd: mul(fromStroops(m.stroops), p.usdPerXlm), source: p.source } : null;
  }
  return null;
}

/**
 * What a swap's proceeds are measured by: the dollar FMV of the asset received (¶9.1.2(b)). When either
 * leg is USDC, the trade itself fixes that value: the USDC leg at its peg (¶9.5(1)). Otherwise the
 * received asset at the day's Stellar DEX close (D-008).
 */
function measured(l: Line): Move | undefined {
  // A payment the holder declared (¶7.1 #5): the units given, at their market value that day.
  if (l.kind === "sent" && l.declared?.kind === "payment") return l.moves.find((m) => m.dir === "out");
  if (l.kind !== "swap") return undefined;
  // A swap inside a protocol position is measured on its own legs, never on wallet moves beside it.
  const legs = l.moves.some((m) => m.where === "position") ? l.moves.filter((m) => m.where === "position") : l.moves;
  return legs.find(isUsdc) ?? legs.find((m) => m.dir === "in");
}

export function valueLine(l: Line, market: Market): Line {
  if (l.treatment !== "disposal") return l;
  const m = measured(l);
  const tx: Source = { kind: "tx", hash: l.tx, op: l.id };
  if (!m) return { ...l, proceeds: figure(null, [tx], ["not-yet-classified"]) };
  const flags: Flag[] = l.declared ? ["holder-declared"] : [];
  const sources: Source[] = [tx];
  const v = usdOf(m, l.at, market);
  if (!v) return { ...l, proceeds: figure(null, [tx], [...flags, "no-price"]) };
  sources.push(v.source);
  const rate = rateForDate(market.cbn, watDate(l.at));
  if (!rate) return { ...l, usd: v.usd, proceeds: figure(null, sources, [...flags, "no-cbn-rate-that-day"]) };
  if (!rate.exact) flags.push("no-cbn-rate-that-day");
  sources.push({ kind: "cbn", date: rate.date, rate: rate.rate });
  const kobo = toKobo(mul(v.usd, parseDecimal(rate.rate)));
  // A stablecoin given up is measured against its peg (¶9.5(1)).
  const para = l.kind === "swap" && l.moves.some((x) => x.dir === "out" && isUsdc(x) && (x.where === "position" || !l.moves.some((y) => y.where === "position"))) ? "9.5(1)" : l.para;
  return { ...l, para, usd: v.usd, proceeds: figure(kobo, sources, flags) };
}

export const ZERO = q(0n);
