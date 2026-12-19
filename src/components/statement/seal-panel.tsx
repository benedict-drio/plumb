// Server side of the seal: reads the contract for this statement's fingerprint, then shows the seal
// or offers to write it. Streams after the statement, so a slow testnet never holds the figures back.
import { cacheLife } from "next/cache";
import type { Seal } from "../../../engine/types";
import { readSeal, sealConfig } from "@/lib/seal";
import { sealStatement } from "@/app/s/[address]/actions";
import { SealDetails, SealForm } from "./seal-form";

export type Read = { ok: true; seal: Seal | null } | { ok: false };

/** The contract's seal for a fingerprint, read through a short cache; `ok: false` when the contract didn't answer. */
export async function cachedSeal(contractId: string, fingerprint: string): Promise<Read> {
  "use cache";
  cacheLife("seconds");
  try {
    return { ok: true, seal: await readSeal({ contractId, secret: null }, fingerprint) };
  } catch (e) {
    console.error("seal read failed", e);
    return { ok: false };
  }
}

export async function SealPanel({ account, fingerprint }: { account: string; fingerprint: string }) {
  const cfg = sealConfig();
  if (!cfg) return null;
  const read = await cachedSeal(cfg.contractId, fingerprint);
  if (read.ok && read.seal) return <SealDetails seal={read.seal} />;
  if (!cfg.secret) {
    return (
      <p className="seal seal-note" data-state="unsealed">
        {read.ok ? "Not sealed: this deployment reads seals but can't write them." : "The seal contract on Stellar testnet didn't answer, so this statement's seal can't be shown right now."}
      </p>
    );
  }
  return <SealForm account={account} fingerprint={fingerprint} action={sealStatement} />;
}

export function SealPending() {
  return (
    <p className="seal seal-note" data-state="checking" aria-busy="true">
      Checking Plumb&rsquo;s seal contract on Stellar testnet…
    </p>
  );
}
