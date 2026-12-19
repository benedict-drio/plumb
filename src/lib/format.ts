// Display formatting without floating point: every digit shown is the engine's digit.
import { toDecimalString, type Q } from "../../engine/q";

const group = (int: string) => int.replace(/\B(?=(\d{3})+(?!\d))/g, ",");

/** 31052546n -> "₦310,525.46" */
export function naira(kobo: bigint): string {
  const neg = kobo < 0n;
  const a = neg ? -kobo : kobo;
  return `${neg ? "−" : ""}₦${group((a / 100n).toString())}.${(a % 100n).toString().padStart(2, "0")}`;
}

/** Stroops -> "8,144.2089249", trailing zeros dropped. */
export function amount(stroops: bigint): string {
  return decimal(toDecimalString({ n: stroops, d: 10_000_000n }));
}

/** A decimal string from a source, grouped but otherwise untouched: "1384.5643" -> "1,384.5643". */
export function decimal(s: string): string {
  const [i, f] = s.split(".");
  return f ? `${group(i)}.${f}` : group(i);
}

/** An exact USD value, to 7 places at most (exact when it terminates there). */
export function usd(x: Q): string {
  return `$${decimal(toDecimalString(x, 7))}`;
}

export const shortAccount = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const wat = (iso: string) => new Date(Date.parse(iso) + 3_600_000);
const dayLabel = (d: Date) => `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;

/** The date in Nigeria (WAT): "Thu 3 Dec". */
export const watDay = (iso: string) => dayLabel(wat(iso));
/** "December" (WAT). */
export const watMonth = (iso: string) => MONTHS_LONG[wat(iso).getUTCMonth()];
/** A CBN rate date "2026-12-04" -> "Fri 4 Dec". */
export const cbnDay = (date: string) => dayLabel(new Date(`${date}T12:00:00Z`));

export function utcStamp(iso: string): string {
  const d = new Date(iso);
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()} ${hh}:${mm} UTC`;
}

/** The period a statement covers: the whole year once it has closed, else the year to the day it was read (WAT). */
export function periodLabel(readAt: string): string {
  const d = wat(readAt);
  if (d.getUTCFullYear() > 2026) return "1 Jan – 31 Dec 2026";
  return `1 Jan – ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} 2026, year to date`;
}
