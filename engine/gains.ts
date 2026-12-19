// Lines + fees + opening balances -> each disposal's gain, by FIFO (¶9.3.3(3)) in dollars (¶9.1), and the
// year's totals. Pure: no network. How each line moves holdings is in DECISIONS D-011.
import { keyOf } from "./balances.ts";
import { declaredCost } from "./declare.ts";
import { figure } from "./figure.ts";
import { replay, held, type AssetKey, type LotEvent, type OpeningLot } from "./lots.ts";
import { parseDecimal, type Q } from "./q.ts";
import type { Fees, Flag, Line, Move, Source } from "./types.ts";
import { usdOf, type Market } from "./value.ts";

export const assetKey = (m: Move): AssetKey => (m.asset.issuer === null ? "XLM" : keyOf("credit", m.asset.code, m.asset.issuer));

export type Fee = { tx: string; at: string; stroops: bigint; failed: boolean };

/** The CBN rate a disposal's proceeds were converted at (from its sources). */
function rateOf(l: Line): Q | null {
  const s = l.proceeds?.sources.find((x) => x.kind === "cbn");
  return s && s.kind === "cbn" ? parseDecimal(s.rate) : null;
}

function eventsFor(l: Line, market: Market): LotEvent[] {
  const outs = l.moves.filter((m) => m.dir === "out");
  const ins = l.moves.filter((m) => m.dir === "in");
  const ref = l.id;
  const key = l.position ?? l.protocol ?? "protocol";
  switch (l.kind) {
    case "swap": {
      // Legs inside a protocol position (XOXNO repay_debt_with_collateral) dispose and acquire there.
      const pos = l.moves.some((m) => m.where === "position");
      const legOut = outs.filter((m) => (m.where === "position") === pos);
      const legIn = ins.filter((m) => (m.where === "position") === pos);
      const k = pos ? key : undefined;
      // One asset given up carries the proceeds; a second one would need an allocation the circular doesn't give.
      const ev: LotEvent[] = legOut.map((m, i) => ({ kind: "dispose", asset: assetKey(m), stroops: m.stroops, proceedsUsd: legOut.length === 1 ? l.usd : null, rate: rateOf(l), ref: i === 0 ? ref : `${ref}#${i}`, key: k }));
      // What was received costs the swap's dollar value (¶9.1.2 Step 1b, ¶9.3.2).
      for (const m of legIn) ev.push({ kind: "acquire", asset: assetKey(m), stroops: m.stroops, costUsd: legIn.length === 1 ? l.usd : null, origin: "swap", ref, key: k });
      if (pos) {
        // Wallet moves beside the swap come out of (or go into) the position; what was received and not
        // returned to the wallet repaid the debt (¶7.2.6).
        const back = new Map<AssetKey, bigint>();
        for (const m of l.moves.filter((x) => x.where !== "position")) {
          ev.push(m.dir === "in" ? { kind: "unpark", asset: assetKey(m), stroops: m.stroops, key, ref } : { kind: "park", asset: assetKey(m), stroops: m.stroops, key, ref });
          if (m.dir === "in") back.set(assetKey(m), (back.get(assetKey(m)) ?? 0n) + m.stroops);
        }
        for (const m of legIn) {
          const repaid = m.stroops - (back.get(assetKey(m)) ?? 0n);
          if (repaid > 0n) ev.push({ kind: "remove", asset: assetKey(m), stroops: repaid, ref, key });
        }
      }
      return ev;
    }
    case "deposit":
      return outs.map((m) => ({ kind: "park", asset: assetKey(m), stroops: m.stroops, key, ref }));
    case "withdraw":
      return ins.map((m) => ({ kind: "unpark", asset: assetKey(m), stroops: m.stroops, key, ref }));
    case "borrow":
      // Borrowed units are valued at receipt (D-011); a later disposal of them measures its gain from there.
      return ins.map((m) => ({ kind: "acquire", asset: assetKey(m), stroops: m.stroops, costUsd: usdOf(m, l.at, market)?.usd ?? null, origin: "borrow", ref }));
    case "sent":
      // A payment the holder declared is a disposal (¶7.1 #5); to their own wallet or a gift, the units just leave.
      if (l.declared?.kind === "payment")
        return outs.map((m, i): LotEvent => ({ kind: "dispose", asset: assetKey(m), stroops: m.stroops, proceedsUsd: outs.length === 1 ? l.usd : null, rate: rateOf(l), ref: i === 0 ? ref : `${ref}#${i}` }));
      return outs.map((m) => ({ kind: "remove", asset: assetKey(m), stroops: m.stroops, ref }));
    case "repay":
      return outs.map((m) => ({ kind: "remove", asset: assetKey(m), stroops: m.stroops, ref }));
    case "received":
    case "created": {
      // The holder declared what was paid (¶9.3.1): naira at the CBN rate of that date.
      const paid = l.declared && "naira" in l.declared ? declaredCost(l.declared, market.cbn) : null;
      if (paid && ins.length === 1) {
        const flags: Flag[] = paid.exact ? ["holder-declared"] : ["holder-declared", "no-cbn-rate-that-day"];
        return [{ kind: "acquire", asset: assetKey(ins[0]), stroops: ins[0].stroops, costUsd: paid.usd, origin: "declared", ref, src: [paid.source], flags }];
      }
      return ins.map((m) => ({ kind: "acquire", asset: assetKey(m), stroops: m.stroops, costUsd: null, origin: "receipt", ref }));
    }
    case "unrecognised":
      return [
        ...outs.map((m): LotEvent => ({ kind: "remove", asset: assetKey(m), stroops: m.stroops, ref })),
        ...ins.map((m): LotEvent => ({ kind: "acquire", asset: assetKey(m), stroops: m.stroops, costUsd: null, origin: "unrecognised", ref })),
      ];
  }
}

export type GainsResult = { lines: Line[]; gainsKobo: bigint; lossesKobo: bigint; unknownGains: number; fees: Fees; unreconciled: AssetKey[] };

/**
 * `opening`: balances at the year's start (null when history doesn't reach it). `live`: balances now, to
 * check that the replay accounts for every unit; an asset that doesn't match has its gains flagged.
 */
export function computeGains(lines: Line[], fees: Fee[], opening: Map<AssetKey, bigint> | null, live: Map<AssetKey, bigint>, market: Market, declared: Map<AssetKey, OpeningLot[]> = new Map()): GainsResult {
  // Time order; a transaction's fee is charged before its operations.
  type Item = { at: string; order: number; id: string; ev: LotEvent[] };
  const items: Item[] = [
    ...fees.map((f): Item => ({ at: f.at, order: 0, id: f.tx, ev: [{ kind: "remove", asset: "XLM", stroops: f.stroops, ref: `fee:${f.tx}` }] })),
    ...lines.map((l): Item => ({ at: l.at, order: 1, id: l.id, ev: eventsFor(l, market) })),
  ].sort((a, b) => {
    if (a.at !== b.at) return a.at < b.at ? -1 : 1;
    if (a.order !== b.order) return a.order - b.order;
    // Two operations in the same second: Horizon's operation ids are in application order.
    return a.order === 1 && BigInt(a.id) !== BigInt(b.id) ? (BigInt(a.id) < BigInt(b.id) ? -1 : 1) : 0;
  });
  const r = replay(items.flatMap((i) => i.ev), opening ?? new Map(), declared);

  // Every unit accounted for? Only then can FIFO match units to their cost one by one.
  const assets = new Set([...live.keys(), ...r.holdings.keys()]);
  const unreconciled = opening ? [...assets].filter((a) => held(r, a) !== (live.get(a) ?? 0n)) : [...assets];
  const bad = new Set(unreconciled);

  // Which lines a gain's cost came from: the acquiring lines' transactions, as sources.
  const txOf = new Map(lines.map((l) => [l.id, l.tx]));
  let gainsKobo = 0n;
  let lossesKobo = 0n;
  let unknownGains = 0;
  const out = lines.map((l): Line => {
    if (l.treatment !== "disposal") return l;
    const g = r.gains.get(l.id);
    const assetsOut = l.moves.filter((m) => m.dir === "out").map(assetKey);
    const sources: Source[] = [...(l.proceeds?.sources ?? [])];
    const flags: Flag[] = [];
    if (l.proceeds?.kind === "flagged") flags.push(...l.proceeds.flags);
    // A cost the holder declared: its CBN rate is a source, and the gain is theirs to stand behind.
    for (const f of g?.flags ?? []) flags.push(f);
    for (const x of g?.src ?? []) if (!sources.some((y) => JSON.stringify(y) === JSON.stringify(x))) sources.push(x);
    if (!g || g.costUsd === null) flags.push(g?.unknown.includes("short") || assetsOut.some((a) => bad.has(a)) ? "holdings-unreconciled" : "cost-basis-unknown");
    else if (assetsOut.some((a) => bad.has(a))) flags.push("holdings-unreconciled");
    for (const ref of g?.refs ?? []) {
      const tx = txOf.get(ref);
      if (tx && !sources.some((s) => s.kind === "tx" && s.op === ref)) sources.push({ kind: "tx", hash: tx, op: ref });
    }
    const kobo = g?.gainKobo ?? null;
    const gain = figure(kobo, sources, [...new Set(flags)]);
    // A flagged gain that still has a value (e.g. the last CBN rate before a weekend) counts; it stays flagged on its line.
    if (kobo === null) unknownGains++;
    else if (kobo >= 0n) gainsKobo += kobo;
    else lossesKobo += kobo;
    return { ...l, costUsd: g?.costUsd ?? null, gain };
  });

  const feeTotal = fees.reduce((s, f) => s + f.stroops, 0n);
  return { lines: out, gainsKobo, lossesKobo, unknownGains, fees: { stroops: feeTotal, transactions: fees.length, failed: fees.filter((f) => f.failed).length }, unreconciled };
}
