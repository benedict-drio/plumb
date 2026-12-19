// A seal as the contract holds it: the account holder's signature over a statement's fingerprint, with
// the answers it was computed from (D-022). What it shows is the value read back from the contract, plus
// the transaction that wrote it when this page wrote it.
import type { Seal } from "../../../engine/types";
import { utcStamp } from "@/lib/format";

const EXPLORER = "https://stellar.expert/explorer/testnet";

export const short = (s: string) => `${s.slice(0, 6)}…${s.slice(-4)}`;

export function SealDetails({ seal, already, note }: { seal: Seal; already?: boolean; note?: React.ReactNode }) {
  return (
    <div className="seal" data-state="sealed" data-fresh={already === false || undefined} role="status">
      <p className="seal-head">
        <span className="seal-mark" aria-hidden="true" />
        {already === false ? "Signed by the account holder just now" : "Signed by the account holder"}
      </p>
      <p className="seal-meta">
        sealed on Stellar testnet · ledger {seal.ledger.toLocaleString("en-US")} · {utcStamp(seal.sealedAt)} ·{" "}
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
        {note ?? (
          <>
            The holder signed this statement&rsquo;s fingerprint with the account&rsquo;s own key, and the contract keeps it with the answers it was computed from. Nobody else can seal in this account&rsquo;s name, and a seal can&rsquo;t be changed. The test network is Stellar&rsquo;s public network for trials.
          </>
        )}
      </p>
    </div>
  );
}
