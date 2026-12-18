# Decisions

Append-only. To change a decision, add a new entry that supersedes it.

## D-001 · Build Plumb: a Nigeria-ready 2026 tax statement for any Stellar account, sealed on Soroban · 2026-12-19 · accepted
**Context:** NRS Information Circular 2026/21 (31 July 2026) sets out how virtual-asset gains and income are taxed in Nigeria. It covers 16 taxable events, including DeFi yield, lending and liquidity rewards (#14) and collateral liquidation (#16). It requires USD-measured gains converted at the CBN rate on the disposal date, and FIFO cost unless weighted average is elected from the start (9.3.3(3)). The VA Reporting Framework Regulations 2026 (S.I. 50) put reporting duties on VASPs and exchanges. A self-custody Stellar user has no one computing their position for them, and their Soroban DeFi activity isn't imported by mainstream crypto-tax tools.
**Decision:** a read-only web app. It takes any mainnet address and produces the 2026 statement under the circular, every line linked to its transaction or CBN rate, and every figure that can't be traced flagged with the reason. A Soroban contract seals each statement's fingerprint, so a third party (landlord, lender, embassy) can check a copy. An open-source engine lets anyone recompute it.
**Alternatives:**
- A withholding and stamp-duty module for VASPs. Rejected: VASPs already have a mandated NRS reporting route and format under S.I. 50, while the self-custody holder has none.
- A standalone proof-of-income document. Folded in as the seal.
**Consequences:** correctness is the product.
- Every rule cites its paragraph of the circular.
- The circular's Illustrations 2 and 3 are permanent test fixtures.
- No figure renders without a source or a flag.
- Revisit if the NRS publishes rules that contradict the encoding, or the approved-aggregator list (9.2(2)) changes the price source.
**Evidence:** E-002 (balance rebuild), E-003 (CBN rate), E-007 (aggregator list status).

## D-002 · Stack and layout · 2026-12-19 · accepted
**Decision:**
- One repo. A Next.js 16.5.3 app at the root (React 19.3.1, Node 26.x, Tailwind 4.3.5) server-renders the statement.
- `engine/` is pure TypeScript with no framework imports, shared by the app, the tests and a recompute command.
- `contracts/seal/` is a Rust Soroban contract (soroban-sdk 30.1.0).
- Package manager pnpm 12.29.0.
**Alternatives:** none considered for the app. For the TypeScript and ESLint versions see below.
**Consequences:**
- TypeScript is pinned at 6.0.3, not 7.x: typescript-eslint, used by eslint-config-next 16.5.3, accepts only `>=4.8.4 <6.1.0`.
- ESLint is pinned at 9.39.5, not 10.x: eslint-plugin-import, -jsx-a11y and -react accept only up to ^9.
- Revisit both when those peer ranges move.
**Evidence:** `npm view <pkg> peerDependencies`, run 2026-12-19; `pnpm peers check` clean after the pins.

## D-003 · Data sources and the rules for days and lots they don't cover · 2026-12-19 · accepted
**Decision:**
- Account history: Horizon effects plus `fee_charged` on every transaction, failed ones included. `trade` and `liquidity_pool_trade` effects count only when this account didn't send the enclosing path payment (E-002).
- USD/NGN: the CBN NFEM `weightedAvgRate` for the transaction date (E-003). On a weekend or holiday with no published rate, use the last rate published before that date, and flag the line `no-cbn-rate-that-day`.
- USD prices: Stellar DEX `trade_aggregations`, labelled "pending the NRS approved-aggregator list" until the NRS publishes one (E-007). A token with no market is flagged `no-price`, never estimated.
- Cost basis for lots acquired before Horizon's history window: flagged `cost-basis-before-history`; the user may supply it, and it's marked as supplied.
**Alternatives:**
- The CBN closing rate or simple average: rejected, because the CBN names the volume-weighted rate as the official one.
- Interpolating weekend rates: rejected, because it isn't a published rate.
**Consequences:** the weekend rule is our reading, not the circular's text. A tax adviser's view would settle it.

## D-004 · Persist fetched histories · 2026-12-19 · accepted
**Context:** SDF's Horizon keeps a rolling window, about 405 days (E-006). Full 2026 history stays available only until about 2027-02-10.
**Decision:** store each account history Plumb fetches, with the ledger range it covers. A statement then stays recomputable after the public window moves on.
**Consequences:** the recompute command must accept a stored history as well as a live fetch.

## D-005 · Continuous integration runs locally, before every push · 2026-12-19 · accepted
**Context:** GitHub Actions isn't available for this repository.
**Decision:** a `pre-push` hook is the CI. It scans the full history for secrets (gitleaks), then runs lint with zero warnings, typecheck, test and build in a fresh clone of the exact commit being pushed. A failing gate stops the push.
**Evidence:** E-005.
**Consequences:** there's no CI badge; E-005 and the commands in the README are the proof. Revisit if Actions becomes available.
