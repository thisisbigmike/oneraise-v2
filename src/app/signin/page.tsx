import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SignInView } from "@/components/auth/signin-view";
import { getViewer, safeNext } from "@/server/auth";
import { getContextCampaign } from "@/server/queries/public";
import { googleEnabled } from "@/server/google";
import { campaignSlugFrom, homeFor } from "@/lib/roles";

/** Why /auth/google/callback sent someone back here. */
const GOOGLE_ERRORS: Record<string, string> = {
  cancelled: "Google sign-in was cancelled. Try again, or use your email and password.",
  failed: "Google sign-in didn't go through. Try again.",
  unverified: "Google hasn't verified that account's email, so it can't be used to sign in here.",
  suspended: "This account is suspended. Contact support to have it reviewed.",
  "other-account": "This OneRaise account is linked to a different Google account. Use that one, or your email and password.",
  off: "Google sign-in isn't available right now. Use your email and password.",
};

export const metadata: Metadata = { title: "Sign in | OneRaise" };

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; unlocked?: string; reset?: string; google?: string }>;
}) {
  const params = await searchParams;
  const next = safeNext(params.next);
  const viewer = await getViewer();
  if (viewer) redirect(next ?? homeFor(viewer.role));

  const campaign = await getContextCampaign(campaignSlugFrom(next));
  const notice = params.unlocked
    ? "Your account is unlocked. Sign in with your password."
    : null;
  return (
    <SignInView
      next={next}
      campaign={campaign}
      notice={notice}
      googleError={(params.google && GOOGLE_ERRORS[params.google]) || null}
      google={googleEnabled()}
      demoHint={process.env.NODE_ENV !== "production"}
    />
  );
}
