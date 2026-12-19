# Context

Verified facts about everything Plumb depends on. Each entry says how it was verified, so no session has to re-derive it or trust memory. Read before touching an integration.

## Platforms and environments

| Name | Kind | ID | Endpoint | Verified |
|---|---|---|---|---|
| Stellar mainnet | chain | passphrase `Public Global Stellar Network ; September 2015`, protocol 30 | — | Horizon root, 2026-12-18 |
| SDF Horizon | history API | Horizon 30.0.1 | `https://horizon.stellar.org` | root read 2026-12-18. **Rolling history window** (E-006): read `history_elder_ledger` from the root, never assume a floor |
| Soroban RPC (mainnet) | RPC | protocol 30 | `https://mainnet.sorobanrpc.com`; also answering on 2026-12-18: `https://soroban-rpc.mainnet.stellar.gateway.fm`, `https://rpc.lightsail.network` | `getLatestLedger` on each, 2026-12-18 |
| CBN NFEM rates | FX API | — | `https://www.cbn.gov.ng/api/GetAllNFEM_Rates` | E-003. Answers from Vercel's servers (E-004) |
| Vercel | hosting | project `plumb` | https://plumb-gray.vercel.app | Node 26.x is the default and newest supported major (Vercel docs, 2026-12-19) |

## APIs: shapes we rely on

| API | Fact | Verified |
|---|---|---|
| CBN `GetAllNFEM_Rates` | JSON array, newest first (don't rely on it). Fields: `ratedate` (`December-18-2026`), `weightedAvgRate` (string, the official rate), `closingrate`, `highestrate`, `lowestrate`, `simpleAvgRate`. No weekend or holiday rows | E-003; parser and tests in `engine/cbn.ts` |
| CBN `GetAllExchangeRates` | Different series (buying/central/selling). Its USD selling rate equals the NFEM weighted average. The large download truncates around 1.6 MB, so don't use it | 2026-12-18 |
| Horizon root | `history_latest_ledger`, `history_latest_ledger_closed_at`, `history_elder_ledger`, `current_protocol_version` | 2026-12-18 |
| Horizon `/accounts/{G}/effects` | Types that change balances: `account_created` (`starting_balance`), `account_credited` / `account_debited` (`amount`, `asset_type`, `asset_code`, `asset_issuer`; these also cover SAC transfers inside `invoke_host_function`), `trade` (`bought_*` / `sold_*` from this account's side), `liquidity_pool_trade` (`sold` = what the pool sold, i.e. what the account received; `bought` = what the pool bought), `liquidity_pool_deposited` / `_withdrew`. `contract_credited` / `contract_debited` describe the contract's side and are listed under the calling account: don't count them toward its balance | E-002 |
| Horizon: path payments | A path payment sent by the account emits `account_debited` + `account_credited` for its endpoints **and** `trade` / `liquidity_pool_trade` effects for its hops. Count the hops only when this account did not send the payment: when someone else's path payment fills this account's offer, the `trade` effect is the only record | E-002 (63/65 → 65/65 after this rule) |
| Horizon: fees | `fee_charged` on `/accounts/{G}/transactions?include_failed=true`, charged to `fee_account`. Failed transactions also cost fees | E-002 |
| Horizon `/operations` | `invoke_host_function` records carry `asset_balance_changes` (`type`, `from`, `to`, `amount`, `asset_code`); null when no SAC token moved. Custom (non-SAC) Soroban tokens never appear in Horizon | 2026-12-18 |
| Horizon `/trade_aggregations` | Daily XLM/USDC (Circle issuer) candles exist for 2026, e.g. 2026-03-30 close 0.1675130 over 41,075 trades | 2026-12-18 |
| Soroban RPC `getEvents` | Filter by `contractIds` or by topic (e.g. `SoroswapPair`). Topics and values are base64 `ScVal` XDR. How long events are kept: unverified | spike/reconcile/*.mjs, 2026-12-19 |

## SDKs

| Package | Pinned | Notes | Verified in |
|---|---|---|---|
| `@stellar/stellar-sdk` | 17.5.0 (app); 17.4.0 (spike) | Event XDR is property access, not methods: `e.body.v0.topics`, `e.contractId.toString()`. `ContractDataDurability.persistent` isn't a function; use `rpc.Server.getContractData(id, xdr.ScVal.scvLedgerKeyContractInstance())` | spike/events.mjs, spike/checkchain.mjs |
| `soroban-sdk` (crate) | 30.1.0 (published 2026-12-18, MSRV 1.91) | contracts/seal; a plain `cargo build` refuses it: build with `stellar contract build` (CLI 30+) | crates.io API + build, 2026-12-19 |
| Stellar CLI | 30.1.0, installed with `cargo install --locked stellar-cli@30.1.0` into ~/.cargo/bin (Homebrew stable is still 30.0.1) | deploys and invokes the seal | `stellar --version`, 2026-12-19 |

## Contracts we read (mainnet)

| Name | Address | Source of address | Verified how |
|---|---|---|---|
| Blend v2 backstop (docs list v2 and v2.1 separately; v1 is on docs-v1.blend.capital) | `CAQQR5SWBXKIGZKPBZDH3KM5GQ5GUTPKB7JAFCINLZBC5WXPJKRG3IM7` | docs.blend.capital/mainnet-deployments | emits events naming live pools (E-002) |
| Blend v2 pool factory | `CDSYOAVXFY7SM5S64IZPPPYB4GVGGLMQVFREPSQQEZVIWXX5R23G4QSU` | same | — |
| Blend v2.1 backstop / factory | `CCS4AZ5ORM6VLLPJTJUFRNXWBMHOO3L5WHHRPL2ZMILE35ZDMQFHOQMJ` / `CACUXRNBUFV7BFPKUDLVJFQI6H7EHHNSJPOFJSCWJCYUUYMORM6C63AL` | same | — |
| Blend emitter | `CCOQM6S7ICIUWA225O5PSJWUBEMXGFSSW2PQFO6FP4DQEKMS5DASRGRR` | same | — |
| Comet BLND:USDC pool (listed with Blend v2) | `CAS3FL6TLZKDGGSISDBWGGPXT3NRR4DYTZD7YOD3HMYO6LTJUVGRVEAM` | docs.blend.capital/mainnet-deployments | — |
| BLND token (SAC) | `CD25MNVTZDL4Y3XBCPCJXGXATV5WUHHOWMYFF4YBEGU5FCPGMYTVG5JY` | same | — |
| Comet v1.1 BLND:USDC pool (listed with Blend v2.1) | `CASYAKK3SHDN6S2E6IUOBVRXT3KKPVQCVQO4GNBDTVE6XZQQMW4UMIHE` | same | seen in real transfers, 2026-12-19 |
| Blend pools seen live | `CAJJZSGMMM3PD7N33TAPHGBUGTB43OC73HVIK2L2G6BNGGGYOSSYBXBD`, `CBAKAZUEJBAFA2DCGBRS2WKJT3FNIMJBHTFL76AY7XMAVEINQNNIQWAO`, `CDCH7NSM5PPOF25Z2OGEJ35LZDYIGXM7NNCI57IVAIW5GHKRZEGBQO5R` | backstop events | events `supply`, `withdraw`, `borrow`, `repay`, `flash_loan`, `new_auction`, `fill_auction`, `claim`… |
| Soroswap router / factory | `CAG5LRYQ5JVEUI5TEID72EYOVX44TTUJT5BQR2J6J77FH65PCCFAJDDH` / `CA4HEQTL2WPEUYKYKCDOHCDNIV4QHNJ7EL4J4NQ6VADP7SYHVRYZ7AW2` | github.com/soroswap/core `public/mainnet.contracts.json` | router emits `SoroswapRouter/swap`; pairs emit `SoroswapPair/{deposit,withdraw,swap,sync}` with a `to` address. Deployed interface (2026-12-19): `add_liquidity`, `remove_liquidity`, `swap_exact_tokens_for_tokens`, `swap_tokens_for_exact_tokens`, each with a `to` that may be another account |
| Aquarius Router | `CBQDHNBFBZYE4MKPWBSJOPIYLW4SFSXAXUTSXJN76GNKYVYPCKWC6QUK` | stellar.expert directory "Aquarius Router" (aqua.network) | deployed interface (2026-12-19): `swap`, `swap_chained`, `swap_chained_strict_receive`, `swap_split` (one `user` pays and receives), `deposit`, `withdraw`, `claim` (rewards). Pools are separate contracts, many unnamed in the directory |
| XOXNO Swap Aggregator | `CCVENFSVCBYDHVOACFZXMNNYVOZ3LKXPZYU5LUI4N7KTXOKRVYD7F3TR` | stellar.expert directory "XOXNO - Swap Aggregator" | `execute_strategy(sender, total_in, swap_xdr: Bytes)`: the route is opaque bytes; it swaps through Aquarius, Soroswap and Phoenix pools and also zaps into and out of pools (2026-12-19) |

## Tax rules (NRS Information Circular 2026/21, 31 July 2026, read in full 2026-12-18)

| Para | Rule |
|---|---|
| 7.2 | Not taxable: holding, transfers between own wallets, staking lock-up, NFT minting, RWA tokenisation, collateralised loans, CBDC |
| Taxable events | 16 listed, incl. #14 DeFi yield, lending and liquidity rewards (income on receipt) and #16 collateral liquidation on DeFi loan default |
| 9.1 | Gain measured in USD, then "converted to Naira at the CBN/NAFEM rate on the disposal date". Illustration 2: ₦470,000. Illustration 3: ₦1,600,000 and 0.02 ETH WHT |
| 9.2(2) | "All prices must be sourced from an aggregator approved by the Service". The list is not published (E-007) |
| 9.3.3(3) | FIFO by default; weighted average only if elected from commencement |
| 9.4 | Annual netting; virtual-asset losses only against virtual-asset gains, carried forward indefinitely |
| 9.5(1) | Stablecoin gains measured against the peg; no WHT |
| 10.2 | DeFi receipt tokens are non-disposals when conditions (a)–(c) hold |
| 8.1 | Individuals: progressive rates under the NTA; 1% WHT on gross disposal proceeds (Categories 1, 3, 5); 10% WHT on passive income; 1.5% stamp duty on token/fiat; 7.5% VAT on fees |

## Traps hit

- `trade` effects double-count path payments. See the path-payment row above.
- Horizon's oldest ledger moves forward (E-006). An account older than the window looks like it starts mid-history: rebuild its opening balance backward from the live balance.
- The CBN API has no rows for weekends or holidays (D-003 sets the rule).
- Next.js 16 `'use cache: remote'` on Vercel stores entries in the region's Runtime Cache, shared by all instances (E-012); entries are keyed per build, so each deploy starts cold. Item limit 2 MB (Vercel docs); behaviour above it is unverified. The `minutes` cacheLife profile refreshes after 1 minute, so statements use an explicit `{stale: 300, revalidate: 300, expire: 3600}`.
- Hobby plan: `vercel logs` returns runtime logs for the last 30 minutes only; function-invocation records need Observability Plus.
- Liquidity-pool shares of Aquarius and Soroswap are Soroban tokens, not SACs, so a deposit shows in `asset_balance_changes` as units leaving with nothing back, and a withdrawal as units arriving with nothing sent. Read the deployed interface with `stellar contract info interface --id <C…> --rpc-url https://mainnet.sorobanrpc.com --network-passphrase "Public Global Stellar Network ; September 2015"`.
- Node 26 runs `engine/*.ts` directly by stripping types, which needs: imports with `.ts` extensions (tsconfig `allowImportingTsExtensions`), no parameter properties or enums (`erasableSyntaxOnly`), and `engine/package.json` `{"type":"module"}` for top-level `await`. Next.js and Vitest accept the `.ts` imports as they are.

## Seal (testnet), verified 2026-12-19
- v2 (holder-signed, D-022, in use): contract `CDPQAWDXBP6OZ3JCWXKM5FH4RNLZHC67HIAE2LBHNFTZBV4D2RO64KWT`, deployed in tx `cd476814…`, wasm hash `44b9d31d…`; `seal(holder, fingerprint, year, declarations)` needs `holder.require_auth()`; no sealer key (E-016).
- v1 (retired, sealer-only): contract `CAA2LESSKNVM5K7VGJVXYP3UXKFV3MU2LSDJY7M2JVPFYPN4N7CLCSQW`, wasm hash `81d52a2d…f7e5`, sealer `GDOJYTDCBZMSGOF6N3D376TCHI3XQ4I4VBW7GJESL22SFVZHZNISXOIA` (E-008).
- Testnet RPC `https://soroban-testnet.stellar.org`: protocol 30, RPC 30.0.1; `ledgerRetentionWindow` 120,960 ledgers (about 7 days). A seal's tx hash can't be found from RPC events after that, which is why the app shows it only when it writes the seal.
- SDK 17.5.0 `contract.Client.from({contractId, networkPassphrase, rpcUrl, publicKey, signTransaction})` reads the interface from the network; `Option<Seal>` comes back as `undefined` or a plain object with `timestamp` as a bigint; `signAndSend()` gives `getTransactionResponse.txHash`. A seal takes about 10 s from call to read-back.
- Next.js 16 streams metadata from an async `generateMetadata` after `</head>` for user agents not in `htmlLimitedBots`; static `metadata` stays in the first `<head>`.
- stellar.expert directory API `api.stellar.expert/explorer/public/directory/{C…}` names protocol contracts; Horizon `trade_aggregations` candles carry `close_r {n,d}` (exact); `invoke_host_function` operations carry `parameters` and `asset_balance_changes`.

- **Stellar CLI signs address auth with any local key** (30.1.0): `stellar contract invoke --source-account A -- seal --holder B` also signs B's authorisation if B's key is in the local keystore, so a "forgery" test passes. Test `require_auth` with a holder whose key isn't on the machine, or send a hand-built transaction (docs/evidence/E-016-forge.mjs).
- **`stellar keys rm` asks for confirmation** and cancels when run non-interactively; the key stays.
- **`@stellar/freighter-api` is deprecated** (6.0.2: "Use @stellar/varial-sdk"). `@stellar/varial-sdk` 7.0.0, from the same `stellar/freighter` repository, has `isConnected`, `requestAccess`, `signTransaction(xdr, { networkPassphrase, address })` returning `{ signedTxXdr, signerAddress, error? }`. Checked against its types only.
- **SDK 17 renames:** `TransactionBuilder.fromXDR` and `AssembledTransaction.toXDR` are deprecated for `fromXdr` / `toXdr`. `rpc.Server.fundAddress(address)` calls friendbot (testnet). Parsed operations are plain objects: `op.func.type === "hostFunctionTypeInvokeContract"`, `op.func.value.{contractAddress, functionName, args}`.
- **CBN NFEM series** (`GetAllNFEM_Rates`) returned 514 rows on 2026-12-19, from 2024-12-02 to 2026-12-18. Whether older rows drop off as it grows: unknown. A declared purchase needs a rate inside it.
- **Testnet limits** (`stellar network settings`, 2026-12-19): contract data entry 65,536 bytes, transaction 132,096 bytes, events 16,384 bytes.
- **Build prerender reads Horizon** for the home page example: one `pnpm build` on 2026-12-19 failed with "uncached or runtime data during prerendering" and passed on rerun. Suspected slow network read; unverified.
