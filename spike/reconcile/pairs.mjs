// Read-only: SoroswapPair events (any pair contract) over a window -> deposit/withdraw providers.
import { xdr, nativeToScVal, scValToNative, StrKey } from "@stellar/stellar-sdk";
const RPC = process.env.RPC ?? "https://mainnet.sorobanrpc.com";
const rpc = async (m, p) => { const j = await (await fetch(RPC, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: m, params: p }) })).json(); if (j.error) throw new Error(JSON.stringify(j.error)); return j.result; };
const nat = (b) => { try { return scValToNative(xdr.ScVal.fromXDR(b, "base64")); } catch { return "?"; } };
const T = nativeToScVal("SoroswapPair", { type: "string" }).toXDR("base64");
const latest = (await rpc("getLatestLedger", {})).sequence; const start = latest - Number(process.argv[2] ?? 100000);
const f = [{ type: "contract", topics: [[T, "*"]] }]; const ev = []; let cursor;
for (let i = 0; i < 40; i++) { const r = await rpc("getEvents", cursor ? { filters: f, pagination: { cursor, limit: 200 } } : { startLedger: start, filters: f, pagination: { limit: 200 } }); ev.push(...r.events); if (r.events.length < 200) break; cursor = r.cursor; }
const names = {}; const prov = {}; let sample;
for (const e of ev) { const tp = e.topic.map(nat); const k = String(tp[1]); names[k] = (names[k] ?? 0) + 1;
  if (k === "deposit" || k === "withdraw") { const d = nat(e.value); sample ??= { tx: e.txHash, pair: e.contractId, data: JSON.parse(JSON.stringify(d, (_, v) => typeof v === "bigint" ? v.toString() : v)) };
    for (const v of Object.values(d ?? {})) if (typeof v === "string" && StrKey.isValidEd25519PublicKey(v)) (prov[v] ??= []).push(`${k}@${e.contractId}`); } }
console.log(JSON.stringify({ latest, start, pairEvents: ev.length, names, providers: Object.keys(prov).length, prov: Object.fromEntries(Object.entries(prov).slice(0, 12)), sample }, null, 1));
