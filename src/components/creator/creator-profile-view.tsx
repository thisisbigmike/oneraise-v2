"use client";

import Link from "next/link";
import Image from "next/image";
import { Header } from "@/components/landing/header";
import { Footer } from "@/components/landing/footer";
import { CampaignArtwork } from "@/components/campaign/campaign-artwork";
import { Icon } from "@/components/ui/icon";
import { StatusBadge } from "@/components/ui/status-badge";
import { FundingProgress } from "@/components/campaign/funding-progress";
import { CreatorImageUpload } from "@/components/creator/creator-image-upload";
import { CreatorLocationEditor } from "@/components/creator/creator-location-editor";
import { plural } from "@/lib/format";
import type { CampaignCard } from "@/lib/view-models";
import { useState } from "react";
import styles from "./creator-profile-view.module.css";

type CreatorProfile = {
  name: string; initials: string; location: string; bio: string;
  profileImageUrl: string | null; coverImageUrl: string | null; verified: boolean;
  campaigns: CampaignCard[]; raised: string;
};

export function CreatorProfileView({ profile, isOwner }: { profile: CreatorProfile; isOwner: boolean }) {
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const featured = profile.campaigns[0];
  return (
    <div className={styles.page}>
      <Header />
      <main className={styles.main}>
        <section className={styles.identity} aria-label={`${profile.name} creator profile`}>
          <div className={`${styles.cover} ${(coverPreview || profile.coverImageUrl) ? styles.coverHasImage : ""}`} style={coverPreview || profile.coverImageUrl ? { backgroundImage: `url('${coverPreview ?? profile.coverImageUrl}')` } : undefined}>
            {!coverPreview && !profile.coverImageUrl && <><span className={styles.coverMark}>OneRaise</span><span className={styles.coverOrb} aria-hidden="true" /></>}
            {isOwner && <CreatorImageUpload kind="cover" onPreviewChange={setCoverPreview} />}
          </div>
          <div className={styles.identityRow}>
            <div className={styles.avatarArea}>
              {photoPreview || profile.profileImageUrl ? <Image src={photoPreview ?? profile.profileImageUrl!} alt={`${profile.name} profile`} width={96} height={96} unoptimized className={styles.avatarImage} /> : <div className={styles.avatarFallback} aria-hidden="true">{profile.initials}</div>}
              {isOwner && <CreatorImageUpload kind="profile" onPreviewChange={setPhotoPreview} />}
            </div>
            <div className={styles.identityCopy}>
              <div className={styles.nameRow}>
                <h1 className={`font-display ${styles.name}`}>{profile.name}</h1>
                {profile.verified && <span className={`ms-badge ms-badge--outline ${styles.verified}`}><Icon name="shield-check" size={13} style={{ width: 13, height: 13 }} /> Verified</span>}
              </div>
              {isOwner ? <CreatorLocationEditor location={profile.location} /> : <div className={styles.location}><Icon name="map-pin" size={15} style={{ width: 15, height: 15 }} /> {profile.location}</div>}
            </div>
            {featured && <Link href={`/campaigns/${featured.slug}`} className={`ms-btn ms-btn--primary ms-btn--md ${styles.supportButton}`}>Support this project</Link>}
          </div>
        </section>

        <div className={styles.contentGrid}>
          <section className={styles.aboutCard}>
            <div className={styles.sectionLabel}>About</div>
            <p className={styles.bio}>{profile.bio || "This creator has not added an introduction yet."}</p>
            <div className={styles.stats}>
              <div className={styles.stat}><span className={styles.statValue}>{profile.campaigns.length}</span><span className={styles.statLabel}>{plural(profile.campaigns.length, "campaign")}</span></div>
              <div className={styles.stat}><span className={styles.statValue}>{profile.raised}</span><span className={styles.statLabel}>Raised by supporters</span></div>
            </div>
          </section>

          <section className={styles.campaignSection}>
            <div className={styles.campaignHeading}>
              <div><div className={styles.sectionLabel}>Make a difference</div><h2 className={`font-display ${styles.heading}`}>Campaigns</h2></div>
              <span className={styles.count}>{plural(profile.campaigns.length, "project")}</span>
            </div>
            {profile.campaigns.length === 0 ? (
              <div className={styles.emptyState}><span className={styles.emptyIcon}><Icon name="heart" size={20} style={{ width: 20, height: 20 }} /></span><h3>No campaigns yet</h3><p>There are no public projects to support right now.</p><Link href="/discover" className="ms-btn ms-btn--secondary ms-btn--md">Explore campaigns</Link></div>
            ) : (
              <div className={styles.campaignList}>
                {profile.campaigns.map((campaign) => <Link key={campaign.slug} href={`/campaigns/${campaign.slug}`} className={styles.campaignCard}>
                  <CampaignArtwork caption={campaign.heroCaption} label={campaign.title} imageUrl={campaign.imageUrl} style={{ width: "100%", height: 220 }} />
                  <div className={styles.campaignBody}>
                    <div className={styles.campaignMeta}><StatusBadge status={campaign.status} /><span>{campaign.category}</span></div>
                    <h3>{campaign.title}</h3>
                    <p className={styles.campaignLocation}><Icon name="map-pin" size={14} style={{ width: 14, height: 14 }} /> {campaign.location}</p>
                    <FundingProgress raised={campaign.raised} goalLabel={campaign.goalLabel} fillPct={campaign.fillPct} variant="card" />
                    <div className={styles.campaignAction}>View project <Icon name="arrow-right" size={16} style={{ width: 16, height: 16 }} /></div>
                  </div>
                </Link>)}
              </div>
            )}
          </section>
        </div>
      </main>
      <Footer />
    </div>
  );
}
