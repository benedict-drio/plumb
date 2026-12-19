// Balances at the start of the year, rebuilt backward from the live balances: live minus every balance
// change since then (Horizon effects) plus every fee paid since then (`fee_charged`, failed transactions
// included). The same rule rebuilt 65 of 65 real accounts exactly (E-002). Pure: no network.
import type { AssetKey } from "./lots.ts";
import { stroops } from "./classify.ts";

export type Effect = Record<string, unknown> & { type: string; created_at: string; paging_token: string };
export type Tx = { hash: string; created_at: string; fee_account: string; fee_charged: string | number; successful?: boolean };
export type Balance = { asset_type: string; asset_code?: string; asset_issuer?: string; balance: string; liquidity_pool_id?: string };

export const keyOf = (type: unknown, code?: unknown, issuer?: unknown): AssetKey =>
  type === "native" ? "XLM" : `${String(code)}:${String(issuer)}`;
const poolAsset = (s: string): AssetKey => (s === "native" ? "XLM" : s);

export function liveBalances(balances: Balance[]): Map<AssetKey, bigint> {
  const m = new Map<AssetKey, bigint>();
  for (const b of balances) if (b.asset_type !== "liquidity_pool_shares") m.set(keyOf(b.asset_type, b.asset_code, b.asset_issuer), stroops(b.balance));
  return m;
}

/** Net change per asset carried by one effect, as seen from this account. */
export function effectDelta(e: Effect, skipTrade: boolean): [AssetKey, bigint][] {
  const s = (x: unknown) => stroops(String(x));
  switch (e.type) {
    case "account_created":
      return [["XLM", s(e.starting_balance)]];
    case "account_credited":
      return [[keyOf(e.asset_type, e.asset_code, e.asset_issuer), s(e.amount)]];
    case "account_debited":
      return [[keyOf(e.asset_type, e.asset_code, e.asset_issuer), -s(e.amount)]];
    case "trade":
      if (skipTrade) return [];
      return [
        [keyOf(e.bought_asset_type, e.bought_asset_code, e.bought_asset_issuer), s(e.bought_amount)],
        [keyOf(e.sold_asset_type, e.sold_asset_code, e.sold_asset_issuer), -s(e.sold_amount)],
      ];
    case "liquidity_pool_trade": {
      if (skipTrade) return [];
      const b = e.bought as { asset: string; amount: string };
      const so = e.sold as { asset: string; amount: string };
      // Named from the pool's side: the pool bought what this account sold.
      return [[poolAsset(b.asset), -s(b.amount)], [poolAsset(so.asset), s(so.amount)]];
    }
    case "liquidity_pool_deposited":
      return (e.reserves_deposited as { asset: string; amount: string }[]).map((r) => [poolAsset(r.asset), -s(r.amount)]);
    case "liquidity_pool_withdrew":
      return (e.reserves_received as { asset: string; amount: string }[]).map((r) => [poolAsset(r.asset), s(r.amount)]);
    default:
      return [];
  }
}

/** The operation id an effect belongs to (Horizon's paging token is "<op id>-<n>"). */
export const opOf = (e: Effect) => e.paging_token.split("-")[0];

/**
 * Balances at `since`. `effects` and `txs` must include everything from `since` to now. `ownPathPayments`
 * holds the ids of path payments this account sent: their trade effects are already in its credited and
 * debited effects, so they are skipped (the rule that made the rebuild exact).
 */
export function balancesAt(
  live: Map<AssetKey, bigint>,
  effects: Effect[],
  txs: Tx[],
  account: string,
  since: string,
  ownPathPayments: Set<string>,
): Map<AssetKey, bigint> {
  const out = new Map(live);
  const bump = (k: AssetKey, v: bigint) => out.set(k, (out.get(k) ?? 0n) + v);
  for (const e of effects) {
    if (e.created_at < since) continue;
    const skip = (e.type === "trade" || e.type === "liquidity_pool_trade") && ownPathPayments.has(opOf(e));
    for (const [k, v] of effectDelta(e, skip)) bump(k, -v);
  }
  for (const t of txs) if (t.created_at >= since && t.fee_account === account) bump("XLM", BigInt(t.fee_charged));
  return out;
}

/** Fees this account paid, one per transaction, in time order. */
export function feesPaid(txs: Tx[], account: string, from: string, to: string): { tx: string; at: string; stroops: bigint; failed: boolean }[] {
  return txs
    .filter((t) => t.fee_account === account && t.created_at >= from && t.created_at < to)
    .map((t) => ({ tx: t.hash, at: t.created_at, stroops: BigInt(t.fee_charged), failed: t.successful === false }))
    .sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
}
