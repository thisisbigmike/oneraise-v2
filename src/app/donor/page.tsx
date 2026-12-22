import type { Metadata } from "next";
import { DonorOverview } from "@/components/donor/donor-overview";
import { requireViewer } from "@/server/auth";
import { getDonorOverview } from "@/server/queries/donor";

export const metadata: Metadata = { title: "Overview | OneRaise" };

export default async function DonorPage({ searchParams }: { searchParams: Promise<{ picture?: string }> }) {
  const viewer = await requireViewer("/donor", ["donor", "creator"]);
  const { picture } = await searchParams;
  const data = await getDonorOverview(viewer);
  return (
    <DonorOverview
      account={{ initials: viewer.initials, photoUrl: viewer.photoUrl, name: viewer.displayName, roleLabel: viewer.roleLabel }}
      figures={data.figures}
      queue={data.queue}
      pledges={data.pledges}
      liveNow={data.liveNow}
      welcome={
        // Where a Google sign-in lands when it has just added one (auth/google/callback).
        picture === "google" && viewer.photoUrl
          ? "We added the picture from your Google account. It shows beside your name when you donate. You can change or remove it in Account settings."
          : null
      }
    />
  );
}
