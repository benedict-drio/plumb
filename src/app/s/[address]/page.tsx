import type { Metadata } from "next";
import { Suspense } from "react";
import { AddressForm } from "@/components/address-form";
import { SiteHeader } from "@/components/site-header";
import { SealPanel, SealPending } from "@/components/statement/seal-panel";
import { StatementView } from "@/components/statement/statement-view";
import { shortAccount } from "@/lib/format";
import site from "@/lib/site.json";
import { INSTANCE, checkAddress, getStatement } from "@/lib/statement";

type Props = { params: Promise<{ address: string }> };

// Static, so the title and preview tags ship in the first <head> for every reader;
// metadata that awaited params would stream after the page for most user agents.
export const metadata: Metadata = { title: `2026 statement · ${site.name}` };

function Problem({ title, message, input }: { title: string; message: string; input: string }) {
  return (
    <div className="mt-10 max-w-[40rem]" role="alert">
      <h1 className="font-display text-h2">{title}</h1>
      <p className="mt-3 text-text-muted">{message}</p>
      <div className="mt-6">
        <AddressForm defaultValue={input} label="Try again" />
      </div>
    </div>
  );
}

function Reading({ account }: { account: string }) {
  return (
    <div className="mt-10" aria-live="polite" aria-busy="true">
      <p className="text-label uppercase tracking-[0.12em] text-text-muted">2026 statement · {shortAccount(account)}</p>
      <p className="mt-3 font-display text-h2">Reading 2026 from Stellar mainnet…</p>
      <p className="mt-2 max-w-[44ch] text-text-muted">Every operation from Horizon, the CBN&rsquo;s rate for each day, and the Stellar DEX&rsquo;s prices. A busy account takes a few seconds.</p>
    </div>
  );
}

async function Statement({ account, input }: { account: string; input: string }) {
  const r = await getStatement(account);
  if (r.ok) console.log(JSON.stringify({ event: "statement-served", account: shortAccount(account), readAt: r.statement.readAt, instance: INSTANCE }));
  if (!r.ok) {
    const titles = { "not-found": "No such account", "too-large": "Too many operations for this build", "source-unavailable": "A source didn’t answer", "invalid-address": "Not a Stellar account" } as const;
    return <Problem title={titles[r.code]} message={r.message} input={input} />;
  }
  return (
    <div className="mt-10">
      <StatementView
        statement={r.statement}
        seal={
          <Suspense fallback={<SealPending />}>
            <SealPanel account={r.statement.account} fingerprint={r.statement.fingerprint} />
          </Suspense>
        }
      />
    </div>
  );
}

async function Body({ params }: Props) {
  const { address } = await params;
  const input = decodeURIComponent(address);
  const check = checkAddress(input);
  if (!check.ok) return <Problem title="Not a Stellar account" message={check.message} input={input === "-" ? "" : input} />;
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
      <Suspense fallback={null}>
        <Body params={params} />
      </Suspense>
      <p className="mt-16 max-w-[60ch] text-small text-text-muted">
        {site.thesis} Plumb computes under NRS Information Circular 2026/21; it doesn&rsquo;t advise. Gains are computed by FIFO (¶9.3.3(3)) where the cost of the units given up is known, and flagged where it isn&rsquo;t. Prices are from the Stellar DEX, pending the NRS approved-aggregator list.
      </p>
    </main>
  );
}
