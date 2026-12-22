import type { CSSProperties } from "react";

/**
 * The Open Ring: a whole O whose top arc is lifted clear, the stage escrow has
 * just released. This is the small-size cut; the full kit is in brand/.
 *
 * It stands 1.6 times the font size around it. The ring takes the text colour
 * (green, or cream on a photograph); the arc is always lime.
 */
export function BrandLogoMark({ style }: { style?: CSSProperties }) {
  return (
    <svg
      viewBox="24 13 208 230"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
      style={{ flex: "0 0 auto", width: "1.45em", height: "1.6em", overflow: "visible", ...style }}
    >
      <path d="M46.47 74.44A104 104 0 1 0 209.53 74.44L175.16 108.81A56 56 0 1 1 80.84 108.81Z" />
      <path d="M192.56 35.47A104 104 0 0 0 63.44 35.47L97.81 69.84A56 56 0 0 1 158.19 69.84Z" fill="hsl(var(--lime))" />
    </svg>
  );
}

/**
 * The logo: the ring and the name, in the kit's proportions at any font size.
 * The ring hangs off the text's baseline rather than being centred beside it,
 * which keeps it level with the capitals however the browser rounds the line.
 */
export function BrandLogo({ name = "OneRaise" }: { name?: string }) {
  return (
    <span style={{ whiteSpace: "nowrap" }}>
      <BrandLogoMark style={{ display: "inline-block", verticalAlign: "-0.3735em", marginRight: "0.4em" }} />
      {name}
    </span>
  );
}
