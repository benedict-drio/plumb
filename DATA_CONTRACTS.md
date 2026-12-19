# Data contracts

The seam between the engine (`engine/`, pure TypeScript) and everything that shows its output: the web app, the recompute command and the seal. The types live in `engine/types.ts`; this file explains them. Change both together.

## Units

| Quantity | Type | Unit |
|---|---|---|
| Token amount | `bigint` | stroops (10⁻⁷ of a unit), as Horizon reports them |
| Naira | `bigint` | kobo |
| USD value, USD price, CBN rate | `Q` (`{ n: bigint, d: bigint }`) | exact rational (`engine/q.ts`): a division such as naira ÷ rate loses nothing (Illustration 2 needs it) |

No floating point anywhere in the engine. One rounding rule: a naira value is computed exactly (USD × rate) and rounded **half up to the kobo, once, at the line**. Totals add rounded lines.

## Figure: a naira value that carries its trace or its flag

```ts
type Figure =
  | { kind: "traced"; kobo: bigint; sources: [Source, ...Source[]] }
  | { kind: "flagged"; kobo: bigint | null; sources: Source[]; flags: [Flag, ...Flag[]] };
```

A `Figure` can only be made by `traced()` or `flagged()` in `engine/figure.ts`. A traced figure needs at least one source; a flagged one needs at least one flag, and may still carry a value and its sources (a weekend rate is flagged but still computed). `kobo: null` means the value can't be computed at all (for example, no price).

`Source` is one of:

| kind | Fields | Meaning |
|---|---|---|
| `tx` | `hash`, `op` | A Stellar transaction and the operation inside it |
| `cbn` | `date`, `rate` | The CBN NFEM `weightedAvgRate` published for that date |
| `price` | `source`, `pair`, `interval`, `start`, `close` | A Stellar DEX `trade_aggregations` candle |
| `peg` | `asset` | A stablecoin valued at its peg (¶9.5(1)) |

`Flag` is a closed list (`FLAGS` in `engine/types.ts`), each with a plain-language reason and what would settle it.

## Line

One operation that matters for tax becomes one line:

```ts
type Line = {
  id: string;              // Horizon operation id
  tx: string;              // transaction hash
  at: string;              // ISO time the ledger closed
  kind: LineKind;          // swap, deposit, withdraw, borrow, repay, sent, received, created, unrecognised
  protocol: string | null; // "Blend", "XOXNO", "XOXNO Swap", "Aquarius", "Soroswap", "Stellar DEX"... from the known-contracts table
  position?: string;       // the pool contract a deposit went into or a withdrawal came out of; holdings are parked under it (else under protocol)
  moves: Move[];           // what left and entered (asset, stroops, direction; where: "position" = inside a protocol position, not the wallet)
  treatment: "disposal" | "not-taxable" | "unclassified";
  para: string | null;     // the paragraph of Circular 2026/21 the treatment rests on
  proceeds: Figure | null; // naira proceeds for a disposal
  usd: Q | null;           // the exact USD value the proceeds were computed from
  costUsd: Q | null;       // dollar cost of the units given up, FIFO (¶9.3.3(3)); null when unknown
  gain: Figure | null;     // naira gain (negative = loss) for a disposal: (usd − costUsd) × the CBN rate (¶9.1.2 Steps 3–4)
  flags: Flag[];           // flags on the line itself (e.g. "payment-or-own-wallet"; "holder-declared" once the holder answered it)
  counterparty?: string;   // for a transfer: the other account
  declared?: Answer;       // the holder's answer, when the line has one (see Declarations)
};
```

A gain's sources are the disposal's own (transaction, price or peg, CBN rate) plus the transactions the units given up came from. Its flags add `cost-basis-unknown` (units held before 2026, or received without a classification) or `holdings-unreconciled` (the asset's balance moved in ways the statement doesn't classify, so FIFO can't match units to their cost).

Swap routers (Aquarius Router, Soroswap Router, XOXNO Swap's `execute_strategy`) are read from the account's own balance changes, netted per asset: one asset out and another in is a swap (¶9.1.2(b)); only out, nothing back, is a deposit into the pool its units were last paid into; only in, nothing sent, is a withdrawal from the pool that paid first. Pool deposits and withdrawals carry `pool-share-unrecorded` (D-013). Any other shape, or a router function not on the list in `engine/protocols.ts`, is flagged `not-yet-classified`.

How holdings are rebuilt: the balances at the year's start are the live balances minus every Horizon effect since then, plus every fee paid since then (the rule E-002 proved). The year's lines and fees are then replayed through FIFO lots (`engine/lots.ts`), and each asset's replayed holdings must equal its live balance, or its gains are flagged.

## Statement

```ts
type Statement = {
  engine: string;          // the engine version that computed it ("0.3.0"); part of the fingerprint (D-012)
  account: string; year: 2026;
  lines: Line[];
  totals: { proceedsKobo: bigint; gainsKobo: bigint; lossesKobo: bigint; unknownGains: number; flagged: number; declared: number; lines: number };
  opening: { asset: string; stroops: bigint }[] | null; // holdings at 1 January 2026; null when history doesn't reach it
  declarations: Declarations | null; // the holder's answers it was computed with
  fees: { stroops: bigint; transactions: number; failed: number }; // network fees paid in the year, failed transactions included
  coverage: { from: string; to: string; complete: boolean };
  readAt: string;          // when the sources were read (not part of the fingerprint)
  readLedger: number | null; // Horizon's latest ledger when read (not part of the fingerprint)
  fingerprint: string;     // sha256 hex of the canonical statement (see engine/fingerprint.ts)
};
```

Recompute from the chain with `node engine/cli.ts <G… or M…> [--verify] [--fingerprint <hex>] [--json]` (Node 26, no build step). It prints the same statement, fingerprint included; `--verify` reads the fingerprint's seal from the contract. Exit status: 0 done (and sealed, when checking), 1 error, 2 not sealed or the handed fingerprint doesn't match.

## Seal

The seal contract (`contracts/seal`, D-022) stores, per fingerprint, the **holder** who signed it, the year, the **declarations** (the holder's answers, canonical JSON) and the ledger sequence and close time at which it was sealed. `seal(holder, fingerprint, year, declarations)` requires the holder's authorisation; nobody, Plumb included, can seal in another account's name. A fingerprint is sealed once and the first seal stands; `latest(holder)` gives the holder's most recent seal. The app shows the value **read back from the contract**, never the value it sent, plus the transaction hash when this request wrote the seal (`tx` is `null` on a later read: the contract does not store it). A seal is valid for a statement only when `holder` is the statement's account and recomputing with its declarations gives its fingerprint.

```ts
type Seal = { fingerprint: string; holder: string; year: number; declarations: string; ledger: number; sealedAt: string; contract: string; network: "testnet"; tx: string | null };
```

## Declarations

The holder's answers (`engine/declare.ts`), part of the statement and so of its fingerprint:

```ts
type Declarations = {
  v: 1;
  account: string;
  answers: Record<string /* operation id */, Answer>;
  opening: Record<string /* "XLM" or "CODE:ISSUER" */, { units: string; naira: string; date: string }[]>; // FIFO order
};
type Answer =
  | { kind: "own-wallet" } | { kind: "payment" } | { kind: "gift" }       // on a transfer sent: ¶7.2.2, ¶7.1 #5, ¶7.1 #15
  | { kind: "bought" | "own-wallet"; naira: string; date: string };      // on a transfer received: ¶9.3.1 (¶7.2.2)
```

A declared cost is the naira paid at the CBN rate of its date (¶9.3.1). Every line or gain that rests on an answer carries the flag `holder-declared`. Answers that don't fit the statement (a line that isn't there, a purchase after the receipt, opening lots that don't add up to the holding) are refused with the reason.
