"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { get, run, tx } from "../db";
import { clientIp, createSession, currentSessionId, destroySession, getViewer, safeNext } from "../auth";
import { PREVIEW_LINKS, consumeToken, issueToken, lockedUntil } from "../account";
import { hashPassword, passwordProblem, verifyPassword } from "../password";
import { guardForm } from "../guard";
import { sendResetEmail, sendUnlockEmail, sendVerifyEmail } from "../notify";
import { isTrustedDevice, startChallenge, twoFactorUser } from "../two-factor";
import { clearPendingSignUp, pendingSignUp } from "../google";
import { readPhoto, setDonorPhoto } from "../donor-photo";
import { HOUR, MINUTE, initialsOf } from "@/lib/format";
import { homeFor } from "@/lib/roles";
import { COUNTRY_NAMES } from "@/lib/countries";
import { PHOTO_PROBLEM } from "@/lib/donor-photo";
import type { ActionState } from "@/lib/view-models";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const text = (v: FormDataEntryValue | null) => (typeof v === "string" ? v.trim() : "");

let dummyHash: string | null = null;
/** Verify against a throwaway hash for unknown emails so response time doesn't reveal which emails exist. */
function burnPasswordCheck(password: string) {
  dummyHash ??= hashPassword("not-a-real-account-password-1");
  verifyPassword(password, dummyHash);
}

export async function signIn(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const email = text(formData.get("email")).toLowerCase();
  const password = typeof formData.get("password") === "string" ? (formData.get("password") as string) : "";
  const next = safeNext(formData.get("next"));
  if (!email || !password) return { error: "Enter both an email and a password to continue.", values: { email } };
  const blocked = await guardForm("sign-in");
  if (blocked) return { error: blocked, values: { email } };

  const lockedPage = `/locked-account?email=${encodeURIComponent(email)}`;
  if (await lockedUntil(email)) redirect(lockedPage);

  const user = await get<{ id: number; password_hash: string; role: "donor" | "creator" | "admin"; suspended_at: number | null }>(
    "SELECT id, password_hash, role, suspended_at FROM users WHERE email = ?",
    email,
  );
  let ok = false;
  if (user) ok = verifyPassword(password, user.password_hash);
  else burnPasswordCheck(password);
  await run("INSERT INTO login_attempts (email, at, ip, success) VALUES (?, ?, ?, ?)", email, Date.now(), await clientIp(), ok ? 1 : 0);

  if (!ok || !user) {
    if (await lockedUntil(email)) redirect(lockedPage);
    return { error: "That email and password don't match an account.", values: { email } };
  }
  if (user.suspended_at) {
    return { error: "This account is suspended. Contact support to have it reviewed.", values: { email } };
  }

  // With two-factor on, the password only earns a challenge; /two-factor opens the session.
  if ((await twoFactorUser(user.id)).two_factor === 1 && !(await isTrustedDevice(user.id))) {
    await startChallenge(user.id, next);
    redirect("/two-factor");
  }
  await createSession(user.id);
  revalidatePath("/", "layout");
  if (formData.get("stay") === "1") return { ok: true };
  redirect(next ?? homeFor(user.role));
}

export async function signUp(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const firstName = text(formData.get("firstName"));
  const lastName = text(formData.get("lastName"));
  // Stored as one name, as everywhere else reads it (initials, display name).
  const name = `${firstName} ${lastName}`;
  const email = text(formData.get("email")).toLowerCase();
  const country = text(formData.get("country"));
  const password = typeof formData.get("password") === "string" ? (formData.get("password") as string) : "";
  const role = formData.get("role") === "creator" ? "creator" : "donor";
  const photo = role === "donor" ? readPhoto(formData.get("photo")) : null;
  const next = safeNext(formData.get("next"));

  const fieldErrors: Record<string, string> = {};
  if (!firstName) fieldErrors.firstName = "Enter your first name.";
  if (!lastName) fieldErrors.lastName = "Enter your last name.";
  if (!EMAIL.test(email)) fieldErrors.email = "Enter a valid email address.";
  if (!COUNTRY_NAMES.includes(country)) fieldErrors.country = "Choose your country of residence.";
  if (photo?.kind === "invalid") fieldErrors.photo = PHOTO_PROBLEM;
  const problem = passwordProblem(password);
  if (problem) fieldErrors.password = problem;
  if (formData.get("terms") !== "on") fieldErrors.terms = "Agree to the terms to create an account.";
  // Before the existing-account check, so the form can't be used to list accounts at speed.
  const blocked = await guardForm("sign-up");
  if (blocked) return { error: blocked, values: { firstName, lastName, email, country } };
  if (!fieldErrors.email && await get("SELECT 1 FROM users WHERE email = ?", email)) {
    fieldErrors.email = "An account already uses that email. Sign in instead.";
  }
  if (Object.keys(fieldErrors).length) return { fieldErrors, values: { firstName, lastName, email, country } };

  const userId = await createAccount({ email, passwordHash: hashPassword(password), name, country, role, googleSub: null });
  if (photo?.kind === "new") await addFirstPhoto(userId, photo.bytes);
  const verifyToken = await issueToken(userId, "verify", 30 * MINUTE);
  after(() => sendVerifyEmail({ name, email }, verifyToken));
  await createSession(userId);
  revalidatePath("/", "layout");
  redirect(next ? `/welcome?next=${encodeURIComponent(next)}` : "/welcome");
}

/** A new donor or creator account (and a creator's profile). A Google account arrives with its email already verified. */
async function createAccount(a: { email: string; passwordHash: string; name: string; country: string; role: "donor" | "creator"; googleSub: string | null }) {
  const now = Date.now();
  return await tx(async () => {
    const id = (await run(
      `INSERT INTO users (email, password_hash, name, country, role, notify_prefs, google_sub, email_verified_at, password_changed_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
      a.email,
      a.passwordHash,
      a.name,
      a.country,
      a.role,
      JSON.stringify(
        a.role === "creator"
          ? { due_approaching: true, payout_landed: true, every_pledge: false }
          : { window_closing: true, refund_issued: true, creator_updates: false, new_campaigns: false },
      ),
      a.googleSub,
      a.googleSub ? now : null,
      now,
      now,
    )).lastId;
    if (a.role === "creator") {
      await run(
        "INSERT INTO creators (owner_user_id, name, initials, location, country, created_at) VALUES (?, ?, ?, ?, ?, ?)",
        id,
        a.name,
        initialsOf(a.name),
        a.country,
        a.country,
        now,
      );
    }
    return id;
  });
}

/** The account exists by now, so a failed upload costs them the picture, not the sign-up. */
async function addFirstPhoto(userId: number, bytes: Buffer | null) {
  await setDonorPhoto(userId, bytes).catch((error) => console.error("Saving a sign-up picture failed", error));
}

/**
 * The rest of a sign-up that started with Google (/signup/google): Google has
 * verified the email; this asks for country, role and the terms. The account
 * gets a random password nobody knows; "Forgot password?" sets a real one.
 */
export async function finishGoogleSignUp(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const pending = await pendingSignUp();
  if (!pending) return { error: "Your Google sign-in expired. Choose Continue with Google again." };
  const firstName = text(formData.get("firstName"));
  const lastName = text(formData.get("lastName"));
  const name = `${firstName} ${lastName}`;
  const country = text(formData.get("country"));
  const role = formData.get("role") === "creator" ? "creator" : "donor";
  const photo = role === "donor" ? readPhoto(formData.get("photo")) : null;

  const fieldErrors: Record<string, string> = {};
  if (!firstName) fieldErrors.firstName = "Enter your first name.";
  if (!lastName) fieldErrors.lastName = "Enter your last name.";
  if (!COUNTRY_NAMES.includes(country)) fieldErrors.country = "Choose your country of residence.";
  if (photo?.kind === "invalid") fieldErrors.photo = PHOTO_PROBLEM;
  if (formData.get("terms") !== "on") fieldErrors.terms = "Agree to the terms to create an account.";
  const values = { firstName, lastName, country, role };
  const blocked = await guardForm("sign-up");
  if (blocked) return { error: blocked, values };
  if (Object.keys(fieldErrors).length) return { fieldErrors, values };
  // Someone may have signed up with this email, or this Google account, since.
  if (await get("SELECT 1 FROM users WHERE email = ? OR google_sub = ?", pending.email, pending.sub)) {
    await clearPendingSignUp();
    return { error: "An account already uses that email or Google account. Sign in instead." };
  }

  const userId = await createAccount({
    email: pending.email,
    passwordHash: hashPassword(randomBytes(32).toString("base64url")),
    name,
    country,
    role,
    googleSub: pending.sub,
  });
  // Taking the suggested Google picture off the form counts as not wanting one.
  if (photo?.kind === "new" || photo?.kind === "remove") await addFirstPhoto(userId, photo.kind === "new" ? photo.bytes : null);
  await clearPendingSignUp();
  await createSession(userId);
  revalidatePath("/", "layout");
  redirect(pending.next ? `/welcome?next=${encodeURIComponent(pending.next)}` : "/welcome");
}

export async function signOut(): Promise<void> {
  await destroySession();
  revalidatePath("/", "layout");
  redirect("/");
}

export async function requestPasswordReset(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const email = text(formData.get("email")).toLowerCase();
  if (!EMAIL.test(email)) return { error: "Enter the email address on your account." };
  const blocked = await guardForm("password-reset");
  if (blocked) return { error: blocked };
  const user = await get<{ id: number; name: string; email: string }>("SELECT id, name, email FROM users WHERE email = ?", email);
  // Same answer either way, so the form can't be used to discover accounts.
  const result: ActionState = { ok: true };
  if (user) {
    const token = await issueToken(user.id, "reset", 30 * MINUTE);
    after(() => sendResetEmail(user, token));
    if (PREVIEW_LINKS) result.link = `/reset-password?token=${token}`;
  }
  return result;
}

export async function resetPassword(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const token = text(formData.get("token"));
  const password = typeof formData.get("new") === "string" ? (formData.get("new") as string) : "";
  const confirm = formData.get("confirm");
  if (password !== confirm) return { fieldErrors: { confirm: "Both passwords must match." } };
  const problem = passwordProblem(password);
  if (problem) return { fieldErrors: { new: problem } };
  if (!token) return { error: "This reset link is missing its token. Request a new one." };

  const userId = await consumeToken(token, "reset");
  if (!userId) return { error: "This reset link has expired or was already used. Request a new one." };

  const user = (await get<{ role: "donor" | "creator" | "admin" }>("SELECT role FROM users WHERE id = ?", userId))!;
  await tx(async () => {
    await run("UPDATE users SET password_hash = ?, password_changed_at = ? WHERE id = ?", hashPassword(password), Date.now(), userId);
    // Saving a new password closes every existing session on the account.
    await run("DELETE FROM sessions WHERE user_id = ?", userId);
    // A successful reset also clears any sign-in lock.
    const email = (await get<{ email: string }>("SELECT email FROM users WHERE id = ?", userId))!.email;
    await run("INSERT INTO login_attempts (email, at, ip, success) VALUES (?, ?, 'reset', 1)", email, Date.now());
  });
  // A reset link proves the inbox, not the second factor.
  if ((await twoFactorUser(userId)).two_factor === 1) {
    await startChallenge(userId, null);
    redirect("/two-factor");
  }
  await createSession(userId);
  revalidatePath("/", "layout");
  redirect(homeFor(user.role));
}

export async function resendVerification(): Promise<ActionState> {
  const viewer = await getViewer();
  if (!viewer) return { error: "Sign in to verify your email." };
  if (viewer.emailVerified) return { ok: true, message: "Your email is already verified." };
  const token = await issueToken(viewer.id, "verify", 30 * MINUTE);
  after(() => sendVerifyEmail(viewer, token));
  return { ok: true, message: `Sent a fresh link to ${viewer.email}.`, link: PREVIEW_LINKS ? `/verify-email/confirm?token=${token}` : undefined };
}

export async function sendUnlockLink(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const email = text(formData.get("email")).toLowerCase();
  const blocked = await guardForm("unlock");
  if (blocked) return { error: blocked };
  const user = await get<{ id: number; name: string; email: string }>("SELECT id, name, email FROM users WHERE email = ?", email);
  const result: ActionState = { ok: true, message: `If ${email} has an account, an unlock link is on its way.` };
  if (user) {
    const token = await issueToken(user.id, "unlock", HOUR);
    after(() => sendUnlockEmail(user, token));
    if (PREVIEW_LINKS) result.link = `/locked-account/unlock?token=${token}`;
  }
  return result;
}

export async function changePassword(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const viewer = await getViewer();
  if (!viewer) return { error: "Sign in again to change your password." };
  const current = typeof formData.get("current") === "string" ? (formData.get("current") as string) : "";
  const password = typeof formData.get("new") === "string" ? (formData.get("new") as string) : "";
  const stored = (await get<{ password_hash: string }>("SELECT password_hash FROM users WHERE id = ?", viewer.id))!;
  if (!verifyPassword(current, stored.password_hash)) return { fieldErrors: { current: "That isn't your current password." } };
  const problem = passwordProblem(password);
  if (problem) return { fieldErrors: { new: problem } };
  const keep = await currentSessionId();
  await tx(async () => {
    await run("UPDATE users SET password_hash = ?, password_changed_at = ? WHERE id = ?", hashPassword(password), Date.now(), viewer.id);
    await run("DELETE FROM sessions WHERE user_id = ? AND id != ?", viewer.id, keep ?? "");
  });
  revalidatePath("/", "layout");
  return { ok: true, message: "Password changed. Every other session was signed out." };
}

export async function signOutOtherSessions(): Promise<ActionState> {
  const viewer = await getViewer();
  if (!viewer) return { error: "Sign in again first." };
  const keep = await currentSessionId();
  const removed = (await run("DELETE FROM sessions WHERE user_id = ? AND id != ?", viewer.id, keep ?? "")).changes;
  revalidatePath("/", "layout");
  return { ok: true, message: removed ? `Signed out ${removed} other ${removed === 1 ? "session" : "sessions"}.` : "No other sessions were open." };
}
