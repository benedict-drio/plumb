import { rpc, scValToNative, xdr } from "@stellar/stellar-sdk";
const s = new rpc.Server("https://soroban-testnet.stellar.org");
const got = await s.getTransaction(process.argv[2]);
console.log("status", got.status, "ledger", got.ledger, "createdAt", new Date(got.createdAt * 1000).toISOString());
const nat = v => { try { return scValToNative(v); } catch { try { return scValToNative(xdr.ScVal.fromXDR(v.toXDR?.() ?? v)); } catch (e) { return "<" + (e.message.slice(0, 40)) + ">"; } } };
const ser = o => JSON.stringify(o, (k, v) => typeof v === "bigint" ? v.toString() : (v && v.type === "Buffer" ? Buffer.from(v.data).toString("hex") : (v instanceof Uint8Array ? Buffer.from(v).toString("hex") : v)));
const out = [];
for (const e of (got.events?.contractEventsXdr ?? []).flat()) {
  const v0 = e.body.v0;
  const topics = (v0.topics ?? []).map(nat); const data = nat(v0.data);
  const cid = e.contractId?.toString?.() ?? String(e.contractId);
  out.push({ contract: cid, topics, data });
  console.log(cid.slice(0, 8), ser(topics), ser(data));
}
if (process.argv[3]) (await import("node:fs")).writeFileSync(process.argv[3], ser({ hash: process.argv[2], ledger: got.ledger, createdAt: got.createdAt, events: out }));
