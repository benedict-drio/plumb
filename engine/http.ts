// One way out to public infrastructure (Horizon, the CBN, stellar.expert): a timeout on every call,
// retries with backoff on 429, 5xx, network errors and timeouts, and an optional cache. Public
// endpoints are called from the server only, never fanned out from the browser.

export type Cache = { get(key: string): Promise<unknown | undefined>; set(key: string, value: unknown): Promise<void> };

export type HttpOptions = {
  fetch?: typeof fetch;
  timeoutMs?: number;
  retries?: number;
  /** Backoff before retry n (0-based); Retry-After wins when the server sends one. */
  backoffMs?: (attempt: number) => number;
  sleep?: (ms: number) => Promise<void>;
  cache?: Cache;
};

export class HttpError extends Error {
  readonly url: string;
  readonly status: number | null;
  constructor(message: string, url: string, status: number | null) {
    super(message);
    this.url = url;
    this.status = status;
    this.name = "HttpError";
  }
}

const RETRYABLE = (s: number) => s === 429 || s >= 500;

export function makeGetJson(opts: HttpOptions = {}) {
  const f = opts.fetch ?? fetch;
  const timeoutMs = opts.timeoutMs ?? 15_000;
  const retries = opts.retries ?? 4;
  const backoff = opts.backoffMs ?? ((n) => 500 * 2 ** n);
  const sleep = opts.sleep ?? ((ms) => new Promise<void>((r) => setTimeout(r, ms)));

  return async function getJson<T = unknown>(url: string): Promise<T> {
    const cached = await opts.cache?.get(url);
    if (cached !== undefined) return cached as T;
    let last: HttpError | null = null;
    for (let attempt = 0; attempt <= retries; attempt++) {
      let wait = backoff(attempt);
      try {
        const res = await f(url, { signal: AbortSignal.timeout(timeoutMs), headers: { accept: "application/json" } });
        if (res.ok) {
          const body = (await res.json()) as T;
          await opts.cache?.set(url, body);
          return body;
        }
        last = new HttpError(`${new URL(url).host} answered ${res.status}`, url, res.status);
        if (!RETRYABLE(res.status)) throw last;
        const after = Number(res.headers.get("retry-after"));
        if (Number.isFinite(after) && after > 0) wait = Math.min(after * 1000, 30_000);
      } catch (e) {
        if (e instanceof HttpError && e.status !== null && !RETRYABLE(e.status)) throw e;
        if (!(e instanceof HttpError)) {
          const timedOut = e instanceof DOMException && (e.name === "TimeoutError" || e.name === "AbortError");
          last = new HttpError(`${new URL(url).host} ${timedOut ? "timed out" : "unreachable"}`, url, null);
        }
      }
      if (attempt < retries) await sleep(wait);
    }
    throw last ?? new HttpError("request failed", url, null);
  };
}

/** A process-local cache with a time limit, for servers. */
export function memoryCache(ttlMs: number, max = 2000): Cache {
  const m = new Map<string, { at: number; v: unknown }>();
  return {
    async get(k) {
      const e = m.get(k);
      if (!e) return undefined;
      if (Date.now() - e.at > ttlMs) {
        m.delete(k);
        return undefined;
      }
      return e.v;
    },
    async set(k, v) {
      if (m.size >= max) m.delete(m.keys().next().value as string);
      m.set(k, { at: Date.now(), v });
    },
  };
}
