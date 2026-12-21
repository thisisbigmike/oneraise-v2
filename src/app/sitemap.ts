import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { campaignsWhere } from "@/server/domain";
import { SITE_URL } from "@/lib/site";

const PAGES = ["/", "/discover", "/how-escrow-works", "/escrow-and-refund-policy", "/payout-terms", "/guidelines", "/contact", "/terms", "/privacy", "/cookies"];

/** Every public page, plus each published campaign and the creators behind them, read live from the database. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  const campaigns = await campaignsWhere("c.status NOT IN ('draft', 'taken_down')");
  const creators = new Map<number, number>();
  for (const c of campaigns) creators.set(c.creator_id, Math.max(creators.get(c.creator_id) ?? 0, c.launched_at ?? c.created_at));
  return [
    ...PAGES.map((path) => ({ url: `${SITE_URL}${path}`, changeFrequency: path === "/discover" ? ("daily" as const) : ("monthly" as const), priority: path === "/" ? 1 : 0.6 })),
    ...campaigns.map((c) => ({
      url: `${SITE_URL}/campaigns/${encodeURIComponent(c.slug)}`,
      lastModified: new Date(c.launched_at ?? c.created_at),
      changeFrequency: "daily" as const,
      priority: 0.8,
    })),
    ...[...creators].map(([id, latest]) => ({ url: `${SITE_URL}/creators/${id}`, lastModified: new Date(latest), changeFrequency: "weekly" as const, priority: 0.5 })),
  ];
}
