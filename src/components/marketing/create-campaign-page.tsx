"use client";

import { useActionState, useId, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { Header } from "@/components/landing/header";
import { Footer } from "@/components/landing/footer";
import { Icon } from "@/components/ui/icon";
import { ActionMessage, FormError, FormSuccess, SubmitButton } from "@/components/ui/form-status";
import { createCampaign, saveCampaignWizardProgress } from "@/server/actions/creator";
import { Select } from "@/components/ui/select";
import { CampaignArtwork } from "@/components/campaign/campaign-artwork";
import { CAMPAIGN_CATEGORIES, CAMPAIGN_CURRENCIES, WHOLE_PROJECT_STAGE } from "@/lib/campaign-options";
import type { CampaignWizardDraft } from "@/lib/view-models";
import uploadStyles from "./campaign-image-upload.module.css";

type Step = 1 | 2 | 3 | 4;

interface MilestoneDraft {
  label: string;
  amount: string;
  note: string;
}

function StepDots({ step }: { step: Step }) {
  const labels = ["Basics", "Funding", "Milestones", "Review"];
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
      <span
        className="eyebrow numeric"
        style={{ color: "hsl(var(--muted-foreground))" }}
      >
        Step {step} of 4 · {labels[step - 1]}
      </span>
      <div style={{ display: "flex", gap: 6 }}>
        {[1, 2, 3, 4].map((n) => (
          <span
            key={n}
            style={{
              width: 40,
              height: 3,
              borderRadius: 999,
              background:
                n <= step ? "hsl(var(--accent))" : "hsl(var(--border))",
            }}
          />
        ))}
      </div>
    </div>
  );
}

function Field({
  label,
  htmlFor,
  children,
}: {
  label: string;
  htmlFor: string;
  children: ReactNode;
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <label htmlFor={htmlFor} style={{ fontSize: 13, fontWeight: 500 }}>
        {label}
      </label>
      {children}
    </div>
  );
}

async function prepareCampaignImage(file: File): Promise<string> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    throw new Error("Choose a JPG, PNG, or WebP image.");
  }
  if (file.size > 12 * 1024 * 1024) throw new Error("Choose an image smaller than 12 MB.");

  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  if (!context) {
    bitmap.close();
    throw new Error("This image could not be prepared. Try another image.");
  }
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (result) => result ? resolve(result) : reject(new Error("This image could not be prepared. Try another image.")),
      "image/jpeg",
      0.82,
    );
  });
  if (blob.size > 800 * 1024) throw new Error("This image is still too large after resizing. Choose a smaller image.");

  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("This image could not be read."));
    reader.onerror = () => reject(new Error("This image could not be read."));
    reader.readAsDataURL(blob);
  });
}

export function CreateCampaignPage({ initialDraft }: { initialDraft: CampaignWizardDraft | null }) {
  const [step, setStep] = useState<Step>(initialDraft?.step ?? 1);
  const [state, saveAction] = useActionState(createCampaign, {});
  const [progressState, saveProgress] = useActionState(saveCampaignWizardProgress, {});
  const formId = useId();

  const [title, setTitle] = useState(initialDraft?.title ?? "");
  const [category, setCategory] = useState(initialDraft?.category ?? "");
  const [location, setLocation] = useState(initialDraft?.location ?? "");
  const [summary, setSummary] = useState(initialDraft?.summary ?? "");
  const [imageData, setImageData] = useState(initialDraft?.imageData ?? "");
  const [imageFileName, setImageFileName] = useState(initialDraft?.imageFileName ?? "");
  const [imageError, setImageError] = useState("");

  const [goal, setGoal] = useState(initialDraft?.goal ?? "");
  const [currency, setCurrency] = useState(initialDraft?.currency ?? CAMPAIGN_CURRENCIES[0]);
  const [duration, setDuration] = useState(initialDraft?.duration ?? "30");

  const [milestones, setMilestones] = useState<MilestoneDraft[]>(initialDraft?.milestones ?? []);

  // Stages are optional: a row left completely blank is not a stage, and a
  // campaign with none is held as one stage for the whole goal.
  const stages = useMemo(
    () => milestones.filter((m) => m.label.trim() || m.amount.trim() || m.note.trim()),
    [milestones],
  );
  const milestonesTotal = useMemo(
    () => stages.reduce((sum, m) => sum + (Number(m.amount) || 0), 0),
    [stages],
  );
  const goalNum = Number(goal) || 0;
  const reviewStages = stages.length
    ? stages
    : [{ label: WHOLE_PROJECT_STAGE, amount: String(goalNum), note: "" }];

  const updateMilestone = (i: number, patch: Partial<MilestoneDraft>) =>
    setMilestones((ms) =>
      ms.map((m, idx) => (idx === i ? { ...m, ...patch } : m)),
    );
  const addMilestone = () =>
    setMilestones((ms) => [...ms, { label: "", amount: "", note: "" }]);
  const removeMilestone = (i: number) =>
    setMilestones((ms) => ms.filter((_, idx) => idx !== i));

  const canContinueStep1 =
    title.trim().length > 0 &&
    category !== "" &&
    location.trim().length > 0 &&
    summary.trim().length > 0 &&
    imageData.length > 0;
  const canContinueStep2 = goalNum > 0;
  const canContinueStep3 = stages.every(
    (m) => m.label.trim() && Number(m.amount) > 0,
  ) && (stages.length === 0 || milestonesTotal === goalNum);
  const progressPayload = JSON.stringify({
    step,
    title,
    category,
    location,
    summary,
    imageData,
    imageFileName,
    goal,
    currency,
    duration,
    milestones,
  } satisfies CampaignWizardDraft);

  if (state.ok) {
    return (
      <div style={{ background: "hsl(var(--canvas))" }}>
        <Header />
        <div
          style={{
            padding: "80px clamp(20px, 8vw, 120px) 120px",
            display: "flex",
            justifyContent: "center",
          }}
        >
          <div
            style={{
              maxWidth: 480,
              width: "100%",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 16,
              textAlign: "center",
            }}
          >
            <span
              style={{
                width: 48,
                height: 48,
                borderRadius: 999,
                background: "hsl(var(--secondary))",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "hsl(var(--primary))",
              }}
            >
              <Icon name="check" size={22} style={{ width: 22, height: 22 }} />
            </span>
            <h1
              className="font-display"
              style={{
                fontSize: 30,
                lineHeight: 1.25,
                letterSpacing: "-0.014em",
                fontWeight: 600,
                margin: 0,
              }}
            >
              Campaign drafted
            </h1>
            <p
              style={{
                margin: 0,
                fontSize: 15,
                lineHeight: 1.6,
                color: "hsl(var(--muted-foreground))",
              }}
            >
              {title || "Your campaign"} has {milestones.length} milestone
              {milestones.length === 1 ? "" : "s"} totalling {currency}{" "}
              {milestonesTotal.toLocaleString()}. {state.message}
            </p>
            <Link
              href="/creator"
              className="ms-btn ms-btn--primary ms-btn--lg"
              style={{ marginTop: 8 }}
            >
              Go to creator dashboard
            </Link>
          </div>
        </div>
        <Footer />
      </div>
    );
  }

  return (
    <div style={{ background: "hsl(var(--canvas))" }}>
      <Header />
      <div
        style={{
          padding: "56px clamp(20px, 8vw, 120px) 96px",
          display: "flex",
          justifyContent: "center",
        }}
      >
        <div
          style={{
            maxWidth: 640,
            width: "100%",
            display: "flex",
            flexDirection: "column",
            gap: 28,
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div
              className="eyebrow"
              style={{ color: "hsl(var(--muted-foreground))" }}
            >
              Start a campaign
            </div>
            <h1
              className="font-display"
              style={{
                fontSize: "clamp(28px, 3.6vw, 36px)",
                lineHeight: 1.2,
                letterSpacing: "-0.016em",
                fontWeight: 600,
                margin: 0,
              }}
            >
              Break your project into milestones donors can trust
            </h1>
            <p
              style={{
                margin: "4px 0 0",
                fontSize: 15,
                lineHeight: 1.6,
                color: "hsl(var(--muted-foreground))",
              }}
            >
              Every OneRaise campaign is funded in stages. Donors only release
              the next one once you&apos;ve shown the last is done.
            </p>
          </div>

          <StepDots step={step} />
          {initialDraft && <FormSuccess message="Your saved campaign progress has been restored." />}

          <div
            id={formId}
            style={{
              border: "1px solid hsl(var(--border))",
              borderRadius: "var(--radius-lg)",
              background: "hsl(var(--surface))",
              boxShadow: "var(--shadow-xs)",
              padding: 24,
              display: "flex",
              flexDirection: "column",
              gap: 16,
            }}
          >
            {step === 1 && (
              <>
                <Field label="Campaign title" htmlFor="cc-title">
                  <input
                    id="cc-title"
                    type="text"
                    className="ms-input"
                    placeholder="e.g. Rebuilding the indigo dye pits at Kofar Mata"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                  />
                </Field>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
                    gap: 16,
                  }}
                >
                  <Field label="Category" htmlFor="cc-category">
                    <Select
                      id="cc-category"
                      options={CAMPAIGN_CATEGORIES}
                      value={category}
                      onChange={setCategory}
                      placeholder="Choose a category"
                    />
                  </Field>
                  <Field label="Location" htmlFor="cc-location">
                    <input
                      id="cc-location"
                      type="text"
                      className="ms-input"
                      placeholder="City, country"
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                    />
                  </Field>
                </div>
                <Field label="One-line summary" htmlFor="cc-summary">
                  <textarea
                    id="cc-summary"
                    className="ms-input"
                    style={{
                      minHeight: 100,
                      padding: "10px 12px",
                      lineHeight: 1.6,
                    }}
                    placeholder="What are you building, and why does it need donors rather than a loan?"
                    value={summary}
                    onChange={(e) => setSummary(e.target.value)}
                  />
                </Field>
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <label htmlFor="cc-image" style={{ fontSize: 13, fontWeight: 500 }}>Campaign image (required)</label>
                  <div className={uploadStyles.picker}>
                  <input
                    id="cc-image"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className={uploadStyles.input}
                    onChange={async (event) => {
                      const input = event.currentTarget;
                      const file = event.currentTarget.files?.[0];
                      input.value = "";
                      setImageError("");
                      if (!file) {
                        setImageData("");
                        setImageFileName("");
                        return;
                      }
                      setImageFileName(file.name);
                      try {
                        setImageData(await prepareCampaignImage(file));
                      } catch (error) {
                        setImageData("");
                        setImageError(error instanceof Error ? error.message : "This image could not be prepared.");
                      }
                    }}
                  />
                  <label htmlFor="cc-image" className={`ms-btn ms-btn--secondary ms-btn--md ${uploadStyles.button}`}>
                    {imageFileName ? "Change image" : "Choose image"}
                  </label>
                  <span className={uploadStyles.filename}>{imageFileName || "No image chosen"}</span>
                  </div>
                  <span style={{ fontSize: 12, color: "hsl(var(--muted-foreground))" }}>
                    Add a JPG, PNG, or WebP image. It will be resized before saving.
                  </span>
                  {imageError && <span role="alert" style={{ fontSize: 12, color: "hsl(var(--destructive))" }}>{imageError}</span>}
                  {imageData && <CampaignArtwork imageUrl={imageData} caption="Campaign image preview" style={{ width: "100%", aspectRatio: "16 / 10", borderRadius: "var(--radius-md)" }} />}
                </div>
              </>
            )}

            {step === 2 && (
              <>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))",
                    gap: 16,
                  }}
                >
                  <Field label="Funding goal" htmlFor="cc-goal">
                    <input
                      id="cc-goal"
                      type="text"
                      inputMode="numeric"
                      className="ms-input"
                      placeholder="60000"
                      value={goal ? Number(goal).toLocaleString("en-US") : ""}
                      onChange={(e) => setGoal(e.target.value.replace(/\D/g, ""))}
                    />
                  </Field>
                  <Field label="Currency" htmlFor="cc-currency">
                    <Select id="cc-currency" options={CAMPAIGN_CURRENCIES} value={currency} onChange={setCurrency} />
                  </Field>
                </div>
                <Field
                  label="Days to raise the first milestone"
                  htmlFor="cc-duration"
                >
                  <input
                    id="cc-duration"
                    type="number"
                    min={7}
                    max={90}
                    className="ms-input"
                    value={duration}
                    onChange={(e) => setDuration(e.target.value)}
                  />
                </Field>
                <div
                  style={{
                    display: "flex",
                    alignItems: "flex-start",
                    gap: 10,
                    padding: "12px 14px",
                    border: "1px solid hsl(var(--border))",
                    borderRadius: "var(--radius-md)",
                    background: "hsl(var(--canvas))",
                  }}
                >
                  <Icon
                    name="lock"
                    size={14}
                    style={{
                      width: 14,
                      height: 14,
                      marginTop: 2,
                      color: "hsl(var(--muted-foreground))",
                      flexShrink: 0,
                    }}
                  />
                  <span
                    style={{
                      fontSize: 12,
                      lineHeight: 1.5,
                      color: "hsl(var(--muted-foreground))",
                    }}
                  >
                    None of this reaches you at launch, it holds in escrow and
                    releases only as milestones you define next are approved.
                  </span>
                </div>
              </>
            )}

            {step === 3 && (
              <>
                <p
                  style={{
                    margin: 0,
                    fontSize: 13,
                    lineHeight: 1.6,
                    color: "hsl(var(--muted-foreground))",
                  }}
                >
                  Stages are optional. Split the work up and each stage
                  releases on its own, or leave this blank and your whole goal
                  is held as one stage, released once you show the project is
                  done.
                </p>
                <div
                  style={{ display: "flex", flexDirection: "column", gap: 14 }}
                >
                  {milestones.map((m, i) => (
                    <div
                      key={i}
                      style={{
                        border: "1px solid hsl(var(--border))",
                        borderRadius: "var(--radius-md)",
                        padding: 14,
                        display: "flex",
                        flexDirection: "column",
                        gap: 10,
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                        }}
                      >
                        <span
                          className="eyebrow numeric"
                          style={{ color: "hsl(var(--muted-foreground))" }}
                        >
                          Stage {String(i + 1).padStart(2, "0")}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeMilestone(i)}
                          className="ms-btn ms-btn--ghost ms-btn--sm"
                        >
                          Remove
                        </button>
                      </div>
                      <div
                        style={{
                          display: "grid",
                          gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))",
                          gap: 12,
                        }}
                      >
                        <input
                          type="text"
                          className="ms-input"
                          placeholder="What this stage delivers, e.g. Pit relining"
                          value={m.label}
                          onChange={(e) =>
                            updateMilestone(i, { label: e.target.value })
                          }
                        />
                        <input
                          type="number"
                          min={0}
                          className="ms-input"
                          placeholder={`${currency} amount`}
                          value={m.amount}
                          onChange={(e) =>
                            updateMilestone(i, { amount: e.target.value })
                          }
                        />
                      </div>
                      <textarea
                        className="ms-input"
                        style={{
                          minHeight: 64,
                          padding: "10px 12px",
                          lineHeight: 1.6,
                          fontSize: 13,
                        }}
                        placeholder="What evidence you'll submit, photos, receipts, a note against these terms"
                        value={m.note}
                        onChange={(e) =>
                          updateMilestone(i, { note: e.target.value })
                        }
                      />
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={addMilestone}
                  className="ms-btn ms-btn--secondary ms-btn--md"
                  style={{ width: "100%" }}
                >
                  {milestones.length ? "Add another stage" : "Add a stage"}
                </button>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 12,
                    padding: "12px 14px",
                    borderRadius: "var(--radius-md)",
                    background:
                      stages.length === 0 || milestonesTotal === goalNum
                        ? "hsl(var(--secondary))"
                        : "hsl(var(--canvas))",
                    border: "1px solid hsl(var(--border))",
                  }}
                >
                  <span style={{ fontSize: 13 }}>
                    {stages.length ? "Milestones total" : "One stage for the whole goal"}
                  </span>
                  <span
                    className="numeric"
                    style={{ fontSize: 14, fontWeight: 600 }}
                  >
                    {stages.length
                      ? `${currency} ${milestonesTotal.toLocaleString()} of ${currency} ${goalNum.toLocaleString()}`
                      : `${currency} ${goalNum.toLocaleString()}`}
                  </span>
                </div>
                {stages.length > 0 && milestonesTotal !== goalNum && (
                  <p role="alert" style={{ margin: 0, color: "hsl(var(--destructive))", fontSize: 12, lineHeight: 1.5 }}>
                    Stage amounts must total {currency} {goalNum.toLocaleString()} to continue.
                  </p>
                )}
              </>
            )}

            {step === 4 && (
              <div
                style={{ display: "flex", flexDirection: "column", gap: 16 }}
              >
                <CampaignArtwork imageUrl={imageData || null} caption="Campaign image preview" style={{ width: "100%", aspectRatio: "16 / 10", borderRadius: "var(--radius-md)" }} />
                <div
                  style={{ display: "flex", flexDirection: "column", gap: 3 }}
                >
                  <span
                    className="font-display"
                    style={{
                      fontSize: 21,
                      fontWeight: 600,
                      letterSpacing: "-0.010em",
                    }}
                  >
                    {title || "Untitled campaign"}
                  </span>
                  <span
                    style={{
                      fontSize: 13,
                      color: "hsl(var(--muted-foreground))",
                    }}
                  >
                    {category} · {location || "No location set"}
                  </span>
                  <p
                    style={{ margin: "8px 0 0", fontSize: 14, lineHeight: 1.6 }}
                  >
                    {summary || "No summary written yet."}
                  </p>
                </div>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "12px 0",
                    borderTop: "1px solid hsl(var(--border))",
                  }}
                >
                  <span
                    style={{
                      fontSize: 13,
                      color: "hsl(var(--muted-foreground))",
                    }}
                  >
                    Funding goal
                  </span>
                  <span
                    className="numeric"
                    style={{ fontSize: 14, fontWeight: 600 }}
                  >
                    {currency} {goalNum.toLocaleString()} · {duration} days
                  </span>
                </div>
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 8,
                    borderTop: "1px solid hsl(var(--border))",
                    paddingTop: 12,
                  }}
                >
                  <span
                    className="eyebrow"
                    style={{ color: "hsl(var(--muted-foreground))" }}
                  >
                    {reviewStages.length} milestone
                    {reviewStages.length === 1 ? "" : "s"}
                  </span>
                  {reviewStages.map((m, i) => (
                    <div
                      key={i}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 12,
                      }}
                    >
                      <span style={{ fontSize: 13 }}>
                        {String(i + 1).padStart(2, "0")} ·{" "}
                        {m.label || "Untitled stage"}
                      </span>
                      <span
                        className="numeric"
                        style={{ fontSize: 13, fontWeight: 600 }}
                      >
                        {currency} {(Number(m.amount) || 0).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
                {stages.length > 0 && milestonesTotal !== goalNum && (
                  <div
                    style={{
                      display: "flex",
                      alignItems: "flex-start",
                      gap: 10,
                      padding: "12px 14px",
                      border: "1px solid hsl(var(--warning))",
                      borderRadius: "var(--radius-md)",
                      background: "hsl(var(--canvas))",
                    }}
                  >
                    <Icon
                      name="alert-triangle"
                      size={14}
                      style={{
                        width: 14,
                        height: 14,
                        marginTop: 2,
                        color: "hsl(var(--warning))",
                        flexShrink: 0,
                      }}
                    />
                    <span
                      style={{
                        fontSize: 12,
                        lineHeight: 1.5,
                        color: "hsl(var(--muted-foreground))",
                      }}
                    >
                      Milestones must add up to your {currency} {goalNum.toLocaleString()} funding goal before you can continue. They currently total {currency} {milestonesTotal.toLocaleString()}.
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          <FormError message={state.error} />
          <ActionMessage state={progressState} />

          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              {step > 1 && (
                <button
                  type="button"
                  className="ms-btn ms-btn--ghost ms-btn--lg"
                  onClick={() => setStep((s) => (s - 1) as Step)}
                >
                  Back
                </button>
              )}
              <form action={saveProgress}>
                <input type="hidden" name="draft" value={progressPayload} />
                <SubmitButton className="ms-btn ms-btn--ghost ms-btn--md" pendingLabel="Saving…">
                  Save progress
                </SubmitButton>
              </form>
            </div>
            {step < 4 ? (
              <button
                type="button"
                className="ms-btn ms-btn--primary ms-btn--lg"
                disabled={
                  (step === 1 && !canContinueStep1) ||
                  (step === 2 && !canContinueStep2) ||
                  (step === 3 && !canContinueStep3)
                }
                onClick={() => setStep((s) => (s + 1) as Step)}
              >
                Continue
              </button>
            ) : (
              <form action={saveAction}>
                <input type="hidden" name="title" value={title} />
                <input type="hidden" name="category" value={category} />
                <input type="hidden" name="location" value={location} />
                <input type="hidden" name="summary" value={summary} />
                <input type="hidden" name="imageData" value={imageData} />
                <input type="hidden" name="goal" value={goal} />
                <input type="hidden" name="currency" value={currency} />
                <input type="hidden" name="duration" value={duration} />
                <input type="hidden" name="milestones" value={JSON.stringify(stages)} />
                <SubmitButton className="ms-btn ms-btn--primary ms-btn--lg" pendingLabel="Saving…">
                  Save as draft
                </SubmitButton>
              </form>
            )}
          </div>
        </div>
      </div>
      <Footer />
    </div>
  );
}
