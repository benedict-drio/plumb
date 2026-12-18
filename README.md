# Plumb

**Every naira on the statement traces to a Stellar transaction or a CBN rate, and any figure that can't is flagged.**

Plumb is being built to read any Stellar mainnet account's public history, Soroban DeFi included, and compute its 2026 virtual-asset tax statement under the Nigeria Revenue Service's Information Circular 2026/21. That means FIFO cost, and USD gains converted at the CBN's official rate for each day. A Soroban contract will seal each statement, so anyone handed a copy can check that it's the one Plumb computed.

> Status: in development for Stellar Hacks: Full Orbit. The live page currently shows the two sources every statement line rests on, the CBN official rate and the latest mainnet ledger, read on the server about once a minute. The statement itself, the recompute command and the seal contract are not built yet.

## Run it

Needs Node 26 and pnpm 12.

```sh
pnpm install
pnpm dev          # http://localhost:3000
pnpm lint && pnpm typecheck && pnpm test && pnpm build
```

## Evidence so far

[`spike/README.md`](spike/README.md) records two feasibility checks:
- **Balance rebuild:** rebuilding real mainnet Blend users' balances exactly from Horizon history, 65 of 65 accounts to the stroop.
- **CCTP relay:** an Arc-testnet-to-Stellar relay.

## Limits

- Not tax advice.
- The NRS hasn't yet published the list of approved price aggregators that the circular's paragraph 9.2(2) requires, so Plumb names its price source and labels it as pending that list.
