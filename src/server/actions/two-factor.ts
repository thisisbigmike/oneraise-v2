"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { get, run, tx } from "../db";
import { createSession, getViewer } from "../auth";
import { newTotpSecret, verifyTotp } from "../totp";
import { guardForm } from "../guard";
import {
  MAX_CODE_ATTEMPTS,
  clearTwoFactor,
  currentChallenge,
  enableTwoFactor,
  endChallenge,
  issueRecoveryCodes,
  pendingSecret,
  recordStep,
  savePendingSecret,
  secretOf,
  trustThisDevice,
  twoFactorUser,
  spendRecoveryCode,
} from "../two-factor";
import { homeFor } from "@/lib/roles";
import type { ActionState, Role } from "@/lib/view-models";

const text = (v: FormDataEntryValue | null) => (typeof v === "string" ? v.trim() : "");
const WRONG_CODE = "That code doesn't match. Use the newest code in your app, and check your phone's clock is set automatically.";

/** A current authenticator code for the account, spent so it can't be reused. */
async function codeIsValid(userId: number, code: string): Promise<boolean> {
  const user = await twoFactorUser(userId);
  const secret = secretOf(user);
  const step = secret ? verifyTotp(secret, code, user.totp_last_step) : null;
  if (step == null) return false;
  await recordStep(userId, step);
  return true;
}

/* ------------------------------------------------------------------ */
/* Second step of sign-in                                              */
/* ------------------------------------------------------------------ */

export async function verifySignInCode(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const challenge = await currentChallenge();
  if (!challenge) return { error: "This sign-in has expired. Sign in again.", link: "/signin" };
  const recovery = formData.get("mode") === "recovery";
  const code = text(formData.get("code"));
  if (!code) return { fieldErrors: { code: recovery ? "Enter one of your recovery codes." : "Enter the six-digit code from your app." } };
  const blocked = await guardForm("two-factor");
  if (blocked) return { error: blocked };

  const ok = recovery ? await spendRecoveryCode(challenge.user_id, code) : await codeIsValid(challenge.user_id, code);
  if (!ok) {
    const attempts = challenge.attempts + 1;
    if (attempts >= MAX_CODE_ATTEMPTS) {
      await endChallenge(challenge.id);
      return { error: "Too many wrong codes. Sign in again to get a fresh attempt.", link: "/signin" };
    }
    await run("UPDATE sign_in_challenges SET attempts = ? WHERE id = ?", attempts, challenge.id);
    const left = MAX_CODE_ATTEMPTS - attempts;
    return { fieldErrors: { code: `${recovery ? "That recovery code isn't valid or was already used." : WRONG_CODE} ${left} ${left === 1 ? "try" : "tries"} left.` } };
  }

  const user = (await get<{ role: Role }>("SELECT role FROM users WHERE id = ?", challenge.user_id))!;
  await endChallenge(challenge.id);
  if (recovery) {
    // A recovery code is for a lost phone: it gets you in once and turns two-factor off to set up again.
    await clearTwoFactor(challenge.user_id);
    await createSession(challenge.user_id);
    revalidatePath("/", "layout");
    redirect("/account/two-factor?recovered=1");
  }
  await createSession(challenge.user_id);
  if (formData.get("trust") === "on") await trustThisDevice(challenge.user_id);
  revalidatePath("/", "layout");
  redirect(challenge.next ?? homeFor(user.role));
}

/* ------------------------------------------------------------------ */
/* Managing it from /account/two-factor                                */
/* ------------------------------------------------------------------ */

async function signedIn() {
  const viewer = await getViewer();
  if (!viewer) redirect("/signin?next=/account/two-factor");
  return viewer;
}

export async function beginTwoFactorSetup(): Promise<void> {
  const viewer = await signedIn();
  if (viewer.twoFactor) return;
  await savePendingSecret(viewer.id, newTotpSecret());
  revalidatePath("/account/two-factor");
}

export async function cancelTwoFactorSetup(): Promise<void> {
  const viewer = await signedIn();
  await run("UPDATE users SET totp_pending = NULL WHERE id = ?", viewer.id);
  revalidatePath("/account/two-factor");
}

export async function confirmTwoFactorSetup(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const viewer = await signedIn();
  if (viewer.twoFactor) return { error: "Two-factor is already on." };
  const secret = await pendingSecret(viewer.id);
  if (!secret) return { error: "Start the setup again; that QR code has been replaced." };
  const step = verifyTotp(secret, text(formData.get("code")), null);
  if (step == null) return { fieldErrors: { code: WRONG_CODE } };
  const codes = await tx(async () => {
    await enableTwoFactor(viewer.id, secret, step);
    return issueRecoveryCodes(viewer.id);
  });
  revalidatePath("/", "layout");
  return { ok: true, message: "Two-factor is on. Save these recovery codes now; they won't be shown again.", recoveryCodes: codes };
}

export async function regenerateRecoveryCodes(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const viewer = await signedIn();
  if (!viewer.twoFactor) return { error: "Turn on two-factor first." };
  if (!(await codeIsValid(viewer.id, text(formData.get("code"))))) return { fieldErrors: { code: WRONG_CODE } };
  const codes = await issueRecoveryCodes(viewer.id);
  revalidatePath("/account/two-factor");
  return { ok: true, message: "New recovery codes. The old ones no longer work.", recoveryCodes: codes };
}

export async function disableTwoFactor(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const viewer = await signedIn();
  if (!viewer.twoFactor) return { error: "Two-factor is already off." };
  if (viewer.role === "admin") return { error: "Admin accounts must keep two-factor on." };
  if (viewer.creatorId != null && (await get("SELECT 1 FROM campaigns WHERE creator_id = ? AND status = 'live'", viewer.creatorId))) {
    return { error: "Two-factor stays on while one of your campaigns is live." };
  }
  if (!(await codeIsValid(viewer.id, text(formData.get("code"))))) return { fieldErrors: { code: WRONG_CODE } };
  await clearTwoFactor(viewer.id);
  revalidatePath("/", "layout");
  return { ok: true, message: "Two-factor is off. Signing in now needs only your password." };
}

export async function forgetTrustedDevices(): Promise<ActionState> {
  const viewer = await signedIn();
  const removed = (await run("DELETE FROM trusted_devices WHERE user_id = ?", viewer.id)).changes;
  return { ok: true, message: removed ? "Every browser will ask for a code at the next sign-in." : "No browsers were trusted." };
}
