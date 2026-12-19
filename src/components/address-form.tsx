// Works without JavaScript: a GET to /go, which validates and redirects to the statement.
export function AddressForm({ defaultValue = "", label = "Read 2026" }: { defaultValue?: string; label?: string }) {
  return (
    <form action="/go" method="get" className="grid max-w-[32rem] gap-2 sm:grid-cols-[1fr_auto]">
      <label className="sr-only" htmlFor="address">
        Stellar account address (G… or M…)
      </label>
      <input
        id="address"
        name="a"
        required
        defaultValue={defaultValue}
        placeholder="G… Stellar address"
        autoComplete="off"
        spellCheck={false}
        autoCapitalize="characters"
        className="min-h-12 rounded border border-border bg-surface-raised px-3.5 font-mono text-text placeholder:text-text-muted"
      />
      <button type="submit" className="min-h-12 rounded bg-traced px-6 font-semibold text-on-traced active:translate-y-px">
        {label}
      </button>
    </form>
  );
}
