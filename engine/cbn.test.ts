import { describe, expect, it } from "vitest";
import { latestCbnRate, parseCbnDate, parseCbnRate } from "./cbn";

describe("parseCbnDate", () => {
  it("reads the CBN's format", () => {
    expect(parseCbnDate("December-18-2026")).toBe("2026-12-18");
    expect(parseCbnDate("January-2-2026")).toBe("2026-01-02");
  });
  it("rejects other formats and impossible dates", () => {
    expect(parseCbnDate("2026-12-18")).toBeNull();
    expect(parseCbnDate("Decembre-18-2026")).toBeNull();
    expect(parseCbnDate("February-30-2026")).toBeNull();
    expect(parseCbnDate("April-0-2026")).toBeNull();
  });
});

describe("parseCbnRate", () => {
  it("keeps the published digits exactly", () => {
    expect(parseCbnRate("1396.9884")).toBe("1396.9884");
  });
  it("rejects non-strings, blanks, negatives and zero", () => {
    expect(parseCbnRate(1396.9884)).toBeNull();
    expect(parseCbnRate("")).toBeNull();
    expect(parseCbnRate("-1")).toBeNull();
    expect(parseCbnRate("0.0000")).toBeNull();
  });
});

describe("latestCbnRate", () => {
  // Shape copied from a real /api/GetAllNFEM_Rates response, 2026-12-18.
  const rows = [
    { ratedate: "December-17-2026", weightedAvgRate: "1396.7147" },
    { ratedate: "December-18-2026", weightedAvgRate: "1396.9884", closingrate: "1399.0000" },
    { ratedate: "December-16-2026", weightedAvgRate: "1399.3812" },
  ];
  it("picks the newest date regardless of order", () => {
    expect(latestCbnRate(rows)).toEqual({ date: "2026-12-18", rate: "1396.9884" });
  });
  it("skips malformed rows and returns null when nothing is usable", () => {
    expect(latestCbnRate([{ ratedate: "bad", weightedAvgRate: "1" }, null, 7])).toBeNull();
    expect(latestCbnRate({ not: "a list" })).toBeNull();
  });
});
