"use client";

import { useActionState, useId, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { Header } from "@/components/landing/header";
import { Footer } from "@/components/landing/footer";
import { Icon } from "@/components/ui/icon";
import { ActionMessage, FormError, FormSuccess, SubmitButton } from "@/components/ui/form-status";
import { createCampaign, saveCampaignWizardProgress } from "@/server/actions/creator";
import { Select } from "@/components/ui/select";
import { LocationAutocomplete } from "@/components/ui/location-autocomplete";
import { CampaignArtwork } from "@/components/campaign/campaign-artwork";
import { CAMPAIGN_CATEGORIES, MAX_GOAL, WHOLE_PROJECT_STAGE } from "@/lib/campaign-options";
import { partsInDollars, signOf, toDollars, type Money } from "@/lib/currencies";
import { usd } from "@/lib/format";
import { toJpegDataUrl } from "@/lib/image-file";
import type { CampaignWizardDraft } from "@/lib/view-models";
import uploadStyles from "./campaign-image-upload.module.css";

type Step = 1 | 2 | 3 | 4;

interface MilestoneDraft {
  label: string;
  amount: string;
  note: string;
}

function StepDots({ step }: { step: Step }) {
  const labels = ["Basics", "Funding", "Escrow", "Review"];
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

/** Hold donations in escrow, or have them come straight to the creator. */
function EscrowChoice({ escrow, onChange }: { escrow: boolean; onChange: (escrow: boolean) => void }) {
  const options = [
    {
      value: true,
      title: "Hold them in escrow",
      body: "Donations are held safely and released to you as you show the work is done. If a stage fails, donors get that money back.",
    },
    {
      value: false,
      title: "Send them straight to me",
      body: "No escrow and no stages. Each donation reaches your account two working days after it's made.",
    },
  ];
  return (
    <fieldset style={{ border: 0, margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 10 }}>
      <legend style={{ padding: 0, marginBottom: 10, fontSize: 15, fontWeight: 600 }}>What should happen to donations?</legend>
      {options.map((o) => {
        const active = o.value === escrow;
        const id = `cc-escrow-${o.value ? "on" : "off"}`;
        return (
          <label
            key={id}
            htmlFor={id}
            style={{
              display: "flex",
              alignItems: "flex-start",
              gap: 12,
              padding: 14,
              border: active ? "1px solid hsl(var(--primary))" : "1px solid hsl(var(--border))",
              borderRadius: "var(--radius-md)",
              background: active ? "hsl(var(--secondary))" : "hsl(var(--surface))",
              cursor: "pointer",
            }}
          >
            <input
              id={id}
              type="radio"
              name="cc-escrow"
              checked={active}
              onChange={() => onChange(o.value)}
              aria-labelledby={`${id}-title`}
              aria-describedby={`${id}-body`}
              style={{ marginTop: 3, flexShrink: 0, accentColor: "hsl(var(--primary))" }}
            />
            <span style={{ display: "flex", flexDirection: "column", gap: 3 }}>
              <span style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
                <span id={`${id}-title`} style={{ fontSize: 14, fontWeight: 600 }}>{o.title}</span>
                {o.value && <span className="ms-badge ms-badge--outline">Recommended</span>}
              </span>
              <span id={`${id}-body`} style={{ fontSize: 13, lineHeight: 1.5, color: "hsl(var(--muted-foreground))" }}>{o.body}</span>
            </span>
          </label>
        );
      })}
    </fieldset>
  );
}

export function CreateCampaignPage({ initialDraft, currencies }: { initialDraft: CampaignWizardDraft | null; currencies: Money[] }) {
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
  const [currency, setCurrency] = useState(initialDraft?.goal ? initialDraft.currency : currencies[0].currency);
  const [duration, setDuration] = useState(initialDraft?.duration ?? "30");

  const [escrow, setEscrow] = useState(initialDraft?.escrow ?? true);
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
  /*
   * Amounts are typed in the creator's currency and saved as whole dollars at
   * today's rate. `money` is missing when a saved draft was typed in a currency
   * there's no rate for right now. A rate seen once is kept: switching the
   * site's currency halfway sends other rates, and the amounts already typed
   * still need theirs.
   */
  const [rates, setRates] = useState(currencies);
  const unseen = currencies.filter((option) => !rates.some((rate) => rate.currency === option.currency));
  if (unseen.length) setRates([...rates, ...unseen]);
  const money = rates.find((rate) => rate.currency === currency);
  const goalDollars = money ? toDollars(goalNum, money) : 0;
  const stageDollars = partsInDollars(stages.map((m) => Number(m.amount) || 0), goalDollars);
  const typed = (amount: number) => `${signOf(currency)}${amount.toLocaleString("en-US")}`;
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
  const canContinueStep2 = goalDollars > 0 && goalDollars <= MAX_GOAL;
  const canContinueStep3 = !escrow || (stages.every(
    (m) => m.label.trim() && Number(m.amount) > 0,
  ) && (stages.length === 0 || (milestonesTotal === goalNum && stageDollars.every((dollars) => dollars > 0))));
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
    escrow,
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
              {title || "Your campaign"}{" "}
              {!escrow
                ? "sends donations straight to you, without escrow"
                : stages.length
                  ? `has ${stages.length} ${stages.length === 1 ? "stage" : "stages"} totalling ${typed(milestonesTotal)}`
                  : `is held in escrow as one stage of ${typed(goalNum)}`}
              . {state.message}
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
              Raise money in a way donors can trust
            </h1>
            <p
              style={{
                margin: "4px 0 0",
                fontSize: 15,
                lineHeight: 1.6,
                color: "hsl(var(--muted-foreground))",
              }}
            >
              Hold donations in escrow and release them as you show the work is
              done, or have them come straight to you. You choose in step 3.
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
                    <LocationAutocomplete id="cc-location" value={location} onChange={setLocation} />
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
                        setImageData(await toJpegDataUrl(file, { maxSide: 1600, maxBytes: 800 * 1024 }));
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
                    <Select id="cc-currency" options={[...new Set([currency, ...rates.map((rate) => rate.currency)])]} value={currency} onChange={setCurrency} />
                  </Field>
                </div>
                {!money ? (
                  <p role="alert" style={{ margin: 0, color: "hsl(var(--destructive))", fontSize: 12, lineHeight: 1.5 }}>
                    There&apos;s no {currency} rate right now. Try again in a few minutes, or enter the goal in US dollars.
                  </p>
                ) : goalDollars > MAX_GOAL ? (
                  <p role="alert" style={{ margin: 0, color: "hsl(var(--destructive))", fontSize: 12, lineHeight: 1.5 }}>
                    The most a campaign can raise is {usd(MAX_GOAL)}.
                  </p>
                ) : (
                  currency !== "USD" &&
                  goalNum > 0 && (
                    <p style={{ margin: 0, color: "hsl(var(--muted-foreground))", fontSize: 12, lineHeight: 1.5 }}>
                      Saved as {usd(goalDollars)}. OneRaise keeps its books in US dollars, so the goal people see in {currency} moves a little with the
                      exchange rate.
                    </p>
                  )
                )}
                <Field
                  label="Days to raise it"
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
                    Next you choose whether donations are held in escrow or come
                    straight to you.
                  </span>
                </div>
              </>
            )}

            {step === 3 && <EscrowChoice escrow={escrow} onChange={setEscrow} />}
            {step === 3 && !escrow && (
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
                <Icon name="alert-triangle" size={14} style={{ width: 14, height: 14, marginTop: 2, color: "hsl(var(--warning))", flexShrink: 0 }} />
                <span style={{ fontSize: 12, lineHeight: 1.5, color: "hsl(var(--muted-foreground))" }}>
                  Your campaign is marked No escrow, and donors are told OneRaise can&apos;t refund them. That can make some people give less.
                  You can&apos;t change this once the campaign is saved.
                </span>
              </div>
            )}
            {step === 3 && escrow && (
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
                  done. You can&apos;t change this once the campaign is saved.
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
                          placeholder={`Amount in ${currency}`}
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
                      ? `${typed(milestonesTotal)} of ${typed(goalNum)}`
                      : typed(goalNum)}
                  </span>
                </div>
                {stages.length > 0 && milestonesTotal !== goalNum && (
                  <p role="alert" style={{ margin: 0, color: "hsl(var(--destructive))", fontSize: 12, lineHeight: 1.5 }}>
                    Stage amounts must total {typed(goalNum)} to continue.
                  </p>
                )}
                {stages.length > 0 && milestonesTotal === goalNum && stageDollars.some((dollars) => dollars < 1) && (
                  <p role="alert" style={{ margin: 0, color: "hsl(var(--destructive))", fontSize: 12, lineHeight: 1.5 }}>
                    Every stage has to be worth at least one US dollar.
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
                    {typed(goalNum)}
                    {currency === "USD" ? "" : ` (${usd(goalDollars)})`} · {duration} days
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
                    {escrow ? `Held in escrow · ${reviewStages.length} ${reviewStages.length === 1 ? "stage" : "stages"}` : "No escrow"}
                  </span>
                  {!escrow && (
                    <span style={{ fontSize: 13, lineHeight: 1.5 }}>
                      Each donation goes straight to you, less the 2.5% fee. Donors are told OneRaise can&apos;t refund it.
                    </span>
                  )}
                  {escrow && reviewStages.map((m, i) => (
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
                        {typed(Number(m.amount) || 0)}
                      </span>
                    </div>
                  ))}
                </div>
                {escrow && stages.length > 0 && milestonesTotal !== goalNum && (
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
                      Milestones must add up to your {typed(goalNum)} funding goal before you can continue. They currently total {typed(milestonesTotal)}.
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          <FormError message={state.error} />
          <ActionMessage state={progressState} />

          {/* On a phone the main button takes a line of its own; all three don't fit on one. */}
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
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
                style={{ marginLeft: "auto" }}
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
              <form action={saveAction} style={{ marginLeft: "auto" }}>
                <input type="hidden" name="title" value={title} />
                <input type="hidden" name="category" value={category} />
                <input type="hidden" name="location" value={location} />
                <input type="hidden" name="summary" value={summary} />
                <input type="hidden" name="imageData" value={imageData} />
                <input type="hidden" name="goal" value={goalDollars} />
                <input type="hidden" name="currency" value={currency} />
                <input type="hidden" name="duration" value={duration} />
                <input type="hidden" name="escrow" value={escrow ? "on" : "off"} />
                <input type="hidden" name="milestones" value={JSON.stringify(stages.map((m, i) => ({ ...m, amount: stageDollars[i] })))} />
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
