import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/auth-shell";
import { SecurityContextPanel } from "@/components/auth/context-panel";
import { TwoFactorChallenge } from "@/components/auth/two-factor-challenge";
import { get } from "@/server/db";
import { currentChallenge } from "@/server/two-factor";
import { longDate } from "@/lib/format";

export const metadata: Metadata = { title: "Two-factor | OneRaise" };

/** The second step of sign-in, reached only with a live challenge from a correct password. */
export default async function TwoFactorPage({ searchParams }: { searchParams: Promise<{ recovery?: string }> }) {
  const challenge = await currentChallenge();
  if (!challenge) redirect("/signin");
  const recovery = (await searchParams).recovery === "1";
  const user = (await get<{ email: string; last_sign_in_at: number | null }>("SELECT email, last_sign_in_at FROM users WHERE id = ?", challenge.user_id))!;

  return (
    <AuthShell
      topBarRight={
        <Link href="/signin" style={{ fontSize: 13, color: "hsl(var(--muted-foreground))" }}>
          Cancel sign-in
        </Link>
      }
      mobileTopBarCenter={<span className="eyebrow" style={{ color: "hsl(var(--muted-foreground))" }}>Two-factor</span>}
      contextPanel={
        <SecurityContextPanel
          eyebrow="Account security"
          heading="A second step, because money moves"
          body="Your password was right. The code from your authenticator app proves it's you holding your phone, so a leaked password alone can't move escrow."
          rows={[
            { left: "Account", right: user.email },
            { left: "Last sign-in", right: user.last_sign_in_at ? longDate(user.last_sign_in_at) : "First time" },
          ]}
        />
      }
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <div className="eyebrow" style={{ color: "hsl(var(--muted-foreground))" }}>
          Two-factor
        </div>
        <h2
          className="font-display"
          style={{ fontSize: "clamp(30px, 4vw, 40px)", lineHeight: 1.12, letterSpacing: "-0.018em", fontWeight: 600, margin: 0, textWrap: "balance" }}
        >
          {recovery ? "Use a recovery code" : "Enter your six-digit code"}
        </h2>
        <p style={{ margin: 0, fontSize: 15, lineHeight: 1.6, color: "hsl(var(--muted-foreground))", maxWidth: "46ch" }}>
          {recovery
            ? "Enter one of the codes you saved when you set up two-factor. Each works once."
            : "Open your authenticator app and enter the current code for OneRaise."}
        </p>
      </div>

      <TwoFactorChallenge recovery={recovery} />

      <p style={{ margin: "auto 0 0", fontSize: 12, lineHeight: 1.5, color: "hsl(var(--muted-foreground))", maxWidth: "46ch" }}>
        Lost your phone? A recovery code signs you in once and turns two-factor off, so you can set it up again on a new device.
      </p>
    </AuthShell>
  );
}
