import type { CSSProperties } from "react";
import { BrandLogoMark } from "@/components/ui/brand-logo";

/**
 * Stand-in for campaign photography. The design system ships no real imagery
 *, its own placeholders are "inline SVG ... built from the brand neutrals
 * ... with a green circle motif and a Georgia numeral" (readme.md,
 * Imagery). This reproduces that convention: a sage `.reserve` ground behind
 * the logo in a green circle, so a grid of these can never reflow when real
 * photography replaces them. Leave the caption out of a thumbnail: it has room
 * only for a smaller logo.
 */
export function ImagePlaceholder({
  caption,
  className,
  style,
}: {
  caption?: string;
  className?: string;
  style?: CSSProperties;
}) {
  const cls = ["reserve", className].filter(Boolean).join(" ");
  const circle = caption ? 40 : 28;
  return (
    <div
      className={cls}
      style={{
        position: "relative",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 10,
        ...style,
      }}
    >
      <span
        aria-hidden="true"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          width: circle,
          height: circle,
          borderRadius: "999px",
          background: "hsl(var(--primary))",
          color: "hsl(var(--primary-foreground))",
          fontSize: circle / 3,
        }}
      >
        <BrandLogoMark />
      </span>
      {caption && (
        <span
          className="eyebrow"
          style={{
            color: "hsl(var(--muted-foreground))",
            textAlign: "center",
            padding: "0 12px",
          }}
        >
          {caption}
        </span>
      )}
    </div>
  );
}
