import { describe, expect, it } from "vitest";
import { HttpError, makeGetJson, memoryCache } from "./http.ts";

const json = (status: number, body: unknown = {}, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });

function scripted(...steps: Array<Response | Error>) {
  const calls: string[] = [];
  const f = (async (url: string) => {
    calls.push(url);
    const s = steps.shift();
    if (!s) throw new Error("no more steps");
    if (s instanceof Error) throw s;
    return s;
  }) as unknown as typeof fetch;
  return { f, calls };
}

const waits: number[] = [];
const sleep = async (ms: number) => void waits.push(ms);
const URL1 = "https://horizon.stellar.org/accounts/G";

describe("public endpoints are called politely", () => {
  it("retries a 429, honouring Retry-After", async () => {
    waits.length = 0;
    const { f, calls } = scripted(json(429, {}, { "retry-after": "2" }), json(200, { ok: 1 }));
    expect(await makeGetJson({ fetch: f, sleep })(URL1)).toEqual({ ok: 1 });
    expect(calls).toHaveLength(2);
    expect(waits).toEqual([2000]);
  });

  it("retries a 5xx with backoff, then gives up with a named error", async () => {
    waits.length = 0;
    const { f } = scripted(json(503), json(502), json(500));
    await expect(makeGetJson({ fetch: f, sleep, retries: 2 })(URL1)).rejects.toMatchObject({ status: 500 });
    expect(waits).toEqual([500, 1000]);
  });

  it("treats a timeout as retryable and says so", async () => {
    const timeout = new DOMException("t", "TimeoutError");
    const { f } = scripted(timeout, timeout);
    const err = (await makeGetJson({ fetch: f, sleep, retries: 1 })(URL1).catch((e: unknown) => e)) as HttpError;
    expect(err).toBeInstanceOf(HttpError);
    expect(err.message).toContain("timed out");
  });

  it("does not retry a 404", async () => {
    const { f, calls } = scripted(json(404), json(200));
    await expect(makeGetJson({ fetch: f, sleep })(URL1)).rejects.toMatchObject({ status: 404 });
    expect(calls).toHaveLength(1);
  });

  it("serves a repeat from the cache", async () => {
    const { f, calls } = scripted(json(200, { n: 1 }));
    const get = makeGetJson({ fetch: f, sleep, cache: memoryCache(60_000) });
    await get(URL1);
    expect(await get(URL1)).toEqual({ n: 1 });
    expect(calls).toHaveLength(1);
  });
});
