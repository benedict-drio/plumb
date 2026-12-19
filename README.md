# Plumb

**Every naira on the statement traces to a Stellar transaction or a CBN rate, and any figure that can't is flagged.**

Plumb reads a Stellar mainnet account's public history (up to 10,000 operations in 2026; see [Limits](#limits)) and produces its 2026 Nigerian virtual-asset tax statement under the Nigeria Revenue Service's Information Circular 2026/21, Soroban DeFi included. A small Soroban contract seals each statement's fingerprint, so anyone handed a statement can check that it's the one Plumb computed. Anyone can recompute it from the chain with one command.

- **Live:** [plumb-gray.vercel.app](https://plumb-gray.vercel.app)
- **Example statement:** [XOXNO Accumulator](https://plumb-gray.vercel.app/s/GAVWFZK5BGCGBWH4O2CXAHXVRIYVAMGCTZJ24IPLVNLT2WQ2LJBDEEBP), an account XOXNO publishes on xoxno.com ([D-010](docs/DECISIONS.md))
- **Seal contract (Stellar testnet):** [`CAA2LESSKNVM5K7VGJVXYP3UXKFV3MU2LSDJY7M2JVPFYPN4N7CLCSQW`](https://stellar.expert/explorer/testnet/contract/CAA2LESSKNVM5K7VGJVXYP3UXKFV3MU2LSDJY7M2JVPFYPN4N7CLCSQW)

Built for Stellar Hacks: Full Orbit. Nothing on the site is a mockup: every value is read from Horizon, Soroban RPC, the CBN or the seal contract.

## Check it without trusting this README

**1. Open the example statement.** Every line links to its transaction on stellar.expert, and every naira value names its sources: the price and the CBN rate date. A figure Plumb can't trace carries a flag and the reason, such as `no-price` (the asset had no Stellar DEX trades that day) or `cost-basis-unknown` (the units were bought before 2026).

**2. Recompute it from the chain.** The engine is plain TypeScript, the same code the site runs:

```sh
git clone https://github.com/benedict-drio/plumb && cd plumb
pnpm install
node engine/cli.ts GAVWFZK5BGCGBWH4O2CXAHXVRIYVAMGCTZJ24IPLVNLT2WQ2LJBDEEBP --verify
```

It prints the statement, its fingerprint, and the seal it finds for that fingerprint in the contract. On 2026-12-19 the site sealed this account's statement (fingerprint `4ceb17c0…5f4b`, [tx `104781…eb47`](https://stellar.expert/explorer/testnet/tx/1047815367ffdd5d9d6cf23b5fba1c21ee59ff0eafc95c087dc9e5792347eb47), testnet ledger 6,330,098), and the CLI recomputed the same fingerprint and read that seal back ([E-014](docs/EVIDENCE.md)). The account still trades, so its 2026 statement changes until the year closes; a later run gives a new fingerprint, which no one has sealed yet.

**3. Check a statement you were handed.** In the browser, [plumb-gray.vercel.app/verify](https://plumb-gray.vercel.app/verify) takes the address and the fingerprint printed on the statement, recomputes it and reads the seal. Without trusting Plumb's server, `--fingerprint <hex>` does the same from your own clone. Exit status: 0 sealed and matching, 2 not sealed or not matching, 1 error.

## What it does

- **Balances:** rebuilds them from Horizon effects plus each transaction's fee, failed transactions included. On 65 of 65 real mainnet Blend users this matched the live balance to the stroop ([E-002](docs/evidence/E-002-balance-rebuild-2026-12-19.md)).
- **Classification:** each line names the paragraph of the circular that classifies it, such as a disposal (¶9.1.2) or a movement that isn't taxable. A line the engine can't classify is flagged instead.
- **Valuation:**
  - Dollar values come from the Stellar DEX (Horizon `trade_aggregations`).
  - Naira values use the CBN's official rate for the day (NFEM `weightedAvgRate`).
  - On a weekend or holiday there's no CBN rate, so Plumb uses the last rate before it and flags the line.
- **Gains:** computed first-in, first-out (¶9.3.3(3)) where the cost of the units given up is known, and flagged where it isn't.
- **Soroban DeFi:**
  - Blend pools, and the swap routers of Aquarius, Soroswap and XOXNO Swap, are read from the account's own asset changes.
  - A swap is a disposal.
  - A pool deposit or withdrawal is listed and flagged `pool-share-unrecorded`, because Horizon doesn't show the pool shares ([D-013](docs/DECISIONS.md)).
- **Exact money:**
  - No floating point: token amounts are integer stroops, naira are integer kobo, and rates are exact fractions.
  - One rounding rule (half up, to the kobo) is applied once, at the line.
  - Two worked examples from the circular are permanent tests.
- **Fingerprint:** a SHA-256 of the whole statement (everything except when it was read), engine version included, so a change to the rules can't pass for the same statement ([D-012](docs/DECISIONS.md)).
- **Seal:**
  - [`contracts/seal`](contracts/seal) stores a fingerprint once, signed by Plumb's sealer, and anyone can read it.
  - The site shows the transaction and the value read back from the contract, not the value it sent ([E-009](docs/EVIDENCE.md)).

## Evidence

| | What it proves | Capture |
| --- | --- | --- |
| E-002 | Balances rebuilt exactly, 65 of 65 accounts | [docs/evidence](docs/evidence/E-002-balance-rebuild-2026-12-19.md) |
| E-009 | A real statement sealed from the deployed site in 3.9 s and read back by the page and the CLI | [docs/EVIDENCE.md](docs/EVIDENCE.md) |
| E-010 | A fresh clone recomputes a production statement and verifies its seal, exit 0 | [docs/EVIDENCE.md](docs/EVIDENCE.md) |
| E-011 | DeFi routers and pools classified; the first gain checked by hand | [docs/EVIDENCE.md](docs/EVIDENCE.md) |
| E-012 | One computation served to every production instance from a shared cache | [docs/EVIDENCE.md](docs/EVIDENCE.md) |
| E-013 | Home page: the claim and a real statement's lines in the first HTML; every figure traced or flagged | [docs/EVIDENCE.md](docs/EVIDENCE.md) |
| E-014 | The example statement sealed under engine 0.3.0; the CLI recomputes it and finds the seal | [tx JSON](docs/evidence/E-014-seal-tx-2026-12-19.json), [CLI output](docs/evidence/E-014-cli-verify-2026-12-19.txt) |

Every public sentence is listed with its proof in the claims table in [docs/EVIDENCE.md](docs/EVIDENCE.md). The reasons behind each rule are in [docs/DECISIONS.md](docs/DECISIONS.md). The data contract between the engine and the site is in [DATA_CONTRACTS.md](DATA_CONTRACTS.md).

## Limits

- **Advice:** Plumb computes under the circular; it doesn't advise.
- **Testnet:** seals are on Stellar testnet. A testnet reset erases them, which is why the transactions are also saved in `docs/evidence/`.
- **Prices:** the NRS hasn't yet published the list of approved price aggregators that the circular's paragraph 9.2(2) requires. Plumb names its price source, the Stellar DEX, and labels it as pending that list.
- **Cost basis:** holdings bought before 2026 have no cost on the statement, so their gains are flagged, not computed. On the example account, 11 of 13 disposals are flagged this way.
- **DeFi:**
  - Contracts Plumb doesn't recognise are listed and flagged `not-yet-classified`.
  - Pool shares aren't recorded, and yield isn't separated from a withdrawal.
- **Size:** an account with more than 10,000 operations or effects since 2026 began is refused, with a message that says so. This build reads a statement in one pass.
- **Speed:** the first read of an account after each deploy computes from scratch, which took 9–27 s in our runs. Later reads are served from a shared cache and are usually faster; a large statement (a 2 MB page) still took 4–27 s on repeat reads.
- **Weekend rates:** the rule for weekend and holiday disposals (the last CBN rate before the day) is Plumb's reading of the circular, recorded in [D-003](docs/DECISIONS.md). A tax adviser hasn't confirmed it yet.

## Run it

Needs Node 26 and pnpm 12.

```sh
pnpm install
pnpm dev          # http://localhost:3000
pnpm lint && pnpm typecheck && pnpm test && pnpm build
```

Sealing from a local copy needs `PLUMB_SEAL_CONTRACT` and `PLUMB_SEALER_SECRET` (see `.env.example`). Reading statements, and the CLI, need no keys. The contract builds with `stellar contract build` in `contracts/seal` (Rust 1.100, soroban-sdk 30.1).

| Path | What |
| --- | --- |
| `engine/` | The tax engine and the recompute CLI: pure TypeScript, shared by the site, the tests and the CLI |
| `src/` | The Next.js site; it server-renders each statement |
| `contracts/seal/` | The Soroban seal contract |
| `spike/` | Feasibility spikes and their captures |
| `docs/` | Decisions, evidence, dependency facts |

## License

MIT: see [LICENSE](LICENSE). The fonts in `assets/fonts/` are under the SIL Open Font License; their licences are next to them.
