import { Address, Keypair, nativeToScVal, xdr } from "@stellar/stellar-sdk/base";
import { describe, expect, it } from "vitest";
import { classify, type HorizonOp } from "./classify.ts";
import { parseCbnSeries } from "./cbn.ts";
import { USDC_ISSUER, parseCandles } from "./prices.ts";
import { valueLine, watDate } from "./value.ts";

// Records are built in the exact shape Horizon returns (checked against real responses on 2026-12-19),
// with freshly generated accounts: no real person's history in the repository.
const ME = Keypair.random().publicKey();
const OTHER = Keypair.random().publicKey();
const BLEND_POOL = "CBAKAZUEJBAFA2DCGBRS2WKJT3FNIMJBHTFL76AY7XMAVEINQNNIQWAO";
const XOXNO = { controller: "CAUCMIN5KSXEVZ7NMXR3LZATGD5EFIEUI5XWTFLYRO2R5OTXI22WE5JX", pool: "CBXRNDQMAJFG4VUKMKFEMFS75UUXE2SPSNV4LEEFCSNBCN66PYRWBKXO", agg: "CCVENFSVCBYDHVOACFZXMNNYVOZ3LKXPZYU5LUI4N7KTXOKRVYD7F3TR" };
const UNKNOWN = "CA6PUJLBYKZKUEKLZJMKBZLEKP2OTHANDEOWSFF44FTSYLKQPIICCJBE";
// Routers from engine/protocols.ts; the pools are real Aquarius pool contracts seen in those routes, unlisted in the engine.
const AQUARIUS = "CBQDHNBFBZYE4MKPWBSJOPIYLW4SFSXAXUTSXJN76GNKYVYPCKWC6QUK";
const SOROSWAP = "CAG5LRYQ5JVEUI5TEID72EYOVX44TTUJT5BQR2J6J77FH65PCCFAJDDH";
const POOL_A = "CCY2PXGMKNQHO7WNYXEWX76L2C5BH3JUW3RCATGUYKY7QQTRILBZIFWV";
const POOL_B = "CDBO7EYIJEORR5OFQ6S7CD53GLJXSQIKKABDIXDPGYRCINOXDHK35NJQ";
const aqua = { asset_type: "credit_alphanum4", asset_code: "AQUA", asset_issuer: "GBNZILSTVQZ4R7IKQDGHYGY2QXL5QOFJYQMXPKWRRM5PAV7Y4M67AQUA" };
const usdt0 = { asset_type: "credit_alphanum12", asset_code: "USDT0", asset_issuer: "GISSUER" };
const usdc = { asset_type: "credit_alphanum4", asset_code: "USDC", asset_issuer: USDC_ISSUER };
const xlm = { asset_type: "native" };

let n = 0;
const op = (type: string, at: string, fields: Record<string, unknown>): HorizonOp => ({ id: String(++n), type, created_at: at, transaction_hash: "ab".repeat(32), source_account: ME, ...fields });
const b64 = (v: xdr.ScVal) => v.toXDR("base64");
const params = (contract: string, fn: string, ...args: xdr.ScVal[]) => [
  { type: "Address", value: b64(new Address(contract).toScVal()) },
  { type: "Sym", value: b64(nativeToScVal(fn, { type: "symbol" })) },
  ...args.map((a) => ({ type: "x", value: b64(a) })),
];
const blendRequests = (...reqs: Array<[number, bigint]>) =>
  xdr.ScVal.scvVec(reqs.map(([t, amount]) => nativeToScVal({ address: UNKNOWN, amount, request_type: t }, { type: { address: ["symbol", "address"], amount: ["symbol", "i128"], request_type: ["symbol", "u32"] } })));
const me = new Address(ME).toScVal();
const transfer = (asset: object, from: string, to: string, amount: string) => ({ ...asset, type: "transfer", from, to, amount });

describe("classifying operations", () => {
  it("flags payments both ways for the owner's answer", () => {
    expect(classify(op("payment", "2026-03-01T10:00:00Z", { from: ME, to: OTHER, amount: "140.0000000", ...usdc }), ME)).toMatchObject({ kind: "sent", flags: ["payment-or-own-wallet"], moves: [{ stroops: 1_400_000_000n, dir: "out" }] });
    expect(classify(op("payment", "2026-03-01T10:00:00Z", { from: OTHER, to: ME, amount: "5", ...xlm }), ME)).toMatchObject({ kind: "received", flags: ["receipt-unclassified"] });
  });

  it("treats a path payment to oneself as a swap: a disposal under ¶9.1.2(b)", () => {
    const l = classify(op("path_payment_strict_send", "2026-12-05T13:18:22Z", { from: ME, to: ME, amount: "2195.6532555", ...xlm, source_amount: "224.2766202", source_asset_type: "credit_alphanum4", source_asset_code: "USDC", source_asset_issuer: USDC_ISSUER }), ME);
    expect(l).toMatchObject({ kind: "swap", treatment: "disposal", para: "9.1.2(b)", protocol: "Stellar DEX" });
  });

  it("reads Blend submit requests: collateral in is ¶10.2(1), a borrow is ¶7.2.6", () => {
    const supply = op("invoke_host_function", "2026-12-01T21:47:01Z", { parameters: params(BLEND_POOL, "submit", me, me, me, blendRequests([2, 81_442_089_249n])), asset_balance_changes: [transfer(xlm, ME, BLEND_POOL, "8144.2089249")] });
    expect(classify(supply, ME)).toMatchObject({ kind: "deposit", protocol: "Blend", para: "10.2(1)", treatment: "not-taxable" });
    const borrow = op("invoke_host_function", "2026-12-11T05:06:39Z", { parameters: params(BLEND_POOL, "submit", me, me, me, blendRequests([4, 1_400_000_000n])), asset_balance_changes: [transfer(usdc, BLEND_POOL, ME, "140.0000000")] });
    expect(classify(borrow, ME)).toMatchObject({ kind: "borrow", para: "7.2.6" });
    const withdraw = op("invoke_host_function", "2026-12-01T22:06:16Z", { parameters: params(BLEND_POOL, "submit", me, me, me, blendRequests([3, 1n])), asset_balance_changes: [transfer(xlm, BLEND_POOL, ME, "1")] });
    expect(classify(withdraw, ME)?.flags).toEqual(["defi-yield-not-separated"]);
    const auction = op("invoke_host_function", "2026-12-01T22:06:16Z", { parameters: params(BLEND_POOL, "submit", me, me, me, blendRequests([6, 1n])), asset_balance_changes: [transfer(xlm, BLEND_POOL, ME, "1")] });
    expect(classify(auction, ME)?.flags).toEqual(["not-yet-classified"]);
  });

  it("sees an XOXNO collateral swap as a disposal even though the account's own balance barely moves", () => {
    const l = classify(
      op("invoke_host_function", "2026-12-03T12:05:56Z", {
        parameters: params(XOXNO.controller, "repay_debt_with_collateral", me),
        asset_balance_changes: [
          transfer(xlm, XOXNO.pool, XOXNO.controller, "2000.0000000"),
          transfer(xlm, XOXNO.controller, XOXNO.agg, "2000.0000000"),
          transfer(xlm, XOXNO.agg, UNKNOWN, "2000.0000000"),
          transfer(usdc, UNKNOWN, XOXNO.agg, "224.2766657"),
          transfer(usdc, XOXNO.agg, XOXNO.controller, "224.2766657"),
          transfer(usdc, XOXNO.controller, XOXNO.pool, "224.2766657"),
          transfer(usdc, XOXNO.pool, XOXNO.controller, "224.2766202"),
          transfer(usdc, XOXNO.controller, ME, "224.2766202"),
        ],
      }),
      ME,
    );
    // The swap legs are inside the position; the USDC that reached the wallet is listed beside them.
    expect(l).toMatchObject({
      kind: "swap",
      protocol: "XOXNO",
      moves: [
        { dir: "out", stroops: 20_000_000_000n, where: "position" },
        { dir: "in", stroops: 2_242_766_657n, where: "position" },
        { dir: "in", stroops: 2_242_766_202n },
      ],
    });
    expect(l!.moves[2].where).toBeUndefined();
  });

  it("nets a routed swap: one asset given up, another received, part of the input handed back (¶9.1.2(b))", () => {
    // Shape of a real XOXNO Swap execute_strategy, 2026-12-01: the route returned 0.5028215 USDT0 it didn't use.
    const l = classify(
      op("invoke_host_function", "2026-12-01T18:47:11Z", {
        parameters: params(XOXNO.agg, "execute_strategy", me, nativeToScVal(1_005_642_811n, { type: "i128" }), nativeToScVal(Buffer.from([0]))),
        asset_balance_changes: [
          transfer(usdt0, ME, XOXNO.agg, "100.5642811"),
          transfer(usdt0, XOXNO.agg, POOL_B, "100.0614596"),
          transfer(usdc, POOL_B, XOXNO.agg, "100.0000000"),
          transfer(usdt0, XOXNO.agg, ME, "0.5028215"),
          transfer(usdc, XOXNO.agg, ME, "100.0000000"),
        ],
      }),
      ME,
    );
    expect(l).toMatchObject({ kind: "swap", treatment: "disposal", para: "9.1.2(b)", protocol: "XOXNO Swap", flags: [], moves: [{ dir: "out", stroops: 1_000_614_596n }, { dir: "in", stroops: 1_000_000_000n }] });
  });

  it("reads units paid into a pool with nothing back as a pool deposit (¶10.2(1)), flagged, keyed to that pool", () => {
    // Shape of a real zap into an Aquarius pool through XOXNO Swap, 2026-08-29: half swapped to AQUA, both deposited.
    const l = classify(
      op("invoke_host_function", "2026-08-29T02:34:32Z", {
        parameters: params(XOXNO.agg, "execute_strategy", me),
        asset_balance_changes: [
          transfer(xlm, ME, XOXNO.agg, "10.0000000"),
          transfer(xlm, XOXNO.agg, POOL_A, "5.0075083"),
          transfer(aqua, POOL_A, XOXNO.agg, "2607.1716731"),
          transfer(xlm, XOXNO.agg, POOL_A, "4.9924917"),
          transfer(aqua, XOXNO.agg, POOL_A, "2607.1716731"),
          transfer(xlm, POOL_A, XOXNO.agg, "0.0000001"),
        ],
      }),
      ME,
    );
    expect(l).toMatchObject({ kind: "deposit", treatment: "not-taxable", para: "10.2(1)", position: POOL_A, flags: ["pool-share-unrecorded"], moves: [{ dir: "out", stroops: 100_000_000n }] });
  });

  it("reads an Aquarius router withdrawal as leaving that pool, flagged for the share and for yield", () => {
    const l = classify(op("invoke_host_function", "2026-12-02T05:35:38Z", { parameters: params(AQUARIUS, "withdraw", me), asset_balance_changes: [transfer(usdc, POOL_A, ME, "21.1379856")] }), ME);
    expect(l).toMatchObject({ kind: "withdraw", protocol: "Aquarius", position: POOL_A, flags: ["pool-share-unrecorded", "defi-yield-not-separated"] });
  });

  it("does not read rewards claimed from Aquarius as a withdrawal (income, ¶9.5(4))", () => {
    const l = classify(op("invoke_host_function", "2026-12-02T05:35:38Z", { parameters: params(AQUARIUS, "claim", me), asset_balance_changes: [transfer(aqua, AQUARIUS, ME, "12.0000000")] }), ME);
    expect(l).toMatchObject({ kind: "unrecognised", protocol: "Aquarius", flags: ["not-yet-classified"] });
  });

  it("does not read a Soroswap swap paid to another account as this account's swap or deposit", () => {
    const pay = op("invoke_host_function", "2026-07-01T00:00:00Z", {
      parameters: params(SOROSWAP, "swap_exact_tokens_for_tokens", me),
      asset_balance_changes: [transfer(xlm, ME, POOL_B, "100.0000000"), transfer(usdc, POOL_B, OTHER, "17.0000000")],
    });
    expect(classify(pay, ME)).toMatchObject({ kind: "unrecognised", protocol: "Soroswap", flags: ["not-yet-classified"] });
    const swap = op("invoke_host_function", "2026-07-01T00:00:00Z", {
      parameters: params(SOROSWAP, "swap_exact_tokens_for_tokens", me),
      asset_balance_changes: [transfer(xlm, ME, POOL_B, "100.0000000"), transfer(usdc, POOL_B, ME, "17.0000000")],
    });
    expect(classify(swap, ME)).toMatchObject({ kind: "swap", protocol: "Soroswap", para: "9.1.2(b)" });
  });

  it("does not read a router's swap function as a deposit when nothing came back", () => {
    const l = classify(op("invoke_host_function", "2026-07-01T00:00:00Z", { parameters: params(AQUARIUS, "swap_chained", me), asset_balance_changes: [transfer(xlm, ME, POOL_A, "1")] }), ME);
    expect(l).toMatchObject({ kind: "unrecognised", flags: ["not-yet-classified"] });
  });

  it("reads a mint to the account as a receipt it can't classify (not as nothing)", () => {
    const l = classify(
      op("invoke_host_function", "2026-06-01T00:00:00Z", {
        parameters: params(UNKNOWN, "mint", me),
        asset_balance_changes: [{ type: "mint", to: ME, amount: "100000.0000000", asset_type: "credit_alphanum12", asset_code: "USDT0", asset_issuer: "GISSUER" }],
      }),
      ME,
    );
    expect(l).toMatchObject({ kind: "unrecognised", moves: [{ dir: "in", stroops: 1_000_000_000_000n }], flags: ["unrecognised-contract"] });
  });

  it("lists an unknown contract's movements and flags them instead of guessing", () => {
    const l = classify(op("invoke_host_function", "2026-06-01T00:00:00Z", { parameters: params(UNKNOWN, "swap", me), asset_balance_changes: [transfer(xlm, ME, UNKNOWN, "10")] }), ME);
    expect(l).toMatchObject({ kind: "unrecognised", flags: ["unrecognised-contract"], treatment: "unclassified" });
  });

  it("skips operations that move nothing of the account's", () => {
    expect(classify(op("change_trust", "2026-01-01T00:00:00Z", {}), ME)).toBeNull();
    expect(classify(op("invoke_host_function", "2026-12-03T12:12:51Z", { parameters: params(XOXNO.controller, "repay_debt_with_collateral", me), asset_balance_changes: [] }), ME)).toBeNull();
  });
});

describe("valuing disposals", () => {
  const cbn = parseCbnSeries([
    { ratedate: "December-03-2026", weightedAvgRate: "1384.5643" },
    { ratedate: "December-04-2026", weightedAvgRate: "1385.5655" },
  ]);
  const prices = parseCandles([{ timestamp: String(Date.parse("2026-12-03T00:00:00Z")), close: "0.1166942", close_r: { n: "1166942", d: "10000000" }, trade_count: "89907" }]);
  const market = { cbn, prices };
  const swap = (at: string, given: object, got: object) => classify(op("path_payment_strict_send", at, { from: ME, to: ME, ...got, ...given }), ME)!;
  const usdcIn = { amount: "224.2766657", ...usdc };
  const xlmOut = { source_amount: "2000.0000000", source_asset_type: "native" };

  it("values a swap into USDC at the peg × the day's CBN rate, traced to the tx, the peg and the rate", () => {
    const l = valueLine(swap("2026-12-03T12:05:56Z", xlmOut, usdcIn), market);
    expect(l.proceeds).toMatchObject({ kind: "traced", kobo: 31_052_546n });
    expect(l.proceeds?.sources.map((s) => s.kind)).toEqual(["tx", "peg", "cbn"]);
  });

  it("uses Friday's rate for a Saturday swap and flags it (D-003), measured against the peg (¶9.5(1))", () => {
    const l = valueLine(swap("2026-12-05T13:18:22Z", { source_amount: "224.2766202", source_asset_type: "credit_alphanum4", source_asset_code: "USDC", source_asset_issuer: USDC_ISSUER }, { amount: "2195.6532555", ...xlm }), market);
    expect(l.proceeds).toMatchObject({ kind: "flagged", kobo: 31_074_995n, flags: ["no-cbn-rate-that-day"] });
    expect(l.para).toBe("9.5(1)");
  });

  it("values a non-USDC swap at the received asset's DEX close", () => {
    const other = { source_amount: "100.0000000", source_asset_type: "credit_alphanum4", source_asset_code: "AQUA", source_asset_issuer: Keypair.random().publicKey() };
    const l = valueLine(swap("2026-12-03T10:00:00Z", other, { amount: "50.0000000", ...xlm }), market);
    expect(l.proceeds?.kind).toBe("traced");
    expect(l.proceeds?.sources[1]).toMatchObject({ kind: "price", close: "0.1166942" });
  });

  it("flags a swap with no price for the received asset, with no value", () => {
    const l = valueLine(swap("2026-12-03T10:00:00Z", xlmOut, { amount: "9", asset_type: "credit_alphanum4", asset_code: "AQUA", asset_issuer: Keypair.random().publicKey() }), market);
    expect(l.proceeds).toMatchObject({ kind: "flagged", kobo: null, flags: ["no-price"] });
  });

  it("takes the CBN rate for the date in Nigeria (WAT), not UTC", () => {
    expect(watDate("2026-12-03T23:30:00Z")).toBe("2026-12-04");
    expect(watDate("2026-12-03T22:59:59Z")).toBe("2026-12-03");
  });
});
