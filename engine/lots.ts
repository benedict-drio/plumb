// FIFO cost base (Circular 2026/21 ¶9.3.3(3)) and dollar-referenced gains (¶9.1). Pure: no network.
//
// Holdings are lots per asset: a quantity in stroops and its dollar cost, or null when the cost isn't
// known (held before 2026, or received without a classification). A disposal consumes the oldest lots
// first. Its dollar gain is proceeds minus the consumed cost (¶9.1.2 Step 3), converted to naira at
// the CBN rate on the disposal date (Step 4), rounded half up to the kobo once.
import { add, div, mul, q, sub, toKobo, type Q } from "./q.ts";
import type { Flag, Source } from "./types.ts";

export type AssetKey = string; // "XLM" or "CODE:ISSUER"

/** Why a lot's cost is what it is: shown on the statement next to the gain it feeds. */
export type CostOrigin =
  | "swap" // ¶9.1.2 Step 1b / ¶9.3.2: the dollar FMV of the swap on its date
  | "borrow" // received under a loan (¶7.2.6): valued at receipt (D-011)
  | "opening" // held at 1 January 2026: cost not read (before the statement's history)
  | "receipt" // received from another account, unclassified: cost unknown
  | "unrecognised" // moved by a contract Plumb doesn't classify: cost unknown
  | "declared"; // the holder declared what was paid (engine/declare.ts): ¶9.3.1 at the CBN rate of that date

/** `seq` is the acquisition order: FIFO takes the lowest first, and a returned deposit keeps its place. */
export type Lot = { stroops: bigint; costUsd: Q | null; origin: CostOrigin; ref: string; seq: number; src?: Source[]; flags?: Flag[] };
/** A lot held at the year's start, as the holder declared it (oldest first). */
export type OpeningLot = { stroops: bigint; costUsd: Q; src: Source[]; flags: Flag[] };

export type LotEvent =
  // `key` set: the event happens inside that protocol position instead of the wallet.
  | { kind: "acquire"; asset: AssetKey; stroops: bigint; costUsd: Q | null; origin: CostOrigin; ref: string; key?: string; src?: Source[]; flags?: Flag[] }
  | { kind: "dispose"; asset: AssetKey; stroops: bigint; proceedsUsd: Q | null; rate: Q | null; ref: string; key?: string }
  | { kind: "remove"; asset: AssetKey; stroops: bigint; ref: string; key?: string } // sent, fee, repay: leaves holdings, no gain
  | { kind: "park"; asset: AssetKey; stroops: bigint; key: string; ref: string } // deposit into a protocol
  | { kind: "unpark"; asset: AssetKey; stroops: bigint; key: string; ref: string }; // withdrawal from it

export type Gain = {
  ref: string;
  /** Dollar cost of the units disposed, or null when any of them has an unknown cost or holdings ran short. */
  costUsd: Q | null;
  gainUsd: Q | null;
  gainKobo: bigint | null;
  /** Why the cost is unknown: the origins of the unknown-cost lots consumed, and "short" if holdings ran out. */
  unknown: (CostOrigin | "short")[];
  origins: CostOrigin[];
  /** Refs of the lots consumed: where the cost came from. */
  refs: string[];
  /** Sources and flags the consumed lots carry (a declared cost: its CBN rate, and `holder-declared`). */
  src: Source[];
  flags: Flag[];
};

/** Takes `stroops` from the front of `lots` (FIFO); returns what was taken and the shortfall. */
function take(lots: Lot[], stroops: bigint): { taken: Lot[]; short: bigint } {
  const taken: Lot[] = [];
  let need = stroops;
  while (need > 0n && lots.length) {
    const lot = lots[0];
    if (lot.stroops <= need) {
      taken.push(lots.shift()!);
      need -= lot.stroops;
    } else {
      // Split: cost is apportioned by quantity, exactly.
      const part = lot.costUsd ? mul(lot.costUsd, q(need, lot.stroops)) : null;
      taken.push({ ...lot, stroops: need, costUsd: part });
      lots[0] = { ...lot, stroops: lot.stroops - need, costUsd: lot.costUsd && part ? sub(lot.costUsd, part) : null };
      need = 0n;
    }
  }
  return { taken, short: need };
}

export type LotResult = { gains: Map<string, Gain>; holdings: Map<AssetKey, Lot[]>; parked: Map<string, Lot[]> };

/**
 * Replays events in order. `opening` seeds each asset's first lot (held at the year's start), with an
 * unknown cost unless `declared` gives that holding's lots (which must add up to it: declare.ts checks).
 */
export function replay(events: LotEvent[], opening: Map<AssetKey, bigint> = new Map(), declared: Map<AssetKey, OpeningLot[]> = new Map()): LotResult {
  const holdings = new Map<AssetKey, Lot[]>();
  const parked = new Map<string, Lot[]>();
  const gains = new Map<string, Gain>();
  const lotsOf = (a: AssetKey) => holdings.get(a) ?? (holdings.set(a, []), holdings.get(a)!);
  const posOf = (key: string, a: AssetKey) => parked.get(`${key}|${a}`) ?? (parked.set(`${key}|${a}`, []), parked.get(`${key}|${a}`)!);
  const where = (a: AssetKey, key?: string) => (key ? posOf(key, a) : lotsOf(a));
  let seq = 0;
  const insert = (lots: Lot[], lot: Lot) => {
    const i = lots.findIndex((l) => l.seq > lot.seq);
    if (i < 0) lots.push(lot);
    else lots.splice(i, 0, lot);
  };
  for (const [a, s] of opening) {
    if (s <= 0n) continue;
    const lots = declared.get(a);
    if (lots && lots.reduce((t, l) => t + l.stroops, 0n) === s) {
      lots.forEach((l, i) => lotsOf(a).push({ stroops: l.stroops, costUsd: l.costUsd, origin: "declared", ref: `opening:${a}#${i + 1}`, seq: seq++, src: l.src, flags: l.flags }));
    } else lotsOf(a).push({ stroops: s, costUsd: null, origin: "opening", ref: "opening", seq: seq++ });
  }

  for (const e of events) {
    switch (e.kind) {
      case "acquire":
        if (e.stroops > 0n) where(e.asset, e.key).push({ stroops: e.stroops, costUsd: e.costUsd, origin: e.origin, ref: e.ref, seq: seq++, src: e.src, flags: e.flags });
        break;
      case "remove":
        take(where(e.asset, e.key), e.stroops);
        break;
      case "park": {
        const { taken } = take(lotsOf(e.asset), e.stroops);
        for (const l of taken) insert(posOf(e.key, e.asset), l);
        break;
      }
      case "unpark": {
        const { taken, short } = take(posOf(e.key, e.asset), e.stroops);
        // A deposit is not a disposal (¶10.2(1)): the units come back with their cost and their place in FIFO order.
        for (const l of taken) insert(lotsOf(e.asset), l);
        // More came back than went in: interest or rewards, with no known cost (the line is flagged).
        if (short > 0n) lotsOf(e.asset).push({ stroops: short, costUsd: null, origin: "receipt", ref: e.ref, seq: seq++ });
        break;
      }
      case "dispose": {
        const { taken, short } = take(where(e.asset, e.key), e.stroops);
        const unknown: Gain["unknown"] = [...new Set(taken.filter((l) => !l.costUsd).map((l) => l.origin))];
        // Short in a protocol position: units deposited before 2026, so their cost isn't read. Short in the wallet: an accounting gap.
        if (short > 0n) unknown.push(e.key ? "opening" : "short");
        const costUsd = unknown.length ? null : taken.reduce((s, l) => add(s, l.costUsd!), q(0n));
        const gainUsd = costUsd && e.proceedsUsd ? sub(e.proceedsUsd, costUsd) : null;
        const gainKobo = gainUsd && e.rate ? toKobo(mul(gainUsd, e.rate)) : null;
        const src = taken.flatMap((l) => l.src ?? []).filter((x, i, all) => all.findIndex((y) => JSON.stringify(y) === JSON.stringify(x)) === i);
        const flags = [...new Set(taken.flatMap((l) => l.flags ?? []))];
        gains.set(e.ref, { ref: e.ref, costUsd, gainUsd, gainKobo, unknown, origins: [...new Set(taken.map((l) => l.origin))], refs: [...new Set(taken.map((l) => l.ref))], src, flags });
        break;
      }
    }
  }
  return { gains, holdings, parked };
}

/** Units held of an asset after a replay. */
export const held = (r: LotResult, a: AssetKey) => (r.holdings.get(a) ?? []).reduce((s, l) => s + l.stroops, 0n);

/** The dollar price per unit a lot was acquired at (for display). */
export const unitCost = (l: Lot): Q | null => (l.costUsd ? div(l.costUsd, q(l.stroops, 10_000_000n)) : null);
