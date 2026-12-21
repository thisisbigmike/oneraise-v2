"use client";

import { useActionState, useState } from "react";
import { ActionMessage, FieldError, SubmitButton } from "@/components/ui/form-status";
import {
  beginTwoFactorSetup,
  cancelTwoFactorSetup,
  confirmTwoFactorSetup,
  disableTwoFactor,
  forgetTrustedDevices,
  regenerateRecoveryCodes,
} from "@/server/actions/two-factor";
import type { ActionState } from "@/lib/view-models";

const muted = { fontSize: 14, lineHeight: 1.6, color: "hsl(var(--muted-foreground))", margin: 0 } as const;
const card = {
  border: "1px solid hsl(var(--border))",
  borderRadius: "var(--radius-lg)",
  background: "hsl(var(--surface))",
  padding: 20,
  display: "flex",
  flexDirection: "column",
  gap: 14,
} as const;

function CodeInput({ id, state }: { id: string; state: ActionState }) {
  const error = state.fieldErrors?.code;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <label htmlFor={id} style={{ fontSize: 13, fontWeight: 500 }}>
        Code from your authenticator app
      </label>
      <input
        id={id}
        name="code"
        className="ms-input numeric"
        required
        autoComplete="one-time-code"
        inputMode="numeric"
        maxLength={7}
        placeholder="123456"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-err` : undefined}
        style={{ maxWidth: 220, fontSize: 18, letterSpacing: "0.25em", fontWeight: 600 }}
      />
      <FieldError id={`${id}-err`} message={error} />
    </div>
  );
}

/** Shown once, right after they are made. */
function RecoveryCodes({ codes }: { codes: string[] }) {
  const [copied, setCopied] = useState(false);
  return (
    <div style={{ ...card, borderColor: "hsl(var(--primary))" }}>
      <strong style={{ fontSize: 15 }}>Your recovery codes</strong>
      <p style={muted}>
        Each code signs you in once if you lose your phone. Store them somewhere safe, like a password manager. This is the only time
        they&apos;re shown.
      </p>
      <ol className="numeric" style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(130px, 1fr))", gap: 8 }}>
        {codes.map((code) => (
          <li key={code} style={{ fontFamily: "ui-monospace, monospace", fontSize: 15, padding: "8px 10px", borderRadius: 8, background: "hsl(var(--canvas))" }}>
            {code}
          </li>
        ))}
      </ol>
      <button
        type="button"
        className="ms-btn ms-btn--secondary ms-btn--md"
        style={{ alignSelf: "flex-start" }}
        onClick={() => navigator.clipboard?.writeText(codes.join("\n")).then(() => setCopied(true), () => setCopied(false))}
      >
        {copied ? "Copied" : "Copy all codes"}
      </button>
    </div>
  );
}

export function TwoFactorSettings({
  status,
  qrSvg,
  secret,
  recoveryLeft,
  lockedReason,
}: {
  status: "off" | "pending" | "on";
  qrSvg: string | null;
  secret: string | null;
  recoveryLeft: number;
  /** Why it can't be turned off, if it can't. */
  lockedReason: string | null;
}) {
  // Every action state lives here, so codes stay on screen when the page re-renders as "on".
  const [confirmState, confirm] = useActionState(confirmTwoFactorSetup, {});
  const [regenState, regenerate] = useActionState(regenerateRecoveryCodes, {});
  const [disableState, disable] = useActionState(disableTwoFactor, {});
  const [trustState, forget] = useActionState(forgetTrustedDevices, {});
  const codes = regenState.recoveryCodes ?? confirmState.recoveryCodes;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      {codes && <RecoveryCodes codes={codes} />}

      {status === "off" && (
        <div style={card}>
          <p style={muted}>
            You&apos;ll need an authenticator app such as Google Authenticator, Microsoft Authenticator, 1Password or Authy. After your
            password, OneRaise will ask for the six-digit code it shows.
          </p>
          {disableState.ok && <ActionMessage state={disableState} />}
          <form action={beginTwoFactorSetup}>
            <SubmitButton className="ms-btn ms-btn--primary ms-btn--lg" pendingLabel="Preparing…">
              Set up two-factor
            </SubmitButton>
          </form>
        </div>
      )}

      {status === "pending" && (
        <div style={card}>
          <strong style={{ fontSize: 15 }}>1. Scan this with your authenticator app</strong>
          {qrSvg && (
            <div
              role="img"
              aria-label="QR code for your authenticator app"
              style={{ width: 196, height: 196, padding: 12, background: "#FCFBF6", borderRadius: 12, border: "1px solid hsl(var(--border))" }}
              dangerouslySetInnerHTML={{ __html: qrSvg }}
            />
          )}
          <p style={muted}>
            Can&apos;t scan? Enter this key instead:{" "}
            <span className="numeric" style={{ fontFamily: "ui-monospace, monospace", color: "hsl(var(--foreground))", wordBreak: "break-all" }}>
              {secret}
            </span>
          </p>
          <strong style={{ fontSize: 15 }}>2. Enter the code it shows</strong>
          <form action={confirm} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <CodeInput id="tf-confirm" state={confirmState} />
            <ActionMessage state={{ error: confirmState.error }} />
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <SubmitButton className="ms-btn ms-btn--primary ms-btn--md" pendingLabel="Checking…">
                Turn on two-factor
              </SubmitButton>
              <button type="submit" formAction={cancelTwoFactorSetup} formNoValidate className="ms-btn ms-btn--ghost ms-btn--md">
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {status === "on" && (
        <>
          {confirmState.ok && !regenState.ok && <ActionMessage state={confirmState} />}
          <div style={card}>
            <strong style={{ fontSize: 15 }}>Recovery codes</strong>
            <p style={muted}>
              {recoveryLeft} of 10 unused. Making new ones cancels the old ones.
            </p>
            <form action={regenerate} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <CodeInput id="tf-regen" state={regenState} />
              <ActionMessage state={{ error: regenState.error }} />
              <SubmitButton className="ms-btn ms-btn--secondary ms-btn--md" style={{ alignSelf: "flex-start" }} pendingLabel="Making codes…">
                Make new recovery codes
              </SubmitButton>
            </form>
          </div>

          <div style={card}>
            <strong style={{ fontSize: 15 }}>Trusted browsers</strong>
            <p style={muted}>Browsers you told to skip the code for 30 days.</p>
            <ActionMessage state={trustState} />
            <form action={forget}>
              <SubmitButton className="ms-btn ms-btn--secondary ms-btn--md" pendingLabel="Forgetting…">
                Ask for a code everywhere
              </SubmitButton>
            </form>
          </div>

          <div style={card}>
            <strong style={{ fontSize: 15 }}>Turn off two-factor</strong>
            {lockedReason ? (
              <p style={muted}>{lockedReason}</p>
            ) : (
              <form action={disable} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <CodeInput id="tf-disable" state={disableState} />
                <ActionMessage state={{ error: disableState.error }} />
                <SubmitButton className="ms-btn ms-btn--destructive ms-btn--md" style={{ alignSelf: "flex-start" }} pendingLabel="Turning off…">
                  Turn off two-factor
                </SubmitButton>
              </form>
            )}
          </div>
        </>
      )}
    </div>
  );
}
