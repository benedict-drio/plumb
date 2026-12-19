// The only way to make a naira Figure. A traced figure needs a source; a flagged one needs a flag.
// This is the thesis in code: no naira value exists without its trace or its flag.
import type { Figure, Flag, Source } from "./types.ts";

export function traced(kobo: bigint, sources: readonly [Source, ...Source[]]): Figure {
  if (sources.length === 0) throw new TypeError("a traced figure needs a source");
  return { kind: "traced", kobo, sources };
}

export function flagged(kobo: bigint | null, flags: readonly [Flag, ...Flag[]], sources: readonly Source[] = []): Figure {
  if (flags.length === 0) throw new TypeError("a flagged figure needs a flag");
  return { kind: "flagged", kobo, sources, flags };
}

/** Traced if no flags, otherwise flagged: the value keeps its sources either way. */
export function figure(kobo: bigint | null, sources: readonly Source[], flags: readonly Flag[]): Figure {
  if (flags.length) return flagged(kobo, flags as [Flag, ...Flag[]], sources);
  if (kobo === null) throw new TypeError("a figure with no value must carry a flag");
  if (!sources.length) throw new TypeError("a figure with no flag must carry a source");
  return traced(kobo, sources as [Source, ...Source[]]);
}
