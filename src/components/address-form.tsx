"use client";

// Works without JavaScript: a GET to /go, which validates and redirects to the statement. With
// JavaScript, a pasted secret key is stopped here, before it can reach a URL, and the button says the
// statement is being read.
import { useId, useState } from "react";

const SECRET = /^S[A-Z2-7]{55}$/i;

export function AddressForm({ defaultValue = "", label = "Read the 2026 statement", problem }: { defaultValue?: string; label?: string; problem?: string }) {
  const id = useId();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const message = error ?? problem ?? null;
  return (
    <form
      action="/go"
      method="get"
      className="grid max-w-[38rem] gap-2 sm:grid-cols-[minmax(14rem,1fr)_auto]"
      onSubmit={(e) => {
        const input = e.currentTarget.elements.namedItem("a") as HTMLInputElement;
        if (SECRET.test(input.value.trim())) {
          e.preventDefault();
          input.value = "";
          setError("That's a secret key, which signs for the account: never paste it anywhere. Plumb needs the public address, which starts with G.");
          input.focus();
          return;
        }
        setError(null);
        setPending(true);
      }}
    >
      <label className="sr-only" htmlFor={`${id}-a`}>
        Stellar account address (G… or M…)
      </label>
      <input
        id={`${id}-a`}
        name="a"
        required
        defaultValue={defaultValue}
        placeholder="G… Stellar address"
        autoComplete="off"
        spellCheck={false}
        autoCapitalize="characters"
        aria-invalid={message ? true : undefined}
        aria-describedby={message ? `${id}-msg` : undefined}
        onInput={() => setError(null)}
        className="min-h-12 rounded border border-border bg-surface-raised px-3.5 font-mono text-text placeholder:text-text-muted"
      />
      <button type="submit" aria-disabled={pending || undefined} className="min-h-12 rounded bg-traced px-6 font-semibold text-on-traced transition-transform duration-160 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] aria-disabled:cursor-progress aria-disabled:opacity-80">
        {pending ? "Reading…" : label}
      </button>
      {message ? (
        <p id={`${id}-msg`} role="alert" className="text-small text-text sm:col-span-2">
          {message}
        </p>
      ) : null}
    </form>
  );
}
