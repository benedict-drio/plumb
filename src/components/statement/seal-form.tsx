"use client";

// The statement's one action: seal its fingerprint on Stellar testnet (D-006). What it shows after
// sealing is the value the contract holds, read back, plus the transaction that wrote it.
import { useActionState } from "react";
import type { Seal } from "../../../engine/types";
import { utcStamp } from "@/lib/format";

export type SealState =
  | { status: "unsealed" }
  | { status: "sealed"; seal: Seal; already: boolean }
  | { status: "error"; message: string };

const EXPLORER = "https://stellar.expert/explorer/testnet";

function short(s: string): string {
  return `${s.slice(0, 6)}…${s.slice(-4)}`;
}

export function SealDetails({ seal, already }: { seal: Seal; already?: boolean }) {
  return (
    <div className="seal" data-state="sealed" data-fresh={already === false || undefined} role="status">
      <p className="seal-head">
        <span className="seal-mark" aria-hidden="true" />
        {already === false ? "Sealed just now on Stellar testnet" : "Sealed on Stellar testnet"}
      </p>
      <p className="seal-meta">
        testnet ledger {seal.ledger.toLocaleString("en-US")} · {utcStamp(seal.sealedAt)} ·{" "}
        <a className="src-link" href={`${EXPLORER}/contract/${seal.contract}`} rel="noreferrer" target="_blank">
          contract {short(seal.contract)}
        </a>
        {seal.tx ? (
          <>
            {" · "}
            <a className="src-link" href={`${EXPLORER}/tx/${seal.tx}`} rel="noreferrer" target="_blank">
              tx {short(seal.tx)}
            </a>
          </>
        ) : null}
      </p>
      <p className="seal-note">
        Read back from Plumb&rsquo;s contract, which holds this statement&rsquo;s fingerprint and when it was sealed. A seal can&rsquo;t be changed or overwritten. The test network is Stellar&rsquo;s public network for trials.
      </p>
    </div>
  );
}

export function SealForm({
  account,
  fingerprint,
  action,
}: {
  account: string;
  fingerprint: string;
  action: (prev: SealState, form: FormData) => Promise<SealState>;
}) {
  const [state, run, pending] = useActionState(action, { status: "unsealed" });
  if (state.status === "sealed") return <SealDetails seal={state.seal} already={state.already} />;
  return (
    <form action={run} className="seal" data-state="unsealed">
      <input type="hidden" name="account" value={account} />
      <input type="hidden" name="fingerprint" value={fingerprint} />
      <div className="seal-row">
        <button type="submit" className="seal-btn" disabled={pending} aria-describedby="seal-why">
          {pending ? "Sealing on testnet…" : "Seal this statement"}
        </button>
        <p id="seal-why" className="seal-note">
          Writes its fingerprint to Plumb&rsquo;s contract on Stellar testnet, Stellar&rsquo;s public network for trials, so anyone handed this statement can check it&rsquo;s the one Plumb computed.
        </p>
      </div>
      <p className="seal-error" role="alert" aria-live="polite">
        {state.status === "error" ? state.message : null}
      </p>
    </form>
  );
}
