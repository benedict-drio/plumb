// The answer sheet's form fields <-> the holder's declarations (engine/declare.ts). Pure.
//
//   a:<opId>              the answer: own-wallet | payment | gift (sent); bought | own-wallet (received)
//   n:<opId>, d:<opId>    naira paid and the date, for an answer on a receipt
//   ou|on|od:<asset>:<i>  an opening lot: units, naira paid, date (lots in FIFO order)
import { DECLARATIONS_VERSION, RECEIVED_ANSWERS, SENT_ANSWERS, type Answer, type Declarations, type OpeningLot } from "../../engine/declare";

/** "₦150,000.50" or "150 000" -> "150000.50"; the engine checks the result is a number. */
export const cleanNaira = (s: string) => s.replace(/[₦,\s_]/g, "").replace(/^N(?=\d)/i, "");
export const cleanUnits = (s: string) => s.replace(/[,\s_]/g, "");

export type Question = { id: string; dir: "sent" | "received"; label?: string };

/** Problems name lines by operation id; on the sheet, name them as the holder sees them ("Received Sat 18 Jul"). */
export function humanise(problems: string[], questions: Question[]): string[] {
  return problems.map((p) => questions.reduce((t, q) => (q.label ? t.replace(new RegExp(`(Line |the answer for )${q.id}\\b`, "g"), `$1“${q.label}” (op ${q.id.slice(-6)})`).replace(/^Line “/, "“") : t), p));
}

/** Reads the form into declarations. Problems name the line or lot they are about; answers left blank are skipped. */
export function fromForm(account: string, form: FormData, questions: Question[]): { declarations: Declarations; problems: string[] } {
  const get = (k: string) => String(form.get(k) ?? "").trim();
  const answers: Record<string, Answer> = {};
  const problems: string[] = [];
  const dirOf = new Map(questions.map((q) => [q.id, q.dir]));
  for (const [k] of form.entries()) {
    if (!k.startsWith("a:")) continue;
    const id = k.slice(2);
    const kind = get(k);
    const dir = dirOf.get(id);
    if (!kind) continue;
    if (!dir) {
      problems.push(`Line ${id} isn't a question on this sheet.`);
      continue;
    }
    if (dir === "sent") {
      if ((SENT_ANSWERS as readonly string[]).includes(kind)) answers[id] = { kind } as Answer;
      else problems.push(`Line ${id}: "${kind}" doesn't answer a transfer sent.`);
      continue;
    }
    if (!(RECEIVED_ANSWERS as readonly string[]).includes(kind)) {
      problems.push(`Line ${id}: "${kind}" doesn't answer a transfer received.`);
      continue;
    }
    const naira = cleanNaira(get(`n:${id}`));
    const date = get(`d:${id}`);
    if (!naira || !date) {
      problems.push(`Line ${id}: say what was paid for it, in naira, and on what date.`);
      continue;
    }
    answers[id] = { kind: kind as "bought" | "own-wallet", naira, date };
  }

  const opening: Record<string, OpeningLot[]> = {};
  const rows = new Map<string, Map<number, { units: string; naira: string; date: string }>>();
  for (const [k] of form.entries()) {
    const m = /^o([und]):(.+):(\d+)$/.exec(k);
    if (!m) continue;
    const [, f, asset, i] = m;
    const lots = rows.get(asset) ?? rows.set(asset, new Map()).get(asset)!;
    const row = lots.get(Number(i)) ?? { units: "", naira: "", date: "" };
    if (f === "u") row.units = cleanUnits(get(k));
    if (f === "n") row.naira = cleanNaira(get(k));
    if (f === "d") row.date = get(k);
    lots.set(Number(i), row);
  }
  for (const [asset, lots] of rows) {
    const filled = [...lots].sort((a, b) => a[0] - b[0]).map(([, r]) => r).filter((r) => r.units || r.naira || r.date);
    if (!filled.length) continue;
    const code = asset.split(":")[0];
    const incomplete = filled.findIndex((r) => !r.units || !r.naira || !r.date);
    if (incomplete >= 0) {
      problems.push(`${code} lot ${incomplete + 1}: give the units, the naira paid and the date, or leave all three blank.`);
      continue;
    }
    opening[asset] = filled;
  }
  return { declarations: { v: DECLARATIONS_VERSION, account, answers, opening }, problems };
}
