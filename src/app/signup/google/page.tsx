import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { GoogleSignUpView } from "@/components/auth/google-signup-view";
import { getViewer, visitorCountry } from "@/server/auth";
import { pendingSignUp } from "@/server/google";
import { getContextCampaign } from "@/server/queries/public";
import { campaignSlugFrom, homeFor } from "@/lib/roles";

export const metadata: Metadata = { title: "Finish creating your account | OneRaise" };

/** After Continue with Google, for a Google account with no OneRaise account yet. */
export default async function GoogleSignUpPage() {
  const viewer = await getViewer();
  if (viewer) redirect(homeFor(viewer.role));
  const pending = await pendingSignUp();
  if (!pending) redirect("/signup");

  const campaign = await getContextCampaign(campaignSlugFrom(pending.next));
  return (
    <GoogleSignUpView
      email={pending.email}
      firstName={pending.firstName}
      lastName={pending.lastName}
      initialRole={pending.role ?? (pending.next === "/create-campaign" ? "creator" : "donor")}
      country={await visitorCountry()}
      campaign={campaign}
      viewing={pending.next != null}
    />
  );
}
