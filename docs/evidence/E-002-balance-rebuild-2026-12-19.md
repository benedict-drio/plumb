# E-002 · Exact balance rebuild for real mainnet Blend users (2026-12-19)

Question: can an account's balances be rebuilt exactly from public Horizon history? Every statement line depends on it.

Method (`spike/reconcile/`, commit 7b5dca2):
1. `find.mjs 100000` read Blend v2 and v2.1 backstop events on mainnet RPC (`mainnet.sorobanrpc.com`) over ~100,000 ledgers (~6 days). It found 3 active pools, 6,000 pool events and 183 distinct G accounts.
2. 65 of those 183 accounts were created after Horizon's history floor at the time (ledger 59,760,721, 2025-11-08), so their full history is available.
3. For each account, `reconcile.mjs <G…>` replayed every `/effects` record plus `fee_charged` on every transaction (failed ones included), in exact stroops, and compared the result with live `/accounts` balances.

Result:

```text
total 65  exact 65  capped 0  effects 10070  txs 6084
```

All 65 accounts matched to the stroop, for every asset.

The first pass matched 63/65. Both misses were a rule error, now fixed: a `trade` effect inside a path payment that this account did *not* send is that account's only record of an offer fill, so it must be counted. One Soroswap liquidity provider found in pair events also rebuilt exactly.

Per-account outputs are not published: they are real people's accounts. Re-run on any account:

```sh
cd spike && npm ci && node reconcile/find.mjs 17000 && node reconcile/reconcile.mjs <G-address>
```

Limits:
- Custom (non-SAC) Soroban token balances, such as Soroswap LP shares, are not in Horizon and were not reconciled.
- Accounts older than the history floor need their opening balance worked backward from the live balance.
