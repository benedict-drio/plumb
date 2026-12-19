import { describe, expect, it } from "vitest";
import { figure, flagged, traced } from "./figure.ts";
import type { Figure, Source } from "./types.ts";

const tx: Source = { kind: "tx", hash: "ab".repeat(32), op: "1" };

describe("every naira carries its trace or its flag", () => {
  it("builds a traced figure only with a source", () => {
    expect(traced(100n, [tx]).kind).toBe("traced");
    // @ts-expect-error: a traced figure can't be built without a source
    expect(() => traced(100n, [])).toThrow();
  });

  it("builds a flagged figure only with a flag", () => {
    expect(flagged(null, ["no-price"]).kind).toBe("flagged");
    // @ts-expect-error: a flagged figure can't be built without a flag
    expect(() => flagged(100n, [])).toThrow();
    // @ts-expect-error: flags come from the closed list
    flagged(null, ["made-up-reason"]);
  });

  it("refuses a value with neither", () => {
    expect(() => figure(100n, [], [])).toThrow();
    expect(() => figure(null, [tx], [])).toThrow();
    expect(figure(100n, [tx], ["no-cbn-rate-that-day"]).kind).toBe("flagged");
  });

  it("has no Figure shape without sources or flags", () => {
    // @ts-expect-error: the type itself rejects a traced figure with no sources
    const bad: Figure = { kind: "traced", kobo: 1n, sources: [] };
    expect(bad).toBeDefined();
  });
});
