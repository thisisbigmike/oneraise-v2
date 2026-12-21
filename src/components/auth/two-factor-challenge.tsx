"use client";

import { useActionState, useEffect, useState } from "react";
import Link from "next/link";
import { FieldError, FormError, SubmitButton } from "@/components/ui/form-status";
import { verifySignInCode } from "@/server/actions/two-factor";

const STEP_SECONDS = 30;

/** Seconds until the authenticator shows a new code; blank until mounted, since the server's clock isn't the phone's. */
function CodeCountdown() {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setLeft(STEP_SECONDS - (Math.floor(Date.now() / 1000) % STEP_SECONDS));
    const id = setInterval(tick, 1000);
    const first = setTimeout(tick, 0);
    return () => {
      clearInterval(id);
      clearTimeout(first);
    };
  }, []);
  return (
    <span className="numeric" style={{ fontSize: 12, color: "hsl(var(--muted-foreground))", minHeight: 16 }}>
      {left == null ? "" : `Code refreshes in 0:${String(left).padStart(2, "0")}`}
    </span>
  );
}

export function TwoFactorChallenge({ recovery }: { recovery: boolean }) {
  const [state, action] = useActionState(verifySignInCode, {});
  const codeError = state.fieldErrors?.code;

  return (
    <form action={action} style={{ display: "flex", flexDirection: "column", gap: 22 }}>
      <input type="hidden" name="mode" value={recovery ? "recovery" : "code"} />
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <label htmlFor="tf-code" style={{ fontSize: 13, fontWeight: 500 }}>
          {recovery ? "Recovery code" : "Authentication code"}
        </label>
        <input
          key={recovery ? "recovery" : "code"}
          id="tf-code"
          name="code"
          className="ms-input numeric"
          autoFocus
          required
          autoComplete="one-time-code"
          inputMode={recovery ? "text" : "numeric"}
          maxLength={recovery ? 20 : 7}
          placeholder={recovery ? "abcde-12345" : "123456"}
          aria-invalid={codeError ? true : undefined}
          aria-describedby={codeError ? "tf-code-err" : undefined}
          style={{ height: 64, fontSize: 28, fontWeight: 600, textAlign: "center", letterSpacing: recovery ? "0.06em" : "0.35em" }}
        />
        {!recovery && <CodeCountdown />}
        <FieldError id="tf-code-err" message={codeError} />
      </div>

      {!recovery && (
        <label htmlFor="tf-trust" style={{ display: "flex", alignItems: "flex-start", gap: 12, cursor: "pointer" }}>
          <input id="tf-trust" name="trust" type="checkbox" style={{ marginTop: 3, flexShrink: 0 }} />
          <span style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <span style={{ fontSize: 14, fontWeight: 500 }}>Trust this browser for 30 days</span>
            <span style={{ fontSize: 13, lineHeight: 1.5, color: "hsl(var(--muted-foreground))" }}>
              Skip the code here next time. Don&apos;t use it on a shared machine.
            </span>
          </span>
        </label>
      )}

      <FormError message={state.error} />
      {state.link && (
        <Link href={state.link} style={{ fontSize: 14, fontWeight: 500 }}>
          Sign in again →
        </Link>
      )}

      <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
        <SubmitButton className="ms-btn ms-btn--primary ms-btn--lg" pendingLabel="Checking…">
          {recovery ? "Use recovery code" : "Verify code"}
        </SubmitButton>
        <Link href={recovery ? "/two-factor" : "/two-factor?recovery=1"} className="ms-btn ms-btn--ghost ms-btn--lg">
          {recovery ? "Use your authenticator app" : "Use a recovery code"}
        </Link>
      </div>
    </form>
  );
}
