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

## D-006 · The seal contract runs on testnet · 2026-12-19 · accepted
**Decision:** the Soroban seal contract is deployed to Stellar testnet. Statements are computed from mainnet history; only their fingerprints are sealed on testnet.
**Alternatives:** mainnet, which is durable but costs a small real XLM fee per seal.
**Consequences:**
- Testnet resets erase contract state. Each seal shown in the README keeps a durable capture (the transaction and the contract's stored value read back) in `docs/evidence/`.
- The README's limits section says the seal is on testnet.

## D-007 · Design direction: the plumb line · 2026-12-19 · accepted
**Context:** three concepts were built as specimens on real data and screenshotted at 375 and 1440 px: A "Dropline" (slate and chalk, a line per figure), B "Harmattan" (warm haze, the 2026 CBN rate as a year strip), C "Workings" (squared paper, the arithmetic ticked and circled).
**Decision:** A, reworked.
- **Signature:** every statement line hangs a plumb line from its naira figure. A traced figure's line is solid and its brass bob rests on its source (the transaction, the CBN rate). A flagged figure's line is dashed and stops short at a tag of orange flagging tape, beside the reason. The line never reaches a source it doesn't have. This is the claim drawn: "traces to" means the line reaches the ground.
- **Type:** Newsreader (display, optical sizes), Public Sans (text), IBM Plex Mono (hashes). All SIL Open Font License, loaded through `next/font`.
- **Colour:** one dark theme: `surface` wet slate, `text` chalk, `traced` brass (the bob and the one action), `flagged` flagging-tape orange, `danger` kept separate for Plumb's own failures. Contrast is measured in `src/app/globals.css`.
**Alternatives:** B lost because its signature and total fell below the first screen and its headline ran 6 lines on a phone. C lost because a school exercise book reads as playful on a document handed to a landlord or embassy, and its headline ran 7 lines on a phone.
**Evidence:**
- Squint test (blurred): the claim is the dominant mass.
- Black-and-white test: the brass "Read 2026" button is the only solid light block.
- ui-audit: phone headline 5 lines at 32 px; signature visible on every viewport.
**Consequences:**
- Instrument Serif, Instrument Sans and JetBrains Mono were the first pick and were dropped: none contains the naira sign (U+20A6), checked in every Google Fonts subset file. Any future font must pass the same check.
- The category references (Koinly, CoinTracker) refuse automated captures (Cloudflare), so the visual bar against them is checked by hand at the UI pass.

## D-008 · How the engine reads the circular for DeFi and swaps · 2026-12-19 · accepted
**Context:** real Stellar accounts move most of their value through Soroban lending protocols (Blend, XOXNO) and swaps. The circular gives the rules; these are the readings the engine applies, each cited on the statement line.
**Decision:**
- **Deposit into a lending protocol** (supply, supply as collateral): not a disposal, ¶10.2(1). The position stands for the depositor's continuing interest and ownership, and realises no value.
- **Withdrawal:** not a disposal, ¶10.2(1). Interest earned inside it is income on receipt (¶10.4); until position tracking exists, the line is flagged `defi-yield-not-separated`.
- **Borrow:** not income, ¶7.2.6. **Repayment in kind** settles that liability: not a disposal, ¶7.2.6.
- **Collateral sold by the protocol to repay a debt** (XOXNO `repay_debt_with_collateral`): a swap disposal of the collateral, ¶9.1.2(b), even though the account's own balance barely moves.
- **Swap proceeds** are the dollar FMV of the asset received (¶9.1.2(b)). When either leg is USDC, the trade fixes that value at the USDC leg's peg (¶9.5(1)), and a stablecoin given up is measured against its peg. Otherwise the received asset is valued at the day's Stellar DEX close (UTC day).
- **The disposal date** for the CBN rate is the date in Nigeria (WAT, UTC+1).
- **Protocols are recognised from a table** of published addresses (`engine/protocols.ts`). Any other contract's movements are listed and flagged `unrecognised-contract`, never guessed.
**Alternatives:** valuing every swap at the daily close: rejected, because a real 5 Dec 2026 swap would then be valued 15% above what the trade itself paid.
**Consequences:** each reading is ours, not the circular's text, and could be confirmed by a tax adviser. The statement shows the paragraph on every line, so a reader can check the reading.

## D-009 · The statement's layout: figures in a column, grouped by treatment · 2026-12-19 · accepted
**Context:** the plumb line (D-007) was built three ways on a real 2026 statement (42 lines) and screenshotted at 375 and 1440 px: *hang* (the line beside each line's text), *rail* (one continuous line down the statement) and *ledger* (each figure in a right-hand column, the line dropping from it).
**Decision:** ledger on wide screens, hang below 48rem.
- On a wide screen the naira figures line up in one right-aligned column, the way a tax statement is read, and each plumb line hangs from its own figure.
- Lines are grouped by treatment, each group stating its paragraph once: **Disposals** (full lines with the calculation), **Not taxable** and **Needs your answer** (one row each, grouped by the question that settles them).
- The statement sits in a centred 52rem document column with the header aligned to it.
**Alternatives:** hang put the figure under the title, so the eye had to hunt for it on a wide screen. Rail made a flagged segment hard to tell apart from its traced neighbours: the claim is per line, so the line must be per line. On a phone all three collapse to the same layout.
**Consequences:** a line without a figure (not taxable, unclassified) still carries its plumb line to its transaction, so every line on the statement keeps the same trace-or-flag mark.

## D-010 · Public examples use accounts published by organisations · 2026-12-19 · accepted
**Context:** a seal writes the account's address to a public chain, and the README and demo need a real statement. No consenting individual's account is available.
**Decision:** public examples use accounts an organisation publishes under its own name (listed in the stellar.expert directory with a domain, and not tagged malicious, unsafe or personal). A private person's account is never shown, sealed or seeded. The first is `GAVWFZK5BGCGBWH4O2CXAHXVRIYVAMGCTZJ24IPLVNLT2WQ2LJBDEEBP`, "XOXNO - Accumulator" (xoxno.com): its 2026 history has swaps, lending deposits, withdrawals, borrows and repayments, and payments, so one statement shows every treatment.
**Alternatives:** a private holder's account: no consent. Our own account: no 2026 mainnet activity; creating some would be staged.
**Consequences:** the example is a protocol's account, not a Nigerian taxpayer's; the README says so. Its statement changes as the account trades, so its fingerprint (and seal) is of the statement as read on a given day.

## D-011 · How lines move holdings for FIFO gains · 2026-12-19 · accepted
**Context:** M2 computes each disposal's gain (¶9.1.2 Steps 3–4) by FIFO (¶9.3.3(3)). The circular fixes the cost of a swap's received asset (¶9.3.2) but is silent on network fees, borrowed units and units returned from a protocol.
**Decision:**
- **Holdings** are per-asset lots of units and dollar cost. The balances at 1 January 2026 are rebuilt backward from the live balances (E-002's rule) and enter as one lot per asset with **unknown cost**: their cost isn't read. Any gain that consumes them is flagged `cost-basis-unknown`, not estimated.
- **Swap:** the asset given up is disposed of (FIFO); the asset received is a new lot costing the swap's dollar value (¶9.1.2 Step 1b, ¶9.3.2).
- **Deposit / withdrawal (¶10.2(1)):** the units move into the account's position in that protocol and come back with their cost and their FIFO place; anything beyond what went in has no known cost (the line is already flagged `defi-yield-not-separated`).
- **A swap inside a protocol position** (XOXNO `repay_debt_with_collateral`, D-008): disposes of the position's units; what it received repays the loan (¶7.2.6) except what reached the wallet, which leaves the position at cost.
- **Borrow:** borrowed units are a lot costing their dollar value at receipt; **repay** and **sent** remove units without a gain.
- **Received / unrecognised:** a lot with unknown cost.
- **Network fees** (`fee_charged`, failed transactions included) remove XLM from holdings and are totalled in XLM. No paragraph makes them a disposal or a deduction; by analogy with ¶9.3.1(2) (stamp duty embedded, "not separately deductible at disposal") they are neither.
- **Reconciliation:** after the replay, each asset's holdings must equal its live balance. An asset that doesn't match has its gains flagged `holdings-unreconciled` instead of matching costs the statement can't see.
**Alternatives:** valuing opening holdings at the 1 January price: rejected, a guess presented as a cost. Weighted average cost (¶9.3.3(3) allows it if elected from the start): not offered; FIFO is the default.
**Consequences:** most accounts with pre-2026 holdings will show gains as not computed until earlier history is read; the statement says so per line instead of printing a wrong number. On three real accounts (2026-12-19), no disposal was flagged `holdings-unreconciled` once mints and position swaps were classified; before that fix, all of them were.

## D-012 · The engine version is part of the fingerprint · 2026-12-19 · accepted
**Context:** a seal proves a statement was computed by Plumb. Anyone recomputing it with `node engine/cli.ts` must get the same fingerprint, but the engine's rules change between versions (M2 added gains and fees), so the same history gives a different statement.
**Decision:** every statement carries `engine` (now `0.2.0`), and it is part of the fingerprinted body. The version is bumped whenever a rule changes what a statement says. To check an older seal, recompute with the engine at that version's commit.
**Alternatives:** leave the version out: a recompute by a newer engine would fail to match with no way to tell a changed statement from a changed engine.
**Consequences:** seals made before this version (E-009, fingerprint `9994c62b…`) were computed by the engine at commit `9247689`, which had no version field; the current engine can't reproduce them (not yet checked: whether that commit still reproduces them, since the account has traded since). The CLI says a mismatch may mean another engine version computed the statement.

## D-013 · Swap routers and liquidity pools · 2026-12-19 · accepted
**Context:** on the D-010 account, 41 lines were contract calls the engine couldn't classify, 28 of them through XOXNO's Swap Aggregator and the Aquarius Router. The aggregator's route is opaque bytes; pool shares are Soroban tokens Horizon doesn't record; the circular has no paragraph on liquidity pools.
**Decision:**
- **Routers are listed, with their functions.** Aquarius Router, Soroswap Router and XOXNO Swap's `execute_strategy` are classified, each function by name from the deployed contract's own interface. Anything else (Aquarius `claim` pays rewards, income under ¶9.5(4)) stays flagged.
- **Read from the account's own balance changes, netted per asset.** One asset out and another in: a swap, a disposal (¶9.1.2(b)). A route that hands back part of its input is netted.
- **A pool deposit** (units out, nothing back) and **withdrawal** (units in, nothing sent) are read as a ¶10.2(1) receipt-token deposit and withdrawal, and flagged `pool-share-unrecorded`: the share isn't recorded by Horizon, the circular doesn't name pools, a pool rebalances between its assets (so ¶10.2(1)(a) may not hold), and a zap's internal swap isn't separated.
- **Positions are keyed by pool contract**, so units come back at cost only from the pool they went into.
- Units paid onward to another account, or a shape the function doesn't allow, are not guessed.
**Alternatives:** treating a pool deposit as a disposal of the units given up: no paragraph supports it either, and it would put a naira figure on a reading; the flag says the reading is open instead. Keying positions by protocol: mixes pools, and through the aggregator the protocol isn't the pool's.
**Consequences:** engine 0.3.0 (D-012). On the D-010 account (2026-12-19) unclassified contract lines fall from 41 to 13, disposals rise from 4 to 13, and the first gain computed from 2026 lots is ₦219.01 (E-011). Pool deposits and withdrawals carry a flag until an adviser confirms the reading and shares are read from the pool contracts.

## D-014 · The statement head leads with traced naira, then flagged naira · 2026-12-19 · accepted
**Context:** the head's biggest figure was total disposal proceeds (₦736,809.85 on the D-010 account), labelled "from 13 disposals". Four of the 13 had no price and weren't in it, three were valued with a flag, and the figure itself carried no flag: the first number on the page broke the thesis it sits under. A reader outside tax also took proceeds for income.
**Decision:** the head shows the proceeds that are fully traced (₦326,153.87 from 6 disposals) at display size, then the proceeds valued with a flag (₦410,655.98 from 3) in the flag colour, then a sentence counting the disposals with no value (4) and saying proceeds are what was received, not a gain and not tax. Net gain follows on its own line. The split is computed from the lines in the interface; the statement and its fingerprint are unchanged, so existing seals still match.
**Alternatives:** keep the proceeds total with a flag beside it: smaller change, but the headline would still be a figure part of which can't be traced. Add the split to the statement's totals: changes every fingerprint for no new information.
**Consequences:** the head reads as the thesis in numbers; the share flagged is visible at once instead of being implied by a line count.

## D-015 · A browser check at /verify · 2026-12-19 · accepted
**Context:** the people the thesis names as receivers of a statement (a landlord, a lender, an embassy) could check one only with git, pnpm and the CLI. The statement page also showed only 16 of the fingerprint's 64 characters.
**Decision:** `/verify?a=<address>&f=<fingerprint>` recomputes the statement with the same engine and shared cache as the statement page, compares fingerprints, and reads the seal for the handed fingerprint from the testnet contract. It answers in one of four words: MATCHES · SEALED, MATCHES · NOT SEALED, DOESN'T MATCH (with the reasons a 2026 statement changes, and the seal if the handed fingerprint was sealed for this account), NOT CHECKED (a source didn't answer). The statement page prints the full fingerprint and the engine version, with a copy button and a link to `/verify` filled in.
**Alternatives:** the statement page only, with a prefilled CLI command: a developer could verify, the receiver still couldn't.
**Consequences:** the check needs Plumb's server to recompute, so it is a convenience, not a substitute: the CLI stays the way to verify without trusting Plumb, and the page says so.

## D-016 · Receipts under 0.001 of their asset fold into one row · 2026-12-19 · accepted
**Context:** on the D-010 account, 101 of 116 receipts are under 0.001 of their asset (most are 1 stroop: spam), each listed as its own flagged line, burying receipts of 55,582 XLM and 169,999 XLM.
**Decision:** within a group, receipts whose every move is under 10,000 stroops (0.001 of the asset) are folded into one `<details>` row giving their count and totals per asset; opened, it lists every one with its transaction. They stay in the line and flag counts and in the fingerprint; only the display folds.
**Alternatives:** hide them: breaks "every figure carries its trace or its flag". A naira threshold: needs a price for assets that have none.
**Consequences:** the not-classified group shows the receipts that matter first; nothing is removed.

## D-017 · A public AGENTS.md and a current llms.txt · 2026-12-19 · accepted
**Context:** AI reviewers and coding agents read `AGENTS.md` and `/llms.txt` first. The repository's AGENTS.md held local build workflow and was kept out of git, and the published llms.txt still described the statement, the CLI and the seal as not yet live.
**Decision:** a public AGENTS.md describes the repository for any agent working in it: how to run, test and verify, where the claim is enforced in code, the conventions the code keeps, and the limits. It states facts, each traceable to a file, and gives no instructions about judging. The local workflow rules moved out of the repository. `/llms.txt` was rewritten to the current state with links to the pages, the source and the evidence.
**Consequences:** `next dev` maintains a Next.js block inside AGENTS.md; it is committed with the file.

## D-018 · Plumb lines drop as their line scrolls into view, and only lines with a figure · 2026-12-19 · accepted
**Context:** every one of the statement's 211 lines animated its plumb line at page load (422 animations). Measured at 375 and 1440 px, none of the statement's drops and none of the home page's at 375 px were on screen while they played: the lines sit below the fold, so the motion that ties a figure to its source finished unseen. The bob's settle also used an overshoot curve.
**Decision:** the drop is a CSS scroll-driven animation (`animation-timeline` on the line's own view timeline) on lines that carry a naira figure (the disposals and the home example); compact rows simply appear. A line already on screen at load is drawn still. The bob settles with an ease-out, no overshoot. Browsers without scroll-driven animations, and `prefers-reduced-motion: reduce`, show the lines still. The two primary buttons press to 97% over 160 ms; a seal made just now settles its brass mark once; hover colouring of a line is limited to fine pointers.
**Alternatives:** load-time drops on the first few lines only: measured, still off screen on phones. An IntersectionObserver script: same result with JavaScript on the main thread.
**Consequences:** animations at load fell from 422 to 26 on the statement and 4 on the home page, all scroll-linked; under reduced motion, none.

## D-019 · Newsreader self-hosted at the weight used; CSS inlined into the HTML · 2026-12-19 · accepted
**Context:** on production, a phone's HTML arrived in about 0.8 s but first paint waited until about 2.0 s (median of 7 loads per page). The one render-blocking stylesheet (9 KB) finished late because it shared the connection with 10 preloaded font files, 534 KB, of which 460 KB was Newsreader: upright and italic, every weight and optical size, plus latin-ext only for ₦. The site sets Newsreader at weight 400 only, and italic for one word of the home headline.
**Decision:** Newsreader is self-hosted from the google/fonts sources (OFL): the upright instanced at weight 400 with its optical-size axis kept, subset to the characters the site sets, ₦ included (59 KB, preloaded); the italic at weight 400 and opsz 48, ASCII only (15 KB, not preloaded). Fonts preloaded fall from 534 KB to 142 KB. `experimental.inlineCss` puts the styles in the HTML, so first paint doesn't wait on a second request; Next.js then sends the font preloads as a `Link` header.
**Alternatives:** keep the Google build and drop only latin-ext: ₦ would then render in a fallback face. Pin the upright's optical size too: smaller, but large figures and small headings would share one drawing.
**Consequences:** the HTML carries the CSS (twice, per the Next.js docs: in the `<style>` and in the RSC payload), so the home HTML is ~32 KB gzipped instead of ~8 KB plus a 9 KB stylesheet, and the CSS isn't cached across pages. Kept only if production first paint improves; measured in docs/EVIDENCE.md.

## D-020 · The stylesheet stays a separate file; supersedes the inlining in D-019 · 2026-12-19 · accepted
**Context:** with `experimental.inlineCss` (D-019), production first paint came ~0.2–0.4 s sooner, but the page then painted before its fonts arrived, and the swap moved text: layout shift 0.14 on the desktop home and 0.11–0.13 on /verify, up from ~0. Measured in E-015 against the same build with an external stylesheet.
**Decision:** no CSS inlining. The lighter fonts from D-019 stay; with an external stylesheet, layout shift is ~0 at 320–1440 px and phone first paint is ~1.3–1.8 s on most viewports (was ~2.0 s).
**Alternatives:** keep inlining and tune fallback font metrics until a swap moves nothing: fragile across platforms. `font-display: optional`: a slow first visit would see the fallback faces instead of the product's type.
**Consequences:** first paint still waits one stylesheet request, which shares the connection with ~142 KB of preloaded fonts and ~145 KB of framework scripts.

## D-021 · After the first cold-judge benchmark: what Plumb won't add · 2026-12-19 · accepted
**Context:** three independent judges scored the live build (lowest per criterion: Working product 24/30, Innovation 16/25, Market fit 12/25, Code quality 15/20; first screen 2/3). All three named the same objection: on the example account most lines are flagged and the holder can't answer a flag. The accepted fixes are tracked in the plan; this entry settles the candidates that were not taken.
**Decision:** not building, for now: multi-account statements (own-wallet answers cover the transfer case, and common ownership needs the holder's signature anyway); PDF or CSV export (no criterion moves without holder answers; the page and its fingerprint are the artefact); a per-day CBN link (the CBN publishes no per-day page; the rate comes from its `GetAllNFEM_Rates` API, which the engine cites); a CI badge (GitHub Actions is unavailable on this account; the pre-push hook runs the gate on a fresh clone of every pushed commit); a mainnet seal (real XLM per seal, and it doesn't answer "why a contract" by itself); cross-route layout polish ahead of the first-screen wording.
**Consequences:** the next benchmark shouldn't re-propose these without new evidence.

## D-022 · The holder answers and signs; Plumb no longer seals · 2026-12-19 · accepted
**Context:** the first cold-judge benchmark (D-021) found 82% of the example's lines flagged, most of them questions only the account holder can answer (whose wallet a transfer went to, what was paid), and a seal that meant little: Plumb's own key sealed any address for anyone, and paid for it. The user chose to build holder answers with a holder-signed seal.
**Decision:**
- **Answers are data.** `engine/declare.ts` defines a closed set of answers, each applying its paragraph of Circular 2026/21: a transfer sent was to the holder's own wallet (¶7.2.2, not a disposal), a payment (¶7.1 #5, a disposal at market value) or a gift (¶7.1 #15); a transfer received was bought, or came from the holder's own wallet, for naira on a date (¶9.3.1: naira at the CBN rate of that date). Holdings at 1 January take lots of units, naira and date, oldest first (¶9.3.3(3)). A received gift is not offered: its cost follows s.36(2) NTA, which Plumb hasn't read.
- **Declared stays flagged.** Every line or gain that rests on an answer carries the closed-list flag `holder-declared`, so the claim stays true as written: a declared figure is the holder's word, not the chain's. It is drawn as a third state, a hollow bob.
- **The answers are in the fingerprint.** The statement carries its declarations and its opening holdings; engine 0.4.0.
- **The holder signs.** Seal contract v2 (`contracts/seal` 0.2.0, new testnet deployment `CDPQ…4KWT`) stores a fingerprint with its declarations only with `holder.require_auth()`, keeps the first seal, and indexes the holder's latest. The holder signs a testnet transaction from their own account (same key as mainnet; friendbot opens it on testnet), through Freighter or any wallet or the Stellar CLI that signs a transaction XDR. Plumb holds no key that can seal; the app reads no secrets.
- **Reading follows the holder.** A statement page applies the answers of the holder's latest seal and says whether it is still the sealed statement. `/verify` and the CLI recompute with the answers stored in the seal they check, and accept it only when the signer is the account.
**Alternatives:** answers in a URL with no signature: anyone could "answer" for anyone. Plumb's key co-signing: the drain and the meaninglessness the judges named. Sign-in with a wallet but store answers off-chain: the statement could no longer be recomputed by anyone. Holder signing an auth entry while Plumb pays: needs a server key again, and fewer wallets sign auth entries.
**Consequences:** the v1 contract and its seals (E-008, E-009, E-014) stay as history; the example account (XOXNO's) is unsealed, since only XOXNO could sign it. A demo of a sealed statement needs a mainnet account Plumb controls. A declared cost needs a CBN rate the API publishes (from 2 December 2024). The signature proves control of the account's key, not that the answers are true; the README says so.

## D-023 · Cut: a demo account of Plumb's own · 2026-12-19 · accepted
**Context:** the D-010 example (XOXNO's accumulator) holds assets bought before 2026, so its disposals show `cost-basis-unknown` and no gain computes on it, and nobody can answer its flags or sign its seal. A mainnet account of Plumb's own, funded by the builder and traded on weekdays, would have shown computed gains, a holder's answers and a holder-signed seal on one public page.
**Decision:** not built. The builder chose not to spend real funds on a staged account. D-010 stands: public examples are organisation-published accounts.
**Alternatives:** the funded demo account (above). A testnet account: Plumb reads mainnet history only, so it would not produce a statement.
**Consequences:** gains on 2026-acquired lots, holder answers and the holder-signed seal are proven by tests and by live testnet transactions (E-011, E-016), not by a public mainnet example. The README's limits say so.
