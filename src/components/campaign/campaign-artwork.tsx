import type { CSSProperties } from "react";
import { ImagePlaceholder } from "@/components/ui/image-placeholder";

export function CampaignArtwork({
  imageUrl,
  caption,
  style,
}: {
  imageUrl: string | null;
  caption: string;
  style?: CSSProperties;
}) {
  if (!imageUrl) return <ImagePlaceholder caption={caption} style={style} />;

  return (
    <div
      role="img"
      aria-label={`Campaign image: ${caption}`}
      style={{
        backgroundImage: `url("${imageUrl}")`,
        backgroundSize: "cover",
        backgroundPosition: "center",
        ...style,
      }}
    />
  );
}
