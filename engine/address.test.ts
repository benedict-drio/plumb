import { describe, expect, it } from "vitest";
import { accountFromInput, addressProblem } from "./statement.ts";

const G = "GAVWFZK5BGCGBWH4O2CXAHXVRIYVAMGCTZJ24IPLVNLT2WQ2LJBDEEBP";

describe("address messages", () => {
  it("accepts a valid account, lowercase or padded", () => {
    expect(accountFromInput(`  ${G.toLowerCase()} `)).toBe(G);
  });
  it("names a secret key and never echoes it as an address", () => {
    const secret = `S${"A".repeat(55)}`;
    expect(addressProblem(secret)).toMatch(/secret key/);
    expect(() => accountFromInput(secret)).toThrow(/secret key/);
  });
  it("says how long an address should be", () => {
    expect(addressProblem("GABC")).toMatch(/That's 4 characters; a Stellar G… address is 56/);
  });
  it("names a wrong first letter, and a contract", () => {
    expect(addressProblem("XAVW")).toMatch(/starts with "X"/);
    expect(addressProblem(`C${G.slice(1)}`)).toMatch(/contract address/);
  });
  it("calls a right-length address with a bad checksum mistyped", () => {
    const bad = `${G.slice(0, -1)}${G.endsWith("A") ? "B" : "A"}`;
    expect(addressProblem(bad)).toMatch(/checksum/);
  });
});
