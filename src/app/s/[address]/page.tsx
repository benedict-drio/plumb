import type { Metadata } from "next";
import { Suspense } from "react";
import { AddressForm } from "@/components/address-form";
import { SiteHeader } from "@/components/site-header";
import { SealPanel, SealPending } from "@/components/statement/seal-panel";
import { StatementView } from "@/components/statement/statement-view";
import { shortAccount } from "@/lib/format";
import site from "@/lib/site.json";
import { INSTANCE, SECRET_MARK, checkAddress, getStatement } from "@/lib/statement";

type Props = { params: Promise<{ address: string }> };

// Static, so the title and preview tags ship in the first <head> for every reader;
// metadata that awaited params would stream after the page for most user agents.
export const metadata: Metadata = { title: `2026 tax statement · ${site.name}` };

function Problem({ title, message, input }: { title: string; message: string; input: string }) {
  return (
    <div className="mt-10 max-w-[40rem]">
      <h1 className="font-display text-h2">{title}</h1>
      <div className="mt-6">
        <AddressForm defaultValue={input} label="Try again" problem={message} />
      </div>
    </div>
  );
}

function Reading({ account }: { account: string }) {
  return (
    <div className="reading mt-10 min-h-[100svh]" aria-busy="true">
      <h1 className="font-display text-h2">Reading 2026 for {shortAccount(account)}</h1>
      <p className="mt-2 max-w-[48ch] text-text-muted" aria-live="polite">
        Every operation from Horizon, the CBN&rsquo;s rate for each day, and the Stellar DEX&rsquo;s prices. The first read of an account takes up to 20 seconds; after that it&rsquo;s cached.
      </p>
      <div className="reading-drop" aria-hidden="true">
        <span className="str" />
        <span className="bob" />
      </div>
    </div>
  );
}

const SEAL_WAIT_MS = 800;

async function Statement({ account, input }: { account: string; input: string }) {
  const r = await getStatement(account);
  if (r.ok) console.log(JSON.stringify({ event: "statement-served", account: shortAccount(account), readAt: r.statement.readAt, instance: INSTANCE }));
  if (!r.ok) {
    const titles = { "not-found": "No such account", "too-large": "Too many operations for this build", "source-unavailable": "A source didn’t answer", "invalid-address": "Not a Stellar account" } as const;
    return <Problem title={titles[r.code]} message={r.message} input={input} />;
  }
  // The seal is read before the statement is sent when the contract answers within SEAL_WAIT_MS, so the
  // page arrives whole and nothing below the seal moves when it lands. A slower testnet still never holds
  // the figures back longer than that: the seal then streams in after them.
  const { account: acct, fingerprint } = r.statement;
  const early = await Promise.race([
    SealPanel({ account: acct, fingerprint }),
    new Promise<"late">((done) => setTimeout(() => done("late"), SEAL_WAIT_MS)),
  ]);
  const seal =
    early === "late" ? (
      <Suspense fallback={<SealPending />}>
        <SealPanel account={acct} fingerprint={fingerprint} />
      </Suspense>
    ) : (
      early
    );
  return (
    <div className="mt-10">
      <StatementView
        statement={r.statement}
        after={
          <div className="mt-12">
            <h2 className="font-display text-h3">Read another account</h2>
            <div className="mt-3">
              <AddressForm />
            </div>
          </div>
        }
        seal={seal}
      />
    </div>
  );
}

async function Body({ params }: Props) {
  const { address } = await params;
  const input = decodeURIComponent(address);
  const check = checkAddress(input === SECRET_MARK ? `S${"A".repeat(55)}` : input);
  // A secret key (pasted, or from /go's stand-in) is never echoed back into the form.
  const secret = !check.ok && /secret key/.test(check.message);
  if (!check.ok) return <Problem title={secret ? "That's a secret key" : "Not a Stellar account"} message={check.message} input={input === "-" || secret ? "" : input} />;
  return (
    <Suspense fallback={<Reading account={check.account} />}>
      <Statement account={check.account} input={input} />
    </Suspense>
  );
}

export default function Page({ params }: Props) {
  return (
    <main className="mx-auto box-content max-w-doc px-4 py-8 sm:px-8 sm:py-12">
      <SiteHeader />
      {/* The statement streams in above the footer; holding a screen's height keeps the footer from jumping. */}
      <Suspense fallback={<div className="min-h-[100svh]" />}>
        <Body params={params} />
      </Suspense>
      <p className="mt-16 max-w-[60ch] text-small text-text-muted">
        {site.thesis} Plumb computes under NRS Information Circular 2026/21; it doesn&rsquo;t advise. Gains are computed by FIFO (¶9.3.3(3)) where the cost of the units given up is known, and flagged where it isn&rsquo;t. Prices are from the Stellar DEX, pending the NRS approved-aggregator list.
      </p>
    </main>
  );
}
