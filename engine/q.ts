// Exact rational numbers on bigint. USD values and FX rates are rationals so that a division (naira
// proceeds ÷ the CBN rate, Illustration 2 of Circular 2026/21) loses nothing. Rounding happens once,
// at the line, in toKobo().

export type Q = { readonly n: bigint; readonly d: bigint };

const abs = (x: bigint) => (x < 0n ? -x : x);
function gcd(a: bigint, b: bigint): bigint {
  a = abs(a);
  b = abs(b);
  while (b) [a, b] = [b, a % b];
  return a;
}

export function q(n: bigint, d: bigint = 1n): Q {
  if (d === 0n) throw new RangeError("division by zero");
  if (d < 0n) [n, d] = [-n, -d];
  const g = gcd(n, d) || 1n;
  return { n: n / g, d: d / g };
}

/** Parse a plain decimal string ("1396.9884", "-0.5", "12") exactly. */
export function parseDecimal(s: string): Q {
  const m = /^(-)?(\d+)(?:\.(\d+))?$/.exec(s.trim());
  if (!m) throw new SyntaxError(`not a decimal: ${s}`);
  const frac = m[3] ?? "";
  const n = BigInt(m[2] + frac) * (m[1] ? -1n : 1n);
  return q(n, 10n ** BigInt(frac.length));
}

export const add = (a: Q, b: Q) => q(a.n * b.d + b.n * a.d, a.d * b.d);
export const sub = (a: Q, b: Q) => q(a.n * b.d - b.n * a.d, a.d * b.d);
export const mul = (a: Q, b: Q) => q(a.n * b.n, a.d * b.d);
export const div = (a: Q, b: Q) => q(a.n * b.d, a.d * b.n);
export const fromStroops = (stroops: bigint) => q(stroops, 10_000_000n);

/** Naira (as a rational number of naira) to kobo, rounded half up (away from zero on .5). The one rounding rule. */
export function toKobo(naira: Q): bigint {
  const n = naira.n * 100n;
  const neg = n < 0n;
  const a = abs(n);
  const whole = a / naira.d;
  const rem = a % naira.d;
  const rounded = rem * 2n >= naira.d ? whole + 1n : whole;
  return neg ? -rounded : rounded;
}

/** Exact decimal string when the denominator divides a power of ten, else rounded half up to `places`. */
export function toDecimalString(x: Q, places = 7): string {
  const scale = 10n ** BigInt(places);
  const n = x.n * scale;
  const neg = n < 0n;
  const a = abs(n);
  let v = a / x.d;
  if ((a % x.d) * 2n >= x.d) v += 1n;
  const s = v.toString().padStart(places + 1, "0");
  const out = places ? `${s.slice(0, -places)}.${s.slice(-places)}`.replace(/\.?0+$/, "") : s;
  return (neg && v !== 0n ? "-" : "") + out;
}
