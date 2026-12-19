import Link from "next/link";
import site from "@/lib/site.json";
import { PlumbMark } from "./plumb-mark";

export function SiteHeader() {
  return (
    <header className="flex items-center justify-between gap-4">
      <Link href="/" className="flex min-h-11 items-center gap-2 font-display text-2xl leading-none">
        <PlumbMark className="h-6 w-auto" />
        {site.name}
      </Link>
      <p className="text-right font-mono text-label text-text-muted">
        <span className="max-[359px]:hidden">2026 · </span>
        <span className="whitespace-nowrap">NRS Circular 2026/21</span>
      </p>
    </header>
  );
}
