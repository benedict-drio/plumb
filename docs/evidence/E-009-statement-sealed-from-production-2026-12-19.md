# E-009 · A real statement sealed from the deployed app and read back

Date: 2026-12-19, 08:39 UTC. App: https://plumb-gray.vercel.app (production, commit d8acd49).
Account: `GAVWFZK5BGCGBWH4O2CXAHXVRIYVAMGCTZJ24IPLVNLT2WQ2LJBDEEBP`, published as "XOXNO - Accumulator"
(xoxno.com) in the stellar.expert directory (D-010).

The statement: ₦182,966.77 disposal proceeds from 4 disposals; 206 lines, 168 flagged; history complete.
Fingerprint `9994c62b35241e9d38dc950d6bd38b8eb4acfdda661f41a9ec279582a0dc69fc`.

1. The page loaded unsealed: the contract held nothing for this fingerprint.
2. "Seal this statement" pressed in Chrome (Playwright). 3.9 s later the page showed:
   `Sealed just now on Stellar testnet · ledger 6,329,187 · 19 Dec 2026 08:39 UTC · contract CAA2LE…CSQW · tx c4f4c7…f96d`
3. Reloaded: the page read the seal from the contract (no tx hash on a later read: the contract doesn't store it).
4. Read independently with the CLI (`stellar contract invoke --send=no -- get --fingerprint 9994…69fc`):
   `{"account":"GAVWFZK5BGCGBWH4O2CXAHXVRIYVAMGCTZJ24IPLVNLT2WQ2LJBDEEBP","ledger":6329187,"timestamp":1797669590,"year":2026}`

Transaction `c4f4c74382e2db48b5a21a84525c02cc03610c9bd510a936ddb705e1d2ccf96d`: SUCCESS in ledger 6,329,187.
Raw `getTransaction` response: [`E-009-statement-seal-tx-testnet-2026-12-19.json`](E-009-statement-seal-tx-testnet-2026-12-19.json).
