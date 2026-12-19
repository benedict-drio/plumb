// Sends a seal naming a holder whose key nobody has, signed only by the forger. Two variants:
// 1) the simulated address-auth entry for the holder, left unsigned; 2) that entry swapped for
// source-account credentials (claiming the tx source is the holder).
import { createRequire } from "node:module";
const require = createRequire(process.cwd() + "/package.json");
const { Keypair, rpc, Contract, TransactionBuilder, Networks, nativeToScVal, xdr, Address } = require("@stellar/stellar-sdk");
const C = process.argv[2], HOLDER = process.argv[3];
const forger = Keypair.fromSecret(process.env.FORGER);
const server = new rpc.Server("https://soroban-testnet.stellar.org");
for (const variant of ["unsigned-address-auth"]) {
  const fp = Buffer.from((await crypto.subtle.digest("SHA-256", new TextEncoder().encode("forge-" + variant + Date.now()))));
  const acct = await server.getAccount(forger.publicKey());
  const op = new Contract(C).call("seal", new Address(HOLDER).toScVal(), xdr.ScVal.scvBytes(fp), nativeToScVal(2026, { type: "u32" }), xdr.ScVal.scvBytes(Buffer.from("{}")));
  let tx = new TransactionBuilder(acct, { fee: "1000000", networkPassphrase: Networks.TESTNET }).addOperation(op).setTimeout(60).build();
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) { console.log(variant, "simulation error:", sim.error.slice(0, 120)); continue; }
  tx = rpc.assembleTransaction(tx, sim).build();
  if (variant === "source-account-claim") {
    const env = tx.toEnvelope();
    const body = env.v1().tx().operations()[0].body().invokeHostFunctionOp();
    body.auth(body.auth().map((a) => new xdr.SorobanAuthorizationEntry({ credentials: xdr.SorobanCredentials.sorobanCredentialsSourceAccount(), rootInvocation: a.rootInvocation() })));
    tx = TransactionBuilder.fromXDR(env.toXDR("base64"), Networks.TESTNET);
  }
  console.log(variant, "auth entries:", tx.toEnvelope().v1.tx.operations[0].body.invokeHostFunctionOp.auth.map((a) => a.credentials.type));
  tx.sign(forger);
  const sent = await server.sendTransaction(tx);
  if (sent.status !== "PENDING") { console.log(variant, "send:", sent.status, sent.errorResult?.result?.type); continue; }
  let r; for (let i = 0; i < 20; i++) { r = await server.getTransaction(sent.hash); if (r.status !== "NOT_FOUND") break; await new Promise((s) => setTimeout(s, 1500)); }
  console.log(variant, "tx", sent.hash, "->", r.status, r.resultXdr?.result?.type, JSON.stringify(r.resultXdr?.result?.value?.[0] ?? null).slice(0,200));
}
