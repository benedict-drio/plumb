// Spike: Arc testnet (CCTP domain 26) -> Stellar testnet (domain 27), relayed by us,
// forwarded to a muxed (M) payee address that carries an invoice ID.
// Usage: node run.mjs <invoiceId> [amountUsdc=1] [finality=1000]
import fs from "node:fs";
import {
  Keypair, Networks, TransactionBuilder, Operation, Asset, Horizon, rpc, Contract,
  xdr, nativeToScVal, scValToNative, MuxedAccount, Account, StrKey, BASE_FEE,
} from "@stellar/stellar-sdk";
import { createWalletClient, createPublicClient, http, defineChain, parseAbi, toHex } from "viem";
import { privateKeyToAccount } from "viem/accounts";

const env = Object.fromEntries(fs.readFileSync("keys/testnet.env", "utf8").trim().split("\n").map(l => l.split("=")));
const invoiceId = process.argv[2] ?? "1001";
const amountUsdc = Number(process.argv[3] ?? "1");
const finality = Number(process.argv[4] ?? "1000");

const T0 = Date.now();
const log = (...a) => console.log(`[+${((Date.now() - T0) / 1000).toFixed(1)}s]`, ...a);
const record = { invoiceId, amountUsdc, finality, startedAt: new Date(T0).toISOString() };

// --- constants (sources: Circle CCTP Stellar contracts page, docs.arc.io contract addresses; read 2026-12-18)
const FORWARDER = "CA66Q2WFBND6V4UEB7RD4SAXSVIWMD6RA4X3U32ELVFGXV5PJK4T4VSZ";
const USDC_SAC = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";
const USDC_ISSUER = "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";
const ARC_TOKEN_MESSENGER = "0x8FE6B999Dc680CcFDD5Bf7EB0974218be2542DAA";
const ARC_USDC_ERC20 = "0x3600000000000000000000000000000000000000";
const IRIS = "https://iris-api-sandbox.circle.com";
const arc = defineChain({ id: 5042002, name: "Arc Testnet", nativeCurrency: { name: "USDC", symbol: "USDC", decimals: 18 }, rpcUrls: { default: { http: ["https://rpc.testnet.arc.io"] } } });

const horizon = new Horizon.Server("https://horizon-testnet.stellar.org");
const soroban = new rpc.Server("https://soroban-testnet.stellar.org");
const payee = Keypair.fromSecret(env.STELLAR_PAYEE_SECRET);
const relayer = Keypair.fromSecret(env.STELLAR_RELAYER_SECRET);

// 1. Payee trustline (classic USDC) — the forward fails atomically without it.
const usdc = new Asset("USDC", USDC_ISSUER);
const payeeAcct = await horizon.loadAccount(payee.publicKey());
if (!payeeAcct.balances.some(b => b.asset_code === "USDC" && b.asset_issuer === USDC_ISSUER)) {
  const tx = new TransactionBuilder(payeeAcct, { fee: BASE_FEE, networkPassphrase: Networks.TESTNET })
    .addOperation(Operation.changeTrust({ asset: usdc })).setTimeout(60).build();
  tx.sign(payee);
  const r = await horizon.submitTransaction(tx);
  log("payee trustline created", r.hash); record.trustlineTx = r.hash;
} else log("payee trustline exists");
const balBefore = Number((await horizon.loadAccount(payee.publicKey())).balances.find(b => b.asset_code === "USDC").balance);

// 2. Invoice address: M = payee G + 64-bit invoice id
const muxed = new MuxedAccount(new Account(payee.publicKey(), "0"), invoiceId).accountId();
log("forwardRecipient", muxed); record.forwardRecipient = muxed;

// Hook per Circle's Stellar doc: 24 zero bytes, u32 version 0, u32 len, strkey utf8
const rb = Buffer.from(muxed, "utf8");
const hook = Buffer.alloc(32 + rb.length); hook.writeUInt32BE(0, 24); hook.writeUInt32BE(rb.length, 28); rb.copy(hook, 32);
const forwarderBytes32 = toHex(StrKey.decodeContract(FORWARDER));

// 3. Burn on Arc
const account = privateKeyToAccount(env.EVM_PRIVATE_KEY);
const wallet = createWalletClient({ account, chain: arc, transport: http() });
const pub = createPublicClient({ chain: arc, transport: http() });
const erc20 = parseAbi(["function approve(address,uint256) returns (bool)", "function allowance(address,address) view returns (uint256)", "function balanceOf(address) view returns (uint256)"]);
const tm = parseAbi(["function depositForBurnWithHook(uint256 amount,uint32 destinationDomain,bytes32 mintRecipient,address burnToken,bytes32 destinationCaller,uint256 maxFee,uint32 minFinalityThreshold,bytes hookData)"]);
const amount = BigInt(Math.round(amountUsdc * 1e6));
const maxFee = amount / 1000n; // 10 bps ceiling; Circle quoted 0 for 26->27
if ((await pub.readContract({ address: ARC_USDC_ERC20, abi: erc20, functionName: "allowance", args: [account.address, ARC_TOKEN_MESSENGER] })) < amount) {
  const h = await wallet.writeContract({ address: ARC_USDC_ERC20, abi: erc20, functionName: "approve", args: [ARC_TOKEN_MESSENGER, amount * 100n] });
  await pub.waitForTransactionReceipt({ hash: h }); log("approve", h); record.approveTx = h;
}
const burnHash = await wallet.writeContract({ address: ARC_TOKEN_MESSENGER, abi: tm, functionName: "depositForBurnWithHook",
  args: [amount, 27, forwarderBytes32, ARC_USDC_ERC20, forwarderBytes32, maxFee, finality, toHex(hook)] });
const burnRcpt = await pub.waitForTransactionReceipt({ hash: burnHash });
log("burn on Arc", burnHash, burnRcpt.status); record.burnTx = burnHash; record.burnConfirmedS = (Date.now() - T0) / 1000;

// 4. Attestation
let msg;
for (let i = 0; i < 360; i++) {
  const r = await fetch(`${IRIS}/v2/messages/26?transactionHash=${burnHash}`);
  if (r.ok) { const j = await r.json(); msg = j.messages?.[0]; if (msg?.status === "complete" && msg.attestation && msg.attestation !== "PENDING") break; }
  await new Promise(s => setTimeout(s, 2000));
}
if (msg?.status !== "complete") { log("attestation not complete", msg?.status); fs.writeFileSync(`evidence/run-${invoiceId}.json`, JSON.stringify(record, null, 2)); process.exit(1); }
log("attested", { finalityThresholdExecuted: msg.decodedMessage?.finalityThresholdExecuted, fee: msg.decodedMessage?.decodedMessageBody?.feeExecuted });
record.attestedS = (Date.now() - T0) / 1000; record.decoded = msg.decodedMessage;

// 5. Relay: CctpForwarder.mint_and_forward(message, attestation) signed by OUR relayer
const relayerAcct = await soroban.getAccount(relayer.publicKey());
const op = new Contract(FORWARDER).call("mint_and_forward",
  nativeToScVal(Buffer.from(msg.message.slice(2), "hex"), { type: "bytes" }),
  nativeToScVal(Buffer.from(msg.attestation.slice(2), "hex"), { type: "bytes" }));
let tx = new TransactionBuilder(relayerAcct, { fee: "1000000", networkPassphrase: Networks.TESTNET }).addOperation(op).setTimeout(120).build();
const sim = await soroban.simulateTransaction(tx);
if (rpc.Api.isSimulationError(sim)) { log("simulation error", sim.error); record.simError = sim.error; fs.writeFileSync(`evidence/run-${invoiceId}.json`, JSON.stringify(record, null, 2)); process.exit(1); }
tx = rpc.assembleTransaction(tx, sim).build(); tx.sign(relayer);
const sent = await soroban.sendTransaction(tx);
let got;
for (let i = 0; i < 60; i++) { got = await soroban.getTransaction(sent.hash); if (got.status !== "NOT_FOUND") break; await new Promise(s => setTimeout(s, 1000)); }
log("mint_and_forward", sent.hash, got.status); record.stellarTx = sent.hash; record.stellarStatus = got.status; record.creditedS = (Date.now() - T0) / 1000;

// 6. Evidence: events (does the transfer carry the mux id?) and balance delta
const { execFileSync } = await import("node:child_process");
execFileSync("node", ["events.mjs", sent.hash, `events-${invoiceId}.json`]);
record.events = JSON.parse(fs.readFileSync(`events-${invoiceId}.json`, "utf8")).events; fs.unlinkSync(`events-${invoiceId}.json`);
const t = record.events.find(e => e.topics[0] === "transfer"); log("transfer event", JSON.stringify(t?.data));
const balAfter = Number((await horizon.loadAccount(payee.publicKey())).balances.find(b => b.asset_code === "USDC").balance);
log("payee USDC", balBefore, "->", balAfter); record.payeeDelta = +(balAfter - balBefore).toFixed(7);
fs.writeFileSync(`evidence/run-${invoiceId}.json`, JSON.stringify(record, null, 2));
log("saved", `evidence/run-${invoiceId}.json`);
