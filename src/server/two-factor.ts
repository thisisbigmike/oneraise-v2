import "server-only";
import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { get, run } from "./db";
import { digest, newToken } from "./auth";
import { seal, unseal } from "./secret-box";
import { DAY, MINUTE } from "@/lib/format";

/**
 * Two-factor sign-in with an authenticator app (codes from totp.ts).
 *
 * A correct password alone no longer opens a session for an account with
 * two-factor on: signIn starts a short-lived challenge instead, remembered by
 * an httpOnly cookie, and /two-factor turns a valid code into the session.
 * Like sessions, the database keeps only the SHA-256 of every token and of
 * every recovery code; the TOTP secret itself is sealed with secret-box.ts.
 */

const CHALLENGE_COOKIE = "or_2fa";
const TRUST_COOKIE = "or_trust";
const CHALLENGE_TTL = 10 * MINUTE;
const TRUST_TTL = 30 * DAY;
export const MAX_CODE_ATTEMPTS = 5;
const RECOVERY_CODES = 10;

const cookieOptions = (expires: number) => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  expires: new Date(expires),
});

export interface TwoFactorUser {
  id: number;
  two_factor: number;
  totp_secret: string | null;
  totp_last_step: number | null;
}

export async function twoFactorUser(userId: number): Promise<TwoFactorUser> {
  return (await get<TwoFactorUser>("SELECT id, two_factor, totp_secret, totp_last_step FROM users WHERE id = ?", userId))!;
}

/** The account's TOTP secret in base32, or null when two-factor is off. */
export function secretOf(user: Pick<TwoFactorUser, "two_factor" | "totp_secret">): string | null {
  return user.two_factor === 1 && user.totp_secret ? unseal(user.totp_secret) : null;
}

/* ------------------------------------------------------------------ */
/* Sign-in challenge                                                   */
/* ------------------------------------------------------------------ */

export async function startChallenge(userId: number, next: string | null): Promise<void> {
  const token = newToken();
  const expires = Date.now() + CHALLENGE_TTL;
  await run("DELETE FROM sign_in_challenges WHERE user_id = ? OR expires_at < ?", userId, Date.now());
  await run("INSERT INTO sign_in_challenges (id, user_id, next, attempts, expires_at) VALUES (?, ?, ?, 0, ?)", digest(token), userId, next, expires);
  (await cookies()).set(CHALLENGE_COOKIE, token, cookieOptions(expires));
}

export interface Challenge {
  id: string;
  user_id: number;
  next: string | null;
  attempts: number;
}

export async function currentChallenge(): Promise<Challenge | null> {
  const token = (await cookies()).get(CHALLENGE_COOKIE)?.value;
  if (!token) return null;
  const row = await get<Challenge & { expires_at: number }>(
    "SELECT id, user_id, next, attempts, expires_at FROM sign_in_challenges WHERE id = ?",
    digest(token),
  );
  return row && row.expires_at > Date.now() ? row : null;
}

export async function endChallenge(challengeId: string): Promise<void> {
  await run("DELETE FROM sign_in_challenges WHERE id = ?", challengeId);
  (await cookies()).delete(CHALLENGE_COOKIE);
}

/* ------------------------------------------------------------------ */
/* Trusted devices                                                     */
/* ------------------------------------------------------------------ */

export async function isTrustedDevice(userId: number): Promise<boolean> {
  const token = (await cookies()).get(TRUST_COOKIE)?.value;
  if (!token) return false;
  return (await get("SELECT 1 FROM trusted_devices WHERE id = ? AND user_id = ? AND expires_at > ?", digest(token), userId, Date.now())) != null;
}

export async function trustThisDevice(userId: number): Promise<void> {
  const token = newToken();
  const expires = Date.now() + TRUST_TTL;
  await run("INSERT INTO trusted_devices (id, user_id, expires_at) VALUES (?, ?, ?)", digest(token), userId, expires);
  (await cookies()).set(TRUST_COOKIE, token, cookieOptions(expires));
}

/* ------------------------------------------------------------------ */
/* Recovery codes                                                      */
/* ------------------------------------------------------------------ */

const normaliseRecovery = (code: string) => code.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Replace the account's recovery codes; the plain codes are shown once and never stored. */
export async function issueRecoveryCodes(userId: number): Promise<string[]> {
  const codes = Array.from({ length: RECOVERY_CODES }, () => {
    const raw = randomBytes(5).toString("hex");
    return `${raw.slice(0, 5)}-${raw.slice(5)}`;
  });
  await run("DELETE FROM recovery_codes WHERE user_id = ?", userId);
  for (const code of codes) {
    await run("INSERT INTO recovery_codes (user_id, code_hash) VALUES (?, ?)", userId, digest(normaliseRecovery(code)));
  }
  return codes;
}

/** Spend a recovery code. True when it was valid and unused. */
export async function spendRecoveryCode(userId: number, code: string): Promise<boolean> {
  const spent = await run(
    "UPDATE recovery_codes SET used_at = ? WHERE user_id = ? AND code_hash = ? AND used_at IS NULL",
    Date.now(),
    userId,
    digest(normaliseRecovery(code)),
  );
  return spent.changes > 0;
}

export async function recoveryCodesLeft(userId: number): Promise<number> {
  return (await get<{ n: number }>("SELECT COUNT(*) AS n FROM recovery_codes WHERE user_id = ? AND used_at IS NULL", userId))!.n;
}

/* ------------------------------------------------------------------ */
/* Turning it on and off                                               */
/* ------------------------------------------------------------------ */

export async function savePendingSecret(userId: number, secretBase32: string): Promise<void> {
  await run("UPDATE users SET totp_pending = ? WHERE id = ?", seal(secretBase32), userId);
}

export async function pendingSecret(userId: number): Promise<string | null> {
  const row = await get<{ totp_pending: string | null }>("SELECT totp_pending FROM users WHERE id = ?", userId);
  return row?.totp_pending ? unseal(row.totp_pending) : null;
}

/** Make the pending secret the account's secret, from the step that proved it. */
export async function enableTwoFactor(userId: number, secretBase32: string, step: number): Promise<void> {
  await run(
    "UPDATE users SET two_factor = 1, totp_secret = ?, totp_pending = NULL, totp_last_step = ? WHERE id = ?",
    seal(secretBase32),
    step,
    userId,
  );
}

/** Off, with every way back in that depended on it: recovery codes and trusted devices. */
export async function clearTwoFactor(userId: number): Promise<void> {
  await run("UPDATE users SET two_factor = 0, totp_secret = NULL, totp_pending = NULL, totp_last_step = NULL WHERE id = ?", userId);
  await run("DELETE FROM recovery_codes WHERE user_id = ?", userId);
  await run("DELETE FROM trusted_devices WHERE user_id = ?", userId);
  await run("DELETE FROM sign_in_challenges WHERE user_id = ?", userId);
}

export async function recordStep(userId: number, step: number): Promise<void> {
  await run("UPDATE users SET totp_last_step = ? WHERE id = ? AND (totp_last_step IS NULL OR totp_last_step < ?)", step, userId, step);
}
