import { describe, expect, it } from "vitest";
import { balancesAt, feesPaid, liveBalances, type Effect, type Tx } from "./balances.ts";

const A = "GACCOUNT";
const USDC = { asset_type: "credit_alphanum4", asset_code: "USDC", asset_issuer: "GISSUER" };
let n = 0;
const eff = (type: string, at: string, extra: Record<string, unknown>, op = String(++n)): Effect => ({ type, created_at: at, paging_token: `${op}-1`, ...extra });

describe("balances at the start of the year, rebuilt backward", () => {
  const live = liveBalances([
    { asset_type: "native", balance: "100.0000000" },
    { ...USDC, balance: "50.0000000" },
    { asset_type: "liquidity_pool_shares", balance: "1.0000000", liquidity_pool_id: "p" },
  ]);

  it("ignores pool shares and reads balances exactly", () => {
    expect([...live.keys()]).toEqual(["XLM", "USDC:GISSUER"]);
    expect(live.get("XLM")).toBe(1_000_000_000n);
  });

  it("undoes credits, debits and fees since the cut-off, and nothing before it", () => {
    const effects = [
      eff("account_credited", "2025-12-20T00:00:00Z", { asset_type: "native", amount: "999.0000000" }), // before: ignored
      eff("account_credited", "2026-02-01T00:00:00Z", { asset_type: "native", amount: "30.0000000" }),
      eff("account_debited", "2026-03-01T00:00:00Z", { ...USDC, amount: "5.5000000" }),
    ];
    const txs: Tx[] = [
      { hash: "t1", created_at: "2026-02-01T00:00:00Z", fee_account: A, fee_charged: "100" },
      { hash: "t2", created_at: "2026-03-01T00:00:00Z", fee_account: A, fee_charged: 200, successful: false }, // failed: still paid
      { hash: "t3", created_at: "2026-03-02T00:00:00Z", fee_account: "GSOMEONEELSE", fee_charged: "999" }, // fee-bumped by another account
    ];
    const open = balancesAt(live, effects, txs, A, "2025-12-31T23:00:00Z", new Set());
    expect(open.get("XLM")).toBe(1_000_000_000n - 300_000_000n + 300n);
    expect(open.get("USDC:GISSUER")).toBe(500_000_000n + 55_000_000n);
  });

  it("skips trade effects inside this account's own path payments, and counts others' fills of its offers", () => {
    const own = eff("trade", "2026-04-01T00:00:00Z", { bought_asset_type: "native", bought_amount: "10.0000000", ...{ sold_asset_type: "credit_alphanum4", sold_asset_code: "USDC", sold_asset_issuer: "GISSUER" }, sold_amount: "2.0000000" }, "77");
    const fill = eff("trade", "2026-04-02T00:00:00Z", { bought_asset_type: "native", bought_amount: "10.0000000", sold_asset_type: "credit_alphanum4", sold_asset_code: "USDC", sold_asset_issuer: "GISSUER", sold_amount: "2.0000000" }, "78");
    const open = balancesAt(live, [own, fill], [], A, "2025-12-31T23:00:00Z", new Set(["77"]));
    expect(open.get("XLM")).toBe(1_000_000_000n - 100_000_000n); // only the fill is undone
    expect(open.get("USDC:GISSUER")).toBe(500_000_000n + 20_000_000n);
  });

  it("reads liquidity-pool trades from the pool's side", () => {
    const e = eff("liquidity_pool_trade", "2026-05-01T00:00:00Z", { bought: { asset: "native", amount: "4.0000000" }, sold: { asset: "USDC:GISSUER", amount: "1.0000000" } });
    const open = balancesAt(live, [e], [], A, "2025-12-31T23:00:00Z", new Set());
    expect(open.get("XLM")).toBe(1_000_000_000n + 40_000_000n); // the account sold 4 XLM to the pool
    expect(open.get("USDC:GISSUER")).toBe(500_000_000n - 10_000_000n);
  });

  it("lists the fees this account paid in the year, failed transactions included", () => {
    const f = feesPaid(
      [
        { hash: "b", created_at: "2026-06-02T00:00:00Z", fee_account: A, fee_charged: "100", successful: false },
        { hash: "a", created_at: "2026-06-01T00:00:00Z", fee_account: A, fee_charged: "100" },
        { hash: "z", created_at: "2027-01-01T00:00:00Z", fee_account: A, fee_charged: "100" },
      ],
      A, "2025-12-31T23:00:00Z", "2026-12-31T23:00:00Z",
    );
    expect(f.map((x) => [x.tx, x.failed])).toEqual([["a", false], ["b", true]]);
  });
});
