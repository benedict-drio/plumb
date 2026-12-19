import { describe, expect, it } from "vitest";
import { computeGains } from "./gains.ts";
import { q } from "./q.ts";
import type { Line, Move, Source } from "./types.ts";

const XLM = { code: "XLM", issuer: null };
const USDC = { code: "USDC", issuer: "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN" };
const U = "USDC:GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN";
const mv = (asset: Move["asset"], units: number, dir: Move["dir"], where?: "position"): Move => ({ asset, stroops: BigInt(units) * 10_000_000n, dir, ...(where ? { where } : {}) });
const cbn: Source = { kind: "cbn", date: "2026-06-01", rate: "1500" };
let id = 100;
function ln(kind: Line["kind"], moves: Move[], extra: Partial<Line> = {}): Line {
  const i = String(++id);
  const disposal = kind === "swap";
  return {
    id: i, tx: `tx${i}`, at: `2026-06-01T00:00:${String(id % 60).padStart(2, "0")}Z`, kind, protocol: kind === "swap" && moves.some((m) => m.where) ? "XOXNO" : extra.protocol ?? null,
    moves, treatment: disposal ? "disposal" : "not-taxable", para: null, flags: [], costUsd: null, gain: null,
    usd: null, proceeds: null, ...extra,
  };
}
const market = { prices: new Map(), cbn: [] };

describe("gains from lines", () => {
  it("swaps inside a lending position: disposes there, repays the debt, and the excess reaches the wallet at cost", () => {
    const lines = [
      ln("deposit", [mv(USDC, 100, "out")], { protocol: "XOXNO" }),
      ln("swap", [mv(USDC, 100, "out", "position"), mv(XLM, 500, "in", "position"), mv(XLM, 5, "in")], { usd: q(100n), proceeds: { kind: "traced", kobo: 15_000_000n, sources: [{ kind: "tx", hash: "t", op: "1" }, cbn] } }),
    ];
    const opening = new Map([[U, 100n * 10_000_000n]]);
    // Opening USDC cost isn't known: the deposited lot is the opening lot.
    const live = new Map([["XLM", 5n * 10_000_000n], [U, 0n]]);
    const g = computeGains(lines, [], opening, live, market);
    const swap = g.lines[1];
    expect(swap.gain).toMatchObject({ kind: "flagged", kobo: null, flags: ["cost-basis-unknown"] });
    expect(g.unreconciled).toEqual([]); // 5 XLM in the wallet, as live says: the other 495 repaid the debt
  });

  it("keys pool deposits by pool: units come back at cost only from the pool they went into", () => {
    const lines = [
      ln("swap", [mv(USDC, 10, "out"), mv(XLM, 100, "in")], { usd: q(10n), proceeds: { kind: "traced", kobo: 1_500_000n, sources: [cbn] } }),
      ln("deposit", [mv(XLM, 60, "out")], { protocol: "XOXNO Swap", position: "CPOOLA" }),
      ln("deposit", [mv(XLM, 40, "out")], { protocol: "XOXNO Swap", position: "CPOOLB" }),
      ln("withdraw", [mv(XLM, 50, "in")], { protocol: "Aquarius", position: "CPOOLA" }),
      ln("swap", [mv(XLM, 50, "out"), mv(USDC, 6, "in")], { usd: q(6n), proceeds: { kind: "traced", kobo: 900_000n, sources: [cbn] } }),
    ];
    const live = new Map([["XLM", 0n], [U, 6n * 10_000_000n]]);
    const g = computeGains(lines, [], new Map([[U, 10n * 10_000_000n]]), live, market);
    // The opening 10 USDC has no known cost, so the first swap's gain isn't computed; the 100 XLM cost $10.
    // 50 XLM back from pool A at $0.10 each: sold for $6, a $1 gain at ₦1,500 = ₦1,500.
    expect(g.lines[4].gain).toMatchObject({ kind: "traced", kobo: 150_000n });
    expect(g.unreconciled).toEqual([]);
  });

  it("computes the gain on units acquired in the year, after the network fee has taken its share of XLM", () => {
    const lines = [
      ln("swap", [mv(USDC, 10, "out"), mv(XLM, 100, "in")], { usd: q(10n), proceeds: { kind: "traced", kobo: 1_500_000n, sources: [cbn] } }),
      ln("swap", [mv(XLM, 50, "out"), mv(USDC, 6, "in")], { usd: q(6n), proceeds: { kind: "traced", kobo: 900_000n, sources: [cbn] } }),
    ];
    const opening = new Map([[U, 10n * 10_000_000n]]);
    const fees = [{ tx: "f", at: "2026-01-02T00:00:00Z", stroops: 0n, failed: false }];
    const live = new Map([["XLM", 50n * 10_000_000n], [U, 6n * 10_000_000n]]);
    const g = computeGains(lines, fees, opening, live, market);
    // The 50 XLM sold cost $5 (half of the $10 swap): gain $1 × ₦1,500.
    expect(g.lines[1].costUsd).toEqual(q(5n));
    expect(g.lines[1].gain).toMatchObject({ kind: "traced", kobo: 150_000n });
    expect(g.gainsKobo).toBe(150_000n);
    expect(g.unknownGains).toBe(1); // the first swap gave up opening USDC
  });

  it("flags an asset whose units don't add up instead of matching costs it can't see", () => {
    const lines = [ln("swap", [mv(XLM, 10, "out"), mv(USDC, 1, "in")], { usd: q(1n), proceeds: { kind: "traced", kobo: 150_000n, sources: [cbn] } })];
    const g = computeGains(lines, [], new Map([["XLM", 100n * 10_000_000n]]), new Map([["XLM", 70n * 10_000_000n], [U, 10_000_000n]]), market);
    expect(g.unreconciled).toEqual(["XLM"]);
    expect(g.lines[0].gain).toMatchObject({ kind: "flagged", flags: ["holdings-unreconciled"] });
  });

  it("totals the year's fees, failed transactions included", () => {
    const fees = [
      { tx: "a", at: "2026-01-02T00:00:00Z", stroops: 100n, failed: false },
      { tx: "b", at: "2026-01-03T00:00:00Z", stroops: 300n, failed: true },
    ];
    const g = computeGains([], fees, new Map([["XLM", 1000n]]), new Map([["XLM", 600n]]), market);
    expect(g.fees).toEqual({ stroops: 400n, transactions: 2, failed: 1 });
    expect(g.unreconciled).toEqual([]);
  });
});
