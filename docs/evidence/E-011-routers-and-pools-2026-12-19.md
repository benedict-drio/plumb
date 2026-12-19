# E-011 · Swap routers and liquidity pools classified · 2026-12-19

**Claim tested:** contract calls through XOXNO Swap, the Aquarius Router and the Soroswap Router become lines with a paragraph, and a computed gain traces to the lots it used (D-013).

**Account:** `GAVWFZK5BGCGBWH4O2CXAHXVRIYVAMGCTZJ24IPLVNLT2WQ2LJBDEEBP` (XOXNO - Accumulator, D-010).
Full CLI output: `E-011-statement-engine-0.2.0-2026-12-19.txt` (before, 08:5x UTC) and `E-011-statement-engine-0.3.0-2026-12-19.txt` (after, 09:18 UTC, Horizon ledger 66076100).

| | engine 0.2.0 | engine 0.3.0 |
|---|---|---|
| Lines | 209 | 209 |
| `not-yet-classified` + `unrecognised-contract` lines | 32 + 9 = 41 | 5 + 8 = 13 |
| Disposals | 4 | 13 |
| Disposal proceeds | ₦182,966.77 | ₦736,809.85 |
| Gains computed | 0 of 4 | 2 of 13 (net ₦219.01) |
| `pool-share-unrecorded` lines | — | 19 (16 deposits, 3 withdrawals) |
| `holdings-unreconciled` | 0 | 0 |

**What the 28 newly read calls were** (all 2026 `invoke_host_function` operations of the account, Horizon, read 2026-12-19):
27 `execute_strategy` on XOXNO Swap (9 swaps, 16 pool deposits, 2 pool withdrawals; the other 2 aggregator calls are `claim_admin_fees`, left flagged) and 1 Aquarius Router `withdraw`.
Pools were named from the stellar.expert directory where listed: Aquarius, Soroswap and Phoenix pools. The Aquarius withdrawal on 2 Dec came from pool `CAXYSV…`, the pool this account deposited USDC into through XOXNO Swap on 10 Sep.

**Router interfaces** were read from the deployed contracts with `stellar contract info interface` (mainnet), not from memory or third-party copies.

**Hand check of the gain** on tx `3ff0c83f…31d` (7 Dec, 99.9 XLM → 12.2364862 USDC):
the XLM came from the 600 XLM bought on 2 Dec (tx `be5eb95e…`, a routed USDT0 → XLM swap, newly classified) valued at $72.5444945; 99.9/600 of it is $12.0786583.
Gain $12.2364862 − $12.0786583 = $0.1578279 × ₦1,387.64 (CBN, 7 Dec) = ₦219.008 → **₦219.01** (half up). The engine gives 21,901 kobo, sources: the swap, the USDC peg, the CBN rate, and tx `be5eb95e…`.

**Tests:** engine/classify.test.ts (routed swap with a partial refund, zap into a pool, Aquarius withdrawal, Aquarius `claim` not read as a withdrawal, a Soroswap swap paid to another account, a swap function with nothing back) and engine/gains.test.ts (units come back at cost only from the pool they went into). 75 tests pass.
