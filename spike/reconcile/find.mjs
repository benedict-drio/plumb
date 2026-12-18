// Read-only: find live Blend pools and the accounts using them, from mainnet RPC events.
// usage: node find.mjs [ledgersBack=17000]
import { xdr, scValToNative, StrKey } from "@stellar/stellar-sdk";
const RPC = process.env.RPC ?? "https://mainnet.sorobanrpc.com";
const BACKSTOPS = [
  "CAQQR5SWBXKIGZKPBZDH3KM5GQ5GUTPKB7JAFCINLZBC5WXPJKRG3IM7", // Blend v2 backstop (docs.blend.capital/mainnet-deployments)
  "CCS4AZ5ORM6VLLPJTJUFRNXWBMHOO3L5WHHRPL2ZMILE35ZDMQFHOQMJ", // Blend v2.1 backstop
];
const back = Number(process.argv[2] ?? 17000);
async function rpc(method, params) {
  const r = await fetch(RPC, { method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
  const j = await r.json(); if (j.error) throw new Error(method + ": " + JSON.stringify(j.error)); return j.result;
}
const nat = (b64) => { try { const v = scValToNative(xdr.ScVal.fromXDR(b64, "base64")); return typeof v === "bigint" ? v.toString() : v; } catch { return "?"; } };
async function events(contractIds, start) {
  const out = []; let cursor;
  for (let i = 0; i < 30; i++) {
    const p = cursor ? { filters: [{ type: "contract", contractIds }], pagination: { cursor, limit: 200 } }
                     : { startLedger: start, filters: [{ type: "contract", contractIds }], pagination: { limit: 200 } };
    const r = await rpc("getEvents", p); out.push(...r.events);
    if (r.events.length < 200) break; cursor = r.cursor;
  }
  return out;
}
const latest = (await rpc("getLatestLedger", {})).sequence;
const start = latest - back;
const be = await events(BACKSTOPS, start);
const pools = new Map();
for (const e of be) for (const t of e.topic.map(nat)) if (typeof t === "string" && StrKey.isValidContract(t) && !BACKSTOPS.includes(t)) pools.set(t, (pools.get(t) ?? 0) + 1);
console.log(JSON.stringify({ rpc: RPC, latest, start, backstopEvents: be.length, pools: Object.fromEntries(pools) }, null, 1));
const poolIds = [...pools.keys()].slice(0, 5);
if (!poolIds.length) process.exit(0);
const pe = await events(poolIds, start);
const names = {}; const users = new Map();
for (const e of pe) {
  const tp = e.topic.map(nat); names[tp[0]] = (names[tp[0]] ?? 0) + 1;
  for (const t of tp) if (typeof t === "string" && StrKey.isValidEd25519PublicKey(t)) { const u = users.get(t) ?? { n: 0, kinds: {} }; u.n++; u.kinds[tp[0]] = (u.kinds[tp[0]] ?? 0) + 1; users.set(t, u); }
}
console.log(JSON.stringify({ poolEvents: pe.length, eventNames: names, users: users.size,
  top: [...users.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, 15) }, null, 1));
if (process.env.USERS_OUT) (await import("node:fs")).writeFileSync(process.env.USERS_OUT, [...users.keys()].join("\n"));
