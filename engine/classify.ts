// Horizon operation records -> statement lines (unvalued). Pure: no network.
import { Address, scValToNative, xdr } from "@stellar/stellar-sdk/base";
import { BLEND_REQUEST, KNOWN_CONTRACTS, ROUTER_FNS } from "./protocols.ts";
import type { Asset, Flag, Line, LineKind, Move } from "./types.ts";

export type HorizonOp = Record<string, unknown> & { id: string; type: string; created_at: string; transaction_hash: string };

export const XLM: Asset = { code: "XLM", issuer: null };

export function stroops(amount: string): bigint {
  const m = /^(\d+)(?:\.(\d{1,7}))?$/.exec(amount);
  if (!m) throw new SyntaxError(`not a Stellar amount: ${amount}`);
  return BigInt(m[1]) * 10_000_000n + BigInt((m[2] ?? "").padEnd(7, "0"));
}

function assetOf(r: Record<string, unknown>, prefix = ""): Asset {
  const type = r[`${prefix}asset_type`];
  if (type === "native") return XLM;
  return { code: String(r[`${prefix}asset_code`]), issuer: String(r[`${prefix}asset_issuer`]) };
}

export const sameAsset = (a: Asset, b: Asset) => a.code === b.code && a.issuer === b.issuer;

type Change = { asset: Asset; from: string; to: string; stroops: bigint };
function changes(op: HorizonOp): Change[] {
  const list = Array.isArray(op.asset_balance_changes) ? (op.asset_balance_changes as Record<string, unknown>[]) : [];
  return list
    // transfer: from → to; mint: to only; burn and clawback: from only.
    .filter((c) => ["transfer", "mint", "burn", "clawback"].includes(String(c.type)) && typeof c.amount === "string")
    .map((c) => ({ asset: assetOf(c), from: String(c.from ?? ""), to: String(c.to ?? ""), stroops: stroops(c.amount as string) }));
}

function decodeArgs(op: HorizonOp): { contract: string; fn: string; args: unknown[] } | null {
  const params = Array.isArray(op.parameters) ? (op.parameters as { value: string }[]) : [];
  if (params.length < 2) return null;
  try {
    const contract = Address.fromScVal(xdr.ScVal.fromXDR(params[0].value, "base64")).toString();
    const fn = String(scValToNative(xdr.ScVal.fromXDR(params[1].value, "base64")));
    const args = params.slice(2).map((p) => {
      try {
        return scValToNative(xdr.ScVal.fromXDR(p.value, "base64"));
      } catch {
        return null;
      }
    });
    return { contract, fn, args };
  } catch {
    return null;
  }
}

function line(op: HorizonOp, kind: LineKind, moves: Move[], protocol: string | null, flags: Flag[] = [], counterparty?: string): Line {
  const t: Record<LineKind, [Line["treatment"], string | null]> = {
    swap: ["disposal", "9.1.2(b)"],
    repay: ["not-taxable", "7.2.6"],
    deposit: ["not-taxable", "10.2(1)"],
    withdraw: ["not-taxable", "10.2(1)"],
    borrow: ["not-taxable", "7.2.6"],
    sent: ["unclassified", "7.2.2"],
    received: ["unclassified", null],
    created: ["unclassified", null],
    unrecognised: ["unclassified", null],
  };
  const [treatment, para] = t[kind];
  const l: Line = { id: op.id, tx: op.transaction_hash, at: op.created_at, kind, protocol, moves, treatment, para, proceeds: null, usd: null, costUsd: null, gain: null, flags };
  if (counterparty) l.counterparty = counterparty;
  return l;
}

const out = (asset: Asset, s: bigint): Move => ({ asset, stroops: s, dir: "out" });
const inn = (asset: Asset, s: bigint): Move => ({ asset, stroops: s, dir: "in" });

function classifyInvoke(op: HorizonOp, acct: string): Line | null {
  const cs = changes(op);
  const mine: Move[] = cs.flatMap((c) => (c.from === acct ? [out(c.asset, c.stroops)] : c.to === acct ? [inn(c.asset, c.stroops)] : []));
  const call = decodeArgs(op);
  const known = call ? KNOWN_CONTRACTS[call.contract] : undefined;

  if (known?.role === "blend-pool" && call?.fn === "submit") {
    const reqs = Array.isArray(call.args[3]) ? (call.args[3] as { request_type?: number }[]) : [];
    const kinds = new Set(
      reqs.map((r) => {
        const t = Number(r.request_type);
        if (t === BLEND_REQUEST.Supply || t === BLEND_REQUEST.SupplyCollateral) return "deposit";
        if (t === BLEND_REQUEST.Withdraw || t === BLEND_REQUEST.WithdrawCollateral) return "withdraw";
        if (t === BLEND_REQUEST.Borrow) return "borrow";
        if (t === BLEND_REQUEST.Repay) return "repay";
        return "other";
      }),
    );
    if (!mine.length) return null;
    if (kinds.size === 1 && !kinds.has("other")) {
      const kind = [...kinds][0] as LineKind;
      return line(op, kind, mine, "Blend", kind === "withdraw" ? ["defi-yield-not-separated"] : []);
    }
    return line(op, "unrecognised", mine, "Blend", ["not-yet-classified"]);
  }

  if (known?.role === "xoxno-controller" && call) {
    if (call.fn === "repay_debt_with_collateral") {
      // The account's collateral leaves the central pool, the aggregator swaps it, and the proceeds repay
      // the debt; any excess comes back to the account. A disposal of the collateral (¶9.1.2(b)),
      // valued at what the swap returned.
      const pool = Object.keys(KNOWN_CONTRACTS).find((k) => KNOWN_CONTRACTS[k].role === "xoxno-pool");
      const agg = Object.keys(KNOWN_CONTRACTS).find((k) => KNOWN_CONTRACTS[k].role === "xoxno-aggregator");
      const given = cs.find((c) => c.from === pool && c.to === call.contract);
      const got = given ? [...cs].reverse().find((c) => c.from === agg && c.to === call.contract && !sameAsset(c.asset, given.asset)) : undefined;
      // The swap happens inside the account's XOXNO position; what reaches the wallet (excess, released
      // collateral) is listed too, as withdrawals from the position.
      if (given && got) return line(op, "swap", [{ ...out(given.asset, given.stroops), where: "position" }, { ...inn(got.asset, got.stroops), where: "position" }, ...mine], "XOXNO");
      return mine.length ? line(op, "unrecognised", mine, "XOXNO", ["not-yet-classified"]) : null;
    }
    const map: Record<string, LineKind> = { supply: "deposit", withdraw: "withdraw", borrow: "borrow", repay: "repay" };
    const kind = map[call.fn];
    if (!mine.length) return null;
    if (kind) return line(op, kind, mine, "XOXNO", kind === "withdraw" ? ["defi-yield-not-separated"] : []);
    return line(op, "unrecognised", mine, "XOXNO", ["not-yet-classified"]);
  }

  const expect = known && call ? ROUTER_FNS[known.role]?.[call.fn] : undefined;
  if (known && call && expect) return routed(op, acct, cs, call.contract, expect, known.protocol);

  if (!mine.length) return null;
  return line(op, "unrecognised", mine, known?.protocol ?? null, [known ? "not-yet-classified" : "unrecognised-contract"]);
}

const isAccount = (a: string) => a.startsWith("G") || a.startsWith("M");

/**
 * A call to a swap router or aggregator, read from the account's own balance changes, netted per asset
 * (a route can hand back part of what it took).
 * - one asset out and another in: a swap, a disposal (¶9.1.2(b));
 * - only out, nothing back in Horizon's record: a deposit into a liquidity pool for a pool share, a Soroban
 *   token Horizon doesn't record (¶10.2(1), flagged `pool-share-unrecorded`);
 * - only in, nothing sent: a withdrawal from a pool (¶10.2(1), flagged as above and for yield).
 * Any other shape, or one the function doesn't allow (a swap paid to another address), is listed and
 * flagged, never guessed.
 */
function routed(op: HorizonOp, acct: string, cs: Change[], router: string, expect: "swap" | "deposit" | "withdraw" | "route", protocol: string): Line | null {
  const net = new Map<string, { asset: Asset; stroops: bigint }>();
  let sent = 0;
  let got = 0;
  for (const c of cs) {
    const d = c.from === acct ? -c.stroops : c.to === acct ? c.stroops : 0n;
    if (d === 0n) continue;
    if (d < 0n) sent++;
    else got++;
    const k = `${c.asset.code}:${c.asset.issuer ?? ""}`;
    const e = net.get(k) ?? { asset: c.asset, stroops: 0n };
    e.stroops += d;
    net.set(k, e);
  }
  if (!sent && !got) return null;
  const outs = [...net.values()].filter((e) => e.stroops < 0n).map((e) => out(e.asset, -e.stroops));
  const ins = [...net.values()].filter((e) => e.stroops > 0n).map((e) => inn(e.asset, e.stroops));
  const moves = [...outs, ...ins];
  // Paid onward to another account: a payment, not a swap or a deposit of this account's.
  const onward = cs.some((c) => (c.from === acct || c.from === router) && c.to !== acct && isAccount(c.to));

  const swap = outs.length === 1 && ins.length === 1 && !onward;
  if (swap && (expect === "swap" || expect === "route")) return line(op, "swap", moves, protocol);

  if ((expect === "deposit" || expect === "route") && outs.length && !got && !onward) {
    // The pool is the last contract the account's units were paid into.
    const pool = [...cs].reverse().find((c) => (c.from === acct || c.from === router) && c.to !== router && !isAccount(c.to))?.to;
    if (pool) return { ...line(op, "deposit", moves, protocol, ["pool-share-unrecorded"]), position: pool };
  }
  if ((expect === "withdraw" || expect === "route") && ins.length && !sent) {
    // The pool is the first contract that paid units out towards the account.
    const pool = cs.find((c) => (c.to === acct || c.to === router) && c.from !== router && c.from !== "" && !isAccount(c.from))?.from;
    if (pool) return { ...line(op, "withdraw", moves, protocol, ["pool-share-unrecorded", "defi-yield-not-separated"]), position: pool };
  }
  return line(op, "unrecognised", moves, protocol, ["not-yet-classified"]);
}

const IGNORED = new Set(["change_trust", "set_options", "bump_sequence", "manage_data", "allow_trust", "set_trust_line_flags", "begin_sponsoring_future_reserves", "end_sponsoring_future_reserves", "revoke_sponsorship", "extend_footprint_ttl", "restore_footprint", "inflation"]);

/** One operation -> a line, or null if it doesn't move this account's assets. */
export function classify(op: HorizonOp, acct: string): Line | null {
  const r = op as Record<string, unknown>;
  switch (op.type) {
    case "create_account":
      if (r.account === acct) return line(op, "created", [inn(XLM, stroops(String(r.starting_balance)))], null, ["receipt-unclassified"], String(r.funder));
      if (r.funder === acct) return line(op, "sent", [out(XLM, stroops(String(r.starting_balance)))], null, ["payment-or-own-wallet"], String(r.account));
      return null;
    case "payment": {
      if (r.from === r.to) return null;
      const m = stroops(String(r.amount));
      if (r.from === acct) return line(op, "sent", [out(assetOf(r), m)], null, ["payment-or-own-wallet"], String(r.to));
      if (r.to === acct) return line(op, "received", [inn(assetOf(r), m)], null, ["receipt-unclassified"], String(r.from));
      return null;
    }
    case "path_payment_strict_send":
    case "path_payment_strict_receive": {
      const given = out(assetOf(r, "source_"), stroops(String(r.source_amount)));
      const got = inn(assetOf(r), stroops(String(r.amount)));
      if (r.from === acct && r.to === acct) return line(op, "swap", [given, got], "Stellar DEX");
      if (r.from === acct) return line(op, "sent", [given], null, ["payment-or-own-wallet"], String(r.to));
      if (r.to === acct) return line(op, "received", [got], null, ["receipt-unclassified"], String(r.from));
      return null;
    }
    case "create_claimable_balance":
      if (r.source_account === acct) {
        const a = String(r.asset);
        const asset = a === "native" ? XLM : { code: a.split(":")[0], issuer: a.split(":")[1] ?? null };
        return line(op, "sent", [out(asset, stroops(String(r.amount)))], null, ["payment-or-own-wallet"]);
      }
      return null;
    case "invoke_host_function":
      return classifyInvoke(op, acct);
    default:
      if (IGNORED.has(op.type)) return null;
      return line(op, "unrecognised", [], null, ["not-yet-classified"]);
  }
}
