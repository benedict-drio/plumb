# Evidence

Every public claim, and the proof behind it. Proofs are append-only. Claims are re-checked against live state before anything is published.

## Claims

| # | Claim (verbatim) | Appears in | Proof | Status | Checked |
|---|---|---|---|---|---|
| C-1 | "Every naira on the statement traces to a Stellar transaction or a CBN rate, and any figure that can't is flagged." | README title, site h1, OG image, repo description, llms.txt | engine/figure.test.ts (a figure can't be built without a source or a flag); E-013 (all 26 naira figures on the D-010 statement: 7 traced to a transaction or CBN rate, 19 flagged; all 209 lines link their transaction); E-010 (recomputed from a fresh clone) | verified 2026-12-19 for engine 0.3.0; re-check when the engine version changes | 2026-12-19 |
| C-2 | "rebuilding real mainnet Blend users' balances exactly from Horizon history, 65 of 65 accounts to the stroop" | README "What it does" and Evidence table, spike/README.md | E-002 | verified | 2026-12-19 |
| C-3 | The CBN's NFEM rate is "the official exchange rate for the day" | README (the site's live-sources box was removed with the M2 home page) | E-003 | verified | 2026-12-18 |
| C-4 | The site shows the live CBN rate and the latest mainnet ledger, read on the server about once a minute | nowhere: retired 2026-12-19 (the box left the site with the M2 home page and the README status line was removed) | E-004 | retired | 2026-12-19 |
| C-5 | "The NRS hasn't yet published the list of approved price aggregators that the circular's paragraph 9.2(2) requires" | README limits | E-007 | verified (re-check before submitting: the NRS may publish it) | 2026-12-18 |
| C-6 | CCTP USDC from Arc testnet to a muxed Stellar address: 3 of 3 runs, 9.9 s, 10.5 s, 12.0 s | spike/README.md | E-001 | verified (testnet: the transactions disappear when the testnet resets; captures in spike/evidence/) | 2026-12-18 |
| C-7 | Statement page: "Sealed on Stellar testnet" with ledger, contract and tx, "Read back from the contract" | site `/s/[address]` seal panel | E-008, E-009 | verified (testnet: captures in docs/evidence/) | 2026-12-19 |
| C-8 | The D-010 example account's 2026 statement: ₦736,809.85 disposal proceeds from 13 disposals, 211 lines; "On the example account, 11 of 13 disposals are flagged this way" (cost unknown) | README limits ("11 of 13") | E-011, E-014 | verified 2026-12-19 09:55 UTC; changes as the account trades and with the engine version: re-read before submitting | 2026-12-19 |
| C-9 | "Anyone can recompute it from the chain with one command": `node engine/cli.ts <address> --verify` (after `pnpm install`) reproduces the fingerprint and reads its seal | README "Check it without trusting this README" | E-010, E-014 | verified 2026-12-19 | 2026-12-19 |
| C-10 | "Paste a Stellar address. Plumb reads the account's 2026 history from Horizon, Soroban DeFi included, values each disposal in dollars at the CBN rate for its day, and hangs a line from every figure to its source." | site home lede | E-011 (Blend, XOXNO, Aquarius, Soroswap classified), E-013 | verified | 2026-12-19 |
| C-11 | "Each statement has a fingerprint. Sealing writes it to Plumb's contract on Stellar testnet, and anyone can recompute the statement from the chain and look the seal up" | site home "Handed a statement?" | E-009, E-010, E-014 | verified (E-014 seals the example under engine 0.3.0) | 2026-12-19 |
| C-12 | "On 2026-12-19 the site sealed this account's statement (fingerprint `4ceb17c0…5f4b`, tx `104781…eb47`, testnet ledger 6,330,098), and the CLI recomputed the same fingerprint and read that seal back"; "The account still trades, so its 2026 statement changes until the year closes" | README "Check it" | E-014 | verified (testnet: capture in docs/evidence/) | 2026-12-19 |
| C-13 | README "What it does": balances from effects plus fees (E-002); each line names its paragraph, unclassified lines flagged (engine/types.ts `para`, `not-yet-classified`); DEX prices and CBN NFEM rate, last rate before a weekend or holiday, flagged (E-003, engine/cbn.ts, flag `no-cbn-rate-that-day`); FIFO where cost is known (engine/gains.ts, E-011); Blend, Aquarius, Soroswap, XOXNO Swap; pools flagged `pool-share-unrecorded` (D-013, E-011); no floating point, half-up to the kobo once, Illustrations 2 and 3 as tests (engine/q.ts, q.test.ts, lots.test.ts); fingerprint is SHA-256 of the statement minus read time, engine version included (engine/fingerprint.ts, D-012); seal stored once, sealer-signed, read back (contracts/seal, E-008, E-009) | README "What it does" | as listed | verified against the code and captures | 2026-12-19 |
| C-14 | "Nothing on the site is a mockup: every value is read from Horizon, Soroban RPC, the CBN or the seal contract" | README intro | AGENTS rule 1 enforced by review; E-004, E-009, E-013 (home example is the live statement) | verified 2026-12-19 | 2026-12-19 |
| C-15 | README limits: unrecognised contracts flagged `not-yet-classified`; first read after each deploy "took 9–20 s in our runs", later reads cached; weekend rule is Plumb's reading (D-003), not confirmed by a tax adviser; seals on testnet, captured in docs/evidence | README limits | E-011, E-012, D-003, E-009, E-014 | verified | 2026-12-19 |
| C-16 | Site copy, M3 (D-014–D-016): head "₦X traced" / "₦Y flagged" / "Proceeds of N disposals: … traced to their transaction and a CBN rate, … valued with a flag, … with no price, so no value. Proceeds are what was received, not a gain and not tax."; fingerprint "A SHA-256 of everything on this statement except when it was read"; seal "A seal can't be changed or overwritten" and "The test network is Stellar's public network for trials"; /verify "Plumb recomputes the account's 2026 statement from Stellar mainnet, compares its fingerprint with the one on the statement, and looks that fingerprint up in Plumb's seal contract on Stellar testnet"; README check 3 | site `/s/[address]`, `/verify`, home, README | engine/fingerprint.ts (VOLATILE = readAt, readLedger, fingerprint); contracts/seal `AlreadySealed` (E-008); local render 2026-12-19: /verify gave MATCHES · SEALED for `4ceb17c0…` and DOESN'T MATCH for a zero fingerprint | verified locally; re-check on production after deploy | 2026-12-19 |
| C-17 | AGENTS.md (public) and /llms.txt: commands, file roles, conventions (no floating point, closed flag list, paragraph per classification, fingerprint inputs incl. engine version, one HTTP client), pages and limits | AGENTS.md, public/llms.txt | engine/q.ts, figure.ts + figure.test.ts, types.ts, fingerprint.ts, http.ts, statement.ts ENGINE_VERSION; README Limits (C-15); /verify (C-16) | verified against the code 2026-12-19 | 2026-12-19 |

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
| E-014 | 2026-12-19 | The D-010 example statement sealed from production under engine 0.3.0 (fingerprint `4ceb17c0…5f4b`, testnet ledger 6,330,098); a local CLI recompute gives the same fingerprint and reads the seal, exit 0 | [`docs/evidence/E-014-example-sealed-engine-0.3.0-2026-12-19.md`](evidence/E-014-example-sealed-engine-0.3.0-2026-12-19.md) | this commit |

### E-005 output

```text
local CI: secrets scan (full history)
local CI: gate on a8e419911fee64236eabef19016f77c66106824b in a fresh clone
      Tests  6 passed (6)
local CI: passed
   c3a3813..a8e4199  main -> main

hook exit on broken commit: 1
```
