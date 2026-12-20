import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { CampaignDetailView } from "@/components/campaign/campaign-detail-view";
import { getViewer } from "@/server/auth";
import { getCampaignMeta, getCampaignPage } from "@/server/queries/public";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const meta = await getCampaignMeta(slug);
  if (!meta) return {};
  return {
    title: `${meta.title} | OneRaise`,
    description: meta.summary,
    // A shared campaign link shows the campaign, with its own photo when it has one.
    // Setting openGraph here drops the root card, so it is named again as the fallback.
    openGraph: {
      type: "website",
      siteName: "OneRaise",
      title: meta.title,
      description: meta.summary,
      images: meta.hasImage
        ? [{ url: `/campaign-image/${slug}`, alt: meta.title }]
        : [{ url: "/opengraph-image", width: 1200, height: 630, alt: "OneRaise: money follows the work." }],
    },
  };
}

export default async function CampaignDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const page = await getCampaignPage(slug, await getViewer());
  if (!page) notFound();
  return <CampaignDetailView detail={page.detail} viewer={page.viewerState} />;
}
