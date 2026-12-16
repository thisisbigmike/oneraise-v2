"use client";

import { useActionState, useState } from "react";
import { Icon } from "@/components/ui/icon";
import { saveCreatorProfileImage } from "@/server/actions/creator";
import styles from "./creator-image-upload.module.css";

export function CreatorImageUpload({ kind }: { kind: "profile" | "cover" }) {
  const [state, action, pending] = useActionState(saveCreatorProfileImage, {});
  const [fileName, setFileName] = useState("");
  const isCover = kind === "cover";
  return (
    <form action={action} className={isCover ? styles.coverForm : styles.profileForm}>
      <input type="hidden" name="kind" value={kind} />
      <label className={isCover ? styles.coverPicker : styles.profilePicker}>
        <Icon name="plus" size={15} style={{ width: 15, height: 15 }} />
        <span>{fileName || (isCover ? "Choose cover" : "Choose photo")}</span>
        <input name="image" type="file" accept="image/jpeg,image/png,image/webp" required aria-label={`Choose ${kind} picture`} onChange={(event) => setFileName(event.currentTarget.files?.[0]?.name ?? "")} />
      </label>
      <button type="submit" className={isCover ? styles.coverSave : styles.profileSave} disabled={pending}>
        {pending ? "Saving…" : "Save"}
      </button>
      {(state.error || state.fieldErrors?.image || state.message) && (
        <span role="status" className={isCover ? styles.coverStatus : styles.profileStatus}>
          {state.error || state.fieldErrors?.image || state.message}
        </span>
      )}
    </form>
  );
}
