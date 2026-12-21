import { readFile } from "node:fs/promises";
import { join } from "node:path";

/*
 * Shared by the share cards (src/app/opengraph-image.tsx and
 * src/app/campaigns/[slug]/opengraph-image.tsx), drawn with next/og in the
 * dark palette from colors.css. ImageResponse can't read woff2 or variable
 * fonts, so assets/og holds static TTF instances of the site's Fraunces and
 * Inter.
 */

export const OG_SIZE = { width: 1200, height: 630 };

export const OG = {
  canvas: "#0C1F16",
  surface: "#12291E",
  hairline: "#2A4636",
  ink: "#E9EDE3",
  inkMuted: "#9BAF98",
  green: "#166534",
  sage: "#DDE7D0",
  lime: "#A3E635",
  limeOn: "#14532D",
};

const font = (file: string) => readFile(join(process.cwd(), "assets/og", file));

export async function ogFonts() {
  const [fraunces, inter, interSemibold] = await Promise.all([font("fraunces-600.ttf"), font("inter-400.ttf"), font("inter-600.ttf")]);
  return [
    { name: "Fraunces", data: fraunces, style: "normal" as const, weight: 600 as const },
    { name: "Inter", data: inter, style: "normal" as const, weight: 400 as const },
    { name: "Inter", data: interSemibold, style: "normal" as const, weight: 600 as const },
  ];
}

/** The logo mark and wordmark, as on the site header. */
export function OgBrand({ size = 56 }: { size?: number }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: size * 0.29 }}>
      <svg width={size} height={size} viewBox="0 0 40 40">
        <rect x="1" y="1" width="38" height="38" rx="12" fill={OG.green} />
        <path d="M9 29h7v-7h7v-7h8" stroke={OG.sage} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <path d="M26 10h5v5" stroke="#FCFBF6" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <circle cx="9" cy="29" r="2.2" fill="#FCFBF6" />
        <circle cx="16" cy="22" r="1.6" fill="#FCFBF6" />
        <circle cx="23" cy="15" r="1.6" fill="#FCFBF6" />
      </svg>
      <div style={{ fontFamily: "Fraunces", fontSize: size * 0.72, letterSpacing: "-0.01em", color: OG.ink }}>OneRaise</div>
    </div>
  );
}
