// The data seam between the engine and everything that shows its output. Explained in DATA_CONTRACTS.md.
import type { Q } from "./q";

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
    settle: "Your answer: whose account is it?",
  },
  "receipt-unclassified": {
    reason: "Received from another account: a purchase, a gift, income or your own wallet. Each has a different cost base.",
    settle: "Your answer: where did it come from?",
  },
  "unrecognised-contract": {
    reason: "A Soroban contract Plumb doesn't know yet moved these funds, so the movement is listed but not classified.",
    settle: "Support for this protocol in the engine.",
  },
  "defi-yield-not-separated": {
    reason: "A withdrawal can include interest earned, which is income on receipt (¶10.4). It isn't separated from the deposit yet.",
    settle: "Position tracking in the engine (in development).",
  },
  "not-yet-classified": {
    reason: "This kind of operation isn't classified by the engine yet.",
    settle: "Support in the engine (in development).",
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
export type Move = { asset: Asset; stroops: bigint; dir: "in" | "out" };

export type LineKind = "swap" | "deposit" | "withdraw" | "borrow" | "repay" | "sent" | "received" | "created" | "unrecognised";

export type Line = {
  id: string;
  tx: string;
  at: string;
  kind: LineKind;
  protocol: string | null;
  moves: Move[];
  treatment: "disposal" | "not-taxable" | "unclassified";
  para: string | null;
  proceeds: Figure | null;
  usd: Q | null;
  flags: Flag[];
};

export type Statement = {
  account: string;
  year: 2026;
  lines: Line[];
  totals: { proceedsKobo: bigint; flagged: number; lines: number };
  coverage: { from: string; to: string; complete: boolean };
  readAt: string;
  readLedger: number | null;
  fingerprint: string;
};

/** A seal as the contract holds it (read back, never what was sent). `tx` is known only to the call that wrote it. */
export type Seal = { fingerprint: string; account: string; year: number; ledger: number; sealedAt: string; contract: string; network: "testnet"; tx: string | null };
