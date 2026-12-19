import Link from "next/link";
import { AddressForm } from "@/components/address-form";
import { HomeExample } from "@/components/home-example";
import { SiteHeader } from "@/components/site-header";
import site from "@/lib/site.json";

const REPO = "https://github.com/benedict-drio/plumb";

/** The claim, with its last word in flagging tape: the one word the statement's colours are named for. */
function Thesis() {
  const word = "flagged";
  const at = site.thesis.lastIndexOf(word);
  if (at < 0) return <>{site.thesis}</>;
  return (
    <>
      {site.thesis.slice(0, at)}
      <em className="font-display-italic text-flagged">{word}</em>
      {site.thesis.slice(at + word.length)}
    </>
  );
}

// D-007: the claim, then the one action beside a real statement that shows the claim drawn.
export default function Home() {
  return (
    <main className="mx-auto box-content max-w-page px-4 py-8 sm:px-8 sm:py-12">
      <SiteHeader />
      <h1 className="mt-10 max-w-[24ch] lg:max-w-none font-display text-display font-normal tracking-[-0.012em] text-balance sm:mt-16">
        <Thesis />
      </h1>
      {/* Phone: the action, then the example, then how to check a statement. Wide: the action and the check
          on the left, the example beside them. */}
      <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-12 sm:mt-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:grid-rows-[auto_1fr] lg:gap-x-16">
        <div className="lg:col-start-1 lg:row-start-1">
          <p className="max-w-[42ch] text-lede text-pretty text-text-muted">{site.lede}</p>
          <div className="mt-6">
            <AddressForm />
          </div>
        </div>
        <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
          {/* No Suspense: the example is cached ("use cache") and prerendered, so it is in the first paint. A
              loading fallback here was painted first and swapped after load, shifting the page. */}
          <HomeExample />
        </div>
        <section aria-labelledby="h-check" className="max-w-[42ch] border-t border-divider pt-6 lg:col-start-1 lg:row-start-2 lg:self-start">
          <h2 id="h-check" className="font-display text-h3">
            Handed a statement?
          </h2>
          <p className="mt-2 text-text-muted">
            Each statement has a fingerprint. The account holder can sign it, with their answers, in Plumb&rsquo;s contract on Stellar testnet, and anyone can recompute the statement from the chain and look the seal up.
          </p>
          <p className="mt-2">
            <Link className="inline-flex min-h-11 items-center underline decoration-traced underline-offset-4" href="/verify">
              Check a statement in the browser <span aria-hidden="true">&nbsp;→</span>
            </Link>
          </p>
          <p className="mt-2 text-small text-text-muted">Or from a terminal, with the open-source engine:</p>
          <pre className="mt-3 overflow-x-auto rounded border border-divider bg-surface-raised px-3 py-2 font-mono text-small">
            <code>node engine/cli.ts G… --verify</code>
          </pre>
          <p className="mt-2 text-small text-text-muted">
            <a className="inline-flex min-h-11 items-center underline decoration-border underline-offset-4 hover:decoration-traced" href={REPO} rel="noreferrer" target="_blank">
              The engine and the command, open source on GitHub
            </a>
          </p>
        </section>
      </div>
      <p className="mt-16 max-w-[65ch] text-small text-text-muted">
        Plumb computes under NRS Information Circular 2026/21; it doesn&rsquo;t advise. Prices come from the Stellar DEX, pending the NRS approved-aggregator list. Seals are on Stellar testnet. Built for Stellar Hacks: Full Orbit.
      </p>
    </main>
  );
}
