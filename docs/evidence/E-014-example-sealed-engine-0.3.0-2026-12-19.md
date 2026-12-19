# E-014 · The example statement sealed under engine 0.3.0, recomputed and verified

**Date:** 2026-12-19 · **Account:** `GAVWFZK5BGCGBWH4O2CXAHXVRIYVAMGCTZJ24IPLVNLT2WQ2LJBDEEBP` (XOXNO Accumulator, published by xoxno.com; D-010)

1. `node engine/cli.ts GAVW… --verify` at 09:53 UTC: fingerprint `4ceb17c037756dfdba40d3783507c1fe14cab392dd0b1ac41e9ecfd323155f4b`; it printed "Not sealed".
   The account had traded since E-011 (fingerprint `724d84f7…`), so its 2026 statement had changed.
2. On https://plumb-gray.vercel.app/s/GAVW… (production; 211 lines, ₦736,809.85 from 13 disposals, net gain ₦219.01 on 2 of 13, 11 cost unknown) a browser clicked "Seal this statement".
   The page showed "Sealed just now on Stellar testnet · ledger 6,330,098 · 19 Dec 2026 09:55 UTC · contract CAA2LE…CSQW · tx 104781…eb47 · Read back from the contract."
3. Horizon testnet: tx `1047815367ffdd5d9d6cf23b5fba1c21ee59ff0eafc95c087dc9e5792347eb47`, ledger 6,330,098, 2026-12-19T09:55:45Z, successful, source the sealer `GDOJ…XOIA`.
   Raw: [`E-014-seal-tx-2026-12-19.json`](E-014-seal-tx-2026-12-19.json).
4. `node engine/cli.ts GAVW… --verify` again: the same fingerprint, "Sealed on Stellar testnet: ledger 6330098, 2026-12-19T09:55:45.000Z", exit 0.
   Output: [`E-014-cli-verify-2026-12-19.txt`](E-014-cli-verify-2026-12-19.txt).

So the production statement and a local recompute from the chain give the same fingerprint, and the CLI reads the seal the site wrote.
