"use client";

// Copies a value the reader needs whole (an address, a fingerprint). Without JavaScript the value is
// still on the page to select; the button only shows once it can work.
import { useState, useSyncExternalStore } from "react";

const noSubscribe = () => () => {};

export function CopyButton({ value, label }: { value: string; label: string }) {
  // false on the server and in the first paint, true once the browser can copy.
  const ready = useSyncExternalStore(noSubscribe, () => !!navigator.clipboard, () => false);
  const [done, setDone] = useState<"copied" | "failed" | null>(null);
  // Until it can copy, the button holds its place (so nothing shifts when it appears) but is invisible and inert.
  return (
    <button
      type="button"
      className="copy-btn"
      aria-label={`Copy ${label}`}
      disabled={!ready}
      aria-hidden={!ready || undefined}
      tabIndex={ready ? undefined : -1}
      style={ready ? undefined : { visibility: "hidden" }}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setDone("copied");
        } catch {
          setDone("failed");
        }
        setTimeout(() => setDone(null), 2000);
      }}
    >
      <span aria-live="polite">{done === "copied" ? "Copied" : done === "failed" ? "Select it instead" : "Copy"}</span>
    </button>
  );
}
