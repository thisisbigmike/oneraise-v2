import type { CSSProperties } from "react";
import { ImagePlaceholder } from "@/components/ui/image-placeholder";

/** A campaign's picture, or the logo on sage while it has none. */
export function CampaignArtwork({
  imageUrl,
  caption,
  label = caption,
  style,
}: {
  imageUrl: string | null;
  /** Shown under the logo when there's no picture. Leave it out where there's no room for it. */
  caption?: string;
  /** What the picture is of, for screen readers. */
  label?: string;
  style?: CSSProperties;
}) {
  if (!imageUrl) return <ImagePlaceholder caption={caption} style={style} />;

  return (
    <div
      role="img"
      aria-label={`Campaign image: ${label}`}
      style={{
        backgroundImage: `url("${imageUrl}")`,
        backgroundSize: "cover",
        backgroundPosition: "center",
        ...style,
      }}
    />
  );
}
