// The statement's fingerprint: sha256 over a canonical JSON form (keys sorted, bigints as strings).
// When and at which ledger it was read are excluded, so the same history read twice gives the same fingerprint.

const VOLATILE = new Set(["readAt", "readLedger", "fingerprint"]);

export function canonical(v: unknown): string {
  if (typeof v === "bigint") return JSON.stringify(v.toString());
  if (v === null || typeof v !== "object") return JSON.stringify(v ?? null);
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  const o = v as Record<string, unknown>;
  return `{${Object.keys(o)
    .filter((k) => o[k] !== undefined && !VOLATILE.has(k))
    .sort()
    .map((k) => `${JSON.stringify(k)}:${canonical(o[k])}`)
    .join(",")}}`;
}

export async function fingerprint(statement: unknown): Promise<string> {
  const bytes = new TextEncoder().encode(canonical(statement));
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
