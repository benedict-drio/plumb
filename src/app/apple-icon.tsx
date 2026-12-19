import { ImageResponse } from "next/og";

// The home-screen icon: the same mark as icon.svg, drawn larger.
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#16191d" }}>
        <svg width="84" height="168" viewBox="0 0 14 28">
          <line x1="7" y1="0.5" x2="7" y2="15" stroke="#f2efe6" strokeWidth="1.4" />
          <path d="M7 27.5 1 18.5 3 14.5h8l2 4Z" fill="#e1b767" />
        </svg>
      </div>
    ),
    size,
  );
}
