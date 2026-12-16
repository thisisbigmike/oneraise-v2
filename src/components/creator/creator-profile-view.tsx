import Link from "next/link";
import Image from "next/image";
import { Header } from "@/components/landing/header";
import { Footer } from "@/components/landing/footer";
import { CampaignArtwork } from "@/components/campaign/campaign-artwork";
import { Avatar } from "@/components/ui/avatar";
import { Icon } from "@/components/ui/icon";
import { StatusBadge } from "@/components/ui/status-badge";
import { FundingProgress } from "@/components/campaign/funding-progress";
import { plural } from "@/lib/format";
import type { CampaignCard } from "@/lib/view-models";

type CreatorProfile = {
  name: string; initials: string; location: string; bio: string;
  profileImageUrl: string | null; coverImageUrl: string | null; verified: boolean;
  campaigns: CampaignCard[]; raised: string;
};

export function CreatorProfileView({ profile }: { profile: CreatorProfile }) {
  return (
    <div style={{ background: "hsl(var(--canvas))", minHeight: "100vh" }}>
      <Header />
      <main style={{ maxWidth: 1120, margin: "0 auto", padding: "36px 24px 80px" }}>
        <div style={{ height: "clamp(150px, 28vw, 280px)", borderRadius: "var(--radius-xl)", overflow: "hidden", background: "hsl(var(--secondary))", backgroundImage: profile.coverImageUrl ? `url('${profile.coverImageUrl}')` : undefined, backgroundPosition: "center", backgroundSize: "cover" }} aria-label="Creator cover image" />
        <section style={{ display: "flex", gap: 22, alignItems: "flex-end", flexWrap: "wrap", padding: "0 24px", marginTop: -44, position: "relative" }}>
          {profile.profileImageUrl ? <Image src={profile.profileImageUrl} alt={`${profile.name} profile`} width={104} height={104} unoptimized style={{ width: 104, height: 104, borderRadius: "50%", border: "5px solid hsl(var(--canvas))", objectFit: "cover", background: "hsl(var(--surface))" }} /> : <Avatar initials={profile.initials} size={104} fontSize={30} style={{ border: "5px solid hsl(var(--canvas))" }} />}
          <div style={{ flex: 1, minWidth: 220, paddingBottom: 8 }}>
            <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
              <h1 className="font-display" style={{ fontSize: "clamp(28px, 4vw, 38px)", margin: 0, lineHeight: 1.15 }}>{profile.name}</h1>
              {profile.verified && <span className="ms-badge ms-badge--outline"><Icon name="shield-check" size={13} style={{ width: 13, height: 13 }} /> Verified creator</span>}
            </div>
            <p style={{ margin: "8px 0 0", color: "hsl(var(--muted-foreground))", fontSize: 14 }}>{profile.location}</p>
          </div>
          <Link href="/discover" className="ms-btn ms-btn--secondary ms-btn--md" style={{ marginBottom: 8 }}>Discover campaigns</Link>
        </section>
        <section style={{ margin: "28px 0 0", padding: 24, border: "1px solid hsl(var(--border))", borderRadius: "var(--radius-lg)", background: "hsl(var(--surface))", boxShadow: "var(--shadow-xs)" }}>
          <div className="eyebrow" style={{ color: "hsl(var(--muted-foreground))" }}>About</div>
          <p style={{ margin: "10px 0 20px", lineHeight: 1.7, whiteSpace: "pre-wrap" }}>{profile.bio || "This creator has not added a bio yet."}</p>
          <div style={{ display: "flex", gap: 36, flexWrap: "wrap", borderTop: "1px solid hsl(var(--border))", paddingTop: 16 }}>
            <div><div className="eyebrow" style={{ color: "hsl(var(--muted-foreground))" }}>Campaigns</div><strong style={{ display: "block", marginTop: 5 }}>{profile.campaigns.length}</strong></div>
            <div><div className="eyebrow" style={{ color: "hsl(var(--muted-foreground))" }}>Raised</div><strong className="numeric" style={{ display: "block", marginTop: 5 }}>{profile.raised}</strong></div>
          </div>
        </section>
        <section style={{ marginTop: 42 }}>
          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 16, marginBottom: 18 }}>
            <h2 className="font-display" style={{ margin: 0, fontSize: 26 }}>Campaigns</h2>
            <span style={{ color: "hsl(var(--muted-foreground))", fontSize: 14 }}>{plural(profile.campaigns.length, "campaign")}</span>
          </div>
          {profile.campaigns.length === 0 ? <div style={{ padding: 36, textAlign: "center", border: "1px solid hsl(var(--border))", borderRadius: "var(--radius-lg)", color: "hsl(var(--muted-foreground))" }}>No public campaigns yet.</div> : (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(300px, 100%), 1fr))", gap: 20 }}>
              {profile.campaigns.map((campaign) => <Link key={campaign.slug} href={`/campaigns/${campaign.slug}`} style={{ border: "1px solid hsl(var(--border))", borderRadius: "var(--radius-lg)", overflow: "hidden", background: "hsl(var(--surface))", color: "inherit", textDecoration: "none", boxShadow: "var(--shadow-xs)" }}>
                <CampaignArtwork caption={campaign.heroCaption} imageUrl={campaign.imageUrl} style={{ width: "100%", height: 190 }} />
                <div style={{ padding: 18, display: "flex", flexDirection: "column", gap: 12 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center" }}><StatusBadge status={campaign.status} /><span style={{ fontSize: 12, color: "hsl(var(--muted-foreground))" }}>{campaign.category}</span></div>
                  <h3 style={{ fontSize: 19, lineHeight: 1.3, margin: 0 }}>{campaign.title}</h3>
                  <p style={{ color: "hsl(var(--muted-foreground))", fontSize: 13, margin: 0 }}>{campaign.location}</p>
                  <FundingProgress raised={campaign.raised} goalLabel={campaign.goalLabel} fillPct={campaign.fillPct} variant="card" />
                </div>
              </Link>)}
            </div>
          )}
        </section>
      </main>
      <Footer />
    </div>
  );
}
