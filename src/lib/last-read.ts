// The signature component's last real state, read on the server.
//
// The first screen arrives complete: the product's own object, already filled, labelled with when
// and where it was read. Until the statement exists, it shows the two sources every statement
// line rests on: the CBN official USD/NGN rate and the latest Stellar mainnet ledger.

import { cacheLife } from "next/cache";
import { latestCbnRate } from "../../engine/cbn";

export type LastRead<T> = {
  value: T;
  /** ISO time the value was read from its source. */
  readAt: string;
  /** Where it was read, as a judge should see it. */
  source: string;
};

export type SourcesState = {
  /** CBN NFEM rate ("the official exchange rate for the day"), naira per US$, as published. */
  cbnRate: string | null;
  /** The CBN's date for that rate, ISO yyyy-mm-dd. */
  cbnRateDate: string | null;
  /** Latest ledger Horizon has ingested. */
  ledger: number | null;
  ledgerClosedAt: string | null;
};

const CBN_NFEM = "https://www.cbn.gov.ng/api/GetAllNFEM_Rates";
const HORIZON = "https://horizon.stellar.org/";

async function getJson(url: string): Promise<unknown> {
  const res = await fetch(url, { signal: AbortSignal.timeout(10_000), headers: { accept: "application/json" } });
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  return res.json();
}

async function readCbn(): Promise<Pick<SourcesState, "cbnRate" | "cbnRateDate">> {
  try {
    const latest = latestCbnRate(await getJson(CBN_NFEM));
    return { cbnRate: latest?.rate ?? null, cbnRateDate: latest?.date ?? null };
  } catch {
    return { cbnRate: null, cbnRateDate: null };
  }
}

async function readLedger(): Promise<Pick<SourcesState, "ledger" | "ledgerClosedAt">> {
  try {
    const root = (await getJson(HORIZON)) as Record<string, unknown>;
    const ledger = typeof root.history_latest_ledger === "number" ? root.history_latest_ledger : null;
    const closed = typeof root.history_latest_ledger_closed_at === "string" ? root.history_latest_ledger_closed_at : null;
    return { ledger, ledgerClosedAt: closed };
  } catch {
    return { ledger: null, ledgerClosedAt: null };
  }
}

// Cached about once a minute ("minutes" profile), so the filled first screen is part of the
// prerendered HTML. A failed read is shown as unavailable, never replaced with an invented value.
export async function readLastState(): Promise<LastRead<SourcesState>> {
  "use cache";
  cacheLife("minutes");
  const [cbn, ledger] = await Promise.all([readCbn(), readLedger()]);
  return {
    value: { ...cbn, ...ledger },
    readAt: new Date().toISOString(),
    source: "cbn.gov.ng NFEM rates · horizon.stellar.org",
  };
}
