// Read-only: rebuild an account's current balances from its full Horizon history (effects + fees),
// in exact stroops, and report the per-asset residual vs. live balances.
// usage: node reconcile.mjs <G...> [maxPages=60]
const H = process.env.HORIZON ?? "https://horizon.stellar.org";
const [acct, maxPagesArg] = process.argv.slice(2); const maxPages = Number(maxPagesArg ?? 60);
const S = (a) => { const [i, f = ""] = a.split("."); return BigInt(i) * 10000000n + BigInt((f + "0000000").slice(0, 7)) * (a.startsWith("-") ? -1n : 1n); };
const fmt = (s) => { const n = s < 0n; const v = n ? -s : s; return (n ? "-" : "") + (v / 10000000n) + "." + String(v % 10000000n).padStart(7, "0"); };
const key = (t, c, i) => (t === "native" || (!c && !t) ? "native" : `${c}:${i}`);
async function get(u) { for (let k = 0; k < 6; k++) { let r; try { r = await fetch(u); } catch (e) { await new Promise(s => setTimeout(s, 1500 * (k + 1))); continue; } if (r.status === 429) { await new Promise(s => setTimeout(s, 2000 * (k + 1))); continue; } if (!r.ok) throw new Error(r.status + " " + u); return r.json(); } throw new Error("429 " + u); }
async function all(path) { const out = []; let u = `${H}${path}${path.includes("?") ? "&" : "?"}order=asc&limit=200`; let capped = false;
  for (let p = 0; ; p++) { if (p >= maxPages) { capped = true; break; } const j = await get(u); const rec = j._embedded.records; out.push(...rec); if (rec.length < 200) break; u = j._links.next.href; } return { out, capped }; }
const A = await get(`${H}/accounts/${acct}`);
const live = {}; for (const b of A.balances) live[b.asset_type === "liquidity_pool_shares" ? `pool:${b.liquidity_pool_id}` : key(b.asset_type, b.asset_code, b.asset_issuer)] = S(b.balance);
const { out: effs, capped: ce } = await all(`/accounts/${acct}/effects`);
const { out: txs, capped: ct } = await all(`/accounts/${acct}/transactions?include_failed=true`);
// trade/liquidity_pool_trade effects inside a path payment SENT BY this account are already covered by the
// payment's account_credited/account_debited endpoints. When another account's path payment fills this
// account's resting offer, the trade effect is this account's only record of it, so it is counted.
const opType = {}; const PATH = new Set(["path_payment_strict_send", "path_payment_strict_receive"]);
for (const e of effs) if (e.type === "trade" || e.type === "liquidity_pool_trade") { const op = e.paging_token.split("-")[0]; if (!opType[op]) { const o = await get(`${H}/operations/${op}`); opType[op] = { type: o.type, from: o.from ?? o.source_account }; } }
const skipTrade = (e) => { const o = opType[e.paging_token.split("-")[0]]; return PATH.has(o.type) && o.from === acct; };
const calc = {}; const add = (k, v) => (calc[k] = (calc[k] ?? 0n) + v); const types = {}; const unhandled = {};
for (const e of effs) { types[e.type] = (types[e.type] ?? 0) + 1;
  switch (e.type) {
    case "account_created": add("native", S(e.starting_balance)); break;
    case "account_credited": add(key(e.asset_type, e.asset_code, e.asset_issuer), S(e.amount)); break;
    case "account_debited": add(key(e.asset_type, e.asset_code, e.asset_issuer), -S(e.amount)); break;
    case "liquidity_pool_trade": if (skipTrade(e)) break; add(e.bought.asset === "native" ? "native" : e.bought.asset, -S(e.bought.amount)); add(e.sold.asset === "native" ? "native" : e.sold.asset, S(e.sold.amount)); break;
    case "trade": if (skipTrade(e)) break; add(key(e.bought_asset_type, e.bought_asset_code, e.bought_asset_issuer), S(e.bought_amount)); add(key(e.sold_asset_type, e.sold_asset_code, e.sold_asset_issuer), -S(e.sold_amount)); break;
    case "liquidity_pool_deposited": for (const r of e.reserves_deposited) add(r.asset === "native" ? "native" : r.asset, -S(r.amount)); add(`pool:${e.liquidity_pool.id}`, S(e.shares_received)); break;
    case "liquidity_pool_withdrew": for (const r of e.reserves_received) add(r.asset === "native" ? "native" : r.asset, S(r.amount)); add(`pool:${e.liquidity_pool.id}`, -S(e.shares_redeemed)); break;
    default: unhandled[e.type] = (unhandled[e.type] ?? 0) + 1; }
}
let fees = 0n, feeTx = 0; for (const t of txs) if (t.fee_account === acct) { fees += BigInt(t.fee_charged); feeTx++; }
add("native", -fees);
const created = effs[0]?.type === "account_created";
const keys = [...new Set([...Object.keys(live), ...Object.keys(calc)])];
const rows = keys.map(k => ({ asset: k.length > 30 ? k.slice(0, 18) + "…" : k, live: fmt(live[k] ?? 0n), rebuilt: fmt(calc[k] ?? 0n), residual: fmt((live[k] ?? 0n) - (calc[k] ?? 0n)), exact: (live[k] ?? 0n) === (calc[k] ?? 0n) }));
console.log(JSON.stringify({ account: acct, fullHistory: created, firstEffect: effs[0]?.created_at, capped: ce || ct, effects: effs.length, txs: txs.length, feeTx, fees: fmt(fees), effectTypes: types, unhandled, allExact: rows.every(r => r.exact), rows }, null, 1));
