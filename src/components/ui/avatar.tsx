import type { CSSProperties } from "react";
import Image from "next/image";
import { Icon } from "@/components/ui/icon";

/** A person's picture, or a sage circle with their initials when there isn't
 *  one. Used for donors, creators and account chips throughout. The name is
 *  always written beside it, so the picture itself is decorative. */
export function Avatar({
  initials,
  photoUrl,
  size = 32,
  fontSize,
  style,
}: {
  /** Without them, or a picture, it's a plain outline of a person. */
  initials?: string;
  photoUrl?: string | null;
  size?: number;
  fontSize?: number;
  style?: CSSProperties;
}) {
  return (
    <span
      style={{
        width: size,
        height: size,
        borderRadius: "999px",
        background: "hsl(var(--secondary))",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontSize: fontSize ?? Math.round(size * 0.4),
        fontWeight: 600,
        color: "hsl(var(--primary-hover))",
        flexShrink: 0,
        overflow: "hidden",
        ...style,
      }}
    >
      {photoUrl ? (
        <Image src={photoUrl} alt="" width={size} height={size} unoptimized style={{ width: "100%", height: "100%", objectFit: "cover" }} />
      ) : (
        (initials ?? <Icon name="user" size={Math.round(size * 0.45)} />)
      )}
    </span>
  );
}
