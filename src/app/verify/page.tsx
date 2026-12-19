import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { SEAL_CONTRACT, isFingerprint } from "../../../engine/seal";
import { SiteHeader } from "@/components/site-header";
import { cachedSeal } from "@/components/statement/seal-panel";
import { SealDetails } from "@/components/statement/seal-form";
import { shortAccount, utcStamp } from "@/lib/format";
import { sealConfig } from "@/lib/seal";
import site from "@/lib/site.json";
import { checkAddress, getStatement } from "@/lib/statement";

// The browser's version of `node engine/cli.ts <address> --fingerprint <hex>` (D-015): recompute the
// statement from the chain with the same engine, compare fingerprints, and read the seal from the contract.
export const metadata: Metadata = {
  title: `Check a statement · ${site.name}`,
  description: "Recompute an account's 2026 statement from Stellar mainnet and check a fingerprint against it and against Plumb's seal contract.",
};

type Search = Promise<{ a?: string | string[]; f?: string | string[] }>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim() ?? "";

function VerifyForm({ a = "", f = "" }: { a?: string; f?: string }) {
  return (
    <form action="/verify" method="get" className="mt-6 grid max-w-[40rem] gap-4">
      <div className="grid gap-1.5">
        <label htmlFor="v-a" className="text-small text-text-muted">
          Account address on the statement (G… or M…)
        </label>
        <input id="v-a" name="a" required defaultValue={a} autoComplete="off" spellCheck={false} autoCapitalize="characters" className="min-h-12 rounded border border-border bg-surface-raised px-3.5 font-mono text-text" />
      </div>
      <div className="grid gap-1.5">
        <label htmlFor="v-f" className="text-small text-text-muted">
          Fingerprint printed on the statement (64 characters, 0–9 and a–f)
        </label>
        <input id="v-f" name="f" required defaultValue={f} autoComplete="off" spellCheck={false} className="min-h-12 rounded border border-border bg-surface-raised px-3.5 font-mono text-text" />
      </div>
      <div>
        <button type="submit" className="min-h-12 rounded bg-traced px-6 font-semibold text-on-traced transition-transform duration-160 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97]">
          Check this statement
        </button>
      </div>
    </form>
  );
}

function Verdict({ tone, mark, title, children }: { tone: "traced" | "flagged" | "danger"; mark: string; title: string; children: React.ReactNode }) {
  return (
    <section className="verdict mt-10 max-w-[44rem]" data-tone={tone} aria-labelledby="verdict-title" role="status">
      <p className="verdict-mark">{mark}</p>
      <h2 id="verdict-title" className="mt-1 font-display text-h2">
        {title}
      </h2>
      <div className="mt-3 grid gap-3 text-text-muted">{children}</div>
    </section>
  );
}

async function Result({ searchParams }: { searchParams: Search }) {
  const q = await searchParams;
  const a = one(q.a);
  const f = one(q.f).toLowerCase();
  if (!a && !f) return <VerifyForm />;
  const check = checkAddress(a);
  const problems = [!check.ok ? check.message : null, !isFingerprint(f) ? `The fingerprint must be 64 characters of 0–9 and a–f; this is ${f.length}. Copy it whole from the statement.` : null].filter((x) => x !== null);
  if (problems.length || !check.ok)
    return (
      <>
        <div role="alert" className="mt-8 grid max-w-[44rem] gap-2">
          {problems.map((p) => (
            <p key={p}>{p}</p>
          ))}
        </div>
        <VerifyForm a={/^S[A-Z2-7]{55}$/i.test(a) ? "" : a} f={f} />
      </>
    );
  return (
    <>
      <Suspense fallback={<Checking account={check.account} />}>
        <Compare account={check.account} fingerprint={f} />
      </Suspense>
      <h2 className="mt-14 font-display text-h3">Check another statement</h2>
      <VerifyForm />
    </>
  );
}

function Checking({ account }: { account: string }) {
  return (
    <div className="mt-10 min-h-[60svh]" aria-busy="true">
      <h2 className="font-display text-h2">Recomputing 2026 for {shortAccount(account)}</h2>
      <p className="mt-2 max-w-[48ch] text-text-muted" aria-live="polite">
        Reading the account&rsquo;s history from Horizon and the CBN&rsquo;s rates, then Plumb&rsquo;s seal contract. The first read of an account takes up to 20 seconds.
      </p>
    </div>
  );
}

async function Compare({ account, fingerprint }: { account: string; fingerprint: string }) {
  const contractId = sealConfig()?.contractId ?? SEAL_CONTRACT;
  const [r, read] = await Promise.all([getStatement(account), cachedSeal(contractId, fingerprint)]);
  const seal = read.ok ? read.seal : null;
  const statementLink = (
    <p>
      <Link href={`/s/${account}`} className="underline decoration-border underline-offset-4 hover:decoration-traced">
        Open the statement Plumb computes now
      </Link>
    </p>
  );
  const sealLine = !read.ok ? (
    <p>Plumb&rsquo;s seal contract on Stellar testnet didn&rsquo;t answer, so the seal couldn&rsquo;t be checked. Try again in a minute.</p>
  ) : seal && seal.account !== account ? (
    <p className="text-flagged">This fingerprint is sealed, but for another account ({shortAccount(seal.account)}), not this one.</p>
  ) : seal ? (
    <div className="stmt">
      <SealDetails seal={seal} />
    </div>
  ) : (
    <p>No seal for this fingerprint in Plumb&rsquo;s contract on Stellar testnet: nobody has sealed it.</p>
  );
  if (!r.ok)
    return (
      <Verdict tone="danger" mark="NOT CHECKED" title="The statement couldn't be recomputed">
        <p>{r.message}</p>
        {sealLine}
      </Verdict>
    );
  const s = r.statement;
  const matches = s.fingerprint === fingerprint;
  const sealedHere = !!seal && seal.account === account;
  return matches ? (
    <Verdict tone={sealedHere ? "traced" : "flagged"} mark={sealedHere ? "MATCHES · SEALED" : "MATCHES · NOT SEALED"} title={sealedHere ? "This is the statement Plumb computed, and it is sealed" : "This is the statement Plumb computes, but it isn't sealed"}>
      <p>
        Recomputed from Stellar mainnet {utcStamp(s.readAt)} by engine {s.engine}: the fingerprint is the same, so every line, figure, source and flag on the statement you were handed is the one Plumb computes from the chain.
      </p>
      {sealLine}
      {statementLink}
    </Verdict>
  ) : (
    <Verdict tone="flagged" mark="DOESN'T MATCH" title="This isn't the statement Plumb computes now">
      <p>
        Recomputed from Stellar mainnet {utcStamp(s.readAt)} by engine {s.engine}, the fingerprint is <code className="font-mono text-small break-all">{s.fingerprint}</code>, not the one you were handed. Either the statement was changed, the account has moved since it was computed (a 2026 statement changes until the year closes), or another engine version computed it.
      </p>
      {sealedHere ? <p>The fingerprint you were handed was sealed for this account, so Plumb did compute it then:</p> : null}
      {sealLine}
      {statementLink}
    </Verdict>
  );
}

export default function VerifyPage({ searchParams }: { searchParams: Search }) {
  return (
    <main className="mx-auto box-content max-w-doc px-4 py-8 sm:px-8 sm:py-12">
      <SiteHeader />
      <h1 className="mt-10 max-w-[22ch] font-display text-h1">Check a statement you were handed</h1>
      <p className="mt-3 max-w-[60ch] text-lede text-text-muted">
        Plumb recomputes the account&rsquo;s 2026 statement from Stellar mainnet, compares its fingerprint with the one on the statement, and looks that fingerprint up in Plumb&rsquo;s seal contract on Stellar testnet. The same check runs from a terminal with <code className="font-mono text-small">node engine/cli.ts &lt;address&gt; --fingerprint &lt;hex&gt;</code>.
      </p>
      <Suspense fallback={<VerifyForm />}>
        <Result searchParams={searchParams} />
      </Suspense>
      <p className="mt-16 max-w-[60ch] text-small text-text-muted">{site.thesis} Plumb computes under NRS Information Circular 2026/21; it doesn&rsquo;t advise.</p>
    </main>
  );
}
