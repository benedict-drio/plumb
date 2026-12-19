import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import site from "@/lib/site.json";

// The link preview on X, Discord and Telegram, and the gallery thumbnail: the home page's claim in its
// own type, with "flagged" in flagging tape and a plumb line that ends at a brass bob.
// Fonts (OFL, licences beside them in assets/fonts): Newsreader from google/fonts, instanced at opsz 48,
// weight 400 and subset to Latin plus the naira sign; IBM Plex Mono Regular, unmodified.
export const alt = `${site.name}: ${site.thesis}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// globals.css tokens, converted from OKLCH (ImageResponse doesn't read oklch()).
const ink = { surface: site.themeColor, text: "#f0eee9", muted: "#a6abb1", divider: "#383e43", traced: "#e1b767", flagged: "#ff7748" };

const font = (file: string) => readFile(join(process.cwd(), "assets/fonts", file));

export default async function Image() {
  const [serif, italic, mono] = await Promise.all([
    font("Newsreader-og.ttf"),
    font("Newsreader-Italic-og.ttf"),
    font("IBMPlexMono-Regular.ttf"),
  ]);
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          padding: "64px 72px",
          background: ink.surface,
          color: ink.text,
          fontFamily: "Newsreader",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16, fontSize: 40 }}>
            <svg width="20" height="40" viewBox="0 0 14 28">
              <line x1="7" y1="0" x2="7" y2="15" stroke={ink.text} strokeWidth="1.5" />
              <path d="M7 28 1 18.5 3 14.5h8l2 4Z" fill={ink.traced} />
            </svg>
            {site.name}
          </div>
          {/* ImageResponse lays out every element as a flex box, so the claim wraps word by word. */}
          <div style={{ display: "flex", flexWrap: "wrap", columnGap: 15, fontSize: 64, lineHeight: 1.08, letterSpacing: -0.5, maxWidth: 960 }}>
            {site.thesis.split(" ").map((w, i) =>
              w.startsWith("flagged") ? (
                <span key={i} style={{ display: "flex" }}>
                  <span style={{ fontStyle: "italic", color: ink.flagged }}>flagged</span>
                  {w.slice("flagged".length)}
                </span>
              ) : (
                <span key={i}>{w}</span>
              ),
            )}
          </div>
          <div style={{ display: "flex", fontFamily: "Plex Mono", fontSize: 22, color: ink.muted, gap: 14 }}>
            <span>Stellar mainnet</span>
            <span style={{ color: ink.divider }}>/</span>
            <span>NRS Information Circular 2026/21</span>
          </div>
        </div>
        {/* The plumb line: from the top edge to a bob just above the foot line. */}
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: 40, marginTop: -64 }}>
          <div style={{ width: 2, flex: 1, background: ink.text, opacity: 0.55 }} />
          <svg width="28" height="56" viewBox="0 0 14 28" style={{ marginTop: -4 }}>
            <path d="M7 28 1 18.5 3 14.5h8l2 4Z" fill={ink.traced} />
            <line x1="7" y1="0" x2="7" y2="15" stroke={ink.text} strokeOpacity="0.55" strokeWidth="1" />
          </svg>
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "Newsreader", data: serif, style: "normal", weight: 400 },
        { name: "Newsreader", data: italic, style: "italic", weight: 400 },
        { name: "Plex Mono", data: mono, style: "normal", weight: 400 },
      ],
    },
  );
}
