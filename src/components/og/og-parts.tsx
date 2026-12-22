import { readFile } from "node:fs/promises";
import { join } from "node:path";

/*
 * Shared by the share cards (src/app/opengraph-image.tsx and
 * src/app/campaigns/[slug]/opengraph-image.tsx), drawn with next/og in the
 * dark palette from colors.css. ImageResponse can't read woff2 or variable
 * fonts, so assets/og holds static TTF instances of the site's Fraunces and
 * Inter, along with the logo as outlines.
 */

export const OG_SIZE = { width: 1200, height: 630 };

export const OG = {
  canvas: "#0C1F16",
  surface: "#12291E",
  hairline: "#2A4636",
  ink: "#E9EDE3",
  inkMuted: "#9BAF98",
  cream: "#F7F5EF",
  lime: "#A3E635",
  limeOn: "#14532D",
};

const asset = (file: string) => readFile(join(process.cwd(), "assets/og", file));

export async function ogFonts() {
  const [fraunces, inter, interSemibold] = await Promise.all([asset("fraunces-600.ttf"), asset("inter-400.ttf"), asset("inter-600.ttf")]);
  return [
    { name: "Fraunces", data: fraunces, style: "normal" as const, weight: 600 as const },
    { name: "Inter", data: inter, style: "normal" as const, weight: 400 as const },
    { name: "Inter", data: interSemibold, style: "normal" as const, weight: 600 as const },
  ];
}

/** The logo for dark backgrounds, `height` px tall. Cut to the artwork, so its ring lines up with text set below it. */
export async function OgBrand({ height = 63 }: { height?: number }) {
  const svg = (await asset("logo.svg")).toString("base64");
  // eslint-disable-next-line @next/next/no-img-element -- next/og draws it; next/image can't run there
  return <img src={`data:image/svg+xml;base64,${svg}`} alt="" width={Math.round(height * 3.97)} height={height} />;
}
