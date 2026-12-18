import { rpc, Address, xdr, Asset, Networks } from "@stellar/stellar-sdk";
const s = new rpc.Server("https://soroban-testnet.stellar.org");
const ids = { CctpForwarder: "CA66Q2WFBND6V4UEB7RD4SAXSVIWMD6RA4X3U32ELVFGXV5PJK4T4VSZ", TokenMessengerMinter: "CDNG7HXAPBWICI2E3AUBP3YZWZELJLYSB6F5CC7WLDTLTHVM74SLRTHP", MessageTransmitter: "CBJ6MTCKKZG73PMDZCJMSFRD7DQEMI4FKDH7CGDSV4W6FHCRBCQAVVJY", USDC_SAC: "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA" };
const net = await s.getNetwork(); console.log("network", net.passphrase, "protocol", net.protocolVersion);
for (const [k, id] of Object.entries(ids)) {
  let e, r = {}; try { e = await s.getContractData(id, xdr.ScVal.scvLedgerKeyContractInstance()); } catch (err) { e = null; r.err = String(err).slice(0,80); }
  const exe = null; if (e) console.log("  entry keys:", Object.keys(e));
  console.log(k, id, e ? `exists liveUntil=${e.liveUntilLedgerSeq}` : "MISSING", r.err||"");
}
const usdc = new Asset("USDC", "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5");
console.log("SAC for Circle testnet USDC:", usdc.contractId(Networks.TESTNET), usdc.contractId(Networks.TESTNET) === ids.USDC_SAC ? "MATCHES" : "DIFFERS");
