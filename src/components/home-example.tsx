// The home page's signature: a real statement's head and two of its lines, one that reaches its source
// and one that stops short, rendered by the statement's own components (D-007, D-009).
import Link from "next/link";
import type { Line } from "../../engine/types";
import { LineItem, StatementHead } from "@/components/statement/statement-view";
import { utcStamp } from "@/lib/format";
import { EXAMPLE, getExample } from "@/lib/statement";

/** One disposal whose gain is fully traced, and one that is flagged, from the live statement. */
function pick(lines: Line[]): Line[] {
  const disposals = lines.filter((l) => l.treatment === "disposal");
  const traced = disposals.find((l) => l.gain?.kind === "traced" && !l.flags.length);
  const flagged = disposals.find((l) => l !== traced && l.proceeds?.kobo != null && (l.gain?.kind === "flagged" || l.flags.length > 0));
  const chosen = [traced, flagged].filter((l): l is Line => l !== undefined);
  return chosen.length ? chosen : (disposals.length ? disposals : lines).slice(0, 2);
}

export async function HomeExample() {
  const r = await getExample();
  const href = `/s/${EXAMPLE.account}`;
  if (!r.ok)
    return (
      <section className="stmt" aria-label="Example statement" data-signature>
        <p className="label">Example · 2026 statement · {EXAMPLE.name}</p>
        <p className="mt-3 text-danger">The example couldn&rsquo;t be read just now. {r.message}</p>
        <p className="mt-3">
          <Link className="example-link" href={href}>
            Try reading it again <span aria-hidden="true">→</span>
          </Link>
        </p>
      </section>
    );
  const s = r.statement;
  return (
    <section className="stmt" aria-label="Example statement" data-signature>
      <StatementHead s={s} label="Example · 2026 statement" />
      <p className="example-who">
        {EXAMPLE.name}: an account {EXAMPLE.publisher} publishes under its own name, not a taxpayer&rsquo;s. Read <time dateTime={s.readAt}>{utcStamp(s.readAt)}</time> from Stellar mainnet.
      </p>
      <ol className="lines">
        {pick(s.lines).map((l) => (
          <LineItem key={l.id} l={l} />
        ))}
      </ol>
      <p className="example-more">
        <Link className="example-link" href={href}>
          All {s.totals.lines} lines, each with its source or its flag <span aria-hidden="true">→</span>
        </Link>
      </p>
    </section>
  );
}

/** Shaped like the example, while it is read for the first time. */
export function HomeExampleReading() {
  return (
    <section className="stmt" aria-label="Example statement" aria-busy="true">
      <p className="label">Example · 2026 statement · {EXAMPLE.name}</p>
      <p className="mt-3 font-display text-h2">Reading 2026 from Stellar mainnet…</p>
      <p className="mt-2 max-w-[44ch] text-text-muted">Every operation from Horizon, the CBN&rsquo;s rate for each day, and the Stellar DEX&rsquo;s prices.</p>
    </section>
  );
}
