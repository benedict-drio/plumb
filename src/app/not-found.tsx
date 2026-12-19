import Link from "next/link";
import { AddressForm } from "@/components/address-form";
import { SiteHeader } from "@/components/site-header";
import site from "@/lib/site.json";

export const metadata = { title: `No page here · ${site.name}` };

export default function NotFound() {
  return (
    <main className="mx-auto box-content max-w-doc px-4 py-8 sm:px-8 sm:py-12">
      <SiteHeader />
      <div className="mt-10 max-w-[40rem]">
        <h1 className="font-display text-h1">No page here.</h1>
        <p className="mt-3 text-text-muted">To read an account&rsquo;s 2026 statement, paste its address.</p>
        <div className="mt-6">
          <AddressForm />
        </div>
        <Link href="/" className="mt-6 inline-flex min-h-11 items-center underline decoration-border underline-offset-4 hover:decoration-traced">
          Back to {site.name}
        </Link>
      </div>
    </main>
  );
}
