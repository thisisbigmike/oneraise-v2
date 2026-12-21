import type { NextRequest } from "next/server";
import { redirect } from "next/navigation";
import { safeNext } from "@/server/auth";
import { googleAuthorizeUrl, googleEnabled } from "@/server/google";

export const dynamic = "force-dynamic";

/** Starts Sign in with Google (src/server/google.ts); the buttons on /signin and /signup link here. */
export async function GET(request: NextRequest) {
  if (!googleEnabled()) redirect("/signin?google=off");
  const params = request.nextUrl.searchParams;
  const role = params.get("role") === "creator" ? "creator" : params.get("role") === "donor" ? "donor" : null;
  redirect(await googleAuthorizeUrl(request.nextUrl.origin, safeNext(params.get("next")), role));
}
