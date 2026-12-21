import { ImageResponse } from "next/og";
import { OG, OG_SIZE, OgBrand, ogFonts } from "@/components/og/og-parts";

/*
 * The card chat apps and social sites show when a OneRaise link is shared.
 * The milestone staircase from the logo mark carries the idea: money moves up
 * one stage at a time. Built once at build time; nothing here reads the request.
 * Campaign links get their own card (campaigns/[slug]/opengraph-image.tsx).
 */

export const alt = "OneRaise: money follows the work. Donations wait in escrow and release one milestone at a time.";
export const size = OG_SIZE;
export const contentType = "image/png";

const { canvas: CANVAS, surface: SURFACE, hairline: HAIRLINE, ink: INK, inkMuted: INK_MUTED, lime: LIME, limeOn: LIME_ON } = OG;

/** The three treads of the staircase: where each stage's node and label sit. */
const STAGES = [
  { x: 810, y: 520, label: "Stage 1 · Released", done: true },
  { x: 915, y: 410, label: "Stage 2 · In review", done: false },
  { x: 1020, y: 300, label: "Stage 3 · Locked", done: false },
];

function Pill({ children, primary }: { children: string; primary?: boolean }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        padding: "13px 20px",
        borderRadius: 999,
        fontSize: 19,
        lineHeight: 1,
        fontWeight: 600,
        whiteSpace: "nowrap",
        background: primary ? LIME : SURFACE,
        color: primary ? LIME_ON : INK,
        border: `1.5px solid ${primary ? LIME : HAIRLINE}`,
      }}
    >
      {children}
    </div>
  );
}

export default async function Image() {

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", background: CANVAS, color: INK, fontFamily: "Inter" }}>
        <svg width="1200" height="630" viewBox="0 0 1200 630" style={{ position: "absolute", left: 0, top: 0 }}>
          <path d="M810 520h105v-110h105v-110h110" stroke={LIME} strokeWidth="12" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <path d="M1070 190h60v60" stroke={INK} strokeWidth="12" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          {STAGES.map((s) => (
            <circle key={s.label} cx={s.x} cy={s.y} r={s.done ? 15 : 12} fill={s.done ? LIME : CANVAS} stroke={LIME} strokeWidth="6" />
          ))}
        </svg>
        {STAGES.map((s) => (
          <div
            key={s.label}
            style={{
              position: "absolute",
              left: s.x + 2,
              top: s.y + 22,
              display: "flex",
              padding: "7px 12px",
              borderRadius: 999,
              fontSize: 17,
              lineHeight: 1,
              fontWeight: 600,
              background: SURFACE,
              border: `1.5px solid ${HAIRLINE}`,
              color: s.done ? LIME : INK_MUTED,
            }}
          >
            {s.label}
          </div>
        ))}

        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "60px 0 64px 72px", width: 760 }}>
          <OgBrand />

          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontFamily: "Fraunces", fontSize: 86, lineHeight: 1.04, letterSpacing: "-0.02em", maxWidth: 640 }}>
              Money follows the work
            </div>
            <div style={{ marginTop: 22, fontSize: 25, lineHeight: 1.42, color: INK_MUTED, maxWidth: 640 }}>
              Donations wait in escrow and release one milestone at a time, after the creator shows that stage is done.
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 36 }}>
              <Pill primary>Explore campaigns</Pill>
              <Pill>Start a campaign</Pill>
              <Pill>How escrow works</Pill>
            </div>
          </div>
        </div>
      </div>
    ),
    { ...size, fonts: await ogFonts() },
  );
}
