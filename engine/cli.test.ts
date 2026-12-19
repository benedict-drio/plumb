import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// The recompute command, run as a reader would run it. These cases fail before any network call.
const CLI = fileURLToPath(new URL("./cli.ts", import.meta.url));
const run = (...args: string[]) => spawnSync(process.execPath, [CLI, ...args], { encoding: "utf8", timeout: 20_000 });

describe("recompute CLI", () => {
  it("prints usage and exits 1 with no address", () => {
    const r = run();
    expect(r.status).toBe(1);
    expect(r.stdout + r.stderr).toMatch(/usage: node engine\/cli.ts/);
  });

  it("prints usage and exits 0 for --help", () => {
    const r = run("--help");
    expect(r.status).toBe(0);
    expect(r.stdout + r.stderr).toMatch(/--verify/);
  });

  it("rejects a mistyped address with a message, exit 1", () => {
    const r = run("GABC");
    expect(r.status).toBe(1);
    expect(r.stdout + r.stderr).toMatch(/That's 4 characters; a Stellar G… address is 56/);
  });

  it("rejects a fingerprint that isn't 64 hex characters, exit 1", () => {
    const r = run("GAVWFZK5BGCGBWH4O2CXAHXVRIYVAMGCTZJ24IPLVNLT2WQ2LJBDEEBP", "--fingerprint", "abc");
    expect(r.status).toBe(1);
    expect(r.stdout + r.stderr).toMatch(/fingerprint/i);
  });
});
