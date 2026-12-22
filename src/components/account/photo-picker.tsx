"use client";

import { useState } from "react";
import { Avatar } from "@/components/ui/avatar";
import { FieldError } from "@/components/ui/form-status";
import { PHOTO_MAX_BYTES, PHOTO_SIDE } from "@/lib/donor-photo";
import { toJpegDataUrl } from "@/lib/image-file";
import styles from "./photo-picker.module.css";

/**
 * A donor's profile picture, inside whichever form it's part of. The picked
 * picture travels in the hidden `photo` field ("" leaves things as they are,
 * "remove" takes away the saved or suggested one), so a refused form doesn't
 * lose it the way a file input would.
 */
export function PhotoPicker({
  id,
  saved,
  suggested = null,
  initials,
  note,
  error,
}: {
  id: string;
  /** The picture on file, if any. */
  saved: string | null;
  /** A picture chosen for them, as a data URL, and the note while it's showing. It's sent like one they picked, unless they change or remove it. */
  suggested?: { picture: string; note: string } | null;
  /** Shown while there's no picture. Without them it's a plain outline of a person. */
  initials?: string;
  note: string;
  error?: string;
}) {
  const [picked, setPicked] = useState<string | null>(suggested?.picture ?? null);
  const [removed, setRemoved] = useState(false);
  const [problem, setProblem] = useState("");
  const shown = picked ?? (removed ? null : saved);

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
      <input type="hidden" name="photo" value={picked ?? (removed ? "remove" : "")} />
      <Avatar initials={initials} photoUrl={shown} size={64} fontSize={19} />
      <div style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: 0 }}>
        <div className={styles.controls}>
          <input
            id={id}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className={styles.input}
            aria-describedby={`${id}-note`}
            onChange={async (event) => {
              const input = event.currentTarget;
              const file = input.files?.[0];
              // Lets the same file be picked again after removing it.
              input.value = "";
              if (!file) return;
              setProblem("");
              try {
                setPicked(await toJpegDataUrl(file, { maxSide: PHOTO_SIDE, maxBytes: PHOTO_MAX_BYTES, square: true }));
                setRemoved(false);
              } catch (e) {
                setProblem(e instanceof Error ? e.message : "This image could not be read.");
              }
            }}
          />
          <label htmlFor={id} className={`ms-btn ms-btn--secondary ms-btn--sm ${styles.button}`}>
            {shown ? "Change picture" : "Add a picture"}
          </label>
          {shown && (
            <button
              type="button"
              className="ms-btn ms-btn--ghost ms-btn--sm"
              onClick={() => {
                setPicked(null);
                setRemoved(saved != null || suggested != null);
                setProblem("");
              }}
            >
              Remove
            </button>
          )}
        </div>
        <div aria-live="polite" style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <span id={`${id}-note`} style={{ fontSize: 12, lineHeight: 1.5, color: "hsl(var(--muted-foreground))" }}>
            {suggested && picked === suggested.picture ? suggested.note : note}
          </span>
          <FieldError message={problem || error} />
        </div>
      </div>
    </div>
  );
}
