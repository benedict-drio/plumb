import { describe, expect, it } from "vitest";
import { div, mul, parseDecimal, q, sub, toDecimalString, toKobo } from "./q.ts";

const naira = (s: string) => parseDecimal(s);

describe("exact money", () => {
  it("parses decimals exactly", () => {
    expect(parseDecimal("1396.9884")).toEqual(q(13969884n, 10000n));
    expect(parseDecimal("-0.5")).toEqual(q(-1n, 2n));
    expect(() => parseDecimal("1e3")).toThrow();
  });

  it("rounds half up to the kobo, once", () => {
    expect(toKobo(q(1n, 200n))).toBe(1n); // ₦0.005 -> 1 kobo
    expect(toKobo(q(1n, 201n))).toBe(0n);
    expect(toKobo(q(-1n, 200n))).toBe(-1n);
  });

  // Circular 2026/21, Illustration 2: ₦1,970,000 proceeds at ₦1,500/$, cost base $1,000 -> ₦470,000.
  it("reproduces Illustration 2 (₦470,000)", () => {
    const proceedsUsd = div(naira("1970000"), naira("1500"));
    const gainUsd = sub(proceedsUsd, naira("1000"));
    expect(toKobo(mul(gainUsd, naira("1500")))).toBe(47_000_000n);
    // Rounding the dollar gain first ($313.33) would give ₦469,995: the reason USD stays rational.
    expect(toKobo(mul(naira("313.33"), naira("1500")))).toBe(46_999_500n);
  });

  // Illustration 3: 2 ETH swapped at $2,000 (cost $1,500 each), CBN ₦1,600/$ -> ₦1,600,000; WHT 0.02 ETH.
  it("reproduces Illustration 3 (₦1,600,000 and 0.02 ETH withholding)", () => {
    const proceeds = mul(naira("2"), naira("2000"));
    const cost = mul(naira("2"), naira("1500"));
    expect(toKobo(mul(sub(proceeds, cost), naira("1600")))).toBe(160_000_000n);
    expect(toDecimalString(mul(naira("2"), naira("0.01")))).toBe("0.02");
  });

  it("formats exact decimals", () => {
    expect(toDecimalString(parseDecimal("224.2766657"))).toBe("224.2766657");
    expect(toDecimalString(q(1n, 3n), 4)).toBe("0.3333");
  });
});
