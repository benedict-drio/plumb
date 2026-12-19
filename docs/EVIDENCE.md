# Evidence

Every public claim, and the proof behind it. Proofs are append-only. Claims are re-checked against live state before anything is published.

## Claims

| # | Claim (verbatim) | Appears in | Proof | Status | Checked |
|---|---|---|---|---|---|
| C-1 | "Every naira on the statement traces to a Stellar transaction or a CBN rate, and any figure that can't is flagged." | README title, site h1, repo description, llms.txt | engine/figure.test.ts (a figure can't be built without a source or a flag); E-013 (all 26 naira figures on the D-010 statement: 7 traced to a transaction or CBN rate, 19 flagged; all 209 lines link their transaction); E-010 (recomputed from a fresh clone) | verified 2026-12-19 for engine 0.3.0; re-check when the engine version changes | 2026-12-19 |
| C-2 | "rebuilding real mainnet Blend users' balances exactly from Horizon history, 65 of 65 accounts to the stroop" | README "Evidence so far", spike/README.md | E-002 | verified | 2026-12-19 |
| C-3 | The CBN's NFEM rate is "the official exchange rate for the day" | README (the site's live-sources box was removed with the M2 home page) | E-003 | verified | 2026-12-18 |
| C-4 | The site shows the live CBN rate and the latest mainnet ledger, read on the server about once a minute | README status line, site | E-004 | verified | 2026-12-18 |
| C-5 | "The NRS hasn't yet published the list of approved price aggregators that the circular's paragraph 9.2(2) requires" | README limits | E-007 | verified (re-check before submitting: the NRS may publish it) | 2026-12-18 |
| C-6 | CCTP USDC from Arc testnet to a muxed Stellar address: 3 of 3 runs, 9.9 s, 10.5 s, 12.0 s | spike/README.md | E-001 | verified (testnet: the transactions disappear when the testnet resets; captures in spike/evidence/) | 2026-12-18 |
| C-7 | Statement page: "Sealed on Stellar testnet" with ledger, contract and tx, "Read back from the contract" | site `/s/[address]` seal panel | E-008, E-009 | verified (testnet: captures in docs/evidence/) | 2026-12-19 |
| C-8 | The D-010 example account's 2026 statement: ₦736,809.85 disposal proceeds from 13 disposals, 209 lines (engine 0.3.0) | not yet published (README draft, M2) | E-011 | verified 2026-12-19 09:18 UTC; changes as the account trades and with the engine version: re-read the day it is published | 2026-12-19 |
| C-9 | "Anyone can recompute it from the chain with one command": `node engine/cli.ts <address> --verify` (after `pnpm install`) reproduces the fingerprint and reads its seal | not yet published (README draft, M2) | E-010 | verified 2026-12-19 | 2026-12-19 |
| C-10 | "Paste a Stellar address. Plumb reads the account's 2026 history from Horizon, Soroban DeFi included, values each disposal in dollars at the CBN rate for its day, and hangs a line from every figure to its source." | site home lede | E-011 (Blend, XOXNO, Aquarius, Soroswap classified), E-013 | verified | 2026-12-19 |
| C-11 | "Each statement has a fingerprint. Sealing writes it to Plumb's contract on Stellar testnet, and anyone can recompute the statement from the chain and look the seal up" | site home "Handed a statement?" | E-009, E-010 | verified (seals of engine 0.2.0; re-seal under 0.3.0 for the README example) | 2026-12-19 |

## Proofs

| # | Date | Claim | Proof | Commit |
|---|---|---|---|---|
| E-001 | 2026-12-18 | CCTP relay Arc testnet → Stellar testnet, invoice ID carried in `to_muxed_id` | `spike/evidence/run-100{1,2,3}*.json` (raw events), spike/README.md | 862563b |
| E-002 | 2026-12-19 | 65/65 real Blend users' balances rebuilt exactly from Horizon effects + fees | [`docs/evidence/E-002-balance-rebuild-2026-12-19.md`](evidence/E-002-balance-rebuild-2026-12-19.md) | 7b5dca2 |
| E-003 | 2026-12-18 | CBN: the NFEM rate (`weightedAvgRate`) is the official rate for the day; no weekend or holiday rows | [`docs/evidence/E-003-cbn-official-rate-2026-12-18.md`](evidence/E-003-cbn-official-rate-2026-12-18.md) + the full API response `.json` | — |
| E-004 | 2026-12-18 | Production first screen serves real CBN and Horizon reads, re-read at runtime; audit has no FAIL lines | [`docs/evidence/E-004-hello-world-production-2026-12-18.md`](evidence/E-004-hello-world-production-2026-12-18.md) | 785a8c1 |
| E-005 | 2026-12-19 | Local CI (pre-push gate in a fresh clone) passes on `main` and stops a deliberately broken commit (exit 1) | output below | a8e4199 |
| E-006 | 2026-12-18 | Horizon's history window rolls forward (elder ledger 59,760,721 → 59,761,441 in one evening) | [`docs/evidence/E-006-horizon-rolling-retention-2026-12-18.md`](evidence/E-006-horizon-rolling-retention-2026-12-18.md) | — |
| E-007 | 2026-12-18 | No NRS approved-aggregator list is published: absent from the circular's 28 pages, from the VA Reporting Framework Regulations 2026 (S.I. 50) and from the NRS tax-guides page | Documents read in full on 2026-12-18: NRS Information Circular 2026/21 and S.I. 50 of 2026 (nrs.gov.ng/taxpayer-services/tax-guides-and-manuals) | — |
| E-008 | 2026-12-19 | The seal contract (testnet) seals a fingerprint once, through the app's code, and the stored value reads back the same from the app and the CLI | [`docs/evidence/E-008-seal-contract-testnet-2026-12-19.md`](evidence/E-008-seal-contract-testnet-2026-12-19.md) + raw tx `.json` | — |
| E-009 | 2026-12-19 | A real 2026 statement (a published protocol account) is sealed from the deployed app in 3.9 s; the page and the CLI read back the same seal | [`docs/evidence/E-009-statement-sealed-from-production-2026-12-19.md`](evidence/E-009-statement-sealed-from-production-2026-12-19.md) + raw tx `.json` | d8acd49 |
| E-010 | 2026-12-19 | A fresh clone recomputes the production statement of the D-010 account (fingerprint `2dfbf5e7…e2cd`, engine 0.2.0) and `--fingerprint` reads its seal back from the testnet contract, exit 0 | [`docs/evidence/E-010-recompute-verifies-seal-2026-12-19.md`](evidence/E-010-recompute-verifies-seal-2026-12-19.md) + raw tx `.json` | 5e69610 |
| E-011 | 2026-12-19 | Swap routers and pools classified (D-013): on the D-010 account unclassified contract lines 41 → 13, disposals 4 → 13; the first gain from 2026 lots, ₦219.01, checked by hand | [`docs/evidence/E-011-routers-and-pools-2026-12-19.md`](evidence/E-011-routers-and-pools-2026-12-19.md) + before/after CLI output | engine 0.3.0 |
| E-012 | 2026-12-19 | A statement computed once (9.4 s) is served by 22 other production instances with no second computation; cached reads 1.4–3.0 s | [`docs/evidence/E-012-shared-statement-cache-2026-12-19.md`](evidence/E-012-shared-statement-cache-2026-12-19.md) + raw runtime-log events | 892e96d |
| E-013 | 2026-12-19 | Home page: the claim beside the D-010 statement's real head and two lines (one traced, one flagged), in the first HTML; every naira figure on that statement traced or flagged; no sideways scroll at 320–1440 px on home and statement | [`docs/evidence/E-013-home-page-2026-12-19.md`](evidence/E-013-home-page-2026-12-19.md) | this commit |

### E-005 output

```text
local CI: secrets scan (full history)
local CI: gate on a8e419911fee64236eabef19016f77c66106824b in a fresh clone
      Tests  6 passed (6)
local CI: passed
   c3a3813..a8e4199  main -> main

hook exit on broken commit: 1
```
