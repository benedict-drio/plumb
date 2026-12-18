"use client";

import { useState } from "react";
import type { LastRead, SourcesState } from "@/lib/last-read";

/** "1396.9884" -> "1,396.9884" without touching the digits (no floats). */
function group(decimal: string): string {
  const [int, frac] = decimal.split(".");
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return frac === undefined ? grouped : `${grouped}.${frac}`;
}

// Client half: starts from the server's last read. Until the statement exists, it shows the
// two sources every line of a statement rests on.
export function SignatureLive({ initial, label }: { initial: LastRead<SourcesState>; label: string }) {
  const [state] = useState(initial);
  const v = state.value;

  return (
    <section aria-label="Signature component" className="mt-10 rounded-lg border border-border bg-surface-raised p-4 sm:p-6">
      <dl className="grid gap-4 sm:grid-cols-2">
        <div>
          <dt className="text-small text-text-muted">CBN official rate (NFEM){v.cbnRateDate ? `, ${v.cbnRateDate}` : ""}</dt>
          <dd className="text-body">{v.cbnRate ? `₦${group(v.cbnRate)} per US$` : "Unavailable: cbn.gov.ng didn't answer on the last read"}</dd>
        </div>
        <div>
          <dt className="text-small text-text-muted">Stellar mainnet, latest ledger</dt>
          <dd className="text-body">{v.ledger !== null ? group(String(v.ledger)) : "Unavailable: Horizon didn't answer on the last read"}</dd>
        </div>
      </dl>
      <p className="mt-4 text-small text-text-muted">
        <time dateTime={state.readAt}>{label}</time>
      </p>
    </section>
  );
}
