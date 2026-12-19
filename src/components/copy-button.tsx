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
      {/* The name starts with the visible word, so a voice-control user can say what they see. */}
      <span aria-live="polite">
        {done === "failed" ? (
          "Select it instead"
        ) : (
          <>
            {done === "copied" ? "Copied" : "Copy"}
            <span className="sr-only"> the {label}</span>
          </>
        )}
      </span>
    </button>
  );
}
