// CBN NFEM rates: https://www.cbn.gov.ng/api/GetAllNFEM_Rates
// "NFEM rate is derived at Volume Weighted Average and stands as the official exchange rate for
// the day." (cbn.gov.ng/rates/ExchRateByCurrency.html, read 2026-12-18). That is `weightedAvgRate`.

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** CBN's "December-18-2026" -> ISO "2026-12-18". Null for anything else, including impossible dates. */
export function parseCbnDate(raw: string): string | null {
  const m = /^([A-Za-z]+)-(\d{1,2})-(\d{4})$/.exec(raw);
  if (!m) return null;
  const month = MONTHS.indexOf(m[1]);
  if (month < 0) return null;
  const day = Number(m[2]);
  const year = Number(m[3]);
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  if (day < 1 || day > last) return null;
  return `${m[3]}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** A published rate string such as "1396.9884", or null if it isn't a plain positive decimal. */
export function parseCbnRate(raw: unknown): string | null {
  return typeof raw === "string" && /^\d+(\.\d+)?$/.test(raw) && !/^0+(\.0+)?$/.test(raw) ? raw : null;
}

export type CbnRate = { date: string; rate: string };

/** The latest well-formed row. Doesn't trust the API's ordering. */
export function latestCbnRate(rows: unknown): CbnRate | null {
  if (!Array.isArray(rows)) return null;
  let best: CbnRate | null = null;
  for (const row of rows) {
    if (typeof row !== "object" || row === null) continue;
    const r = row as Record<string, unknown>;
    const date = typeof r.ratedate === "string" ? parseCbnDate(r.ratedate) : null;
    const rate = parseCbnRate(r.weightedAvgRate);
    if (date && rate && (!best || date > best.date)) best = { date, rate };
  }
  return best;
}
