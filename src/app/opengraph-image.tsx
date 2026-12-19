import { ImageResponse } from "next/og";
import site from "@/lib/site.json";

// The link preview on X, Discord and Telegram, and the gallery thumbnail.
// Once the signature component exists, draw it here too: one world on every surface.
export const alt = `${site.name}: ${site.thesis}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 72,
          background: site.themeColor,
          color: "#f2efe6",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 18, fontSize: 44 }}>
          <svg width="24" height="48" viewBox="0 0 14 28">
            <line x1="7" y1="0" x2="7" y2="15" stroke="#f2efe6" strokeWidth="1.5" />
            <path d="M7 28 1 18.5 3 14.5h8l2 4Z" fill="#e1b767" />
          </svg>
          {site.name}
        </div>
        <div style={{ fontSize: 62, lineHeight: 1.1 }}>{site.thesis}</div>
      </div>
    ),
    size,
  );
}
