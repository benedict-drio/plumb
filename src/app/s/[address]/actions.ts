"use server";

import { sealConfig, writeSeal } from "@/lib/seal";
import { checkAddress, getStatement } from "@/lib/statement";
import type { SealState } from "@/components/statement/seal-form";

// The server recomputes the statement and seals the fingerprint it computed itself; the browser's
// copy of the fingerprint is only used to check the reader is looking at the same statement.
export async function sealStatement(_prev: SealState, form: FormData): Promise<SealState> {
  const account = String(form.get("account") ?? "");
  const shown = String(form.get("fingerprint") ?? "");
  const check = checkAddress(account);
  if (!check.ok) return { status: "error", message: check.message };

  const cfg = sealConfig();
  if (!cfg) return { status: "error", message: "Sealing isn't configured on this deployment." };

  try {
    const r = await getStatement(check.account);
    if (!r.ok) return { status: "error", message: r.message };
    if (r.statement.fingerprint !== shown) {
      return { status: "error", message: "The account's history changed since this page was read, so its fingerprint did too. Reload the page to seal the current statement." };
    }
    const out = await writeSeal(cfg, r.statement.fingerprint, r.statement.account, r.statement.year);
    if (!out.ok) return { status: "error", message: out.message };
    return { status: "sealed", seal: out.seal, already: out.already };
  } catch (e) {
    console.error("seal failed", e);
    return { status: "error", message: "Stellar testnet didn't confirm the seal in time. Reload in a minute: if it went through, the page shows it; if not, seal again." };
  }
}
