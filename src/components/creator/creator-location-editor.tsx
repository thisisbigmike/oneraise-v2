"use client";

import { useActionState, useState } from "react";
import { Icon } from "@/components/ui/icon";
import { LocationAutocomplete } from "@/components/ui/location-autocomplete";
import { saveCreatorLocation } from "@/server/actions/creator";
import type { ActionState } from "@/lib/view-models";
import styles from "./creator-location-editor.module.css";

export function CreatorLocationEditor({ location }: { location: string }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(location);
  const [state, action, pending] = useActionState(async (_previous: ActionState, formData: FormData) => {
    const result = await saveCreatorLocation({}, formData);
    if (result.ok) setEditing(false);
    return result;
  }, {});

  if (!editing) {
    return (
      <div className={styles.locationLine}>
        <Icon name="map-pin" size={15} style={{ width: 15, height: 15 }} />
        <span>{location}</span>
        <button type="button" className={styles.editButton} onClick={() => { setDraft(location); setEditing(true); }} aria-label="Edit profile location" title="Edit location">
          <Icon name="pencil" size={14} style={{ width: 14, height: 14 }} />
        </button>
      </div>
    );
  }

  return (
    <form className={styles.editor} action={action}>
      <label htmlFor="creator-profile-location">Profile location</label>
      <LocationAutocomplete id="creator-profile-location" name="location" value={draft} onChange={setDraft} required />
      <div className={styles.livePreview}><span>Live preview</span><strong>{draft || "Add your city and country"}</strong></div>
      {state.fieldErrors?.location && <p className={styles.error} role="alert">{state.fieldErrors.location}</p>}
      {state.error && <p className={styles.error} role="alert">{state.error}</p>}
      <div className={styles.actions}>
        <button type="button" className="ms-btn ms-btn--secondary ms-btn--sm" onClick={() => { setDraft(location); setEditing(false); }}>Cancel</button>
        <button type="submit" className="ms-btn ms-btn--primary ms-btn--sm" disabled={pending || draft.trim().length < 2}>{pending ? "Saving…" : "Save location"}</button>
      </div>
    </form>
  );
}
