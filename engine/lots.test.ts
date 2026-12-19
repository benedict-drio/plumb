import { describe, expect, it } from "vitest";
import { held, replay, type LotEvent } from "./lots.ts";
import { div, parseDecimal as d, q } from "./q.ts";

const S = (units: string) => { const [i, f = ""] = units.split("."); return BigInt(i) * 10_000_000n + BigInt(f.padEnd(7, "0")); };

describe("FIFO gains (Circular 2026/21 ¶9.1, ¶9.3.3(3))", () => {
  // Illustration 2: 0.985 BTC bought for ₦1,000,000 at ₦1,000/$ (cost $1,000), sold for ₦1,970,000 at ₦1,500/$.
  it("reproduces Illustration 2 end to end: ₦470,000", () => {
    const ev: LotEvent[] = [
      { kind: "acquire", asset: "BTC", stroops: S("0.985"), costUsd: div(d("1000000"), d("1000")), origin: "swap", ref: "buy" },
      { kind: "dispose", asset: "BTC", stroops: S("0.985"), proceedsUsd: div(d("1970000"), d("1500")), rate: d("1500"), ref: "sell" },
    ];
    const g = replay(ev).gains.get("sell")!;
    expect(g.costUsd).toEqual(q(1000n));
    expect(g.gainKobo).toBe(47_000_000n);
    expect(g.unknown).toEqual([]);
  });

  // Illustration 3: 2 ETH at $1,500 swapped for 0.1 BTC when ETH = $2,000; ₦1,600/$. The BTC's cost base is $4,000.
  it("reproduces Illustration 3 end to end: ₦1,600,000, and the BTC received carries a $4,000 cost base", () => {
    const ev: LotEvent[] = [
      { kind: "acquire", asset: "ETH", stroops: S("2"), costUsd: q(3000n), origin: "swap", ref: "eth" },
      { kind: "dispose", asset: "ETH", stroops: S("2"), proceedsUsd: q(4000n), rate: d("1600"), ref: "swap" },
      { kind: "acquire", asset: "BTC", stroops: S("0.1"), costUsd: q(4000n), origin: "swap", ref: "swap" },
      { kind: "dispose", asset: "BTC", stroops: S("0.1"), proceedsUsd: q(4100n), rate: d("1600"), ref: "later" },
    ];
    const r = replay(ev);
    expect(r.gains.get("swap")!.gainKobo).toBe(160_000_000n);
    expect(r.gains.get("later")!.costUsd).toEqual(q(4000n));
    expect(r.gains.get("later")!.gainKobo).toBe(16_000_000n); // $100 × ₦1,600
  });

  it("takes the oldest lots first and splits a lot exactly", () => {
    const ev: LotEvent[] = [
      { kind: "acquire", asset: "XLM", stroops: S("10"), costUsd: q(1n), origin: "swap", ref: "a" },
      { kind: "acquire", asset: "XLM", stroops: S("10"), costUsd: q(3n), origin: "swap", ref: "b" },
      { kind: "dispose", asset: "XLM", stroops: S("15"), proceedsUsd: q(5n), rate: d("1000"), ref: "x" },
    ];
    const r = replay(ev);
    expect(r.gains.get("x")!.costUsd).toEqual(d("2.5")); // $1 + half of $3
    expect(r.gains.get("x")!.gainKobo).toBe(250_000n); // $2.50 × ₦1,000
    expect(held(r, "XLM")).toBe(S("5"));
  });

  it("computes a loss as a negative gain (netted under ¶9.4)", () => {
    const ev: LotEvent[] = [
      { kind: "acquire", asset: "XLM", stroops: S("1"), costUsd: q(2n), origin: "swap", ref: "a" },
      { kind: "dispose", asset: "XLM", stroops: S("1"), proceedsUsd: q(1n), rate: d("1500"), ref: "x" },
    ];
    expect(replay(ev).gains.get("x")!.gainKobo).toBe(-150_000n);
  });

  it("leaves the gain unknown when a disposal reaches units held before 2026", () => {
    const ev: LotEvent[] = [
      { kind: "acquire", asset: "XLM", stroops: S("5"), costUsd: q(1n), origin: "swap", ref: "a" },
      { kind: "dispose", asset: "XLM", stroops: S("3"), proceedsUsd: q(1n), rate: d("1500"), ref: "x" },
    ];
    const g = replay(ev, new Map([["XLM", S("2")]])).gains.get("x")!; // FIFO: the 2 opening units go first
    expect(g.costUsd).toBeNull();
    expect(g.gainKobo).toBeNull();
    expect(g.unknown).toEqual(["opening"]);
  });

  it("marks a disposal of more than is held as short", () => {
    const g = replay([{ kind: "dispose", asset: "XLM", stroops: S("1"), proceedsUsd: q(1n), rate: d("1500"), ref: "x" }]).gains.get("x")!;
    expect(g.unknown).toEqual(["short"]);
    expect(g.gainKobo).toBeNull();
  });

  it("returns a deposit with its cost and its FIFO place (¶10.2(1)); the excess has no known cost", () => {
    const ev: LotEvent[] = [
      { kind: "acquire", asset: "XLM", stroops: S("10"), costUsd: q(1n), origin: "swap", ref: "a" },
      { kind: "acquire", asset: "XLM", stroops: S("10"), costUsd: q(9n), origin: "swap", ref: "b" },
      { kind: "park", asset: "XLM", stroops: S("10"), key: "blend", ref: "dep" }, // the $1 lot goes in
      { kind: "unpark", asset: "XLM", stroops: S("11"), key: "blend", ref: "wd" }, // it comes back, plus 1 of interest
      { kind: "dispose", asset: "XLM", stroops: S("10"), proceedsUsd: q(2n), rate: d("1000"), ref: "x" },
    ];
    const r = replay(ev);
    expect(r.gains.get("x")!.costUsd).toEqual(q(1n)); // the returned $1 lot is still first
    expect(held(r, "XLM")).toBe(S("11"));
    expect(r.holdings.get("XLM")!.at(-1)!.costUsd).toBeNull();
  });

  it("removes units without a gain (sent, fees, repayments)", () => {
    const r = replay([
      { kind: "acquire", asset: "XLM", stroops: S("3"), costUsd: q(3n), origin: "swap", ref: "a" },
      { kind: "remove", asset: "XLM", stroops: S("1"), ref: "fee" },
      { kind: "dispose", asset: "XLM", stroops: S("2"), proceedsUsd: q(2n), rate: d("1000"), ref: "x" },
    ]);
    expect(r.gains.get("x")!.costUsd).toEqual(q(2n));
    expect(r.gains.get("x")!.gainKobo).toBe(0n);
  });
});
