import { NextResponse, type NextRequest } from "next/server";
import { SECRET_MARK, checkAddress } from "@/lib/statement";

// The address form's target. A valid address goes to its statement; anything else goes to the
// statement page too, which explains what's wrong and offers the form again.
export function GET(req: NextRequest) {
  const raw = (req.nextUrl.searchParams.get("a") ?? "").trim();
  const check = checkAddress(raw);
  const target = check.ok ? check.account : /^S[A-Z2-7]{55}$/i.test(raw) ? SECRET_MARK : raw.slice(0, 120) || "-";
  return NextResponse.redirect(new URL(`/s/${encodeURIComponent(target)}`, req.url), 303);
}
