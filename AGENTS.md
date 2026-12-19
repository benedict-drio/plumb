# Plumb · notes for agents working in this repository

**Every naira on the statement traces to a Stellar transaction or a CBN rate, and any figure that can't is flagged.**

Plumb reads a Stellar mainnet account's public history and computes its 2026 Nigerian virtual-asset tax statement under NRS Information Circular 2026/21, Soroban DeFi included. The account holder can answer the lines only they can settle and sign the statement; a Soroban contract on Stellar testnet stores that signature with the answers. Live at https://plumb-gray.vercel.app. Start with [README.md](README.md).

## Run and check

Node 26, pnpm 12. From the root:

```sh
pnpm install
pnpm lint && pnpm typecheck && pnpm test && pnpm build
pnpm dev                                    # http://localhost:3000
node engine/cli.ts <G… address> --verify    # recompute a statement from mainnet (with the holder's sealed answers) and read its seal
```

The contract: `cd contracts/seal && cargo test && stellar contract build` (soroban-sdk 30.1.0).
Nothing needs a key: a seal is signed by the account holder in their own wallet (D-022).

## Where things are

| Path | What |
| --- | --- |
| `engine/` | The tax engine and the CLI: plain TypeScript, no framework imports, run directly by Node. The site, the tests and the CLI share it |
| `engine/types.ts` | The data seam: `Statement`, `Line`, `Figure`, `Source`, and the closed list of `FLAGS`, each with its reason and what would settle it |
| `engine/figure.ts` | The claim in code: a `Figure` is either traced (at least one source) or flagged (at least one flag); `figure.test.ts` fails if a value can be built with neither |
| `engine/statement.ts` | Builds a statement: Horizon history, classification, CBN rates, DEX prices, FIFO gains, fees, fingerprint |
| `engine/classify.ts`, `protocols.ts` | Operations to lines; the Soroban contracts Plumb recognises (Blend, Aquarius, Soroswap, XOXNO), each function named from its deployed interface |
| `src/` | Next.js 16 site (App Router, Cache Components): `/`, `/s/[address]` (the statement), `/verify` (check a handed statement) |
| `contracts/seal/` | The seal contract: stores a fingerprint once with the holder's answers, only with the holder's signature (`require_auth`); anyone can read it |
| `docs/DECISIONS.md` | Why each rule is what it is (D-001 onward); `docs/EVIDENCE.md` holds the claims table and the proofs, raw captures in `docs/evidence/` |
| `docs/CONTEXT.md` | Verified facts about Horizon, Soroban RPC, the CBN API and the protocols, with the traps found |
| `DATA_CONTRACTS.md` | The statement's shape as the site and the CLI consume it |
| `spike/` | Feasibility spikes with their captures |

## Conventions the code keeps

- **No floating point in the engine.** Token amounts are bigint stroops, naira are bigint kobo, USD and rates are exact rationals (`engine/q.ts`). One rounding rule, half up to the kobo, applied once at the line.
- **Every figure carries its trace or its flag.** Flags come only from the closed list in `engine/types.ts`.
- **Every classification cites its paragraph** of Circular 2026/21 (`Line.para`); FIFO is the default (¶9.3.3(3)).
- **The fingerprint** is SHA-256 over the canonical JSON of the statement minus `readAt`, `readLedger` and `fingerprint`, and it includes the engine version (`engine/fingerprint.ts`, D-012). A change that alters what a statement says bumps `ENGINE_VERSION`.
- **Real data only.** Values come from Horizon, Soroban RPC, the CBN's NFEM API or the seal contract; tests use captured real responses in `engine/fixtures/`.
- **Public infrastructure is called through one client** (`engine/http.ts`) with timeouts, backoff on 429/5xx and a cache; the browser never calls Horizon or RPC directly.
- **Words:** "sealed" or "fingerprinted", never "anchored"; a statement has "lines", not "ledger entries"; prices are "pending the NRS approved-aggregator list"; Plumb computes, it doesn't advise.

## Known limits

Listed in the README under Limits: seals are on testnet; the NRS approved-aggregator list (¶9.2(2)) is unpublished; holdings bought before 2026 have no cost on the statement; pool shares and DeFi yield are flagged, not computed; the weekend CBN-rate rule is Plumb's reading (D-003).
