// Read-only: Soroswap router events over a window -> event names and liquidity providers.
import { xdr, scValToNative, StrKey } from "@stellar/stellar-sdk";
const RPC = process.env.RPC ?? "https://mainnet.sorobanrpc.com";
const ROUTER = "CAG5LRYQ5JVEUI5TEID72EYOVX44TTUJT5BQR2J6J77FH65PCCFAJDDH"; // github.com/soroswap/core public/mainnet.contracts.json
const rpc = async (method, params) => { const j = await (await fetch(RPC, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) })).json(); if (j.error) throw new Error(JSON.stringify(j.error)); return j.result; };
const nat = (b) => { try { return scValToNative(xdr.ScVal.fromXDR(b, "base64")); } catch { return "?"; } };
const latest = (await rpc("getLatestLedger", {})).sequence; const start = latest - Number(process.argv[2] ?? 100000);
const ev = []; let cursor;
for (let i = 0; i < 30; i++) { const r = await rpc("getEvents", cursor ? { filters: [{ type: "contract", contractIds: [ROUTER] }], pagination: { cursor, limit: 200 } } : { startLedger: start, filters: [{ type: "contract", contractIds: [ROUTER] }], pagination: { limit: 200 } }); ev.push(...r.events); if (r.events.length < 200) break; cursor = r.cursor; }
const names = {}; const lp = new Map(); let sample;
for (const e of ev) { const tp = e.topic.map(nat); const k = tp.map(String).join("/"); names[k] = (names[k] ?? 0) + 1;
  if (/add/i.test(k)) { const d = nat(e.value); sample ??= { tx: e.txHash, topics: tp.map(String), data: JSON.parse(JSON.stringify(d, (_, v) => typeof v === "bigint" ? v.toString() : v)) };
    const to = d?.to ?? d?.recipient; if (typeof to === "string" && StrKey.isValidEd25519PublicKey(to)) lp.set(to, (lp.get(to) ?? 0) + 1); } }
console.log(JSON.stringify({ latest, start, routerEvents: ev.length, names, addLiquidityProviders: [...lp.keys()].slice(0, 20), sample }, null, 1));
