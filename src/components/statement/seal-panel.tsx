// The statement's seal, as the holder left it: signed (and still this statement), signed for an earlier
// state of the account, or not signed, with the way in for the holder. Server-rendered.
import Link from "next/link";
import type { Seal, Statement } from "../../../engine/types";
import { utcStamp } from "@/lib/format";
import { SealDetails } from "./seal-form";

/** Lines only the holder can settle: transfers to or from another account, and the cost of holdings on 1 January. */
export function questionCount(s: Statement): number {
  return s.lines.filter((l) => l.kind === "sent" || l.kind === "received" || l.kind === "created").length;
}

function Answer({ account, label }: { account: string; label: string }) {
  return (
    <Link href={`/s/${account}/answer`} className="seal-link">
      {label}
    </Link>
  );
}

export function HolderSeal({ statement: s, seal, stale }: { statement: Statement; seal: Seal | null | "unread"; stale?: string }) {
  const n = questionCount(s);
  const held = s.opening?.filter((o) => o.stroops > 0n).length ?? 0;
  const ask = n || held ? "Hold this account? Answer and sign" : null;
  const what = [n ? `${n} transfers to or from other accounts` : "", held ? `the cost of ${held} holdings on 1 January` : ""].filter(Boolean).join(", and ");
  if (seal === "unread")
    return (
      <div className="seal" data-state="unsealed">
        <p className="seal-note">Plumb&rsquo;s seal contract on Stellar testnet didn&rsquo;t answer in time, so any answers the holder signed aren&rsquo;t applied here. Reload in a minute.</p>
      </div>
    );
  if (!seal)
    return (
      <div className="seal" data-state="unsealed">
        <p className="seal-head">Not signed by the account holder</p>
        <p className="seal-note">Computed from the chain alone. Only the holder can sign this statement, with the account&rsquo;s own key, and only they can answer what the chain doesn&rsquo;t show{what ? `: ${what}` : ""}.</p>
        {ask ? <Answer account={s.account} label={ask} /> : null}
      </div>
    );
  if (stale)
    return (
      <div className="seal" data-state="unsealed">
        <p className="seal-head">The holder&rsquo;s signed answers no longer fit</p>
        <p className="seal-note">
          Signed {utcStamp(seal.sealedAt)}, but: {stale} So this statement is computed without them.
        </p>
        <Answer account={s.account} label="Answer again and sign" />
      </div>
    );
  if (seal.fingerprint === s.fingerprint) return <SealDetails seal={seal} />;
  return (
    <SealDetails
      seal={seal}
      note={
        <>
          The holder&rsquo;s signed answers are applied to every line they answered. But the account has moved since they signed, so this statement&rsquo;s fingerprint isn&rsquo;t the sealed one: the sealed statement was the account as it stood then. <Answer account={s.account} label="Answer the new lines and sign again" />
        </>
      }
    />
  );
}
