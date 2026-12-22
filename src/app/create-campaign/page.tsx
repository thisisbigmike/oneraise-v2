import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CreateCampaignPage } from "@/components/marketing/create-campaign-page";
import { getViewer } from "@/server/auth";
import { moneyIn, visitorMoney } from "@/server/money";
import { getCampaignWizardDraft } from "@/server/queries/creator";

export const metadata: Metadata = { title: "Start a campaign | OneRaise" };

export default async function CreateCampaign() {
  const viewer = await getViewer();
  // Campaigns belong to an account, so the builder asks for one first.
  if (!viewer) redirect("/signup?next=%2Fcreate-campaign&role=creator");
  if (viewer.role === "admin" && viewer.creatorId == null) redirect("/admin");
  const draft = await getCampaignWizardDraft(viewer.id);
  // The currencies they can type amounts in: theirs first, the dollar, and the one a saved draft was typed in.
  const theirs = await visitorMoney();
  const others = [...new Set(["USD", ...(draft ? [draft.currency] : [])])].filter((currency) => currency !== theirs.currency);
  const currencies = [theirs, ...(await Promise.all(others.map(moneyIn)))].flatMap((money) => (money ? [{ currency: money.currency, perUsd: money.perUsd }] : []));
  return <CreateCampaignPage initialDraft={draft} currencies={currencies} />;
}
