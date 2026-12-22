import type { NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { randomBytes } from "node:crypto";
import { get, run } from "@/server/db";
import { clientIp, createSession } from "@/server/auth";
import { setDonorPhoto, wantsGooglePicture } from "@/server/donor-photo";
import { finishGoogle, googleEnabled, holdPendingSignUp } from "@/server/google";
import { googlePicture } from "@/server/google-picture";
import { hashPassword } from "@/server/password";
import { sendGoogleLinkedEmail } from "@/server/notify";
import { clearTwoFactor, isTrustedDevice, startChallenge, twoFactorUser } from "@/server/two-factor";
import { homeFor } from "@/lib/roles";

export const dynamic = "force-dynamic";

interface Account {
  id: number;
  name: string;
  email: string;
  role: "donor" | "creator" | "admin";
  suspended_at: number | null;
  email_verified_at: number | null;
  google_sub: string | null;
}

const COLUMNS = "id, name, email, role, suspended_at, email_verified_at, google_sub";

/** A donor without a picture gets their Google one. Whatever goes wrong, they still get signed in. */
async function addGooglePicture(userId: number, address: string | null): Promise<boolean> {
  try {
    const picture = (await wantsGooglePicture(userId)) ? await googlePicture(address) : null;
    if (picture) await setDonorPhoto(userId, picture);
    return picture != null;
  } catch (error) {
    console.error("Adding a Google picture failed", error);
    return false;
  }
}

/** Google sends the browser back here; see src/server/google.ts for the checks. */
export async function GET(request: NextRequest) {
  if (!googleEnabled()) redirect("/signin?google=off");
  const result = await finishGoogle(request.nextUrl.origin, request.nextUrl.searchParams);
  if (!result.ok) redirect(`/signin?google=${result.reason}`);
  const { identity, next } = result;

  const user =
    (await get<Account>(`SELECT ${COLUMNS} FROM users WHERE google_sub = ?`, identity.sub)) ??
    (await get<Account>(`SELECT ${COLUMNS} FROM users WHERE email = ?`, identity.email));
  if (!user) {
    await holdPendingSignUp(identity, next, result.role);
    redirect("/signup/google");
  }
  if (user.google_sub && user.google_sub !== identity.sub) redirect("/signin?google=other-account");
  if (user.suspended_at) redirect("/signin?google=suspended");

  if (!user.google_sub) {
    // First Google sign-in to an account found by email. If that email was never
    // verified, whoever set its password may not own it: the password and any
    // sessions and two-factor go, and the Google account (which does own the email) keeps it.
    const now = Date.now();
    if (user.email_verified_at == null) {
      await run("UPDATE users SET password_hash = ?, password_changed_at = ? WHERE id = ?", hashPassword(randomBytes(32).toString("base64url")), now, user.id);
      await run("DELETE FROM sessions WHERE user_id = ?", user.id);
      await clearTwoFactor(user.id);
    }
    await run("UPDATE users SET google_sub = ?, email_verified_at = COALESCE(email_verified_at, ?) WHERE id = ?", identity.sub, now, user.id);
    after(() => sendGoogleLinkedEmail(user));
  }
  await run("INSERT INTO login_attempts (email, at, ip, success) VALUES (?, ?, ?, 1)", user.email, Date.now(), await clientIp());

  // Google stands in for the password, not for two-factor.
  if ((await twoFactorUser(user.id)).two_factor === 1 && !(await isTrustedDevice(user.id))) {
    await startChallenge(user.id, next);
    redirect("/two-factor");
  }
  await createSession(user.id);
  const pictureAdded = await addGooglePicture(user.id, identity.picture);
  revalidatePath("/", "layout");
  const home = homeFor(user.role);
  // Their dashboard says where the picture came from and how to change it.
  redirect(next ?? (pictureAdded ? `${home}?picture=google` : home));
}
