import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { candlesUrl, parseCandles, xlmUsdFor } from "./prices.ts";
import { q } from "./q.ts";

// Real daily candles for 1–7 Dec 2026, captured from Horizon on 2026-12-19.
const fixture = JSON.parse(readFileSync(new URL("./fixtures/xlm-usdc-1d-2026-12-01_08.json", import.meta.url), "utf8"));
const prices = parseCandles(fixture.records);

describe("XLM prices from the Stellar DEX", () => {
  it("keys real candles by UTC date with the exact close", () => {
    expect(prices.size).toBe(7);
    const p = xlmUsdFor(prices, "2026-12-03");
    expect(p?.source).toMatchObject({ kind: "price", pair: "XLM/USDC", close: "0.1166942" });
    expect(Number(p!.usdPerXlm.n) / Number(p!.usdPerXlm.d)).toBeCloseTo(0.1166942, 6);
  });

  it("has no price for a day with no candle: the line is flagged, not estimated", () => {
    expect(xlmUsdFor(prices, "2026-12-08")).toBeNull();
  });

  it("ignores empty and malformed candles", () => {
    const m = parseCandles([{ timestamp: "1796083200000", close: "0.1", close_r: { n: "1", d: "10" }, trade_count: "0" }, { nope: 1 }, null]);
    expect(m.size).toBe(0);
  });

  it("uses exact rationals for the close", () => {
    const m = parseCandles([{ timestamp: "1796083200000", close: "0.2400000", close_r: { n: "6", d: "25" }, trade_count: "3" }]);
    expect(m.get("2026-12-01")?.closeQ).toEqual(q(6n, 25n));
  });

  it("asks Horizon for Circle USDC daily candles", () => {
    const u = new URL(candlesUrl("https://horizon.stellar.org", 0, 1));
    expect(u.searchParams.get("counter_asset_issuer")).toBe("GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN");
    expect(u.searchParams.get("resolution")).toBe("86400000");
  });
});
