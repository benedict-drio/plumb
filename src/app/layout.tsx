import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, Newsreader, Public_Sans } from "next/font/google";
import site from "@/lib/site.json";
import "./globals.css";

// Absolute URLs for the link-preview image: production, each Vercel preview, and locally.
const host =
  process.env.VERCEL_ENV === "production" ? process.env.VERCEL_PROJECT_PRODUCTION_URL : process.env.VERCEL_URL;
const origin = host ? `https://${host}` : `http://localhost:${process.env.PORT ?? 3000}`;

// Each of these three draws the naira sign (U+20A6); Instrument Serif/Sans and JetBrains Mono don't (D-007).
// latin-ext carries U+20A6.
const display = Newsreader({ style: ["normal", "italic"], axes: ["opsz"], subsets: ["latin", "latin-ext"], variable: "--font-newsreader" });
const text = Public_Sans({ subsets: ["latin", "latin-ext"], variable: "--font-public-sans" });
const mono = IBM_Plex_Mono({ weight: ["400", "500"], subsets: ["latin", "latin-ext"], variable: "--font-plex-mono" });

export const metadata: Metadata = {
  metadataBase: new URL(origin),
  title: `${site.name} · ${site.thesis}`,
  description: site.thesis,
  openGraph: { title: site.name, description: site.thesis, type: "website" },
  twitter: { card: "summary_large_image", title: site.name, description: site.thesis },
};

export const viewport: Viewport = { themeColor: site.themeColor };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${display.variable} ${text.variable} ${mono.variable}`}>
      <body className="antialiased">{children}</body>
    </html>
  );
}
