import { describe, expect, it } from "vitest";
import { check, encode, parse, type Declarations } from "./declare.ts";
import { finish, StatementError, type Basis } from "./statement.ts";
import type { Line, Move } from "./types.ts";

const ACCT = "GAVWFZK5BGCGBWH4O2CXAHXVRIYVAMGCTZJ24IPLVNLT2WQ2LJBDEEBP";
const OTHER = "GAQZRRDHWPXD33V437IRQHWCLLZNMEVHWIDNQMJK3MN2LISOCDZK3IOJ";
const XLM = { code: "XLM", issuer: null };
const USDC = { code: "USDC", issuer: "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN" };
const U = "USDC:GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN";
const S = 10_000_000n;
const mv = (asset: Move["asset"], units: bigint, dir: Move["dir"]): Move => ({ asset, stroops: units * S, dir });

function line(id: string, kind: Line["kind"], at: string, moves: Move[], extra: Partial<Line> = {}): Line {
  const t: Record<string, [Line["treatment"], string | null]> = { swap: ["disposal", "9.1.2(b)"], sent: ["unclassified", "7.2.2"], received: ["unclassified", null] };
  const flags: Line["flags"] = kind === "sent" ? ["payment-or-own-wallet"] : kind === "received" ? ["receipt-unclassified"] : [];
  return { id, tx: `tx${id}`, at, kind, protocol: kind === "swap" ? "Stellar DEX" : null, moves, treatment: t[kind][0], para: t[kind][1], proceeds: null, usd: null, costUsd: null, gain: null, flags, ...extra };
}

// One opening holding, a swap of it, a receipt, a payment out of it, and a transfer to another wallet.
const basis: Basis = {
  account: ACCT,
  lines: [
    line("101", "swap", "2026-03-02T12:00:00Z", [mv(USDC, 100n, "out"), mv(XLM, 1000n, "in")]),
    line("102", "received", "2026-04-01T12:00:00Z", [mv(USDC, 50n, "in")], { counterparty: OTHER }),
    line("103", "sent", "2026-05-04T12:00:00Z", [mv(USDC, 50n, "out")], { counterparty: OTHER }),
    line("104", "sent", "2026-05-05T12:00:00Z", [mv(XLM, 400n, "out")], { counterparty: OTHER }),
  ],
  fees: [],
  opening: [[U, 100n * S]],
  live: [["XLM", 600n * S], [U, 0n]],
  cbn: [
    { date: "2025-06-02", rate: "1500" },
    { date: "2026-03-02", rate: "1600" },
    { date: "2026-03-30", rate: "1600" },
    { date: "2026-05-04", rate: "1550" },
    { date: "2026-05-05", rate: "1550" },
  ],
  prices: [],
  coverage: { from: "2025-12-31T23:00:00Z", to: "2026-12-31T23:00:00Z", complete: true },
  readAt: "2026-12-19T00:00:00Z",
  readLedger: 1,
};

const answers: Declarations = {
  v: 1,
  account: ACCT,
  answers: {
    "102": { kind: "bought", naira: "64000", date: "2026-03-30" },
    "103": { kind: "payment" },
    "104": { kind: "own-wallet" },
  },
  opening: { [U]: [{ units: "100", naira: "120000", date: "2025-06-02" }] },
};

describe("the holder's answers", () => {
  it("compute gains from a declared opening cost: ¶9.3.1 at the CBN rate of the purchase date", async () => {
    const s = await finish(basis, answers);
    const swap = s.lines.find((l) => l.id === "101")!;
    // 100 USDC bought for ₦120,000 at ₦1,500 = $80; swapped for $100 (the USDC leg's peg); $20 at ₦1,600 = ₦32,000.
    expect(swap.gain).toMatchObject({ kind: "flagged", kobo: 3_200_000n, flags: ["holder-declared"] });
    expect(swap.gain?.sources).toContainEqual({ kind: "cbn", date: "2025-06-02", rate: "1500" });
  });

  it("make a declared payment a disposal (¶7.1 #5), with its cost from a declared purchase", async () => {
    const s = await finish(basis, answers);
    const pay = s.lines.find((l) => l.id === "103")!;
    expect(pay).toMatchObject({ treatment: "disposal", para: "7.1 #5", flags: ["holder-declared"], declared: { kind: "payment" } });
    // 50 USDC paid away at $50, ₦1,550: ₦77,500, flagged as declared.
    expect(pay.proceeds).toMatchObject({ kind: "flagged", kobo: 7_750_000n, flags: ["holder-declared"] });
    // Bought for ₦64,000 at ₦1,600 = $40: a $10 gain at ₦1,550 = ₦15,500.
    expect(pay.gain).toMatchObject({ kind: "flagged", kobo: 1_550_000n });
    expect(s.lines.find((l) => l.id === "102")).toMatchObject({ treatment: "not-taxable", para: "9.3.1", flags: ["holder-declared"] });
    expect(s.totals.gainsKobo).toBe(3_200_000n + 1_550_000n);
    expect(s.totals.unknownGains).toBe(0);
  });

  it("make a transfer to the holder's own wallet not a disposal (¶7.2.2)", async () => {
    const s = await finish(basis, answers);
    expect(s.lines.find((l) => l.id === "104")).toMatchObject({ treatment: "not-taxable", para: "7.2.2", proceeds: null, gain: null, flags: ["holder-declared"] });
    expect(s.totals.declared).toBe(4);
  });

  it("leave the same lines flagged as questions without answers", async () => {
    const s = await finish(basis, null);
    expect(s.lines.find((l) => l.id === "101")!.gain).toMatchObject({ kobo: null, flags: ["cost-basis-unknown"] });
    expect(s.lines.find((l) => l.id === "103")).toMatchObject({ treatment: "unclassified", flags: ["payment-or-own-wallet"] });
    expect(s.totals.declared).toBe(0);
    expect(s.declarations).toBeNull();
  });

  it("are part of the fingerprint, independent of key order; no answers is the same as none", async () => {
    const a = await finish(basis, answers);
    const reordered = parse(JSON.stringify({ opening: answers.opening, answers: { "104": answers.answers["104"], "103": answers.answers["103"], "102": answers.answers["102"] }, account: ACCT, v: 1 }));
    expect((await finish(basis, reordered)).fingerprint).toBe(a.fingerprint);
    expect((await finish(basis, null)).fingerprint).not.toBe(a.fingerprint);
    expect((await finish(basis, { v: 1, account: ACCT, answers: {}, opening: {} })).fingerprint).toBe((await finish(basis, null)).fingerprint);
    // What is sealed round-trips.
    expect(parse(encode(answers))).toEqual(answers);
  });

  it("can't be another account's: answers naming a different account are refused", async () => {
    const forged = { ...answers, account: OTHER };
    await expect(finish(basis, forged)).rejects.toMatchObject({ code: "invalid-answers" });
    await expect(finish(basis, forged)).rejects.toBeInstanceOf(StatementError);
  });
});

describe("checking answers against the statement", () => {
  const ctx = { account: ACCT, lines: basis.lines, opening: new Map(basis.opening!), cbn: basis.cbn };
  const one = (a: Partial<Declarations>) => check({ v: 1, account: ACCT, answers: {}, opening: {}, ...a }, ctx);

  it("accepts answers that fit", () => expect(check(answers, ctx)).toEqual([]));
  it("refuses a line that isn't there", () => expect(one({ answers: { "999": { kind: "gift" } } })[0]).toMatch(/isn't on this statement/));
  it("refuses an answer on a line that isn't a transfer", () => expect(one({ answers: { "101": { kind: "payment" } } })[0]).toMatch(/swap/));
  it("refuses a purchase on a line that was sent", () => expect(one({ answers: { "103": { kind: "bought", naira: "1", date: "2026-03-30" } } })[0]).toMatch(/doesn't answer it/));
  it("refuses a bare own-wallet on a receipt (its cost is needed)", () => expect(one({ answers: { "102": { kind: "own-wallet" } } })[0]).toMatch(/doesn't answer it/));
  it("refuses a purchase dated after the units arrived", () => expect(one({ answers: { "102": { kind: "bought", naira: "1", date: "2026-04-02" } } }).join(" ")).toMatch(/after the units arrived/));
  it("refuses a date the CBN series doesn't cover", () => expect(one({ answers: { "102": { kind: "bought", naira: "1", date: "2024-01-05" } } }).join(" ")).toMatch(/no rate/));
  it("refuses opening lots that don't add up to the holding", () =>
    expect(one({ opening: { [U]: [{ units: "99.9999999", naira: "1", date: "2025-06-02" }] } }).join(" ")).toMatch(/must match exactly/));
  it("refuses opening lots for an asset not held", () => expect(one({ opening: { XLM: [{ units: "1", naira: "1", date: "2025-06-02" }] } }).join(" ")).toMatch(/wasn't held/));
  it("refuses opening lots out of FIFO order", () =>
    expect(one({ opening: { [U]: [{ units: "50", naira: "1", date: "2026-03-02" }, { units: "50", naira: "1", date: "2025-06-02" }] } }).join(" ")).toMatch(/oldest first|after 1 January/));
  it("refuses opening lots when history doesn't reach 1 January", () =>
    expect(check({ ...answers, answers: {} }, { ...ctx, opening: null }).join(" ")).toMatch(/doesn't reach 1 January/));
});

describe("parsing untrusted answers", () => {
  const base = { v: 1, account: ACCT, answers: {}, opening: {} };
  const bad = (x: unknown) => () => parse(JSON.stringify(x));
  it("refuses another version", () => expect(bad({ ...base, v: 2 })).toThrow(/version/));
  it("refuses unknown fields", () => expect(bad({ ...base, extra: 1 })).toThrow(/doesn't know/));
  it("refuses an unknown answer", () => expect(bad({ ...base, answers: { "1": { kind: "stolen" } } })).toThrow(/isn't an answer/));
  it("refuses naira with separators or 3 decimals", () => {
    expect(bad({ ...base, answers: { "1": { kind: "bought", naira: "1,000", date: "2026-01-02" } } })).toThrow(/naira/);
    expect(bad({ ...base, answers: { "1": { kind: "bought", naira: "1.005", date: "2026-01-02" } } })).toThrow(/naira/);
  });
  it("refuses impossible dates", () => expect(bad({ ...base, answers: { "1": { kind: "bought", naira: "1", date: "2026-02-30" } } })).toThrow(/real date/));
  it("refuses units with more than 7 decimals, or none", () => {
    expect(bad({ ...base, opening: { XLM: [{ units: "1.00000001", naira: "1", date: "2025-06-02" }] } })).toThrow(/units/);
    expect(bad({ ...base, opening: { XLM: [{ units: "0", naira: "1", date: "2025-06-02" }] } })).toThrow(/units/);
  });
  it("refuses more than the seal contract holds", () => expect(() => parse(" ".repeat(16_385))).toThrow(/longer/));
  it("refuses JSON that isn't", () => expect(() => parse("{")).toThrow(/valid JSON/));
});
