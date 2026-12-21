"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";
import { CampaignContextPanel } from "@/components/auth/context-panel";
import { RoleFork, type Role } from "@/components/auth/signup-view";
import { FieldError, FormError, SubmitButton } from "@/components/ui/form-status";
import { Select } from "@/components/ui/select";
import { COUNTRY_NAMES } from "@/lib/countries";
import { finishGoogleSignUp } from "@/server/actions/auth";
import type { ContextCampaign } from "@/lib/view-models";

/** What Google can't tell us: account type, name as it should appear, country, and the terms. */
export function GoogleSignUpView({
  email,
  firstName,
  lastName,
  initialRole,
  campaign,
  viewing,
}: {
  email: string;
  firstName: string;
  lastName: string;
  initialRole: Role;
  campaign: ContextCampaign | null;
  /** They started from a campaign page, which `campaign` is. */
  viewing: boolean;
}) {
  const [state, action] = useActionState(finishGoogleSignUp, {});
  const [role, setRole] = useState<Role>(state.values?.role === "creator" ? "creator" : initialRole);
  const errors = state.fieldErrors ?? {};

  return (
    <AuthShell
      topBarRight={
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 13, color: "hsl(var(--muted-foreground))" }}>Already have an account?</span>
          <Link href="/signin" className="ms-btn ms-btn--secondary ms-btn--md">
            Sign in
          </Link>
        </div>
      }
      mobileTopBarRight={<span style={{ width: 40 }} />}
      contextPanel={
        <CampaignContextPanel
          eyebrow={viewing ? "You were viewing" : "Open now"}
          heading="Escrow, in stages"
          body="A donation is held rather than paid. The creator draws one milestone at a time, and only after donors have had 72 hours to review the work."
          campaign={campaign}
        />
      }
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <div className="eyebrow" style={{ color: "hsl(var(--muted-foreground))" }}>
          Continue with Google
        </div>
        <h2
          className="font-display"
          style={{ fontSize: "clamp(30px, 4vw, 40px)", lineHeight: 1.12, letterSpacing: "-0.018em", fontWeight: 600, margin: 0, textWrap: "balance" }}
        >
          Finish creating your account
        </h2>
        <p style={{ margin: 0, fontSize: 15, lineHeight: 1.6, color: "hsl(var(--muted-foreground))", maxWidth: "44ch" }}>
          No OneRaise account uses <strong style={{ color: "hsl(var(--foreground))", fontWeight: 500 }}>{email}</strong> yet. A few details and
          it&apos;s ready; you&apos;ll sign in with Google from now on.
        </p>
      </div>

      <form action={action} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <input type="hidden" name="role" value={role} />
        <RoleFork role={role} setRole={setRole} />
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(160px, 100%), 1fr))", gap: 16 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <label htmlFor="gs-first-name" style={{ fontSize: 14, fontWeight: 500 }}>
              First name
            </label>
            <input
              id="gs-first-name"
              name="firstName"
              type="text"
              required
              autoComplete="given-name"
              className="ms-input"
              style={{ height: "var(--control-h-lg)" }}
              defaultValue={state.values?.firstName ?? firstName}
              aria-invalid={errors.firstName ? true : undefined}
            />
            <FieldError message={errors.firstName} />
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <label htmlFor="gs-last-name" style={{ fontSize: 14, fontWeight: 500 }}>
              Last name
            </label>
            <input
              id="gs-last-name"
              name="lastName"
              type="text"
              required
              autoComplete="family-name"
              className="ms-input"
              style={{ height: "var(--control-h-lg)" }}
              defaultValue={state.values?.lastName ?? lastName}
              aria-invalid={errors.lastName ? true : undefined}
            />
            <FieldError message={errors.lastName} />
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <label htmlFor="gs-country" style={{ fontSize: 14, fontWeight: 500 }}>
            Country of residence
          </label>
          <Select
            id="gs-country"
            name="country"
            options={COUNTRY_NAMES}
            defaultValue={state.values?.country ?? COUNTRY_NAMES[0]}
            aria-describedby="gs-country-note"
            style={{ height: "var(--control-h-lg)" }}
          />
          <span id="gs-country-note" style={{ fontSize: 12, lineHeight: 1.5, color: "hsl(var(--muted-foreground))" }}>
            Sets the currency you donate in and the campaigns you are eligible to fund. Raising funds later needs this to match your payout account.
          </span>
          <FieldError message={errors.country} />
        </div>

        <label htmlFor="gs-terms" style={{ display: "flex", alignItems: "flex-start", gap: 12, cursor: "pointer", marginTop: 4 }}>
          <input id="gs-terms" name="terms" type="checkbox" required style={{ marginTop: 3, flexShrink: 0 }} />
          <span style={{ fontSize: 13, lineHeight: 1.55, color: "hsl(var(--muted-foreground))" }}>
            I agree to the <Link href="/terms">terms of use</Link> and the <Link href="/escrow-and-refund-policy">escrow and refund policy</Link>,
            including how a failed milestone is refunded.
          </span>
        </label>
        <FieldError message={errors.terms} />
        <FormError message={state.error} />

        <SubmitButton className="ms-btn ms-btn--primary ms-btn--lg" style={{ width: "100%", marginTop: 4 }} pendingLabel="Creating account…">
          Create account
        </SubmitButton>
      </form>
    </AuthShell>
  );
}
