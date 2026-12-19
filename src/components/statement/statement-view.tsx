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

function title(l: Line): string {
  const o = l.moves.filter((m) => m.dir === "out");
  const i = l.moves.filter((m) => m.dir === "in");
  const at = l.protocol ? ` ${l.protocol}` : "";
  switch (l.kind) {
    case "swap":
      return `Swap · ${o.map(mv).join(" + ")} → ${i.map(mv).join(" + ")}`;
    case "deposit":
      return `Deposit · ${o.map(mv).join(" + ")} into${at}`;
    case "withdraw":
      return `Withdrawal · ${i.map(mv).join(" + ")} from${at}`;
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
  return [...f];
}

function SourceLink({ s }: { s: Source }) {
  if (s.kind === "tx")
    return (
      <a className="src-link" href={`${EXPLORER}/tx/${s.hash}`} rel="noreferrer" target="_blank">
        tx {s.hash.slice(0, 10)}…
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

function Value({ l }: { l: Line }) {
  if (l.treatment === "disposal") {
    if (l.proceeds?.kobo != null) return <p className="value">{naira(l.proceeds.kobo)}</p>;
    return <p className="value nil">No value</p>;
  }
  if (l.treatment === "not-taxable") return <p className="value nil">Not taxable</p>;
  return <p className="value nil">—</p>;
}

function LineItem({ l, compact = false }: { l: Line; compact?: boolean }) {
  const flags = lineFlags(l);
  const isFlagged = flags.length > 0;
  const tx: Source = { kind: "tx", hash: l.tx, op: l.id };
  const sources = l.proceeds?.sources.length ? l.proceeds.sources : [tx];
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
          <SourceLink key={i} s={s} />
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
  return (
    <section className="stmt" aria-label="2026 statement">
      <p className="label">
        2026 statement · <span title={s.account}>{shortAccount(s.account)}</span>
      </p>
      <p className="total">{naira(s.totals.proceedsKobo)}</p>
      <p className="sum">
        disposal proceeds from {disposals.length} {disposals.length === 1 ? "disposal" : "disposals"} · {s.totals.lines} lines ·{" "}
        <span className="fl">{s.totals.flagged} flagged</span>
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
          <p className="group-intro">Deposits into and withdrawals from lending protocols, loans, and repayments. Each line names its paragraph.</p>
          <ol className="lines">
            {notTaxable.map((l) => (
              <LineItem key={l.id} l={l} compact />
            ))}
          </ol>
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
