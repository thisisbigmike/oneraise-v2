"use client";

import { startTransition, useActionState, useState } from "react";
import { upload } from "@vercel/blob/client";
import Link from "next/link";
import Image from "next/image";
import { Icon } from "@/components/ui/icon";
import { Avatar } from "@/components/ui/avatar";
import { ActionMessage, FieldError, SubmitButton } from "@/components/ui/form-status";
import { Select } from "@/components/ui/select";
import { Card, NotificationsForm, SecurityCard } from "@/components/account/account-forms";
import { CreatorShell } from "@/components/creator/creator-shell";
import { CreatorSettingsImageField } from "@/components/creator/creator-image-upload";
import { LocationAutocomplete } from "@/components/ui/location-autocomplete";
import { addPayoutAccount, submitIdentityDocuments, updateStudio } from "@/server/actions/creator";
import { signOut } from "@/server/actions/auth";
import type { CreatorSettingsData, CreatorShellData } from "@/lib/view-models";
import { IDENTITY_DOCUMENTS, IDENTITY_FILE_TYPES, IDENTITY_MAX_BYTES, identityFolder, type IdentityDocumentKey } from "@/lib/identity";

function StudioCard({ data }: { data: CreatorSettingsData }) {
  const [state, action] = useActionState(updateStudio, {});
  const [locationPreview, setLocationPreview] = useState(data.location);
  return (
    <Card title="Studio profile">
      <form id="creator-studio-settings" action={action}>
        <div style={{ padding: 20, display: "flex", flexDirection: "column", gap: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            {data.profileImageUrl ? <Image src={data.profileImageUrl} alt="Creator profile" width={56} height={56} unoptimized style={{ width: 56, height: 56, borderRadius: "50%", objectFit: "cover" }} /> : <Avatar initials={data.initials} size={56} fontSize={17} />}
            <span style={{ fontSize: 13, color: "hsl(var(--muted-foreground))" }}>
              Your public profile helps donors learn about you and find your campaigns.
            </span>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 16 }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <label htmlFor="creator-profile-image" style={{ fontSize: 14, fontWeight: 500 }}>Profile picture</label>
              <CreatorSettingsImageField key={`profile-${state.ok ? "saved" : "idle"}`} id="creator-profile-image" name="profileImage" label="Profile picture" currentUrl={data.profileImageUrl} required={!data.profileImageUrl} formId="creator-studio-settings" error={state.fieldErrors?.profileImage} />
              <span style={{ fontSize: 12, color: "hsl(var(--muted-foreground))" }}>{data.profileImageUrl ? "JPG, PNG or WebP, up to 2 MB." : "Required to complete your public profile. JPG, PNG or WebP, up to 2 MB."}</span>
              <FieldError message={state.fieldErrors?.profileImage} />
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <label htmlFor="creator-cover-image" style={{ fontSize: 14, fontWeight: 500 }}>Cover picture</label>
              <CreatorSettingsImageField key={`cover-${state.ok ? "saved" : "idle"}`} id="creator-cover-image" name="coverImage" label="Cover picture" currentUrl={data.coverImageUrl} required={!data.coverImageUrl} formId="creator-studio-settings" error={state.fieldErrors?.coverImage} />
              <span style={{ fontSize: 12, color: "hsl(var(--muted-foreground))" }}>{data.coverImageUrl ? "A wide photo for the top of your profile, up to 2 MB." : "Required to complete your public profile. JPG, PNG or WebP, up to 2 MB."}</span>
              <FieldError message={state.fieldErrors?.coverImage} />
            </div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 16 }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <label htmlFor="cs-studio" style={{ fontSize: 14, fontWeight: 500 }}>
                Studio name
              </label>
              <input id="cs-studio" name="name" type="text" className="ms-input" defaultValue={data.studioName} required />
              <FieldError message={state.fieldErrors?.name} />
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <label htmlFor="cs-loc" style={{ fontSize: 14, fontWeight: 500 }}>
                Location
              </label>
              <LocationAutocomplete id="cs-loc" name="location" value={locationPreview} onChange={setLocationPreview} required />
              <span style={{ fontSize: 12, color: "hsl(var(--muted-foreground))" }}>Profile preview: {locationPreview || "Add your city and country"}</span>
              <FieldError message={state.fieldErrors?.location} />
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <label htmlFor="cs-bio" style={{ fontSize: 14, fontWeight: 500 }}>
              About the studio
            </label>
            <textarea
              id="cs-bio"
              name="bio"
              maxLength={600}
              className="ms-input"
              style={{ minHeight: 88, padding: "10px 12px", lineHeight: 1.6 }}
              defaultValue={data.bio}
            />
            <FieldError message={state.fieldErrors?.bio} />
          </div>
        </div>
        <div
          style={{
            borderTop: "1px solid hsl(var(--border))",
            padding: "16px 20px",
            display: "flex",
            flexDirection: "column",
            gap: 12,
            background: "hsl(var(--canvas))",
          }}
        >
          <ActionMessage state={state} />
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <SubmitButton className="ms-btn ms-btn--primary ms-btn--md" pendingLabel="Saving…">
              Save changes
            </SubmitButton>
            <button type="reset" className="ms-btn ms-btn--ghost ms-btn--md">
              Discard
            </button>
          </div>
        </div>
      </form>
    </Card>
  );
}

function IdentityCard({ data }: { data: CreatorSettingsData }) {
  const [state, submit, submitting] = useActionState(submitIdentityDocuments, {});
  const [files, setFiles] = useState<Partial<Record<IdentityDocumentKey, File>>>({});
  const [progress, setProgress] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const canSubmit = data.kycStatus !== "verified" && data.kycStatus !== "pending";
  const busy = progress != null || submitting;

  // Files go from the browser straight to private storage; the action only gets their paths.
  async function send(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setUploadError(null);
    const missing = IDENTITY_DOCUMENTS.filter((d) => !files[d.key]);
    if (missing.length) return setUploadError(`Add your ${missing.map((d) => d.label.toLowerCase()).join(" and ")}.`);
    const form = new FormData();
    try {
      for (const [i, doc] of IDENTITY_DOCUMENTS.entries()) {
        const file = files[doc.key]!;
        setProgress(`Uploading ${i + 1} of ${IDENTITY_DOCUMENTS.length}…`);
        const blob = await upload(`${identityFolder(data.creatorId)}${doc.key}-${file.name.replace(/[^\w.-]/g, "_")}`, file, {
          access: "private",
          handleUploadUrl: "/api/identity-upload",
          contentType: file.type,
        });
        form.set(doc.key, blob.pathname);
        form.set(`${doc.key}Name`, file.name);
      }
    } catch (error) {
      setProgress(null);
      return setUploadError(`Upload failed: ${(error as Error).message}`);
    }
    setProgress(null);
    startTransition(() => submit(form));
  }

  return (
    <div
      id="identity"
      style={{
        border: "1px solid hsl(var(--border))",
        borderRadius: "var(--radius-lg)",
        background: "hsl(var(--surface))",
        boxShadow: "var(--shadow-xs)",
        overflow: "hidden",
        scrollMarginTop: 24,
      }}
    >
      <div style={{ padding: 20, borderBottom: "1px solid hsl(var(--border))", display: "flex", alignItems: "center", gap: 16 }}>
        <h3 className="font-display" style={{ fontSize: 19, lineHeight: 1.3, fontWeight: 600, letterSpacing: "-0.010em", margin: 0, flex: 1 }}>
          Identity
        </h3>
        <span className={`ms-badge ms-badge--${data.kycStatus === "verified" ? "outline" : data.kycStatus === "rejected" ? "destructive" : "warning"}`}>
          <Icon name="shield-check" size={12} style={{ width: 12, height: 12 }} />
          {data.kycLabel}
        </span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 2, padding: "18px 20px", borderBottom: "1px solid hsl(var(--border))" }}>
        <span style={{ fontSize: 14, fontWeight: 500 }}>Documents on file</span>
        <span className="numeric" style={{ fontSize: 13, color: "hsl(var(--muted-foreground))" }}>
          {data.documentsMeta}
        </span>
      </div>
      {canSubmit && (
        <form onSubmit={send} style={{ display: "flex", flexDirection: "column", gap: 16, padding: "18px 20px", borderBottom: "1px solid hsl(var(--border))" }}>
          {IDENTITY_DOCUMENTS.map((doc) => (
            <label key={doc.key} htmlFor={`id-${doc.key}`} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span style={{ fontSize: 14, fontWeight: 500 }}>{doc.label}</span>
              <span style={{ fontSize: 12, color: "hsl(var(--muted-foreground))" }}>{doc.meta}. JPG, PNG, WebP or PDF, up to 10 MB.</span>
              <input
                id={`id-${doc.key}`}
                type="file"
                accept={IDENTITY_FILE_TYPES.join(",")}
                disabled={busy}
                onChange={(event) => {
                  const file = event.currentTarget.files?.[0];
                  if (file && (!IDENTITY_FILE_TYPES.includes(file.type) || file.size > IDENTITY_MAX_BYTES)) {
                    event.currentTarget.value = "";
                    setUploadError(`${doc.label}: choose a JPG, PNG, WebP or PDF up to 10 MB.`);
                    return;
                  }
                  setUploadError(null);
                  setFiles((current) => ({ ...current, [doc.key]: file }));
                }}
                style={{ fontSize: 13 }}
              />
            </label>
          ))}
          <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <button type="submit" className="ms-btn ms-btn--secondary ms-btn--md" disabled={busy}>
              {progress ?? (submitting ? "Submitting…" : data.kycStatus === "none" ? "Submit documents" : "Resubmit documents")}
            </button>
            <span style={{ fontSize: 12, color: "hsl(var(--muted-foreground))" }}>Only OneRaise moderators can open these files.</span>
          </div>
          {uploadError && <ActionMessage state={{ error: uploadError }} />}
        </form>
      )}
      {(state.ok || state.error) && (
        <div style={{ padding: "12px 20px", borderBottom: "1px solid hsl(var(--border))" }}>
          <ActionMessage state={state} />
        </div>
      )}
      <div style={{ padding: "16px 20px", display: "flex", alignItems: "center", gap: 8, color: "hsl(var(--muted-foreground))" }}>
        <Icon name="lock" size={14} style={{ width: 14, height: 14 }} />
        <span style={{ fontSize: 12, lineHeight: 1.4 }}>
          Verification is re-checked yearly and whenever your payout account changes. Releases pause while it lapses.
        </span>
      </div>
    </div>
  );
}

function PayoutCard({ data }: { data: CreatorSettingsData }) {
  const [kind, setKind] = useState<"local" | "crypto">("local");
  const [state, submit] = useActionState(addPayoutAccount, {});
  return (
    <Card title="Payout account">
      <div style={{ display: "flex", alignItems: "center", gap: 20, padding: "18px 20px", borderBottom: "1px solid hsl(var(--border))" }}>
        <span style={{ width: 44, height: 30, border: "1px solid hsl(var(--border))", borderRadius: 6, background: "hsl(var(--canvas))", flexShrink: 0 }} />
        <div style={{ display: "flex", flexDirection: "column", gap: 2, flex: 1, minWidth: 0 }}>
          <span className="numeric" style={{ fontSize: 14, fontWeight: 500 }}>
            {data.payoutAccount}
          </span>
          <span className="numeric" style={{ fontSize: 13, color: "hsl(var(--muted-foreground))" }}>
            {data.payoutCurrency} · {data.studioName}
          </span>
        </div>
        {data.payoutAccountAdded && data.kycStatus === "verified" && <span className="ms-badge ms-badge--neutral">Verified</span>}
      </div>
      {!data.payoutAccountAdded && (
        <form action={submit} style={{ padding: 20, display: "flex", flexDirection: "column", gap: 14, borderBottom: "1px solid hsl(var(--border))" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <label htmlFor="payout-kind" style={{ fontSize: 14, fontWeight: 500 }}>Payout method</label>
            <Select
              id="payout-kind"
              options={["Local bank account", "Crypto wallet"]}
              value={kind === "local" ? "Local bank account" : "Crypto wallet"}
              onChange={(value) => setKind(value === "Crypto wallet" ? "crypto" : "local")}
            />
            <input type="hidden" name="kind" value={kind} />
            <FieldError message={state.fieldErrors?.kind} />
          </div>
          {kind === "local" ? (
            <>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 14 }}>
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <label htmlFor="payout-bank" style={{ fontSize: 14, fontWeight: 500 }}>Bank name</label>
                  <input id="payout-bank" name="bankName" className="ms-input" autoComplete="organization" required />
                  <FieldError message={state.fieldErrors?.bankName} />
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <label htmlFor="payout-holder" style={{ fontSize: 14, fontWeight: 500 }}>Account holder name</label>
                  <input id="payout-holder" name="accountName" className="ms-input" autoComplete="name" required />
                  <FieldError message={state.fieldErrors?.accountName} />
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <label htmlFor="payout-number" style={{ fontSize: 14, fontWeight: 500 }}>Account number</label>
                  <input id="payout-number" name="accountNumber" className="ms-input" autoComplete="off" required />
                  <FieldError message={state.fieldErrors?.accountNumber} />
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <label htmlFor="payout-country" style={{ fontSize: 14, fontWeight: 500 }}>Account country</label>
                  <input id="payout-country" name="country" className="ms-input" autoComplete="country-name" required />
                  <FieldError message={state.fieldErrors?.country} />
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <label htmlFor="payout-currency" style={{ fontSize: 14, fontWeight: 500 }}>Account currency</label>
                  <Select id="payout-currency" name="currency" options={["USD", "GBP", "EUR", "NGN"]} defaultValue="USD" />
                  <FieldError message={state.fieldErrors?.currency} />
                </div>
              </div>
            </>
          ) : (
            <>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 14 }}>
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <label htmlFor="payout-asset" style={{ fontSize: 14, fontWeight: 500 }}>Coin or token</label>
                  <input id="payout-asset" name="asset" className="ms-input" placeholder="USDC" autoCapitalize="characters" required />
                  <FieldError message={state.fieldErrors?.asset} />
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <label htmlFor="payout-network" style={{ fontSize: 14, fontWeight: 500 }}>Network</label>
                  <input id="payout-network" name="network" className="ms-input" placeholder="e.g. Ethereum, Solana" required />
                  <FieldError message={state.fieldErrors?.network} />
                </div>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <label htmlFor="payout-wallet" style={{ fontSize: 14, fontWeight: 500 }}>Wallet address</label>
                <input id="payout-wallet" name="walletAddress" className="ms-input" autoComplete="off" spellCheck={false} required />
                <FieldError message={state.fieldErrors?.walletAddress} />
              </div>
              <p style={{ margin: 0, fontSize: 12, lineHeight: 1.5, color: "hsl(var(--muted-foreground))" }}>
                Make sure the selected network matches your wallet address. Crypto transfers sent to the wrong network may be lost.
              </p>
            </>
          )}
          <ActionMessage state={state} />
          <div><SubmitButton className="ms-btn ms-btn--primary ms-btn--md" pendingLabel="Saving…">Save payout account</SubmitButton></div>
        </form>
      )}
      <div style={{ display: "flex", alignItems: "center", gap: 20, padding: "18px 20px", borderBottom: "1px solid hsl(var(--border))" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 2, flex: 1, minWidth: 0 }}>
          <span style={{ fontSize: 14, fontWeight: 500 }}>Next payout</span>
          <span className="numeric" style={{ fontSize: 13, color: "hsl(var(--muted-foreground))" }}>
            {data.nextPayoutNote}
          </span>
        </div>
        <Link href="/creator/payouts" style={{ fontSize: 13 }}>
          Payout history
        </Link>
      </div>
      <div style={{ padding: "16px 20px", display: "flex", alignItems: "center", gap: 8, color: "hsl(var(--muted-foreground))" }}>
        <Icon name="alert-triangle" size={14} style={{ width: 14, height: 14 }} />
        <span style={{ fontSize: 12, lineHeight: 1.4 }}>
          {data.payoutAccountAdded ? (
            <>To change the payout account, contact <Link href="/contact">support</Link>. Changes pause releases for 72 hours and re-run identity checks.</>
          ) : (
            <>Releases remain paused until your identity check is complete and your payout account is verified.</>
          )}
        </span>
      </div>
    </Card>
  );
}

function SettingsBody({ data }: { data: CreatorSettingsData }) {
  return (
    <>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <div className="eyebrow" style={{ color: "hsl(var(--muted-foreground))" }}>
          Creator
        </div>
        <h2 className="font-display" style={{ fontSize: 30, lineHeight: 1.2, letterSpacing: "-0.014em", fontWeight: 600, margin: 0 }}>
          Account settings
        </h2>
      </div>
      <StudioCard data={data} />
      <IdentityCard data={data} />
      <PayoutCard data={data} />
      <SecurityCard
        passwordChanged={data.passwordChanged}
        twoFactor={data.twoFactor}
        twoFactorMeta={data.twoFactor ? (data.campaignLive ? "Can't be turned off while a campaign is live." : "Authenticator app.") : "Off. Strongly recommended before your campaign draws down."}
        sessionsCount={data.sessionsCount}
        sessionsMeta={data.sessionsMeta}
      />
      <NotificationsForm prefs={data.notifications} subtitle="Dispute notices always reach you. You have five days to respond." />
    </>
  );
}

export function CreatorSettings({ shell, data }: { shell: CreatorShellData; data: CreatorSettingsData }) {
  return (
    <CreatorShell
      active="settings"
      shell={shell}
      desktop={
        <div style={{ padding: "32px 40px 56px", display: "flex", flexDirection: "column", gap: 28, maxWidth: 820 }}>
          <SettingsBody data={data} />
        </div>
      }
      mobile={
        <>
          <div
            style={{
              height: 52,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "0 20px",
              borderBottom: "1px solid hsl(var(--border))",
              background: "hsl(var(--surface))",
            }}
          >
            <Link href="/creator" className="ms-btn ms-btn--ghost ms-btn--icon" aria-label="Back" style={{ marginLeft: -8 }}>
              <Icon name="arrow-left" size={16} style={{ width: 16, height: 16 }} />
            </Link>
            <span style={{ fontSize: 15, fontWeight: 600 }}>Account settings</span>
            <span style={{ width: 40 }} />
          </div>
          <div style={{ padding: "20px 20px 28px", display: "flex", flexDirection: "column", gap: 20 }}>
            <SettingsBody data={data} />
            <form action={signOut}>
              <button type="submit" className="ms-btn ms-btn--ghost ms-btn--lg" style={{ width: "100%", color: "hsl(var(--destructive))" }}>
                <Icon name="log-out" size={16} style={{ width: 16, height: 16 }} />
                Sign out
              </button>
            </form>
          </div>
        </>
      }
    />
  );
}
