import { describe, expect, it } from "vitest";
import { latestCbnRate, parseCbnDate, parseCbnRate } from "./cbn.ts";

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

import { readFileSync } from "node:fs";
import { parseCbnSeries, rateForDate } from "./cbn.ts";

// The real NFEM series as published on 2026-12-18 (docs/evidence, E-003).
const series = parseCbnSeries(JSON.parse(readFileSync(new URL("../docs/evidence/E-003-cbn-nfem-rates-2026-12-18.json", import.meta.url), "utf8")));

describe("the CBN rate for a date (D-003)", () => {
  it("parses the real series, oldest first", () => {
    expect(series.length).toBeGreaterThan(400);
    expect(series[0].date < series[series.length - 1].date).toBe(true);
  });

  it("uses the day's own rate on a trading day", () => {
    expect(rateForDate(series, "2026-12-03")).toEqual({ date: "2026-12-03", rate: "1384.5643", exact: true });
  });

  it("uses Friday's rate for a Saturday disposal, marked inexact", () => {
    expect(rateForDate(series, "2026-12-05")).toEqual({ date: "2026-12-04", rate: "1385.5655", exact: false });
    expect(rateForDate(series, "2026-12-06")?.date).toBe("2026-12-04");
  });

  it("uses the last rate before a public holiday (New Year's Day 2026)", () => {
    const r = rateForDate(series, "2026-01-01");
    expect(r?.exact).toBe(false);
    expect(r?.date).toBe("2025-12-31");
  });

  it("returns nothing before the series starts, or when the series is stale", () => {
    expect(rateForDate(series, "2020-01-01")).toBeNull();
    expect(rateForDate(series, "2027-03-01")).toBeNull();
  });
});
