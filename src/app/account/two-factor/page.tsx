import type { Metadata } from "next";
import Link from "next/link";
import QRCode from "qrcode";
import { AuthShell } from "@/components/auth/auth-shell";
import { SecurityContextPanel } from "@/components/auth/context-panel";
import { TwoFactorSettings } from "@/components/account/two-factor-settings";
import { FormSuccess } from "@/components/ui/form-status";
import { get } from "@/server/db";
import { homeFor, requireViewer } from "@/server/auth";
import { otpauthUri } from "@/server/totp";
import { pendingSecret, recoveryCodesLeft } from "@/server/two-factor";

export const metadata: Metadata = { title: "Two-factor | OneRaise" };

export default async function TwoFactorSettingsPage({ searchParams }: { searchParams: Promise<{ required?: string; recovered?: string }> }) {
  const viewer = await requireViewer("/account/two-factor");
  const params = await searchParams;
  const pending = viewer.twoFactor ? null : await pendingSecret(viewer.id);
  const qrSvg = pending
    ? await QRCode.toString(otpauthUri(pending, viewer.email), { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#1C1917", light: "#FCFBF6" } })
    : null;
  const liveCampaign =
    viewer.creatorId != null && (await get("SELECT 1 FROM campaigns WHERE creator_id = ? AND status = 'live'", viewer.creatorId)) != null;
  const lockedReason =
    viewer.role === "admin"
      ? "Admin accounts must keep two-factor on."
      : liveCampaign
        ? "Two-factor stays on while one of your campaigns is live."
        : null;
  const status = viewer.twoFactor ? "on" : pending ? "pending" : "off";

  return (
    <AuthShell
      topBarRight={
        <Link href={homeFor(viewer.role)} style={{ fontSize: 13, color: "hsl(var(--muted-foreground))" }}>
          Back to your account
        </Link>
      }
      mobileTopBarCenter={<span className="eyebrow" style={{ color: "hsl(var(--muted-foreground))" }}>Two-factor</span>}
      contextPanel={
        <SecurityContextPanel
          eyebrow="Account security"
          heading="A code from your phone, as well as your password"
          body="With two-factor on, someone who learns your password still can't sign in without the authenticator app on your phone. Admin accounts must use it."
          rows={[
            { left: "Account", right: viewer.email },
            { left: "Two-factor", right: viewer.twoFactor ? "On" : "Off" },
            ...(viewer.twoFactor ? [{ left: "Recovery codes left", right: String(await recoveryCodesLeft(viewer.id)) }] : []),
          ]}
        />
      }
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <div className="eyebrow" style={{ color: "hsl(var(--muted-foreground))" }}>
          Account security
        </div>
        <h2
          className="font-display"
          style={{ fontSize: "clamp(30px, 4vw, 40px)", lineHeight: 1.12, letterSpacing: "-0.018em", fontWeight: 600, margin: 0, textWrap: "balance" }}
        >
          Two-factor authentication
        </h2>
        {params.required === "admin" && !viewer.twoFactor && (
          <p style={{ margin: 0, fontSize: 15, lineHeight: 1.6, color: "hsl(var(--destructive))", maxWidth: "52ch" }}>
            Admin tools stay closed until this account has two-factor. Set it up to continue.
          </p>
        )}
        {params.recovered === "1" && !viewer.twoFactor && (
          <FormSuccess message="You signed in with a recovery code, so two-factor was turned off. Set it up again on your new phone." />
        )}
      </div>

      <TwoFactorSettings
        status={status}
        qrSvg={qrSvg}
        secret={pending ? pending.replace(/(.{4})/g, "$1 ").trim() : null}
        recoveryLeft={viewer.twoFactor ? await recoveryCodesLeft(viewer.id) : 0}
        lockedReason={lockedReason}
      />
    </AuthShell>
  );
}
