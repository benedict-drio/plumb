# Plumb

**Every naira on the statement traces to a Stellar transaction or a CBN rate, and any figure that can't is flagged.**

Plumb reads a Stellar mainnet account's public history (up to 10,000 operations in 2026; see [Limits](#limits)) and produces its 2026 Nigerian virtual-asset tax statement under the Nigeria Revenue Service's Information Circular 2026/21, Soroban DeFi included. Some lines only the account holder can settle, like whether a transfer went to their own wallet or what they paid for a holding. The holder answers them and signs the statement with the account's own key; a small Soroban contract stores that signature with the answers, so anyone handed the statement can check it. Anyone can recompute it from the chain with one command.

- **Live:** [plumb-gray.vercel.app](https://plumb-gray.vercel.app)
- **Example statement:** [XOXNO Accumulator](https://plumb-gray.vercel.app/s/GAVWFZK5BGCGBWH4O2CXAHXVRIYVAMGCTZJ24IPLVNLT2WQ2LJBDEEBP), an account XOXNO publishes on xoxno.com ([D-010](docs/DECISIONS.md))
- **Seal contract (Stellar testnet):** [`CDPQAWDXBP6OZ3JCWXKM5FH4RNLZHC67HIAE2LBHNFTZBV4D2RO64KWT`](https://stellar.expert/explorer/testnet/contract/CDPQAWDXBP6OZ3JCWXKM5FH4RNLZHC67HIAE2LBHNFTZBV4D2RO64KWT), sealed only by the account holder ([D-022](docs/DECISIONS.md))

**Who it's for:** a Stellar holder in Nigeria who has to account for 2026 under the circular, and anyone they hand the statement to, who can check it against the chain without trusting Plumb.

Built for Stellar Hacks: Full Orbit, all of it during the hackathon ([what was built, and when](#built-during-the-hackathon)). Nothing on the site is a mockup: every value is read from Horizon, Soroban RPC, the CBN or the seal contract.

## Check it without trusting this README

**1. Open the example statement.** Every line links to its transaction on stellar.expert, and every naira value names its sources: the price and the CBN rate date. A figure Plumb can't trace carries a flag and the reason, such as `no-price` (the asset had no Stellar DEX trades that day) or `cost-basis-unknown` (the units were bought before 2026). A line the holder answered is marked `holder-declared`: it is their word, not the chain's.

**2. Recompute it from the chain.** The engine is plain TypeScript, the same code the site runs:

```sh
git clone https://github.com/benedict-drio/plumb && cd plumb
pnpm install
node engine/cli.ts GAVWFZK5BGCGBWH4O2CXAHXVRIYVAMGCTZJ24IPLVNLT2WQ2LJBDEEBP
```

It prints the statement and its fingerprint, the same one the site shows. If the holder has signed answers, the CLI reads them from the seal contract and applies them (`--no-answers` leaves them out). The example is XOXNO's account, so only XOXNO could sign it, and it is unsealed. The account still trades, so its 2026 statement and fingerprint change until the year closes.

**3. Check a statement you were handed.** In the browser, [plumb-gray.vercel.app/verify](https://plumb-gray.vercel.app/verify) takes the address and the fingerprint printed on the statement, reads the seal, and recomputes the statement with the answers the holder sealed with it. Without trusting Plumb's server, `--fingerprint <hex>` does the same from your own clone. Exit status: 0 sealed by the holder and matching, 2 not sealed, not the holder's, or not matching, 1 error.

## What it does

- **Balances:** rebuilds them from Horizon effects plus each transaction's fee, failed transactions included. On 65 of 65 real mainnet Blend users this matched the live balance to the stroop ([E-002](docs/evidence/E-002-balance-rebuild-2026-12-19.md)).
- **Classification:** each line names the paragraph of the circular that classifies it, such as a disposal (¶9.1.2) or a movement that isn't taxable. A line the engine can't classify is flagged instead.
- **Valuation:**
  - Dollar values come from the Stellar DEX (Horizon `trade_aggregations`).
  - Naira values use the CBN's official rate for the day (NFEM `weightedAvgRate`).
  - On a weekend or holiday there's no CBN rate, so Plumb uses the last rate before it and flags the line.
- **Gains:** computed first-in, first-out (¶9.3.3(3)) where the cost of the units given up is known, and flagged where it isn't.
- **The holder's answers:** on an answer sheet, the holder says what each transfer was and what they paid. Each answer applies a paragraph of the circular: own wallet, not a disposal (¶7.2.2); a payment, a disposal at market value (¶7.1 #5); a gift (¶7.1 #15); bought for naira, at the CBN rate of the purchase date (¶9.3.1). Holdings on 1 January get their cost the same way, so their gains can be computed. Answered lines stay flagged `holder-declared` and are drawn differently.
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
  - [`contracts/seal`](contracts/seal) stores a fingerprint once, with the answers it was computed from, and only with the account holder's signature (`require_auth`). Plumb holds no key that can seal. A seal by any other key is refused on-chain ([E-016](docs/EVIDENCE.md)).
  - The holder signs with Freighter, or any wallet or the Stellar CLI that signs a transaction XDR. The site checks the signed transaction seals exactly these answers, sends it, and shows the value read back from the contract.

## Built during the hackathon

Everything in this repository was written during Stellar Hacks: Full Orbit, whose submission period ran from 14 to 29 December 2026. The first commit is `862563b` (18 December, 22:27 UTC), and every commit since falls inside the period. To see each one with its time:

```sh
git log --reverse --format='%h %ad %s' --date=iso
```

| What was built | Where | When (UTC) |
| --- | --- | --- |
| Feasibility spikes: CCTP USDC to a muxed Stellar address on testnet; Blend and Soroswap balances rebuilt from Horizon history | `spike/` | 18 Dec |
| The tax engine and CLI: history replay, classification under Circular 2026/21, CBN and Stellar DEX valuation, FIFO gains, the Soroban protocol readers, the holder's answers, the fingerprint | `engine/` | 18–19 Dec |
| The site: home page, statement pages, `/verify`, the answer-and-sign page | `src/` | 18–19 Dec |
| The seal contract: v1, then v2, which only the holder can sign | `contracts/seal/` | 19 Dec |
| Decisions, evidence and raw captures, dependency notes | `docs/` | 18–19 Dec |

What wasn't written here:
- **Libraries:** open-source packages from npm and crates.io, listed in `package.json` and `contracts/seal/Cargo.toml`, used under their licences.
- **The first app commit** (`785a8c1`) started from a minimal Next.js scaffold of the builder's own: config files, a layout and a preview-image route. Everything in it except the config files and a one-line image route has since been rewritten or removed.
- **Data** is read at runtime from public sources: Horizon, Soroban RPC and the CBN's rates API.

Nothing is mocked. What's unfinished is listed under [Limits](#limits).

## Evidence

| | What it proves | Capture |
| --- | --- | --- |
| E-002 | Balances rebuilt exactly, 65 of 65 accounts | [docs/evidence](docs/evidence/E-002-balance-rebuild-2026-12-19.md) |
| E-009 | A real statement sealed from the deployed site in 3.9 s and read back by the page and the CLI | [docs/EVIDENCE.md](docs/EVIDENCE.md) |
| E-010 | A fresh clone recomputes a production statement and verifies its seal, exit 0 | [docs/EVIDENCE.md](docs/EVIDENCE.md) |
| E-011 | DeFi routers and pools classified; the first gain checked by hand | [docs/EVIDENCE.md](docs/EVIDENCE.md) |
| E-012 | One computation served to every production instance from a shared cache | [docs/EVIDENCE.md](docs/EVIDENCE.md) |
| E-013 | Home page: the claim and a real statement's lines in the first HTML; every figure traced or flagged | [docs/EVIDENCE.md](docs/EVIDENCE.md) |
| E-014 | Under the first contract (v1, sealed by Plumb's key): the example statement sealed, and the CLI found the seal | [tx JSON](docs/evidence/E-014-seal-tx-2026-12-19.json), [CLI output](docs/evidence/E-014-cli-verify-2026-12-19.txt) |
| E-016 | The holder-signed contract (v2): a seal signed by another key is refused on-chain; the site's seal path prepares, refuses forged and tampered signatures, seals the holder's and reads it back | [docs/evidence](docs/evidence/E-016-holder-seal-2026-12-19.md) |

Every public sentence is listed with its proof in the claims table in [docs/EVIDENCE.md](docs/EVIDENCE.md). The reasons behind each rule are in [docs/DECISIONS.md](docs/DECISIONS.md). The data contract between the engine and the site is in [DATA_CONTRACTS.md](DATA_CONTRACTS.md).

## Limits

- **Advice:** Plumb computes under the circular; it doesn't advise.
- **Testnet:** seals are on Stellar testnet. A testnet reset erases them, which is why the transactions are also saved in `docs/evidence/`.
- **Prices:** the NRS hasn't yet published the list of approved price aggregators that the circular's paragraph 9.2(2) requires. Plumb names its price source, the Stellar DEX, and labels it as pending that list.
- **Cost basis:** holdings bought before 2026 have no cost on the statement unless the holder declares one, so their gains are flagged, not computed. On the example account, 11 of 13 disposals are flagged this way. A declared cost needs a CBN rate for its purchase date, which Plumb can read from 2 December 2024.
- **The holder's answers** are the holder's word. The signature proves the answers came from whoever controls the account's key; it doesn't prove they're true.
- **No signed example:** the example account is XOXNO's, so nobody here can answer its flags or sign its seal. Holder signing is shown on testnet accounts and in tests ([E-016](docs/EVIDENCE.md)), not on a public mainnet statement.
- **DeFi:**
  - Contracts Plumb doesn't recognise are listed and flagged `not-yet-classified`.
  - Pool shares aren't recorded, and yield isn't separated from a withdrawal.
- **Size:** an account with more than 10,000 operations or effects since 2026 began is refused, with a message that says so. This build reads a statement in one pass.
- **Speed:** the first read of an account after each deploy computes from scratch, which took 9–27 s in our runs. Later reads are served from a shared cache and are usually faster; a large statement (a 2 MB page) still took 4–27 s on repeat reads.
- **Weekend rates:** the rule for weekend and holiday disposals (the last CBN rate before the day) is Plumb's reading of the circular, recorded in [D-003](docs/DECISIONS.md). A tax adviser hasn't confirmed it yet.

## How to run

Needs Node 26 and pnpm 12.

```sh
pnpm install
pnpm dev          # http://localhost:3000
pnpm lint && pnpm typecheck && pnpm test && pnpm build
```

Nothing needs a key: statements, the CLI and the seal panel read public sources, and a seal is signed by the account holder in their own wallet. The contract builds with `stellar contract build` in `contracts/seal` (Rust 1.100, soroban-sdk 30.1).

| Path | What |
| --- | --- |
| `engine/` | The tax engine and the recompute CLI: pure TypeScript, shared by the site, the tests and the CLI |
| `src/` | The Next.js site; it server-renders each statement |
| `contracts/seal/` | The Soroban seal contract |
| `spike/` | Feasibility spikes and their captures |
| `docs/` | Decisions, evidence, dependency facts |

## License

MIT: see [LICENSE](LICENSE). The fonts in `assets/fonts/` are under the SIL Open Font License; their licences are next to them.
