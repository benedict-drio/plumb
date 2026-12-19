import { describe, expect, it } from "vitest";
import { canonical, fingerprint } from "./fingerprint.ts";

// Anyone recomputing a statement must get the same bytes, so the canonical form is pinned here.
describe("statement fingerprint", () => {
  it("is sha256 over canonical JSON: keys sorted, bigints as strings, undefined dropped", async () => {
    const body = { engine: "0.2.0", b: [1, undefined], a: 5n, skipped: undefined };
    expect(canonical(body)).toBe('{"a":"5","b":[1,null],"engine":"0.2.0"}');
    // printf '%s' '{"a":"5","b":[1,null],"engine":"0.2.0"}' | shasum -a 256
    expect(await fingerprint(body)).toBe("a9270e93d65a9101703cbee9061e60704460cd87cd174afb4146cbf733739bce");
  });

  it("does not depend on key order", async () => {
    expect(await fingerprint({ x: 1, y: { p: 2n, q: "s" } })).toBe(await fingerprint({ y: { q: "s", p: 2n }, x: 1 }));
  });

  it("ignores when and at which ledger the history was read", async () => {
    const body = { engine: "0.2.0", account: "G" };
    const read = { ...body, readAt: "2026-12-19T09:00:00Z", readLedger: 60000000, fingerprint: "old" };
    expect(await fingerprint(read)).toBe(await fingerprint(body));
  });

  it("changes with the engine version, so an old seal is never matched by a new engine", async () => {
    expect(await fingerprint({ engine: "0.2.0" })).not.toBe(await fingerprint({ engine: "0.1.0" }));
  });

  it("tells a bigint amount from a number", async () => {
    expect(canonical({ a: 5n })).not.toBe(canonical({ a: 5 }));
  });
});
