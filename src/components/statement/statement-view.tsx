// The signature component: the 2026 statement as plumb lines (D-007). Every line hangs a line from its
// figure. Traced: solid, and its bob rests on the source. Flagged: dashed, and it stops at a tag of
// flagging tape beside the reason. Server-rendered; no JavaScript needed to read it.
import type React from "react";
import { FLAGS, type Flag, type Line, type Move, type Source, type Statement } from "../../../engine/types";
import { candlesUrl } from "../../../engine/prices";
import { HORIZON } from "../../../engine/statement";
import { amount, cbnDay, decimal, naira, shortAccount, usd, utcStamp, watDay } from "@/lib/format";


const EXPLORER = "https://stellar.expert/explorer/public";
const CBN_PAGE = "https://www.cbn.gov.ng/rates/ExchRateByCurrency.html";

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
      <a className="src-link" href={`${EXPLORER}/tx/${s.hash}`} rel="noreferrer" target="_blank" title={own && s.op !== own ? "Where the units given up came from (FIFO)" : undefined}>
        {own && s.op !== own ? "units from tx" : "tx"} {s.hash.slice(0, 10)}…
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
  return <span>USDC peg</span>;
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
        {l.costUsd ? "Gain" : "Cost"} not computed: see the flag below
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

export function LineItem({ l, compact = false }: { l: Line; compact?: boolean }) {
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
        <span>{title(l)}</span>
        <time className="date" dateTime={l.at}>
          {watDay(l.at)}
        </time>
      </p>
      {compact ? null : <Value l={l} />}
      <Calc l={l} />
      {compact ? null : <GainRow l={l} />}
      {walletBeside(l).length && !compact ? <p className="beside">To the wallet beside the swap: {walletBeside(l).map(mv).join(" and ")}; the rest repaid the loan (¶7.2.6).</p> : null}
      {isFlagged && !compact ? (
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

function FlagNote({ flag }: { flag: Flag }) {
  return (
    <p className="group-note">
      <span className="sr-only">Flagged: </span>
      {FLAGS[flag].reason} <span className="settle">Settled by: {FLAGS[flag].settle}</span>
    </p>
  );
}

/** The statement's head: account, total, the sums, and how to read the plumb lines. Shared by the statement and the home page's example. */
export function StatementHead({ s, label = "2026 statement" }: { s: Statement; label?: string }) {
  const disposals = s.lines.filter((l) => l.treatment === "disposal");
  return (
    <>
      <p className="label">
        {label} · <span title={s.account}>{shortAccount(s.account)}</span>
      </p>
      <p className="total">{naira(s.totals.proceedsKobo)}</p>
      <p className="sum">
        disposal proceeds from {disposals.length} {disposals.length === 1 ? "disposal" : "disposals"} · {s.totals.lines} lines ·{" "}
        <span className="fl">{s.totals.flagged} flagged</span>
      </p>
      <p className="sum gains">
        {disposals.length === 0 ? (
          "No disposals, so no gains."
        ) : s.totals.unknownGains === disposals.length ? (
          <span className="fl wrap">Gains not computed on any of the {disposals.length} {disposals.length === 1 ? "disposal" : "disposals"}: the cost of the units given up isn&rsquo;t known</span>
        ) : (
          <>
            Net gain {naira(s.totals.gainsKobo + s.totals.lossesKobo)} on {disposals.length - s.totals.unknownGains} of {disposals.length} {disposals.length === 1 ? "disposal" : "disposals"}
            {s.totals.lossesKobo < 0n ? ` (gains ${naira(s.totals.gainsKobo)}, losses ${naira(-s.totals.lossesKobo)}, netted under ¶9.4)` : ""}
            {s.totals.unknownGains ? <span className="fl wrap"> · {s.totals.unknownGains} not computed: cost unknown</span> : null}
          </>
        )}
        {" · "}network fees {amount(s.fees.stroops)} XLM over {s.fees.transactions} transactions{s.fees.failed ? `, ${s.fees.failed} failed` : ""}
      </p>
      {!s.coverage.complete ? <p className="note-incomplete">{FLAGS["history-incomplete"].reason}</p> : null}
      <div className="key" aria-label="How to read the statement">
        <div>
          <svg viewBox="0 0 24 28" aria-hidden="true">
            <line x1="12" y1="2" x2="12" y2="18" stroke="currentColor" strokeWidth="1.5" />
            <path d="M12 28 L6 21 L8 17 H16 L18 21 Z" fill="var(--color-traced)" />
          </svg>
          <span>Reaches its source</span>
        </div>
        <div>
          <svg viewBox="0 0 24 28" aria-hidden="true">
            <line x1="12" y1="2" x2="12" y2="18" stroke="currentColor" strokeWidth="1.5" strokeDasharray="4 3" />
            <path d="M12 21 h8 v6 h-8 z" fill="var(--color-flagged)" transform="skewY(-10) translate(0 2)" />
          </svg>
          <span>Stops short: flagged, with the reason</span>
        </div>
      </div>
    </>
  );
}

export function StatementView({ statement: s, seal }: { statement: Statement; seal?: React.ReactNode }) {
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
  return (
    <section className="stmt" aria-label="2026 statement">
      <StatementHead s={s} />
      {seal}
      {s.lines.length === 0 ? (
        <p className="empty">No operations in 2026 moved this account&rsquo;s assets, so there is nothing to compute.</p>
      ) : null}
      {disposals.length ? (
        <section aria-labelledby="h-disposals">
          <h2 className="group" id="h-disposals">
            Disposals <span className="count">{disposals.length}</span>
          </h2>
          <p className="group-intro">Each is the dollar value received (¶9.1.2), at the CBN rate for the day in Nigeria (¶9.1).</p>
          <ol className="lines">
            {disposals.map((l) => (
              <LineItem key={l.id} l={l} />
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
          {[...ntFlagged].map(([k, ls]) => (
            <div key={k}>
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
            Needs your answer <span className="count fl">{open.length}</span>
          </h2>
          {[...byFlag].map(([flag, ls]) => (
            <div key={flag}>
              <FlagNote flag={flag} />
              <ol className="lines">
                {ls.map((l) => (
                  <LineItem key={l.id} l={l} compact />
                ))}
              </ol>
            </div>
          ))}
        </section>
      ) : null}
      <p className="foot">
        Read {utcStamp(s.readAt)}
        {s.readLedger ? ` · Horizon ledger ${decimal(String(s.readLedger))}` : ""} · CBN NFEM rates · fingerprint{" "}
        <span className="fp">{s.fingerprint.slice(0, 16)}…</span>
      </p>
    </section>
  );
}
