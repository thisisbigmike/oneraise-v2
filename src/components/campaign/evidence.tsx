import type { ReactNode } from "react";
import { Icon } from "@/components/ui/icon";
import { ImagePlaceholder } from "@/components/ui/image-placeholder";
import type { EvidencePhoto, EvidenceReceipt } from "@/lib/view-models";
import styles from "./evidence.module.css";

/** Photos of a stage's work. Each opens full size in a new tab. */
export function EvidencePhotos({ photos, corner }: { photos: EvidencePhoto[]; /** A control on each photo, such as Remove. */ corner?: (photo: EvidencePhoto) => ReactNode }) {
  if (photos.length === 0) return null;
  return (
    <div className={styles.grid}>
      {photos.map((photo) => (
        <figure key={photo.id} className={styles.photo}>
          {photo.url ? (
            <a href={photo.url} target="_blank" rel="noreferrer" title="Open full size" className={styles.open}>
              {/* eslint-disable-next-line @next/next/no-img-element -- a private file streamed to whoever may see it; the image optimiser can't fetch it. */}
              <img src={photo.url} alt={photo.caption} loading="lazy" />
            </a>
          ) : (
            <ImagePlaceholder className={styles.none} caption="Demo, no photo" />
          )}
          <figcaption className={styles.caption}>
            {photo.caption}
            {photo.addedLater && " · added when the moderator asked for more"}
          </figcaption>
          {corner?.(photo)}
        </figure>
      ))}
    </div>
  );
}

/** A stage's receipt, with a way to open it for those who may. */
export function ReceiptRow({ receipt, end }: { receipt: EvidenceReceipt; end?: ReactNode }) {
  return (
    <div className={styles.receipt}>
      <Icon name="file-text" size={16} style={{ width: 16, height: 16, color: "hsl(var(--muted-foreground))", flexShrink: 0 }} />
      <span className={styles.name}>
        {receipt.name}
        {receipt.locked && <span className={styles.why}>Only this campaign&apos;s donors can open it</span>}
      </span>
      {receipt.url && (
        <a href={receipt.url} target="_blank" rel="noreferrer" className="ms-btn ms-btn--ghost ms-btn--sm" aria-label={`Open ${receipt.name}`}>
          Open
        </a>
      )}
      {end}
    </div>
  );
}
