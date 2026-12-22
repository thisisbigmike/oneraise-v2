import { ImageResponse } from "next/og";
import { OG, OG_SIZE, OgBrand, ogFonts } from "@/components/og/og-parts";

/*
 * The card chat apps and social sites show when a OneRaise link is shared.
 * The logo's ring, drawn large, carries the idea: one stage lifts out, the rest
 * stays in escrow. Built once at build time; nothing here reads the request.
 * Campaign links get their own card (campaigns/[slug]/opengraph-image.tsx).
 */

export const alt = "OneRaise: money follows the work. Donations wait in escrow and release one milestone at a time.";
export const size = OG_SIZE;
export const contentType = "image/png";

const { canvas: CANVAS, surface: SURFACE, hairline: HAIRLINE, ink: INK, inkMuted: INK_MUTED, cream: CREAM, lime: LIME, limeOn: LIME_ON } = OG;

/** The ring's box on the card. It keeps the logo's proportions, 176 x 194. */
const RING = { left: 786, top: 154, width: 342, height: 377 };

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
        <svg width={RING.width} height={RING.height} viewBox="40 31 176 194" style={{ position: "absolute", left: RING.left, top: RING.top }}>
          <path d="M60.38 80.69A88 88 0 1 0 195.62 80.69L168.56 107.76A50 50 0 1 1 87.44 107.76Z" fill={CREAM} />
          <path d="M184.31 51.38A88 88 0 0 0 71.69 51.38L98.76 78.44A50 50 0 0 1 157.24 78.44Z" fill={LIME} />
        </svg>
        <div style={{ position: "absolute", left: RING.left, top: RING.top - 58, width: RING.width, display: "flex", justifyContent: "center" }}>
          <div
            style={{
              display: "flex",
              padding: "8px 14px",
              borderRadius: 999,
              fontSize: 19,
              lineHeight: 1,
              fontWeight: 600,
              background: SURFACE,
              border: `1.5px solid ${HAIRLINE}`,
              color: LIME,
            }}
          >
            Stage 1 · Released
          </div>
        </div>
        <div
          style={{
            position: "absolute",
            left: RING.left,
            top: RING.top + 177,
            width: RING.width,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            fontSize: 23,
            lineHeight: 1.25,
            fontWeight: 600,
            color: INK_MUTED,
          }}
        >
          <div style={{ display: "flex" }}>Held in</div>
          <div style={{ display: "flex" }}>escrow</div>
        </div>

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
