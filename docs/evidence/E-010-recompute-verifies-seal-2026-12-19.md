# E-010 · A fresh clone recomputes a production statement and verifies its seal · 2026-12-19

**Claim tested:** anyone can recompute a statement from the chain and check that it is the one Plumb sealed.

1. Commit `5e69610` was pushed to `main` and deployed by Vercel. The production page
   `https://plumb-gray.vercel.app/s/GAVWFZK5BGCGBWH4O2CXAHXVRIYVAMGCTZJ24IPLVNLT2WQ2LJBDEEBP` (D-010 account) carried
   fingerprint `2dfbf5e7424744ec1e3a976511be465c28575a5b6dbe6685ac45e7f752e1e2cd` (engine 0.2.0).
   `node engine/cli.ts` in the working copy had computed the same fingerprint about an hour earlier.
2. "Seal this statement" was clicked on that production page at 09:06 UTC (Playwright). The page showed
   "Sealed just now on Stellar testnet · ledger 6,329,507 · 19 Dec 2026 09:06 UTC", tx
   `6afbf0917fe9e79cd370d54a8d1c676fb834c5917799904edda31d4c76bdc95e`, "Read back from the contract".
   Raw transaction: `E-010-seal-tx-testnet-2026-12-19.json` (successful, ledger 6329507, source the sealer `GDOJ…XOIA`).
3. A fresh `git clone https://github.com/benedict-drio/plumb.git` at `5e69610`, `pnpm install --frozen-lockfile`, then:

```
$ node engine/cli.ts GAVWFZK5BGCGBWH4O2CXAHXVRIYVAMGCTZJ24IPLVNLT2WQ2LJBDEEBP \
    --fingerprint 2dfbf5e7424744ec1e3a976511be465c28575a5b6dbe6685ac45e7f752e1e2cd
```

Full output (exit status 0):

```
Plumb 0.2.0 · 2026 statement
Account GAVWFZK5BGCGBWH4O2CXAHXVRIYVAMGCTZJ24IPLVNLT2WQ2LJBDEEBP
Read 2026-12-19T09:07:14.468Z · Horizon ledger 66075969 · history complete

Disposal proceeds  NGN 182,966.77  (4 disposals)
Net gain           NGN 0.00  (computed on 0 of 4)
Network fees       990.3054074 XLM over 264 transactions (4 failed)
Lines              209, 173 flagged

Disposals
2026-08-29  103.8866425 USDC -> 582.912356 XLM  [para 9.5(1)]
    proceeds NGN 138,926.29 · gain not computed
    flagged: no-cbn-rate-that-day, cost-basis-unknown
    tx 1842df50f5d1cae4de2c9b6e0cce3b00f9562ed88a0c69aa64b279156c3fe9dd
2026-11-19  83.9202131 SUSDE -> 104.8513319 USDE  [para 9.1.2(b)]
    proceeds not valued · gain not computed
    flagged: no-price, cost-basis-unknown
    tx dd98568282dcc1fff005aa6e0cdd91dd53b749c023d6f9f2c6f8eeb750d8c1b0
2026-11-19  20 USDT0 -> 148.2236555 XLM  [para 9.1.2(b)]
    proceeds NGN 27,060.64 · gain not computed
    flagged: cost-basis-unknown
    tx d3fd73f66db60ec490592d6202beee805e2c987604e8a623f2212e5e5f31dc41
2026-12-07  99.9 XLM -> 12.2364862 USDC  [para 9.1.2(b)]
    proceeds NGN 16,979.84 · gain not computed
    flagged: cost-basis-unknown
    tx 3ff0c83f075ec7df78c581aa4e1537bf5dbec3c31727a2ab184c80f0b1c3431d

Flags (lines)
115  receipt-unclassified: Received from another account: a purchase, a gift,
        income or your own wallet. Each has a different cost base.
32  not-yet-classified: This kind of operation isn't classified by the engine
        yet.
9  unrecognised-contract: A Soroban contract Plumb doesn't know yet moved these
        funds, so the movement is listed but not classified.
8  payment-or-own-wallet: Sent to another account. If it's your own wallet it
        isn't a disposal (¶7.2.2); if it paid someone, it is.
5  defi-yield-not-separated: A withdrawal can include interest earned, which is
        income on receipt (¶10.4). It isn't separated from the deposit yet.
4  cost-basis-unknown: Some of the units given up were held before 2026 or
        received without a classification, so their dollar cost isn't known and
        the gain isn't computed.
1  no-cbn-rate-that-day: The CBN published no rate for this date (a weekend or
        holiday), so the last rate before it is used.
1  no-price: This asset had no trades on the Stellar DEX that day, so it has no
        dollar value here.

Fingerprint 2dfbf5e7424744ec1e3a976511be465c28575a5b6dbe6685ac45e7f752e1e2cd

Sealed on Stellar testnet: ledger 6329507, 2026-12-19T09:06:30.000Z, for account
  GAVWFZK5BGCGBWH4O2CXAHXVRIYVAMGCTZJ24IPLVNLT2WQ2LJBDEEBP, year 2026.
Contract CAA2LESSKNVM5K7VGJVXYP3UXKFV3MU2LSDJY7M2JVPFYPN4N7CLCSQW
```

**Notes.** Without `pnpm install` the CLI stops with `ERR_MODULE_NOT_FOUND` (it needs `@stellar/stellar-sdk`); the README must say so.
The fingerprint holds while the account's 2026 history is unchanged: a later trade changes the statement and so its fingerprint (D-010).
