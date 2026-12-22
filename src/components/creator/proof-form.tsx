"use client";

import { useActionState, useId, useRef, useState } from "react";
import { FieldError, FormError, SubmitButton } from "@/components/ui/form-status";
import { Icon } from "@/components/ui/icon";
import { EVIDENCE_PHOTO, EVIDENCE_PHOTOS, EVIDENCE_RECEIPT } from "@/lib/evidence";
import { toJpeg } from "@/lib/image-file";
import type { ActionState } from "@/lib/view-models";
import { addEvidence } from "@/server/actions/creator";
import styles from "./proof-form.module.css";

const PICTURES = "image/jpeg,image/png,image/webp";
const PDF = "application/pdf";

const KINDS = {
  photo: {
    accept: PICTURES,
    pick: "Add photos",
    label: "What it shows",
    example: "Pit 16, after",
    save: "Add photo",
    note: "Once you submit, anyone can see these on your campaign's page. We remove the location your camera saved.",
  },
  receipt: {
    accept: `${PICTURES},${PDF}`,
    pick: "Add a receipt",
    label: "What it is",
    example: "Materials receipt",
    save: "Add receipt",
    note: "A picture or PDF. Only your donors and our moderators can open it. Cover account numbers and anything else private.",
  },
};

type Kind = keyof typeof KINDS;

interface Picked {
  id: number;
  file: Blob;
  name: string;
  /** Where the browser shows it from. A PDF has none. */
  preview: string | null;
}

async function prepare(file: File, kind: Kind): Promise<Omit<Picked, "id">> {
  if (kind === "receipt" && file.type === PDF) {
    if (file.size > EVIDENCE_RECEIPT.maxBytes) throw new Error("Choose a PDF smaller than 4 MB.");
    return { file, name: file.name, preview: null };
  }
  if (!PICTURES.includes(file.type) || !file.type) throw new Error(kind === "receipt" ? "Choose a JPG, PNG, WebP or PDF." : "Choose a JPG, PNG or WebP picture.");
  const picture = await toJpeg(file, kind === "photo" ? EVIDENCE_PHOTO : EVIDENCE_RECEIPT);
  return { file: picture, name: file.name, preview: URL.createObjectURL(picture) };
}

/** Names one picked file and sends it. */
function Composer({ kind, item, waiting, milestoneId, onDone }: { kind: Kind; item: Picked; waiting: number; milestoneId: number; onDone: () => void }) {
  const id = useId();
  const words = KINDS[kind];
  const [caption, setCaption] = useState("");
  const [state, add, sending] = useActionState(async (_previous: ActionState, form: FormData): Promise<ActionState> => {
    form.set("file", item.file, item.name);
    const result = await addEvidence({}, form);
    if (result.ok) onDone();
    return result;
  }, {});
  return (
    <form action={add} className={styles.composer}>
      <input type="hidden" name="milestone" value={milestoneId} />
      <input type="hidden" name="kind" value={kind} />
      {item.preview ? (
        // eslint-disable-next-line @next/next/no-img-element -- a file still in the browser.
        <img src={item.preview} alt="The picture you chose" className={styles.preview} />
      ) : (
        <span className={styles.preview}>
          <Icon name="file-text" size={28} style={{ width: 28, height: 28 }} />
        </span>
      )}
      <div className={styles.fields}>
        <label htmlFor={id}>{words.label}</label>
        <input
          id={id}
          name="caption"
          className="ms-input"
          value={caption}
          onChange={(event) => setCaption(event.target.value)}
          maxLength={80}
          placeholder={`e.g. ${words.example}`}
          autoFocus
        />
        <FieldError message={state.fieldErrors?.file ?? state.fieldErrors?.caption} />
        <FormError message={state.error} />
        <div className={styles.buttons}>
          <SubmitButton className="ms-btn ms-btn--primary ms-btn--sm" pendingLabel="Adding…">
            {words.save}
          </SubmitButton>
          <button type="button" className="ms-btn ms-btn--ghost ms-btn--sm" onClick={onDone} disabled={sending}>
            Cancel
          </button>
          {waiting > 0 && <span className={styles.waiting}>{waiting} more after this</span>}
        </div>
      </div>
    </form>
  );
}

/**
 * Adds photos, or the receipt, to a stage. Several photos can be picked at
 * once; each is then named and sent on its own.
 */
export function ProofForm({ kind, milestoneId, room }: { kind: Kind; milestoneId: number; /** How many more fit. */ room: number }) {
  const id = useId();
  const words = KINDS[kind];
  const count = useRef(0);
  const [queue, setQueue] = useState<Picked[]>([]);
  const [preparing, setPreparing] = useState(false);
  const [problem, setProblem] = useState("");
  const current = queue[0];

  async function pick(files: File[]) {
    setPreparing(true);
    setProblem(files.length > room ? `A stage takes up to ${EVIDENCE_PHOTOS} photos, so we kept the first ${room}.` : "");
    // One at a time: a phone runs out of memory opening several big photos together.
    for (const file of files.slice(0, room)) {
      try {
        const ready = { id: ++count.current, ...(await prepare(file, kind)) };
        setQueue((q) => [...q, ready]);
      } catch (error) {
        setProblem(`${file.name}: ${error instanceof Error ? error.message : "This file could not be read."}`);
      }
    }
    setPreparing(false);
  }

  return (
    <div className={styles.wrap}>
      {current ? (
        <Composer
          key={current.id}
          kind={kind}
          item={current}
          waiting={queue.length - 1}
          milestoneId={milestoneId}
          onDone={() => {
            if (current.preview) URL.revokeObjectURL(current.preview);
            setQueue((q) => q.filter((item) => item.id !== current.id));
          }}
        />
      ) : (
        <div className={styles.pick}>
          <input
            id={id}
            type="file"
            accept={words.accept}
            multiple={kind === "photo" && room > 1}
            className={styles.input}
            aria-describedby={`${id}-note`}
            disabled={preparing}
            onChange={(event) => {
              const files = [...(event.currentTarget.files ?? [])];
              // Lets the same file be picked again after cancelling it.
              event.currentTarget.value = "";
              if (files.length) void pick(files);
            }}
          />
          <label htmlFor={id} className={`ms-btn ms-btn--secondary ms-btn--sm ${styles.button}`}>
            <Icon name="plus" size={14} style={{ width: 14, height: 14 }} />
            {preparing ? "Preparing…" : words.pick}
          </label>
          <span id={`${id}-note`} className={styles.note}>
            {words.note}
          </span>
        </div>
      )}
      <div aria-live="polite">
        <FieldError message={problem} />
      </div>
    </div>
  );
}
