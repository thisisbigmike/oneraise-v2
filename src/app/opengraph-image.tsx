import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

/*
 * The card chat apps and social sites show when a OneRaise link is shared.
 * It is drawn in the dark palette (colors.css) with the lime accent, and the
 * milestone staircase from the logo mark carries the idea: money moves up one
 * stage at a time. Built once at build time; nothing here reads the request.
 *
 * ImageResponse can't read woff2 or variable fonts, so assets/og holds static
 * TTF instances of the site's Fraunces and Inter.
 */

export const alt = "OneRaise: money follows the work. Donations wait in escrow and release one milestone at a time.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const CANVAS = "#0C1F16";
const SURFACE = "#12291E";
const HAIRLINE = "#2A4636";
const INK = "#E9EDE3";
const INK_MUTED = "#9BAF98";
const GREEN = "#166534";
const SAGE = "#DDE7D0";
const LIME = "#A3E635";
const LIME_ON = "#14532D";

const font = (file: string) => readFile(join(process.cwd(), "assets/og", file));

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
  const [fraunces, inter, interSemibold] = await Promise.all([font("fraunces-600.ttf"), font("inter-400.ttf"), font("inter-600.ttf")]);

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
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <svg width="56" height="56" viewBox="0 0 40 40">
              <rect x="1" y="1" width="38" height="38" rx="12" fill={GREEN} />
              <path d="M9 29h7v-7h7v-7h8" stroke={SAGE} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
              <path d="M26 10h5v5" stroke="#FCFBF6" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
              <circle cx="9" cy="29" r="2.2" fill="#FCFBF6" />
              <circle cx="16" cy="22" r="1.6" fill="#FCFBF6" />
              <circle cx="23" cy="15" r="1.6" fill="#FCFBF6" />
            </svg>
            <div style={{ fontFamily: "Fraunces", fontSize: 40, letterSpacing: "-0.01em" }}>OneRaise</div>
          </div>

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
    {
      ...size,
      fonts: [
        { name: "Fraunces", data: fraunces, style: "normal", weight: 600 },
        { name: "Inter", data: inter, style: "normal", weight: 400 },
        { name: "Inter", data: interSemibold, style: "normal", weight: 600 },
      ],
    },
  );
}
