// The signature component: the 2026 statement as plumb lines (D-007). Every line hangs a line from its
// figure. Traced: solid, and its bob rests on the source. Flagged: dashed, and it stops at a tag of
// flagging tape beside the reason. Server-rendered; no JavaScript needed to read it.
import type React from "react";
import { FLAGS, type Flag, type Line, type Move, type Source, type Statement } from "../../../engine/types";
import { candlesUrl } from "../../../engine/prices";
import { HORIZON } from "../../../engine/statement";
import { amount, cbnDay, decimal, naira, periodLabel, usd, utcStamp, watDay } from "@/lib/format";
import { CopyButton } from "@/components/copy-button";

const EXPLORER = "https://stellar.expert/explorer/public";
const CBN_PAGE = "https://www.cbn.gov.ng/rates/ExchRateByCurrency.html";

/** A flag's name in a line's tag, when the full reason is said once above the group. */
const SHORT: Record<Flag, string> = {
  "no-cbn-rate-that-day": "no CBN rate that day",
  "no-price": "no price",
  "payment-or-own-wallet": "whose account?",
  "receipt-unclassified": "where from?",
  "unrecognised-contract": "unknown contract",
  "defi-yield-not-separated": "interest not separated",
  "cost-basis-unknown": "cost unknown",
  "holdings-unreconciled": "holdings unreconciled",
  "pool-share-unrecorded": "pool share unrecorded",
  "not-yet-classified": "not classified",
  "history-incomplete": "history incomplete",
};

/** A receipt this small (under 0.001 of each asset it moved) is folded into one row: spam and dust, still listed. */
const DUST = 10_000n;
const isDust = (l: Line) => l.kind === "received" && l.moves.length > 0 && l.moves.every((m) => m.dir === "in" && m.stroops < DUST);

const sym = (m: Move) => m.asset.code;
const mv = (m: Move) => `${amount(m.stroops)} ${sym(m)}`;

/** A swap inside a protocol position is titled by its own legs; wallet moves beside it get a note. */
const legs = (l: Line) => (l.moves.some((m) => m.where === "position") ? l.moves.filter((m) => m.where === "position") : l.moves);
const walletBeside = (l: Line) => (l.moves.some((m) => m.where === "position") ? l.moves.filter((m) => m.where !== "position") : []);

function title(l: Line): string {
  const o = legs(l).filter((m) => m.dir === "out");
  const i = legs(l).filter((m) => m.dir === "in");
  const at = l.protocol ? ` ${l.protocol}` : "";
  switch (l.kind) {
    case "swap":
      return `Swap · ${o.map(mv).join(" + ")} → ${i.map(mv).join(" + ")}${walletBeside(l).length ? ` inside${at}` : ""}`;
    case "deposit":
      return `Deposit · ${o.map(mv).join(" + ")} into${l.flags.includes("pool-share-unrecorded") ? ` a liquidity pool via${at}` : at}`;
    case "withdraw":
      return `Withdrawal · ${i.map(mv).join(" + ")} from${l.flags.includes("pool-share-unrecorded") ? ` a liquidity pool via${at}` : at}`;
    case "borrow":
      return `Borrow · ${i.map(mv).join(" + ")} from${at}`;
    case "repay":
      return `Repay · ${o.map(mv).join(" + ")} to${at}`;
    case "sent":
      return `Sent · ${o.map(mv).join(" + ")} to another account`;
    case "received":
      return `Received · ${i.map(mv).join(" + ")} from another account`;
    case "created":
      return `Account opened · ${i.map(mv).join(" + ")} from another account`;
    default: {
      const parts = [...o.map((m) => `−${mv(m)}`), ...i.map((m) => `+${mv(m)}`)];
      return `Contract call${l.protocol ? ` · ${l.protocol}` : ""}${parts.length ? ` · ${parts.join(" ")}` : ""}`;
    }
  }
}

function lineFlags(l: Line): Flag[] {
  const f = new Set<Flag>(l.flags);
  if (l.proceeds?.kind === "flagged") for (const x of l.proceeds.flags) f.add(x);
  if (l.gain?.kind === "flagged") for (const x of l.gain.flags) f.add(x);
  return [...f];
}

function SourceLink({ s, own }: { s: Source; own?: string }) {
  if (s.kind === "tx")
    return (
      <a className="src-link" href={`${EXPLORER}/tx/${s.hash}`} rel="noreferrer" target="_blank">
        {own && s.op !== own ? "cost from tx" : "tx"} {s.hash.slice(0, 10)}…<span className="sr-only"> on stellar.expert</span>
      </a>
    );
  if (s.kind === "cbn")
    return (
      <a className="src-link" href={CBN_PAGE} rel="noreferrer" target="_blank">
        CBN {cbnDay(s.date)} ₦{decimal(s.rate)}
      </a>
    );
  if (s.kind === "price") {
    const start = Date.parse(s.start);
    return (
      <a className="src-link" href={candlesUrl(HORIZON, start, start + 86_400_000)} rel="noreferrer" target="_blank">
        DEX close ${s.close}
      </a>
    );
  }
  return <span className="src-fixed">USDC at $1 (its peg)</span>;
}

function Calc({ l }: { l: Line }) {
  if (!l.proceeds || !l.usd) return null;
  const cbn = l.proceeds.sources.find((s): s is Extract<Source, { kind: "cbn" }> => s.kind === "cbn");
  const price = l.proceeds.sources.find((s): s is Extract<Source, { kind: "price" }> => s.kind === "price");
  const peg = l.proceeds.sources.some((s) => s.kind === "peg");
  return (
    <p className="calc">
      {usd(l.usd)}
      {peg ? " (USDC at its peg)" : price ? ` (XLM at $${price.close}, Stellar DEX close, pending the NRS approved-aggregator list)` : ""}
      {cbn ? ` × ₦${decimal(cbn.rate)}, CBN ${cbnDay(cbn.date)}` : ""}
    </p>
  );
}

/** The disposal's gain: dollar proceeds minus FIFO cost (¶9.3.3(3)), × the CBN rate (¶9.1.2 Steps 3–4). */
function GainRow({ l }: { l: Line }) {
  if (l.treatment !== "disposal" || !l.gain) return null;
  const cbn = l.proceeds?.sources.find((s): s is Extract<Source, { kind: "cbn" }> => s.kind === "cbn");
  if (l.gain.kobo === null)
    return (
      <p className="gain" data-unknown>
        {l.costUsd ? "Gain" : "Cost"} not computed
      </p>
    );
  const loss = l.gain.kobo < 0n;
  return (
    <p className="gain">
      <span className="gain-label">{loss ? "Loss" : "Gain"}</span> <span className="gain-figure">{naira(loss ? -l.gain.kobo : l.gain.kobo)}</span>
      <span className="gain-calc">
        {" "}
        = ({l.usd ? usd(l.usd) : "?"} − {l.costUsd ? usd(l.costUsd) : "?"} cost, FIFO){cbn ? ` × ₦${decimal(cbn.rate)}` : ""}
      </span>
    </p>
  );
}

function Value({ l }: { l: Line }) {
  if (l.treatment === "disposal") {
    if (l.proceeds?.kobo != null) return <p className="value">{naira(l.proceeds.kobo)}</p>;
    return <p className="value nil">No value</p>;
  }
  if (l.treatment === "not-taxable") return <p className="value nil">Not taxable</p>;
  return <p className="value nil">—</p>;
}

export function LineItem({ l, compact = false, tagged }: { l: Line; compact?: boolean; tagged?: string }) {
  const flags = lineFlags(l);
  const isFlagged = flags.length > 0;
  const tx: Source = { kind: "tx", hash: l.tx, op: l.id };
  const sources = l.gain?.sources.length ? l.gain.sources : l.proceeds?.sources.length ? l.proceeds.sources : [tx];
  return (
    <li className="line" data-flagged={isFlagged || undefined} data-compact={compact || undefined}>
      <div className="drop" aria-hidden="true">
        <span className="str" />
        <span className="knot" />
        {isFlagged ? <span className="tag" /> : <span className="bob" />}
      </div>
      <p className="what">
        <span>
          <span className="sr-only">{isFlagged ? "Flagged. " : "Traced. "}</span>
          {title(l)}
        </span>
        <time className="date" dateTime={l.at}>
          {watDay(l.at)}
        </time>
      </p>
      {compact ? null : <Value l={l} />}
      <Calc l={l} />
      {compact ? null : <GainRow l={l} />}
      {walletBeside(l).length && !compact ? <p className="beside">To the wallet beside the swap: {walletBeside(l).map(mv).join(" and ")}; the rest repaid the loan (¶7.2.6).</p> : null}
      {isFlagged && !compact && tagged ? (
        <p className="flagtags">
          <span className="sr-only">Flagged: </span>
          {flags.map((f, i) => (
            <span key={f}>
              {i ? " · " : ""}
              <a href={`#${tagged}-${f}`}>{SHORT[f]}</a>
            </span>
          ))}
        </p>
      ) : null}
      {isFlagged && !compact && !tagged ? (
        <div className="notes">
          {flags.map((f) => (
            <p key={f}>
              <span className="sr-only">Flagged: </span>
              {FLAGS[f].reason} <span className="settle">Settled by: {FLAGS[f].settle}</span>
            </p>
          ))}
        </div>
      ) : null}
      <p className="src">
        {sources.map((s, i) => (
          <SourceLink key={i} s={s} own={l.id} />
        ))}
        {l.para ? <span className="para">¶ {l.para}</span> : null}
      </p>
    </li>
  );
}

function FlagNote({ flag, id }: { flag: Flag; id?: string }) {
  return (
    <p className="group-note" id={id}>
      <span className="sr-only">Flagged: </span>
      {id ? <span className="note-name">{SHORT[flag]}: </span> : null}
      {FLAGS[flag].reason} <span className="settle">Settled by: {FLAGS[flag].settle}</span>
    </p>
  );
}

/** Proceeds split by whether their figure is fully traced: the thesis, as the head's numbers (D-014). */
function proceedsSplit(s: Statement) {
  const disposals = s.lines.filter((l) => l.treatment === "disposal");
  let traced = 0n;
  let flagged = 0n;
  let nTraced = 0;
  let nFlagged = 0;
  let nNone = 0;
  for (const l of disposals) {
    const p = l.proceeds;
    if (!p || p.kobo === null) {
      nNone++;
    } else if (p.kind === "traced") {
      traced += p.kobo;
      nTraced++;
    } else {
      flagged += p.kobo;
      nFlagged++;
    }
  }
  return { disposals: disposals.length, traced, flagged, nTraced, nFlagged, nNone };
}

const n = (k: number, one: string, many = `${one}s`) => `${k} ${k === 1 ? one : many}`;

/** The statement's head: whose, which period, the proceeds traced and flagged, gains and fees, and how to read the plumb lines. Shared by the statement and the home page's example. */
export function StatementHead({ s, label = "2026 tax statement", heading: H = "h1" }: { s: Statement; label?: string; heading?: "h1" | "h2" }) {
  const p = proceedsSplit(s);
  return (
    <>
      <H className="stmt-title" id={H === "h1" ? "stmt-title" : undefined}>
        {label}
      </H>
      <p className="account">
        <span className="sr-only">Account </span>
        <span className="addr">{s.account}</span> <CopyButton value={s.account} label="account address" />
      </p>
      <p className="period">
        {periodLabel(s.readAt)} · read {utcStamp(s.readAt)}
      </p>
      {p.disposals === 0 ? (
        <p className="sum lead">No disposals in 2026, so no proceeds and no gains.</p>
      ) : (
        <>
          <p className="total">
            {naira(p.traced)} <span className="total-word">proceeds traced</span>
          </p>
          {p.nFlagged || p.nNone ? (
            <p className="total-flagged">
              {p.nFlagged ? (
                <>
                  <span className="fig">{naira(p.flagged)}</span> proceeds flagged
                </>
              ) : (
                <>
                  <span className="fig">{n(p.nNone, "disposal")}</span> with no value
                </>
              )}
            </p>
          ) : null}
          <p className="sum lead">
            Proceeds of {n(p.disposals, "disposal")}: {p.nTraced} traced to their transaction and a CBN rate
            {p.nFlagged ? <span className="fl wrap">, {p.nFlagged} valued with a flag</span> : null}
            {p.nNone ? <span className="fl wrap">, {p.nNone} with no price, so no value</span> : null}. Proceeds are what was received, not a gain and not tax.
          </p>
          <p className="sum gains">
            {s.totals.unknownGains === p.disposals ? (
              <span className="fl wrap">Gains not computed on any of the {n(p.disposals, "disposal")}: the cost of the units given up isn&rsquo;t known.</span>
            ) : (
              <>
                <span className="gain-total">Net gain {naira(s.totals.gainsKobo + s.totals.lossesKobo)}</span> on {p.disposals - s.totals.unknownGains} of {n(p.disposals, "disposal")}
                {s.totals.lossesKobo < 0n ? ` (gains ${naira(s.totals.gainsKobo)}, losses ${naira(-s.totals.lossesKobo)}, netted under ¶9.4)` : ""}
                {s.totals.unknownGains ? <span className="fl wrap"> · {s.totals.unknownGains} not computed: cost unknown</span> : null}.
              </>
            )}{" "}
            Network fees {amount(s.fees.stroops)} XLM over {n(s.fees.transactions, "transaction")}
            {s.fees.failed ? `, ${s.fees.failed} failed` : ""}.
          </p>
        </>
      )}
      {!s.coverage.complete ? <p className="note-incomplete">{FLAGS["history-incomplete"].reason}</p> : null}
      <ul className="key" aria-label="How to read the statement">
        <li>
          <svg viewBox="0 0 24 28" aria-hidden="true">
            <line x1="12" y1="2" x2="12" y2="18" stroke="currentColor" strokeWidth="1.5" />
            <path d="M12 28 L6 21 L8 17 H16 L18 21 Z" fill="var(--color-traced)" />
          </svg>
          <span>Reaches its source</span>
        </li>
        <li>
          <svg viewBox="0 0 24 28" aria-hidden="true">
            <line x1="12" y1="2" x2="12" y2="18" stroke="currentColor" strokeWidth="1.5" strokeDasharray="4 3" />
            <path d="M12 21 h8 v6 h-8 z" fill="var(--color-flagged)" transform="skewY(-10) translate(0 2)" />
          </svg>
          <span>Stops short: flagged, with the reason</span>
        </li>
      </ul>
    </>
  );
}

/** Totals of a set of moves, per asset: "0.0012 XLM and 0.0000896 USDC". */
function moveTotals(ls: Line[]): string {
  const t = new Map<string, bigint>();
  for (const l of ls) for (const m of l.moves) t.set(sym(m), (t.get(sym(m)) ?? 0n) + m.stroops);
  return [...t].map(([c, v]) => `${amount(v)} ${c}`).join(" and ");
}

/** Lines in a group, with dust receipts folded into one row that opens to every one of them. */
function Lines({ ls }: { ls: Line[] }) {
  const dust = ls.filter(isDust);
  const rest = dust.length > 1 ? ls.filter((l) => !isDust(l)) : ls;
  return (
    <>
      <ol className="lines">
        {rest.map((l) => (
          <LineItem key={l.id} l={l} compact />
        ))}
      </ol>
      {dust.length > 1 ? (
        <details className="dust">
          <summary>
            {dust.length} more receipts, each under 0.001 of its asset: {moveTotals(dust)} in all
          </summary>
          <ol className="lines">
            {dust.map((l) => (
              <LineItem key={l.id} l={l} compact />
            ))}
          </ol>
        </details>
      ) : null}
    </>
  );
}

export function StatementView({ statement: s, seal, after }: { statement: Statement; seal?: React.ReactNode; after?: React.ReactNode }) {
  const disposals = s.lines.filter((l) => l.treatment === "disposal");
  const notTaxable = s.lines.filter((l) => l.treatment === "not-taxable");
  const open = s.lines.filter((l) => l.treatment === "unclassified");
  // Group the open lines by their first flag, so each reason is said once.
  const byFlag = new Map<Flag, Line[]>();
  for (const l of open) {
    const f = lineFlags(l)[0] ?? "not-yet-classified";
    byFlag.set(f, [...(byFlag.get(f) ?? []), l]);
  }
  // Not-taxable lines that carry flags are grouped by their set of flags, each reason said above its lines.
  const ntClean = notTaxable.filter((l) => !lineFlags(l).length);
  const ntFlagged = new Map<string, Line[]>();
  for (const l of notTaxable.filter((x) => lineFlags(x).length)) {
    const k = lineFlags(l).join(" ");
    ntFlagged.set(k, [...(ntFlagged.get(k) ?? []), l]);
  }
  // The ¶10.4 heading covers every set that carries the yield flag, so those sets go last, under it once.
  const yields = (k: string) => k.split(" ").includes("defi-yield-not-separated");
  const ntSets = [...ntFlagged].sort(([a], [b]) => Number(yields(a)) - Number(yields(b)));
  const firstYield = ntSets.findIndex(([k]) => yields(k));
  // Flags on disposals are said once above the list; each line names its flags and links to the reason.
  const dispFlags = [...new Set(disposals.flatMap(lineFlags))];
  const traced = s.lines.length - s.totals.flagged;
  const groups = [
    disposals.length ? { id: "h-disposals", name: "Disposals", count: disposals.length } : null,
    notTaxable.length ? { id: "h-nt", name: "Not taxable", count: notTaxable.length } : null,
    open.length ? { id: "h-open", name: "Not classified", count: open.length } : null,
  ].filter((g) => g !== null);
  return (
    <section className="stmt" aria-labelledby="stmt-title">
      <StatementHead s={s} />
      {seal}
      <div className="fprint">
        <p className="fprint-label">
          Fingerprint <span className="fprint-engine">· engine {s.engine}</span>
        </p>
        <p className="fprint-row">
          <code className="fp">{s.fingerprint}</code> <CopyButton value={s.fingerprint} label="fingerprint" />
        </p>
        <p className="fprint-note">
          A SHA-256 of everything on this statement except when it was read. Anyone handed it can{" "}
          <a href={`/verify?a=${s.account}&f=${s.fingerprint}`}>check it against the chain and the seal</a>.
        </p>
      </div>
      {groups.length > 1 ? (
        <nav className="index" aria-label="Sections of the statement">
          <p className="index-lines">
            {n(s.totals.lines, "line")}: {traced} traced, <span className="fl">{s.totals.flagged} flagged</span>
          </p>
          <ul>
            {groups.map((g) => (
              <li key={g.id}>
                <a href={`#${g.id}`}>
                  {g.name} <span className="count">{g.count}</span>
                </a>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
      {s.lines.length === 0 ? (
        <p className="empty">No operations in 2026 moved this account&rsquo;s assets, so there is nothing to compute.</p>
      ) : null}
      {disposals.length ? (
        <section aria-labelledby="h-disposals">
          <h2 className="group" id="h-disposals">
            Disposals <span className="count">{disposals.length}</span>
          </h2>
          <p className="group-intro">Each is the dollar value received (¶9.1.2), at the CBN rate for the day in Nigeria (¶9.1).</p>
          {dispFlags.map((f) => (
            <FlagNote key={f} flag={f} id={`d-${f}`} />
          ))}
          <ol className="lines">
            {disposals.map((l) => (
              <LineItem key={l.id} l={l} tagged="d" />
            ))}
          </ol>
        </section>
      ) : null}
      {notTaxable.length ? (
        <section aria-labelledby="h-nt">
          <h2 className="group" id="h-nt">
            Not taxable <span className="count">{notTaxable.length}</span>
          </h2>
          <p className="group-intro">Deposits into and withdrawals from lending protocols and liquidity pools, loans, and repayments. Each line names its paragraph.</p>
          <ol className="lines">
            {ntClean.map((l) => (
              <LineItem key={l.id} l={l} compact />
            ))}
          </ol>
          {ntSets.map(([k, ls], i) => (
            <div key={k}>
              {i === firstYield ? <h3 className="subgroup">Not taxable, except any interest in them (¶10.4)</h3> : null}
              {(k.split(" ") as Flag[]).map((f) => (
                <FlagNote key={f} flag={f} />
              ))}
              <ol className="lines">
                {ls.map((l) => (
                  <LineItem key={l.id} l={l} compact />
                ))}
              </ol>
            </div>
          ))}
        </section>
      ) : null}
      {open.length ? (
        <section aria-labelledby="h-open">
          <h2 className="group" id="h-open">
            Not classified <span className="count fl">{open.length}</span>
          </h2>
          <p className="group-intro">Lines the statement can&rsquo;t put a treatment on yet. Each reason says what would settle it.</p>
          {[...byFlag].map(([flag, ls]) => (
            <div key={flag}>
              <FlagNote flag={flag} />
              <Lines ls={ls} />
            </div>
          ))}
        </section>
      ) : null}
      <p className="foot">
        Read {utcStamp(s.readAt)}
        {s.readLedger ? ` at mainnet ledger ${decimal(String(s.readLedger))}` : ""} · Horizon, CBN NFEM rates, Stellar DEX · engine {s.engine}
      </p>
      {after}
    </section>
  );
}
