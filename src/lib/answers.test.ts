import { describe, expect, it } from "vitest";
import { fromForm, type Question } from "./answers";

const ACCT = "GAVWFZK5BGCGBWH4O2CXAHXVRIYVAMGCTZJ24IPLVNLT2WQ2LJBDEEBP";
const Q: Question[] = [
  { id: "1", dir: "sent" },
  { id: "2", dir: "received" },
  { id: "3", dir: "received" },
];
const form = (entries: [string, string][]) => {
  const f = new FormData();
  for (const [k, v] of entries) f.append(k, v);
  return f;
};

describe("the answer sheet's form", () => {
  it("reads answers, naira as people type it, and opening lots in order", () => {
    const { declarations, problems } = fromForm(
      ACCT,
      form([
        ["a:1", "own-wallet"],
        ["a:2", "bought"],
        ["n:2", "₦150,000.50"],
        ["d:2", "2026-03-30"],
        ["a:3", ""],
        ["ou:XLM:1", "40"],
        ["on:XLM:1", "8 000"],
        ["od:XLM:1", "2025-09-01"],
        ["ou:XLM:0", "60"],
        ["on:XLM:0", "12000"],
        ["od:XLM:0", "2025-06-02"],
        ["ou:XLM:2", ""],
      ]),
      Q,
    );
    expect(problems).toEqual([]);
    expect(declarations).toEqual({
      v: 1,
      account: ACCT,
      answers: { "1": { kind: "own-wallet" }, "2": { kind: "bought", naira: "150000.50", date: "2026-03-30" } },
      opening: {
        XLM: [
          { units: "60", naira: "12000", date: "2025-06-02" },
          { units: "40", naira: "8000", date: "2025-09-01" },
        ],
      },
    });
  });

  it("says which line is missing its price, and refuses answers that don't fit the direction", () => {
    const { problems } = fromForm(ACCT, form([["a:2", "bought"], ["a:1", "bought"], ["a:3", "payment"], ["a:9", "gift"]]), Q);
    expect(problems.join(" ")).toMatch(/Line 2: say what was paid/);
    expect(problems.join(" ")).toMatch(/Line 1: "bought" doesn't answer a transfer sent/);
    expect(problems.join(" ")).toMatch(/Line 3: "payment" doesn't answer a transfer received/);
    expect(problems.join(" ")).toMatch(/Line 9 isn't a question/);
  });

  it("asks for all three fields of a lot, or none", () => {
    const { problems, declarations } = fromForm(ACCT, form([["ou:XLM:0", "10"], ["on:XLM:0", ""], ["od:XLM:0", ""]]), Q);
    expect(problems[0]).toMatch(/XLM lot 1/);
    expect(declarations.opening).toEqual({});
  });
});

describe("problems on the sheet", () => {
  it("name lines as the holder sees them, not by operation id", async () => {
    const { humanise } = await import("./answers");
    expect(humanise(["Line 272902818988724225: say what was paid.", "In the answer for 272902818988724225, the naira paid must be a number."], [{ id: "272902818988724225", dir: "received", label: "Received Sat 18 Jul" }])).toEqual([
      "“Received Sat 18 Jul” (op 724225): say what was paid.",
      "In the answer for “Received Sat 18 Jul” (op 724225), the naira paid must be a number.",
    ]);
  });
});
