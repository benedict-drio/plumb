// The data seam between the engine and everything that shows its output. Explained in DATA_CONTRACTS.md.
import type { Answer, Declarations } from "./declare.ts";
import type { Q } from "./q.ts";

export type Source =
  | { kind: "tx"; hash: string; op: string }
  | { kind: "cbn"; date: string; rate: string }
  | { kind: "price"; source: "stellar-dex"; pair: string; interval: "1d"; start: string; close: string }
  | { kind: "peg"; asset: string };

/** The closed list of reasons a figure can't be fully traced. Each says why, and what would settle it. */
export const FLAGS = {
  "no-cbn-rate-that-day": {
    reason: "The CBN published no rate for this date (a weekend or holiday), so the last rate before it is used.",
    settle: "A published NRS rule for non-trading days.",
  },
  "no-price": {
    reason: "This asset had no trades on the Stellar DEX that day, so it has no dollar value here.",
    settle: "A price from the NRS approved-aggregator list, once published (¶9.2(2)).",
  },
  "payment-or-own-wallet": {
    reason: "Sent to another account. If it's your own wallet it isn't a disposal (¶7.2.2); if it paid someone, it is.",
    settle: "The account holder's answer: whose account it is.",
  },
  "receipt-unclassified": {
    reason: "Received from another account: a purchase, a gift, income or your own wallet. Each has a different cost base.",
    settle: "The account holder's answer: where it came from.",
  },
  "unrecognised-contract": {
    reason: "A Soroban contract Plumb doesn't know yet moved these funds, so the movement is listed but not classified.",
    settle: "Classifying this contract, which Plumb's engine doesn't do yet.",
  },
  "defi-yield-not-separated": {
    reason: "A withdrawal can include interest earned, which is income on receipt (¶10.4). It isn't separated from the deposit yet.",
    settle: "Reading the position's interest from the protocol, which Plumb's engine doesn't do yet.",
  },
  "cost-basis-unknown": {
    reason: "Some of the units given up were held before 2026 or received without a classification, so their dollar cost isn't known and the gain isn't computed.",
    settle: "The account's earlier history, or the holder's answer on the receipts it came from.",
  },
  "holdings-unreconciled": {
    reason: "This asset's balance moved in ways the statement doesn't classify (an offer filled, a pool, a claimable balance), so the units it holds can't be matched to their cost one by one.",
    settle: "Classifying those movements, which Plumb's engine doesn't do yet.",
  },
  "pool-share-unrecorded": {
    reason: "Units went into or came out of a liquidity pool for a pool share, a Soroban token Horizon doesn't record. The circular doesn't name pools: this reads the share as a ¶10.2 receipt token, though a pool rebalances between its assets, and any swap the route made on the way isn't separated.",
    settle: "A tax adviser confirming the pool-share reading (¶10.2(1)(a)), and the share read from the pool contract.",
  },
  "not-yet-classified": {
    reason: "This kind of operation isn't classified by the engine yet.",
    settle: "Classifying this kind of operation, which Plumb's engine doesn't do yet.",
  },
  "holder-declared": {
    reason: "The account holder answered this: what the transfer was, or what they paid. The chain doesn't show it; the answer is the holder's, signed with the account's own key when sealed.",
    settle: "The holder's own records of the transfer or purchase.",
  },
  "history-incomplete": {
    reason: "Horizon's public history doesn't reach back to the start of 2026 for this account.",
    settle: "The account's earlier history from another archive.",
  },
} as const satisfies Record<string, { reason: string; settle: string }>;
export type Flag = keyof typeof FLAGS;

export type Figure =
  | { readonly kind: "traced"; readonly kobo: bigint; readonly sources: readonly [Source, ...Source[]] }
  | {
      readonly kind: "flagged";
      readonly kobo: bigint | null;
      readonly sources: readonly Source[];
      readonly flags: readonly [Flag, ...Flag[]];
    };

export type Asset = { code: string; issuer: string | null }; // issuer null = XLM
/** `where: "position"`: the move happened inside the account's position in a protocol, not in its wallet. */
export type Move = { asset: Asset; stroops: bigint; dir: "in" | "out"; where?: "position" };

export type LineKind = "swap" | "deposit" | "withdraw" | "borrow" | "repay" | "sent" | "received" | "created" | "unrecognised";

export type Line = {
  id: string;
  tx: string;
  at: string;
  kind: LineKind;
  protocol: string | null;
  /** The pool or protocol position the units moved into or out of, when it is a contract of its own; holdings are parked under it. */
  position?: string;
  /** For a transfer: the other account. */
  counterparty?: string;
  moves: Move[];
  treatment: "disposal" | "not-taxable" | "unclassified";
  para: string | null;
  proceeds: Figure | null;
  usd: Q | null;
  /** Dollar cost of the units given up (FIFO, ¶9.3.3(3)); null when unknown or not a disposal. */
  costUsd: Q | null;
  /** Naira gain (negative: a loss), ¶9.1.2 Steps 3–4. Disposals only. */
  gain: Figure | null;
  flags: Flag[];
  /** The holder's answer, when this line has one (engine/declare.ts). */
  declared?: Answer;
};

/** Network fees this account paid in the year (failed transactions included). In XLM: no naira value is put on them. */
export type Fees = { stroops: bigint; transactions: number; failed: number };

export type Statement = {
  /** The engine version that computed it (in the fingerprint). */
  engine: string;
  account: string;
  year: 2026;
  lines: Line[];
  totals: {
    proceedsKobo: bigint;
    /** Sum of computed gains and of computed losses (kobo); `unknownGains` counts disposals whose gain isn't computed. */
    gainsKobo: bigint;
    lossesKobo: bigint;
    unknownGains: number;
    flagged: number;
    /** Lines whose treatment or cost comes from the holder's answers. */
    declared: number;
    lines: number;
  };
  /** Holdings at 1 January 2026, rebuilt from history; null when history doesn't reach it. */
  opening: { asset: string; stroops: bigint }[] | null;
  /** The holder's answers this statement was computed with; null for none. */
  declarations: Declarations | null;
  fees: Fees;
  coverage: { from: string; to: string; complete: boolean };
  readAt: string;
  readLedger: number | null;
  fingerprint: string;
};

/**
 * A seal as the contract holds it (read back, never what was sent): the holder's signature over a
 * fingerprint, with the answers it was computed from. `tx` is known only to the call that wrote it.
 */
export type Seal = { fingerprint: string; holder: string; year: number; declarations: string; ledger: number; sealedAt: string; contract: string; network: "testnet"; tx: string | null };
