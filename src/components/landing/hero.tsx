import Link from "next/link";
import type { LandingStats } from "@/lib/view-models";
import { HeroSlides } from "./hero-slides";
import hero from "./hero.module.css";

const HEADING = "Money follows the work";
const LEDE =
  "Donors fund a project in stages. The money sits in escrow and releases one milestone at a time, after the creator shows that stage is done.";

const EXPLORE = { label: "Explore campaigns", href: "/discover" };
const START = { label: "Start a campaign", href: "/create-campaign" };

export function Hero({
  ctaOrder,
  stats,
}: {
  ctaOrder: "donor-first" | "creator-first";
  stats: LandingStats;
}) {
  const [lead, second] = ctaOrder === "donor-first" ? [EXPLORE, START] : [START, EXPLORE];
  return (
    <HeroSlides>
      <div className={hero.content}>
        <span className={`eyebrow ${hero.eyebrow}`}>Milestone funding</span>
        <h1 className={`font-display ${hero.heading}`}>{HEADING}</h1>
        <p className={hero.lede}>{LEDE}</p>

        <div className={hero.actions}>
          <Link href={lead.href} className={hero.pill}>
            {lead.label}
          </Link>
          <Link href={second.href} className={`${hero.pill} ${hero.pillGhost}`}>
            {second.label}
          </Link>
        </div>

        <div className={hero.stats}>
          <span className="numeric">{stats.escrow}</span>
          <span className={hero.statsDot}>·</span>
          <span className="numeric">{stats.liveCampaigns}</span>
          <span className={hero.statsDot}>·</span>
          <span className="numeric">{stats.donors}</span>
        </div>
      </div>
    </HeroSlides>
  );
}
