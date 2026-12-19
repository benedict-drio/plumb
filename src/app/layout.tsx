import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, Public_Sans } from "next/font/google";
import localFont from "next/font/local";
import site from "@/lib/site.json";
import "./globals.css";

// Absolute URLs for the link-preview image: production, each Vercel preview, and locally.
const host =
  process.env.VERCEL_ENV === "production" ? process.env.VERCEL_PROJECT_PRODUCTION_URL : process.env.VERCEL_URL;
const origin = host ? `https://${host}` : `http://localhost:${process.env.PORT ?? 3000}`;

// Each of these three draws the naira sign (U+20A6); Instrument Serif/Sans and JetBrains Mono don't (D-007).
// For the Google-hosted two, latin-ext carries U+20A6.
// Newsreader is self-hosted, instanced at the one weight used (400) and subset to the characters the site
// sets, ₦ included; the upright keeps its optical-size axis. 59 KB preloaded instead of the 460 KB the
// Google build preloaded (D-019). The italic sets one word of the home headline, so it's its own small
// file at opsz 48 and isn't preloaded. Sources: google/fonts ofl/newsreader, OFL (assets/fonts/OFL-Newsreader.txt).
const display = localFont({
  src: "../../assets/fonts/Newsreader-Upright-w400.woff2",
  weight: "400",
  style: "normal",
  variable: "--font-newsreader",
  adjustFontFallback: "Times New Roman",
});
const displayItalic = localFont({
  src: "../../assets/fonts/Newsreader-Italic-w400-opsz48.woff2",
  weight: "400",
  style: "italic",
  variable: "--font-newsreader-italic",
  preload: false,
  adjustFontFallback: "Times New Roman",
});
const text = Public_Sans({ subsets: ["latin", "latin-ext"], variable: "--font-public-sans" });
// The fallback is a real monospace, not size-adjusted Arial: Plex Mono advances 0.6 em a character, like
// Menlo, SF Mono and Android's monospace, so a 56-character address keeps its width (and its line) while
// the font loads (D-019).
const mono = IBM_Plex_Mono({
  weight: ["400", "500"],
  subsets: ["latin", "latin-ext"],
  variable: "--font-plex-mono",
  adjustFontFallback: false,
  fallback: ["ui-monospace", "SFMono-Regular", "Menlo", "Consolas", "monospace"],
});

export const metadata: Metadata = {
  metadataBase: new URL(origin),
  title: `${site.name} · ${site.thesis}`,
  description: site.thesis,
  openGraph: { title: `${site.name} · ${site.product}`, description: site.thesis, type: "website" },
  twitter: { card: "summary_large_image", title: `${site.name} · ${site.product}`, description: site.thesis },
};

export const viewport: Viewport = { themeColor: site.themeColor };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${display.variable} ${displayItalic.variable} ${text.variable} ${mono.variable}`}>
      <body className="antialiased">{children}</body>
    </html>
  );
}
