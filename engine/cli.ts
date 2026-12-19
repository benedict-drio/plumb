// Recompute a Plumb statement from the chain, and check its seal. No account, no key, no Plumb server:
// Horizon, the CBN and Stellar testnet are read directly.
//
//   node engine/cli.ts <G… or M… address>              the 2026 statement and its fingerprint
//   node engine/cli.ts <address> --verify             … and whether that fingerprint is sealed
//   node engine/cli.ts <address> --fingerprint <hex>  check a fingerprint you were handed
//   node engine/cli.ts <address> --json               the statement as JSON (bigints as strings)
import { FLAGS, type Flag, type Line, type Statement } from "./types.ts";
import { buildStatement, ENGINE_VERSION, StatementError } from "./statement.ts";
import { isFingerprint, readSeal, SEAL_CONTRACT } from "./seal.ts";
import { memoryCache } from "./http.ts";

const USAGE = `Plumb ${ENGINE_VERSION}: recompute a 2026 statement under NRS Circular 2026/21 from Stellar mainnet.

usage: node engine/cli.ts <G… or M… address> [--verify] [--fingerprint <hex>] [--json]

  --verify            also look the fingerprint up in Plumb's seal contract (Stellar testnet)
  --fingerprint <hex> check a fingerprint you were handed against this recompute and the contract
  --json              print the statement as JSON

Exit status: 0 done (and sealed, when checking); 1 error; 2 not sealed, or a handed fingerprint
that doesn't match.`;

const group = (s: string) => s.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
function naira(kobo: bigint): string {
  const neg = kobo < 0n;
  const a = neg ? -kobo : kobo;
  return `${neg ? "-" : ""}NGN ${group((a / 100n).toString())}.${(a % 100n).toString().padStart(2, "0")}`;
}
function units(stroops: bigint): string {
  const w = stroops / 10_000_000n;
  const f = (stroops % 10_000_000n).toString().padStart(7, "0").replace(/0+$/, "");
  return group(w.toString()) + (f ? `.${f}` : "");
}
/** Wraps text to 80 columns, continuing lines under `indent`. */
function wrap(text: string, indent: string): string {
  const words = text.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    if (cur && cur.length + 1 + w.length > 80) {
      lines.push(cur);
      cur = indent + w;
    } else cur = cur ? `${cur} ${w}` : w;
  }
  if (cur) lines.push(cur);
  return lines.join("\n");
}
const moves = (l: Line, dir: "in" | "out") =>
  l.moves.filter((m) => m.dir === dir && (m.where === "position" || !l.moves.some((x) => x.where === "position"))).map((m) => `${units(m.stroops)} ${m.asset.code}`).join(" + ");

function flagsOf(l: Line): Flag[] {
  const f = new Set<Flag>(l.flags);
  for (const x of [l.proceeds, l.gain]) if (x?.kind === "flagged") for (const g of x.flags) f.add(g);
  return [...f];
}

function print(s: Statement): void {
  const disposals = s.lines.filter((l) => l.treatment === "disposal");
  const out: string[] = [];
  out.push(`Plumb ${s.engine} · 2026 statement`, `Account ${s.account}`);
  out.push(`Read ${s.readAt} · Horizon ledger ${s.readLedger ?? "unknown"} · history ${s.coverage.complete ? "complete" : "INCOMPLETE"}`);
  out.push("");
  out.push(`Disposal proceeds  ${naira(s.totals.proceedsKobo)}  (${disposals.length} disposals)`);
  out.push(`Net gain           ${naira(s.totals.gainsKobo + s.totals.lossesKobo)}  (computed on ${disposals.length - s.totals.unknownGains} of ${disposals.length})`);
  out.push(`Network fees       ${units(s.fees.stroops)} XLM over ${s.fees.transactions} transactions (${s.fees.failed} failed)`);
  out.push(`Lines              ${s.totals.lines}, ${s.totals.flagged} flagged`);
  if (disposals.length) {
    out.push("", "Disposals");
    for (const l of disposals) {
      out.push(wrap(`  ${l.at.slice(0, 10)}  ${moves(l, "out")} -> ${moves(l, "in")}  [para ${l.para ?? "-"}]`, "              "));
      out.push(`    proceeds ${l.proceeds?.kobo != null ? naira(l.proceeds.kobo) : "not valued"} · gain ${l.gain?.kobo != null ? naira(l.gain.kobo) : "not computed"}`);
      const f = flagsOf(l);
      if (f.length) out.push(`    flagged: ${f.join(", ")}`);
      out.push(`    tx ${l.tx}`);
    }
  }
  const counts = new Map<Flag, number>();
  for (const l of s.lines) for (const f of flagsOf(l)) counts.set(f, (counts.get(f) ?? 0) + 1);
  if (counts.size) {
    out.push("", "Flags (lines)");
    for (const [f, n] of [...counts].sort((a, b) => b[1] - a[1])) out.push(wrap(`  ${String(n).padStart(4)}  ${f}: ${FLAGS[f].reason}`, "        "));
  }
  out.push("", `Fingerprint ${s.fingerprint}`);
  console.log(out.join("\n"));
}

async function main(argv: string[]): Promise<number> {
  const args = [...argv];
  if (!args.length || args.includes("--help") || args.includes("-h")) {
    console.log(USAGE);
    return args.length ? 0 : 1;
  }
  const json = args.includes("--json");
  const fi = args.indexOf("--fingerprint");
  const handed = fi >= 0 ? args[fi + 1]?.toLowerCase() : undefined;
  if (fi >= 0 && !handed) {
    console.error("--fingerprint needs a value: the 64 hex characters printed on the statement.");
    return 1;
  }
  if (handed !== undefined && !isFingerprint(handed)) {
    console.error(`That fingerprint isn't 64 hex characters: ${handed}. Copy it whole from the statement.`);
    return 1;
  }
  const verify = args.includes("--verify") || handed !== undefined;
  const address = args.find((a, i) => !a.startsWith("--") && !(fi >= 0 && i === fi + 1));
  if (!address) {
    console.error(USAGE);
    return 1;
  }

  let s: Statement;
  try {
    s = await buildStatement(address, { cache: memoryCache(600_000) });
  } catch (e) {
    console.error(e instanceof StatementError ? e.message : `Failed: ${e instanceof Error ? e.message : String(e)}`);
    return 1;
  }
  if (json) console.log(JSON.stringify(s, (_, v) => (typeof v === "bigint" ? v.toString() : v), 2));
  else print(s);
  if (!verify) return 0;

  const target = handed ?? s.fingerprint;
  const log = json ? console.error : console.log;
  log("");
  if (handed && handed !== s.fingerprint) {
    log(wrap(`The fingerprint you were handed (${handed.slice(0, 16)}…) is not what this recompute gives (${s.fingerprint.slice(0, 16)}…). Either the statement was changed, the account has moved since it was computed, or another engine version computed it.`, ""));
  }
  try {
    const seal = await readSeal(target);
    if (!seal) {
      log(wrap(`Not sealed: Plumb's contract ${SEAL_CONTRACT} (testnet) holds no seal for ${target.slice(0, 16)}….`, "  "));
      return 2;
    }
    log(wrap(`Sealed on Stellar testnet: ledger ${seal.ledger}, ${seal.sealedAt}, for account ${seal.account}, year ${seal.year}.`, "  "));
    log(`Contract ${seal.contract}`);
    return handed && handed !== s.fingerprint ? 2 : 0;
  } catch (e) {
    console.error(`Couldn't read the seal contract: ${e instanceof Error ? e.message : String(e)}`);
    return 1;
  }
}

process.exitCode = await main(process.argv.slice(2));
