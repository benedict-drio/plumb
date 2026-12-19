"use server";

import { canonical } from "../../../../engine/fingerprint";
import { DeclarationError, encode, isEmpty, parse } from "../../../../engine/declare";
import type { Seal } from "../../../../engine/types";
import { fromForm, humanise, type Question } from "@/lib/answers";
import { prepareSeal, submitSeal } from "@/lib/seal";
import { checkAddress, getStatement } from "@/lib/statement";

export type Summary = { lines: number; answered: number; flagged: number; disposals: number; gainsComputed: number; netGainKobo: string; unknownGains: number };

export type DraftState =
  | { status: "idle" }
  | { status: "problems"; problems: string[] }
  | { status: "draft"; declarations: string; fingerprint: string; summary: Summary; xdr: string }
  | { status: "already"; declarations: string; fingerprint: string; summary: Summary; seal: Seal }
  | { status: "error"; message: string };

// The server computes the statement with the holder's answers, then prepares the seal transaction for
// the holder to sign. Nothing is written: only the holder's signature can seal (D-022).
export async function draftAnswers(_prev: DraftState, form: FormData): Promise<DraftState> {
  const check = checkAddress(String(form.get("account") ?? ""));
  if (!check.ok) return { status: "error", message: check.message };
  let questions: Question[];
  try {
    questions = JSON.parse(String(form.get("questions") ?? "[]"));
  } catch {
    return { status: "error", message: "The sheet is out of date. Reload it and answer again." };
  }
  const { declarations, problems } = fromForm(check.account, form, questions);
  if (problems.length) return { status: "problems", problems: humanise(problems, questions) };
  if (isEmpty(declarations)) return { status: "problems", problems: ["Answer at least one line, or give the cost of a holding on 1 January, before signing."] };
  let decl;
  try {
    decl = parse(canonical(declarations));
  } catch (e) {
    return { status: "problems", problems: humanise([e instanceof DeclarationError ? e.message : "These answers can't be read."], questions) };
  }
  try {
    const r = await getStatement(check.account, decl);
    if (!r.ok) return r.code === "invalid-answers" ? { status: "problems", problems: humanise(r.message.split(/(?<=\.) (?=[A-Z0-9])/), questions) } : { status: "error", message: r.message };
    const s = r.statement;
    const disposals = s.lines.filter((l) => l.treatment === "disposal").length;
    const summary: Summary = {
      lines: s.totals.lines,
      answered: Object.keys(decl.answers).length,
      flagged: s.totals.flagged - s.totals.declared,
      disposals,
      gainsComputed: disposals - s.totals.unknownGains,
      netGainKobo: (s.totals.gainsKobo + s.totals.lossesKobo).toString(),
      unknownGains: s.totals.unknownGains,
    };
    const json = canonical(decl);
    const p = await prepareSeal(check.account, s.fingerprint, encode(decl));
    if (!p.ok) return { status: "error", message: p.message };
    if ("already" in p) return { status: "already", declarations: json, fingerprint: s.fingerprint, summary, seal: p.already };
    return { status: "draft", declarations: json, fingerprint: s.fingerprint, summary, xdr: p.xdr };
  } catch (e) {
    console.error("draft failed", e);
    return { status: "error", message: "Stellar testnet didn't answer while preparing the seal. Nothing was written; try again in a minute." };
  }
}

export type SealState = { status: "idle" } | { status: "sealed"; seal: Seal; already: boolean } | { status: "error"; message: string };

/** Sends the seal transaction the holder signed, after checking it seals exactly these answers, and reads the seal back. */
export async function sealAnswers(_prev: SealState, form: FormData): Promise<SealState> {
  const check = checkAddress(String(form.get("account") ?? ""));
  if (!check.ok) return { status: "error", message: check.message };
  const signed = String(form.get("signed") ?? "").trim();
  if (!signed) return { status: "error", message: "Paste the signed transaction XDR first." };
  let decl;
  try {
    decl = parse(String(form.get("declarations") ?? ""));
  } catch (e) {
    return { status: "error", message: e instanceof DeclarationError ? e.message : "These answers can't be read." };
  }
  try {
    const r = await getStatement(check.account, decl);
    if (!r.ok) return { status: "error", message: r.message };
    const out = await submitSeal(signed, check.account, r.statement.fingerprint, encode(decl));
    if (!out.ok) return { status: "error", message: out.message };
    return { status: "sealed", seal: out.seal, already: out.already };
  } catch (e) {
    console.error("seal failed", e);
    return { status: "error", message: "Stellar testnet didn't confirm the seal in time. Reload the statement in a minute: if it went through, the statement shows it; if not, sign again." };
  }
}
