import { ImageResponse } from "next/og";
import { get } from "@vercel/blob";
import { OG, OG_SIZE, OgBrand, ogFonts } from "@/components/og/og-parts";
import { campaignBySlug, milestonesByCampaign } from "@/server/domain";
import { usd } from "@/lib/format";

/*
 * The card for a shared campaign link: its photo, title, creator and how far
 * the funding has got. Regenerated at most hourly, since the figures move.
 */

export const alt = "A OneRaise campaign: its title, creator and funding progress";
export const size = OG_SIZE;
export const contentType = "image/png";
export const revalidate = 3600;

/** The campaign photo as a data URL ImageResponse can draw, or null. */
async function photo(pathname: string | null): Promise<string | null> {
  if (!pathname) return null;
  const file = await get(pathname, { access: "private" }).catch(() => null);
  if (!file || file.statusCode !== 200 || !/^image\/(jpeg|png)$/.test(file.blob.contentType)) return null;
  const bytes = Buffer.from(await new Response(file.stream).arrayBuffer());
  return `data:${file.blob.contentType};base64,${bytes.toString("base64")}`;
}

const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const c = await campaignBySlug((await params).slug);
  const fonts = await ogFonts();
  // Drafts and taken-down campaigns aren't public; their card shows only the brand.
  if (!c || c.status === "draft" || c.status === "taken_down") {
    return new ImageResponse(
      (
        <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: OG.canvas }}>
          <OgBrand height={110} />
        </div>
      ),
      { ...size, fonts },
    );
  }

  const [image, stages] = await Promise.all([photo(c.image_path), milestonesByCampaign([c.id]).then((m) => m.get(c.id) ?? [])]);
  const released = stages.filter((s) => s.state === "released").length;
  const percent = c.goal > 0 ? Math.min(100, Math.round((c.raised / c.goal) * 100)) : 0;
  const textWidth = image ? 640 : 1056;

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: OG.canvas, color: OG.ink, fontFamily: "Inter" }}>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "56px 56px 60px 72px", width: textWidth + 128 }}>
          <OgBrand height={50} />

          <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <div style={{ display: "flex", fontFamily: "Fraunces", fontSize: image ? 56 : 66, lineHeight: 1.08, letterSpacing: "-0.02em", maxWidth: textWidth }}>
              {clip(c.title, image ? 72 : 90)}
            </div>
            <div style={{ display: "flex", fontSize: 24, color: OG.inkMuted, maxWidth: textWidth }}>
              {clip(`by ${c.creator_name} · ${c.location}`, 70)}
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: 14 }}>
              <div style={{ display: "flex", fontSize: 50, fontWeight: 600, lineHeight: 1 }}>{usd(c.raised)}</div>
              <div style={{ display: "flex", fontSize: 24, color: OG.inkMuted }}>{`raised of ${usd(c.goal)}`}</div>
            </div>
            <div style={{ display: "flex", width: textWidth, height: 14, borderRadius: 999, background: OG.hairline }}>
              <div style={{ display: "flex", width: `${Math.max(percent, 2)}%`, height: 14, borderRadius: 999, background: OG.lime }} />
            </div>
            <div style={{ display: "flex", gap: 12, fontSize: 20, fontWeight: 600 }}>
              <div style={{ display: "flex", padding: "8px 14px", borderRadius: 999, background: OG.surface, border: `1.5px solid ${OG.hairline}`, color: OG.lime }}>
                {c.escrow ? `${released} of ${stages.length} ${stages.length === 1 ? "stage" : "stages"} released` : "Paid straight to the creator"}
              </div>
              <div style={{ display: "flex", padding: "8px 14px", borderRadius: 999, background: OG.surface, border: `1.5px solid ${OG.hairline}`, color: OG.inkMuted }}>
                {`${c.backers} ${c.backers === 1 ? "backer" : "backers"}`}
              </div>
            </div>
          </div>
        </div>

        {image && (
          <div style={{ display: "flex", width: 1200 - textWidth - 128, height: "100%" }}>
            <img src={image} alt="" width={1200 - textWidth - 128} height={630} style={{ objectFit: "cover", width: "100%", height: "100%" }} />
          </div>
        )}
      </div>
    ),
    { ...size, fonts },
  );
}
