// The holder's answers ("declarations"): what only the account holder knows, given as data, so the
// statement can be computed with them and anyone can recompute it. Pure: no network.
//
// Each answer settles one flag and names the paragraph of Circular 2026/21 it applies:
//   a transfer sent       own-wallet  ¶7.2.2   not a disposal; its cost goes with it
//                         payment     ¶7.1 #5  a disposal, valued at the units' market value that day
//                         gift        ¶7.1 #15 no income tax on the donor
//   a transfer received   bought      ¶9.3.1   cost = naira paid at the CBN rate on the purchase date
//                         own-wallet  ¶7.2.2   from the holder's own wallet: cost carried over, given
//                                              as what was paid for it, the same way
//   holdings at 1 January (opening lots), in FIFO order: units, naira paid, date: ¶9.3.1, ¶9.3.3(3)
// A declared figure stays flagged `holder-declared` on the statement: it is the holder's word, sealed
// with the account's own signature, not something the chain shows.
import { rateForDate, type CbnRate } from "./cbn.ts";
import { canonical } from "./fingerprint.ts";
import type { AssetKey } from "./lots.ts";
import { div, parseDecimal, type Q } from "./q.ts";
import type { Line, Source } from "./types.ts";

export const DECLARATIONS_VERSION = 1;
/** The seal contract's limit (contracts/seal MAX_DECLARATIONS). */
export const MAX_DECLARATION_BYTES = 16_384;

export type Paid = { naira: string; date: string };
export type Answer = { kind: "own-wallet" } | { kind: "payment" } | { kind: "gift" } | ({ kind: "bought" } & Paid) | ({ kind: "own-wallet" } & Paid);
export type OpeningLot = { units: string } & Paid;
export type Declarations = {
  v: typeof DECLARATIONS_VERSION;
  account: string;
  /** Keyed by the line's operation id. */
  answers: Record<string, Answer>;
  /** Keyed by asset ("XLM" or "CODE:ISSUER"): the holding at 1 January 2026, oldest lot first. */
  opening: Record<AssetKey, OpeningLot[]>;
};

export const SENT_ANSWERS = ["own-wallet", "payment", "gift"] as const;
export const RECEIVED_ANSWERS = ["bought", "own-wallet"] as const;
/** The paragraph each answer applies, by the direction of the line it answers. */
export const ANSWER_PARA = {
  sent: { "own-wallet": "7.2.2", payment: "7.1 #5", gift: "7.1 #15" },
  received: { bought: "9.3.1", "own-wallet": "7.2.2" },
} as const;

export const empty = (account: string): Declarations => ({ v: DECLARATIONS_VERSION, account, answers: {}, opening: {} });
export const isEmpty = (d: Declarations | null | undefined) => !d || (!Object.keys(d.answers).length && !Object.keys(d.opening).length);

/** The bytes sealed on-chain, and hashed into the fingerprint: canonical JSON, UTF-8. */
export const encode = (d: Declarations): Uint8Array => new TextEncoder().encode(canonical(d));

const NAIRA = /^(?:0|[1-9]\d{0,14})(?:\.\d{1,2})?$/;
const UNITS = /^(?:0|[1-9]\d{0,12})(?:\.\d{1,7})?$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const ASSET = /^(?:XLM|[A-Za-z0-9]{1,12}:G[A-Z2-7]{55})$/;
const OP_ID = /^\d{1,20}$/;
const validDate = (s: string) => DATE.test(s) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;

export class DeclarationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DeclarationError";
  }
}

const has = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
const keysAre = (o: Record<string, unknown>, allowed: string[]) => Object.keys(o).every((k) => allowed.includes(k));

/** Parses untrusted JSON (a URL, the contract) into declarations, or throws a DeclarationError saying what's wrong. Shape only. */
export function parse(json: string | Uint8Array): Declarations {
  const text = typeof json === "string" ? json : new TextDecoder("utf-8", { fatal: true }).decode(json);
  if (new TextEncoder().encode(text).length > MAX_DECLARATION_BYTES) throw new DeclarationError(`The answers are longer than the seal contract holds (${MAX_DECLARATION_BYTES} bytes).`);
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new DeclarationError("The answers aren't valid JSON.");
  }
  const bad = (why: string): never => {
    throw new DeclarationError(why);
  };
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) bad("The answers must be an object.");
  const r = raw as Record<string, unknown>;
  if (!keysAre(r, ["v", "account", "answers", "opening"])) bad("The answers have a field Plumb doesn't know.");
  if (r.v !== DECLARATIONS_VERSION) bad(`Plumb reads version ${DECLARATIONS_VERSION} answers; these are version ${String(r.v)}.`);
  if (typeof r.account !== "string") bad("The answers don't name their account.");
  const answers: Record<string, Answer> = {};
  const ra = r.answers;
  if (!ra || typeof ra !== "object" || Array.isArray(ra)) bad("`answers` must be an object.");
  for (const [id, a] of Object.entries(ra as Record<string, unknown>)) {
    if (!OP_ID.test(id)) bad(`"${id}" isn't an operation id.`);
    if (!a || typeof a !== "object") bad(`The answer for ${id} isn't an object.`);
    const x = a as Record<string, unknown>;
    if (x.kind === "payment" || x.kind === "gift" || (x.kind === "own-wallet" && !has(x, "naira") && !has(x, "date"))) {
      if (!keysAre(x, ["kind"])) bad(`The answer for ${id} has a field it doesn't take.`);
      answers[id] = { kind: x.kind } as Answer;
    } else if (x.kind === "bought" || x.kind === "own-wallet") {
      if (!keysAre(x, ["kind", "naira", "date"])) bad(`The answer for ${id} has a field it doesn't take.`);
      answers[id] = { kind: x.kind, ...paid(x, `the answer for ${id}`) } as Answer;
    } else bad(`"${String(x.kind)}" isn't an answer Plumb knows (line ${id}).`);
  }
  const opening: Record<AssetKey, OpeningLot[]> = {};
  const ro = r.opening;
  if (!ro || typeof ro !== "object" || Array.isArray(ro)) bad("`opening` must be an object.");
  for (const [asset, lots] of Object.entries(ro as Record<string, unknown>)) {
    if (!ASSET.test(asset)) bad(`"${asset}" isn't an asset (XLM or CODE:ISSUER).`);
    if (!Array.isArray(lots) || !lots.length) bad(`The opening holding of ${asset} needs at least one lot.`);
    opening[asset] = (lots as unknown[]).map((l, i) => {
      if (!l || typeof l !== "object") bad(`Lot ${i + 1} of ${asset} isn't an object.`);
      const x = l as Record<string, unknown>;
      if (!keysAre(x, ["units", "naira", "date"])) bad(`Lot ${i + 1} of ${asset} has a field it doesn't take.`);
      if (typeof x.units !== "string" || !UNITS.test(x.units) || parseDecimal(x.units).n === 0n) bad(`Lot ${i + 1} of ${asset}: units must be a positive number with at most 7 decimals.`);
      return { units: x.units as string, ...paid(x, `lot ${i + 1} of ${asset}`) };
    });
  }
  return { v: DECLARATIONS_VERSION, account: r.account as string, answers, opening };
}

function paid(x: Record<string, unknown>, what: string): Paid {
  if (typeof x.naira !== "string" || !NAIRA.test(x.naira)) throw new DeclarationError(`In ${what}, the naira paid must be a number with at most 2 decimals, like 150000 or 150000.50.`);
  if (typeof x.date !== "string" || !validDate(x.date)) throw new DeclarationError(`In ${what}, the date must be a real date written yyyy-mm-dd.`);
  return { naira: x.naira, date: x.date };
}

/** What the declarations are checked against: the statement's lines and its opening balances. */
export type Context = { account: string; lines: Pick<Line, "id" | "kind" | "at" | "moves">[]; opening: Map<AssetKey, bigint> | null; cbn: CbnRate[] };

const watDate = (iso: string) => new Date(Date.parse(iso) + 3_600_000).toISOString().slice(0, 10);
const toStroops = (units: string) => {
  const x = parseDecimal(units);
  return (x.n * 10_000_000n) / x.d;
};

/** Checks the declarations fit this account's statement. Returns every problem, in plain words; empty when they fit. */
export function check(d: Declarations, ctx: Context): string[] {
  const problems: string[] = [];
  if (d.account !== ctx.account) problems.push(`These answers are for ${d.account}, not ${ctx.account}.`);
  const byId = new Map(ctx.lines.map((l) => [l.id, l]));
  const first = ctx.cbn[0]?.date;
  const rated = (date: string, what: string) => {
    if (!first || date < first || !rateForDate(ctx.cbn, date)) problems.push(`${what}: the CBN publishes no rate Plumb can read for ${date} (its series starts ${first ?? "nowhere"}), so the naira paid can't be converted.`);
  };
  for (const [id, a] of Object.entries(d.answers)) {
    const l = byId.get(id);
    if (!l) {
      problems.push(`Line ${id} isn't on this statement.`);
      continue;
    }
    const dir = l.kind === "sent" ? "sent" : l.kind === "received" || l.kind === "created" ? "received" : null;
    if (!dir) {
      problems.push(`Line ${id} is a ${l.kind}: the holder answers transfers only.`);
      continue;
    }
    const allowed: readonly string[] = dir === "sent" ? SENT_ANSWERS : RECEIVED_ANSWERS;
    const withCost = "naira" in a;
    if (!allowed.includes(a.kind) || (dir === "sent") === withCost) {
      problems.push(`Line ${id} was ${dir}: "${a.kind}"${withCost ? " with a price" : ""} doesn't answer it.`);
      continue;
    }
    if (withCost) {
      if (a.date > watDate(l.at)) problems.push(`Line ${id}: the purchase date ${a.date} is after the units arrived (${watDate(l.at)}).`);
      rated(a.date, `Line ${id}`);
    }
  }
  for (const [asset, lots] of Object.entries(d.opening)) {
    const held = ctx.opening?.get(asset);
    if (!ctx.opening) {
      problems.push("This account's history doesn't reach 1 January 2026, so its opening holdings aren't known to answer for.");
      break;
    }
    if (!held) {
      problems.push(`${asset.split(":")[0]} wasn't held on 1 January 2026.`);
      continue;
    }
    const sum = lots.reduce((s, l) => s + toStroops(l.units), 0n);
    if (sum !== held) problems.push(`The ${asset.split(":")[0]} lots add up to ${fmt(sum)}; the account held ${fmt(held)} on 1 January 2026. They must match exactly.`);
    lots.forEach((l, i) => {
      if (l.date > "2025-12-31") problems.push(`${asset.split(":")[0]} lot ${i + 1}: bought ${l.date}, after 1 January 2026.`);
      rated(l.date, `${asset.split(":")[0]} lot ${i + 1}`);
    });
    for (let i = 1; i < lots.length; i++) if (lots[i].date < lots[i - 1].date) problems.push(`${asset.split(":")[0]}: list the lots oldest first (FIFO, ¶9.3.3(3)).`);
  }
  return problems;
}

const fmt = (stroops: bigint) => `${stroops / 10_000_000n}.${(stroops % 10_000_000n).toString().padStart(7, "0")}`.replace(/\.?0+$/, "");

/** A declared purchase in dollars: naira paid ÷ the CBN rate on the purchase date (¶9.3.1(1)), with that rate as its source. */
export function declaredCost(p: Paid, cbn: CbnRate[]): { usd: Q; source: Source; exact: boolean } | null {
  const r = rateForDate(cbn, p.date);
  if (!r) return null;
  return { usd: div(parseDecimal(p.naira), parseDecimal(r.rate)), source: { kind: "cbn", date: r.date, rate: r.rate }, exact: r.exact };
}

export const unitsToStroops = toStroops;

/**
 * Applies the holder's answers to the classified lines: each answered transfer takes the treatment and
 * paragraph its answer names, and carries `holder-declared` in place of the question it settled.
 * Call `check` first: an answer that doesn't fit its line is ignored here.
 */
export function apply(lines: Line[], d: Declarations | null): Line[] {
  if (!d || !Object.keys(d.answers).length) return lines;
  return lines.map((l) => {
    const a = d.answers[l.id];
    if (!a) return l;
    if (l.kind === "sent" && !("naira" in a)) {
      const treatment = a.kind === "payment" ? "disposal" : "not-taxable";
      return { ...l, treatment, para: ANSWER_PARA.sent[a.kind], flags: ["holder-declared"], declared: a };
    }
    if ((l.kind === "received" || l.kind === "created") && "naira" in a) {
      return { ...l, treatment: "not-taxable", para: ANSWER_PARA.received[a.kind], flags: ["holder-declared"], declared: a };
    }
    return l;
  });
}
