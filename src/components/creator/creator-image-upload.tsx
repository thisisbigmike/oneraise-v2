"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Icon } from "@/components/ui/icon";
import { saveCreatorProfileImage } from "@/server/actions/creator";
import type { ActionState } from "@/lib/view-models";
import styles from "./creator-image-upload.module.css";

export function CreatorImageUpload({ kind, onPreviewChange }: { kind: "profile" | "cover"; onPreviewChange?: (url: string | null) => void }) {
  const [noticeId, setNoticeId] = useState(0);
  const [preview, setPreview] = useState<{ file: File; url: string } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const isCover = kind === "cover";
  const [state, action, pending] = useActionState(async (_previous: ActionState, formData: FormData) => {
    const result = await saveCreatorProfileImage({}, formData);
    if (result.ok) {
      setPreview(null);
      onPreviewChange?.(null);
      if (inputRef.current) inputRef.current.value = "";
      setNoticeId((id) => id + 1);
    }
    return result;
  }, {});

  useEffect(() => {
    if (!preview) return;
    return () => URL.revokeObjectURL(preview.url);
  }, [preview]);

  function closePreview() {
    setPreview(null);
    onPreviewChange?.(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  return (
    <>
      <form id={`creator-image-form-${kind}`} action={action} className={isCover ? styles.coverForm : styles.profileForm}>
        <input type="hidden" name="kind" value={kind} />
        <input
          ref={inputRef}
          className={styles.hiddenInput}
          name="image"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          required
          aria-label={`Choose ${kind} picture`}
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            if (file) {
              const url = URL.createObjectURL(file);
              setPreview({ file, url });
              onPreviewChange?.(url);
            }
          }}
        />
        <button type="button" className={isCover ? styles.coverPlus : styles.profilePlus} onClick={() => inputRef.current?.click()} aria-label={`Choose ${kind} picture`} title={`Change ${kind} picture`}>
          <Icon name="plus" size={isCover ? 17 : 16} style={{ width: isCover ? 17 : 16, height: isCover ? 17 : 16 }} />
        </button>
      </form>

      {state.ok && state.message && <div key={noticeId} className={styles.toast} role="status">{state.message}</div>}

      {preview && (
        <div className={styles.scrim} role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closePreview(); }}>
          <section className={styles.dialog} role="dialog" aria-modal="true" aria-labelledby={`preview-title-${kind}`}>
            <div className={styles.dialogHeader}>
              <div><div className={styles.dialogEyebrow}>Profile photo</div><h2 id={`preview-title-${kind}`}>{isCover ? "Preview cover picture" : "Preview profile picture"}</h2></div>
              <button type="button" className={styles.close} aria-label="Close preview" onClick={closePreview}><Icon name="x" size={18} style={{ width: 18, height: 18 }} /></button>
            </div>
            <div className={isCover ? styles.coverPreview : styles.profilePreview}>
              <Image src={preview.url} alt={`Preview of selected ${kind} picture`} width={isCover ? 1000 : 400} height={isCover ? 320 : 400} unoptimized />
            </div>
            <p className={styles.fileName}>{preview.file.name}</p>
            {(state.error || state.fieldErrors?.image) && <p className={styles.error} role="alert">{state.error || state.fieldErrors?.image}</p>}
            <div className={styles.dialogActions}>
              <button type="button" className="ms-btn ms-btn--secondary ms-btn--md" onClick={closePreview}>Choose another</button>
              <button type="submit" form={`creator-image-form-${kind}`} formAction={action} className="ms-btn ms-btn--primary ms-btn--md" disabled={pending}>
                {pending ? "Saving…" : "Save picture"}
              </button>
            </div>
          </section>
        </div>
      )}
    </>
  );
}

export function CreatorSettingsImageField({
  id, name, label, currentUrl, required, formId, error,
}: {
  id: string; name: string; label: string; currentUrl: string | null; required: boolean; formId: string; error?: string;
}) {
  const [selected, setSelected] = useState<{ file: File; url: string } | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!selected) return;
    return () => URL.revokeObjectURL(selected.url);
  }, [selected]);

  function cancelSelection() {
    setPreviewOpen(false);
    setSelected(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  return (
    <>
      {currentUrl && <div className={label.toLowerCase().includes("profile") ? styles.settingsAvatarPreview : styles.settingsCoverPreview}><Image src={selected?.url ?? currentUrl} alt={`Current ${label.toLowerCase()}`} width={560} height={110} unoptimized /></div>}
      <input
        ref={inputRef} id={id} name={name} type="file" accept="image/jpeg,image/png,image/webp" className={styles.settingsFileInput} aria-required={required}
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          if (file) {
            setSelected({ file, url: URL.createObjectURL(file) });
            setPreviewOpen(true);
          }
        }}
      />
      <div className={styles.fileControl}>
        <label htmlFor={id} className={styles.chooseFile}>Choose file</label>
        <span className={styles.fileNameInline}>{selected?.file.name ?? "No file chosen"}</span>
      </div>
      {previewOpen && selected && (
        <div className={styles.scrim} role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setPreviewOpen(false); }}>
          <section className={styles.dialog} role="dialog" aria-modal="true" aria-labelledby={`settings-preview-${id}`}>
            <div className={styles.dialogHeader}><div><div className={styles.dialogEyebrow}>Account settings</div><h2 id={`settings-preview-${id}`}>Preview {label.toLowerCase()}</h2></div><button type="button" className={styles.close} aria-label="Close preview" onClick={() => setPreviewOpen(false)}><Icon name="x" size={18} style={{ width: 18, height: 18 }} /></button></div>
            <div className={label.toLowerCase().includes("cover") ? styles.coverPreview : styles.profilePreview}><Image src={selected.url} alt={`Preview ${label.toLowerCase()}`} width={1000} height={360} unoptimized /></div>
            <p className={styles.fileName}>{selected.file.name}</p>
            {error && <p className={styles.error} role="alert">{error}</p>}
            <div className={styles.dialogActions}><button type="button" className="ms-btn ms-btn--secondary ms-btn--md" onClick={cancelSelection}>Choose another</button><button type="submit" form={formId} className="ms-btn ms-btn--primary ms-btn--md">Save changes</button></div>
          </section>
        </div>
      )}
    </>
  );
}
