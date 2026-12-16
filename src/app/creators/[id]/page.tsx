import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getCreatorProfile } from "@/server/queries/public";
import { CreatorProfileView } from "@/components/creator/creator-profile-view";
import { getViewer } from "@/server/auth";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id: rawId } = await params;
  const profile = await getCreatorProfile(Number(rawId));
  return profile ? { title: `${profile.name} | OneRaise`, description: profile.bio || `Campaigns by ${profile.name}` } : {};
}

export default async function CreatorProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id: rawId } = await params;
  const id = Number(rawId);
  if (!Number.isSafeInteger(id) || id < 1) notFound();
  const profile = await getCreatorProfile(id);
  if (!profile) notFound();
  const viewer = await getViewer();
  return <CreatorProfileView profile={profile} isOwner={viewer?.creatorId === id} />;
}
