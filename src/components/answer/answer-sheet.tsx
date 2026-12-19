"use client";

// The holder's answer sheet (D-022): what only the account holder knows, line by line, each answer naming
// the paragraph of Circular 2026/21 it applies. The server computes the statement with the answers and
// prepares the seal transaction; the holder signs it with the account's own key (Freighter, or any
// wallet that signs a transaction XDR), and the server sends it and reads the seal back.
import { startTransition, useActionState, useId, useState } from "react";
import type { Declarations } from "../../../engine/declare";
import { draftAnswers, sealAnswers, type DraftState, type SealState } from "@/app/s/[address]/actions";
import { CopyButton } from "@/components/copy-button";
import { SealDetails } from "@/components/statement/seal-form";
import { naira } from "@/lib/format";

/** `date`: as shown; `day`: yyyy-mm-dd in Nigeria (WAT), the latest a purchase can be dated. */
export type SheetQuestion = { id: string; dir: "sent" | "received"; title: string; date: string; day: string; tx: string; dust: boolean };
export type SheetHolding = { asset: string; code: string; units: string };

const EXPLORER = "https://stellar.expert/explorer/public/tx";
const input = "min-h-12 w-full rounded border border-border bg-surface-raised px-3.5 font-mono text-text placeholder:text-text-muted";
const button = "min-h-12 rounded bg-traced px-6 font-semibold text-on-traced transition-transform duration-160 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] aria-disabled:cursor-progress aria-disabled:opacity-80";
const quiet = "min-h-11 rounded border border-border px-4 text-text transition-transform duration-160 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97]";

const SENT = [
  ["own-wallet", "My own wallet", "not a disposal, ¶7.2.2"],
  ["payment", "A payment for goods or services", "a disposal at its market value, ¶7.1 #5"],
  ["gift", "A gift", "no tax on the giver, ¶7.1 #15"],
] as const;
const RECEIVED = [
  ["bought", "I bought it", "its cost is the naira paid at the CBN rate of that date, ¶9.3.1"],
  ["own-wallet", "From my own wallet", "not a receipt, ¶7.2.2; its cost is what I paid for it"],
] as const;

function Question({ q, prefill }: { q: SheetQuestion; prefill?: Declarations["answers"][string] }) {
  const id = useId();
  const choices = q.dir === "sent" ? SENT : RECEIVED;
  const [kind, setKind] = useState<string>(prefill?.kind ?? "");
  const cost = prefill && "naira" in prefill ? prefill : null;
  return (
    <fieldset className="answer-q">
      <legend className="answer-legend">
        <span>{q.title}</span> <span className="answer-date">{q.date}</span>
      </legend>
      <div className="answer-choices">
        {[["", "Not answered", "stays flagged"] as const, ...choices].map(([v, label, hint]) => (
          <label key={v || "none"} className="answer-choice">
            <input type="radio" name={`a:${q.id}`} value={v} checked={kind === v} onChange={() => setKind(v)} />
            <span>
              {label} <span className="answer-hint">{hint}</span>
            </span>
          </label>
        ))}
      </div>
      {q.dir === "received" && kind ? (
        <div className="answer-cost">
          <label className="grid gap-1" htmlFor={`${id}-n`}>
            <span className="text-small text-text-muted">Naira paid</span>
            <input id={`${id}-n`} name={`n:${q.id}`} className={input} inputMode="decimal" autoComplete="off" placeholder="e.g. 150,000" defaultValue={cost?.naira ?? ""} required />
          </label>
          <label className="grid gap-1" htmlFor={`${id}-d`}>
            <span className="text-small text-text-muted">Date paid</span>
            <input id={`${id}-d`} name={`d:${q.id}`} className={input} type="date" min="2024-12-02" max={q.day} defaultValue={cost?.date ?? ""} required />
          </label>
        </div>
      ) : null}
      <a className="src-link answer-tx" href={`${EXPLORER}/${q.tx}`} rel="noreferrer" target="_blank">
        tx {q.tx.slice(0, 10)}…<span className="sr-only"> on stellar.expert</span>
      </a>
    </fieldset>
  );
}

function Holding({ h, prefill }: { h: SheetHolding; prefill?: Declarations["opening"][string] }) {
  const id = useId();
  const [rows, setRows] = useState(Math.max(1, prefill?.length ?? 1));
  return (
    <fieldset className="answer-q">
      <legend className="answer-legend">
        <span>
          {h.units} {h.code}
        </span>{" "}
        <span className="answer-date">held on 1 January 2026</span>
      </legend>
      <p className="text-small text-text-muted">What you paid for it, in naira, and when. Bought in parts? Give each part, oldest first (FIFO, ¶9.3.3(3)); the units must add up to {h.units}.</p>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="answer-lot">
          <label className="grid gap-1" htmlFor={`${id}-u${i}`}>
            <span className="text-small text-text-muted">Units</span>
            <input id={`${id}-u${i}`} name={`ou:${h.asset}:${i}`} className={input} inputMode="decimal" autoComplete="off" defaultValue={prefill?.[i]?.units ?? (i === 0 && rows === 1 ? h.units : "")} />
          </label>
          <label className="grid gap-1" htmlFor={`${id}-n${i}`}>
            <span className="text-small text-text-muted">Naira paid</span>
            <input id={`${id}-n${i}`} name={`on:${h.asset}:${i}`} className={input} inputMode="decimal" autoComplete="off" placeholder="e.g. 150,000" defaultValue={prefill?.[i]?.naira ?? ""} />
          </label>
          <label className="grid gap-1" htmlFor={`${id}-d${i}`}>
            <span className="text-small text-text-muted">Date paid</span>
            <input id={`${id}-d${i}`} name={`od:${h.asset}:${i}`} className={input} type="date" min="2024-12-02" max="2025-12-31" defaultValue={prefill?.[i]?.date ?? ""} />
          </label>
        </div>
      ))}
      <button type="button" className={`${quiet} mt-3`} onClick={() => setRows((r) => r + 1)}>
        Add a part bought on another date
      </button>
    </fieldset>
  );
}

function Sign({ account, passphrase, draft }: { account: string; passphrase: string; draft: Extract<DraftState, { status: "draft" }> }) {
  const id = useId();
  const [state, send, sending] = useActionState<SealState, FormData>(sealAnswers, { status: "idle" });
  const [walletError, setWalletError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const submit = (signed: string) => {
    const f = new FormData();
    f.set("account", account);
    f.set("declarations", draft.declarations);
    f.set("signed", signed);
    startTransition(() => send(f));
  };
  if (state.status === "sealed")
    return (
      <div className="stmt">
        <SealDetails seal={state.seal} already={state.already} />
        <p className="mt-4">
          <a className="seal-link" href={`/s/${account}`}>
            Open the signed statement
          </a>
        </p>
      </div>
    );
  return (
    <div className="mt-6 grid gap-6">
      <div>
        <h3 className="font-display text-h3">Sign it with this account&rsquo;s key</h3>
        <p className="mt-2 max-w-[60ch] text-text-muted">
          The seal is a transaction on Stellar testnet, Stellar&rsquo;s public network for trials, from this account to Plumb&rsquo;s seal contract. Signing it costs nothing and moves no funds; testnet&rsquo;s friendbot has opened the account there if it wasn&rsquo;t open. Only a signature by this account&rsquo;s key is accepted: the contract refuses any other.
        </p>
      </div>
      <div>
        <button
          type="button"
          className={button}
          aria-disabled={asking || sending || undefined}
          onClick={async () => {
            if (asking || sending) return;
            setWalletError(null);
            setAsking(true);
            try {
              const w = await import("@stellar/varial-sdk");
              const c = await w.isConnected();
              if (!c.isConnected) throw new Error("Freighter isn't installed in this browser. Use the other way below.");
              const a = await w.requestAccess();
              if (a.error) throw new Error(a.error.message ?? "Freighter didn't give access.");
              if (a.address !== account) throw new Error(`Freighter's account is ${a.address.slice(0, 6)}…${a.address.slice(-4)}, not this account. Switch accounts in Freighter, then sign again.`);
              const r = await w.signTransaction(draft.xdr, { networkPassphrase: passphrase, address: account });
              if (r.error) throw new Error(r.error.message ?? "Freighter didn't sign.");
              submit(r.signedTxXdr);
            } catch (e) {
              setWalletError(e instanceof Error ? e.message : "Freighter didn't sign.");
            } finally {
              setAsking(false);
            }
          }}
        >
          {sending ? "Sending the seal…" : asking ? "Waiting for Freighter…" : "Sign with Freighter"}
        </button>
        {walletError ? (
          <p role="alert" className="mt-2 max-w-[60ch]">
            {walletError}
          </p>
        ) : null}
      </div>
      <details className="answer-manual">
        <summary>Sign with another wallet, a Ledger or the Stellar CLI</summary>
        <div className="mt-4 grid gap-4">
          <p className="max-w-[60ch] text-text-muted">
            Sign this transaction for <strong className="text-text">Stellar testnet</strong> with this account&rsquo;s key, then paste the signed XDR below. From a terminal:{" "}
            <code className="font-mono text-small break-all">stellar tx sign --sign-with-key &lt;your key&gt; --network testnet</code> (or <code className="font-mono text-small">--sign-with-ledger</code>, or <code className="font-mono text-small">--sign-with-lab</code>).
          </p>
          <div className="grid gap-1">
            <span className="flex flex-wrap items-center gap-3 text-small text-text-muted">
              Unsigned transaction (XDR) <CopyButton value={draft.xdr} label="unsigned transaction" />
            </span>
            <textarea readOnly value={draft.xdr} rows={4} className={`${input} py-2 text-small break-all`} aria-label="Unsigned transaction XDR" />
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submit(String(new FormData(e.currentTarget).get("signed") ?? ""));
            }}
            className="grid gap-2"
          >
            <label htmlFor={`${id}-signed`} className="text-small text-text-muted">
              Signed transaction (XDR)
            </label>
            <textarea id={`${id}-signed`} name="signed" rows={4} required spellCheck={false} className={`${input} py-2 text-small`} />
            <div>
              <button type="submit" className={button} aria-disabled={sending || undefined}>
                {sending ? "Sending the seal…" : "Send the signed transaction"}
              </button>
            </div>
          </form>
        </div>
      </details>
      {state.status === "error" ? (
        <p role="alert" className="max-w-[60ch] text-danger">
          {state.message}
        </p>
      ) : null}
    </div>
  );
}

export function AnswerSheet({ account, passphrase, questions, holdings, prefill }: { account: string; passphrase: string; questions: SheetQuestion[]; holdings: SheetHolding[]; prefill: Declarations | null }) {
  const [draft, compute, computing] = useActionState<DraftState, FormData>(draftAnswers, { status: "idle" });
  const sent = questions.filter((q) => q.dir === "sent");
  const received = questions.filter((q) => q.dir === "received" && !q.dust);
  const dust = questions.filter((q) => q.dust);
  return (
    <>
      <form
        className="mt-8 grid gap-10"
        onSubmit={(e) => {
          // Submitted by hand, so React doesn't reset the answers after the draft comes back.
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          startTransition(() => compute(f));
        }}
      >
        <input type="hidden" name="account" value={account} />
        <input type="hidden" name="questions" value={JSON.stringify(questions.map((q) => ({ id: q.id, dir: q.dir, label: `${q.title.split(" · ")[0]} ${q.date}` })))} />
        {sent.length ? (
          <section aria-labelledby="q-sent">
            <h2 id="q-sent" className="font-display text-h3">
              Sent to another account <span className="font-mono text-small text-text-muted">{sent.length}</span>
            </h2>
            <p className="mt-1 max-w-[60ch] text-text-muted">Where did it go? To your own wallet it isn&rsquo;t a disposal; paying someone with it is.</p>
            {sent.map((q) => (
              <Question key={q.id} q={q} prefill={prefill?.answers[q.id]} />
            ))}
          </section>
        ) : null}
        {received.length || dust.length ? (
          <section aria-labelledby="q-received">
            <h2 id="q-received" className="font-display text-h3">
              Received from another account <span className="font-mono text-small text-text-muted">{received.length + dust.length}</span>
            </h2>
            <p className="mt-1 max-w-[60ch] text-text-muted">Where did it come from, and what did you pay for it? Its cost is what a later disposal&rsquo;s gain is measured from.</p>
            {received.map((q) => (
              <Question key={q.id} q={q} prefill={prefill?.answers[q.id]} />
            ))}
            {dust.length ? (
              <details className="answer-manual mt-4">
                <summary>{dust.length} more receipts, each under 0.001 of its asset (spam and dust)</summary>
                {dust.map((q) => (
                  <Question key={q.id} q={q} prefill={prefill?.answers[q.id]} />
                ))}
              </details>
            ) : null}
          </section>
        ) : null}
        {holdings.length ? (
          <section aria-labelledby="q-opening">
            <h2 id="q-opening" className="font-display text-h3">
              Held on 1 January 2026 <span className="font-mono text-small text-text-muted">{holdings.length}</span>
            </h2>
            <p className="mt-1 max-w-[60ch] text-text-muted">The cost of what the account already held when the year began, so the gain on selling it can be computed. Leave a holding blank to keep its cost unknown. Plumb converts at the CBN&rsquo;s rate, which it can read from 2 December 2024.</p>
            {holdings.map((h) => (
              <Holding key={h.asset} h={h} prefill={prefill?.opening[h.asset]} />
            ))}
          </section>
        ) : null}
        <div className="answer-submit">
          <button type="submit" className={button} aria-disabled={computing || undefined}>
            {computing ? "Computing with your answers…" : "Compute the statement with these answers"}
          </button>
          <p className="mt-2 max-w-[60ch] text-small text-text-muted">Nothing is saved or sent until you sign. Every answered line stays marked as your answer, not the chain&rsquo;s.</p>
        </div>
      </form>
      <div aria-live="polite" className="mt-8">
        {draft.status === "problems" ? (
          <div role="alert" className="grid max-w-[60ch] gap-2">
            <p className="font-semibold">Fix these, then compute again:</p>
            <ul className="list-disc pl-5">
              {draft.problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </div>
        ) : null}
        {draft.status === "error" ? (
          <p role="alert" className="max-w-[60ch] text-danger">
            {draft.message}
          </p>
        ) : null}
        {draft.status === "draft" || draft.status === "already" ? (
          <section aria-labelledby="draft-title" className="answer-draft">
            <h2 id="draft-title" className="font-display text-h2">
              Your statement, with {draft.summary.answered ? `${draft.summary.answered} answers` : "your answers"}
            </h2>
            <p className="mt-2 max-w-[60ch]">
              {draft.summary.disposals
                ? `Gains computed on ${draft.summary.gainsComputed} of ${draft.summary.disposals} disposals: net ${naira(BigInt(draft.summary.netGainKobo))}.`
                : "No disposals in 2026."}{" "}
              {draft.summary.flagged ? `${draft.summary.flagged} lines still flagged.` : "No lines left flagged."}
            </p>
            <p className="mt-2 text-small text-text-muted">
              Fingerprint <code className="font-mono break-all">{draft.fingerprint}</code>
            </p>
            {draft.status === "already" ? (
              <div className="stmt">
                <SealDetails seal={draft.seal} note={<>You signed exactly these answers already: the first seal stands.</>} />
              </div>
            ) : (
              <Sign key={draft.fingerprint} account={account} passphrase={passphrase} draft={draft} />
            )}
          </section>
        ) : null}
      </div>
    </>
  );
}
