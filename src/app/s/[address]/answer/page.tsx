import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { SEAL_PASSPHRASE } from "../../../../../engine/seal";
import { watDate } from "../../../../../engine/value";
import { AnswerSheet, type SheetHolding, type SheetQuestion } from "@/components/answer/answer-sheet";
import { SiteHeader } from "@/components/site-header";
import { isDust, title } from "@/components/statement/statement-view";
import { amount, shortAccount, watDay } from "@/lib/format";
import site from "@/lib/site.json";
import { checkAddress, getHolderStatement, getStatement } from "@/lib/statement";

// The holder's answer sheet: the questions only the account holder can settle, then a signature (D-022).
export const metadata: Metadata = { title: `Answer as the holder · ${site.name}`, robots: { index: false } };

type Props = { params: Promise<{ address: string }> };

async function Sheet({ account }: { account: string }) {
  // The questions come from the chain alone; a previous seal's answers fill them in.
  const [plain, held] = await Promise.all([getStatement(account, null), getHolderStatement(account)]);
  if (!plain.ok)
    return (
      <div className="mt-10 max-w-[44rem]" role="alert">
        <h1 className="font-display text-h2">This account&rsquo;s statement couldn&rsquo;t be read</h1>
        <p className="mt-3">{plain.message}</p>
        <p className="mt-3">
          <Link className="underline decoration-border underline-offset-4" href={`/s/${account}/answer`}>
            Try again
          </Link>
        </p>
      </div>
    );
  const s = plain.statement;
  const questions: SheetQuestion[] = s.lines
    .filter((l) => l.kind === "sent" || l.kind === "received" || l.kind === "created")
    .map((l) => ({ id: l.id, dir: l.kind === "sent" ? "sent" : "received", title: title(l), date: watDay(l.at), day: watDate(l.at), tx: l.tx, dust: isDust(l) }));
  const holdings: SheetHolding[] = (s.opening ?? []).filter((o) => o.stroops > 0n).map((o) => ({ asset: o.asset, code: o.asset.split(":")[0], units: amount(o.stroops).replace(/,/g, "") }));
  const prefill = held.ok ? held.statement.declarations : null;
  return (
    <>
      <h1 className="mt-10 max-w-[24ch] font-display text-h1">Answer what only the holder can</h1>
      <p className="mt-3 max-w-[60ch] text-lede text-text-muted">
        For <span className="font-mono text-text">{shortAccount(account)}</span>: where each transfer went or came from, and what was paid. Plumb applies each answer under the paragraph it names, then you sign the statement with this account&rsquo;s key. Answered lines stay marked as your word, not the chain&rsquo;s.
      </p>
      {questions.length === 0 && holdings.length === 0 ? (
        <p className="mt-8 max-w-[60ch]">Nothing to answer: this account has no transfers to or from other accounts in 2026 and held nothing on 1 January (or its history doesn&rsquo;t reach that far).</p>
      ) : (
        <AnswerSheet account={account} passphrase={SEAL_PASSPHRASE} questions={questions} holdings={holdings} prefill={prefill} />
      )}
      {!s.coverage.complete ? <p className="mt-6 max-w-[60ch] text-text-muted">This account&rsquo;s history doesn&rsquo;t reach 1 January 2026 on Horizon, so its opening holdings can&rsquo;t be answered for.</p> : null}
    </>
  );
}

async function Body({ params }: Props) {
  const { address } = await params;
  const check = checkAddress(decodeURIComponent(address));
  if (!check.ok)
    return (
      <div className="mt-10 max-w-[40rem]" role="alert">
        <h1 className="font-display text-h2">Not a Stellar account</h1>
        <p className="mt-3">{check.message}</p>
      </div>
    );
  return (
    <Suspense
      fallback={
        <div className="mt-10 min-h-[100svh]" aria-busy="true">
          <h1 className="font-display text-h2">Reading 2026 for {shortAccount(check.account)}</h1>
        </div>
      }
    >
      <Sheet account={check.account} />
    </Suspense>
  );
}

export default function Page({ params }: Props) {
  return (
    <main className="mx-auto box-content max-w-doc px-4 py-8 sm:px-8 sm:py-12">
      <SiteHeader />
      <Suspense fallback={<div className="min-h-[100svh]" />}>
        <Body params={params} />
      </Suspense>
      <p className="mt-16 max-w-[60ch] text-small text-text-muted">
        {site.thesis} Your answers are the holder&rsquo;s word: each stays flagged as such, and the seal stores them with your signature so anyone can recompute the statement. Plumb computes under NRS Information Circular 2026/21; it doesn&rsquo;t advise.
      </p>
    </main>
  );
}
