import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { seal, unseal } from "./secret-box";
import { MINUTE } from "@/lib/format";

/**
 * Sign in with Google: OpenID Connect, authorization code flow with PKCE.
 *
 * /auth/google starts a round trip: a random state, nonce and PKCE verifier go
 * in a sealed, short-lived cookie, and the browser goes to Google.
 * /auth/google/callback checks the state against that cookie, swaps the code
 * (with the verifier and the client secret) straight from Google's token
 * endpoint, and checks the ID token's issuer, audience, expiry and nonce. A
 * token fetched that way over TLS needs no signature check (OIDC Core 3.1.3.7).
 *
 * Accounts are matched by the Google account's stable id (`users.google_sub`),
 * then by verified email, which links that Google account to the existing
 * OneRaise account. A Google account with no OneRaise account waits in a
 * second sealed cookie while /signup/google asks for what Google doesn't know.
 *
 * Needs GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET; without them the Google
 * buttons are hidden and the routes send people back to the sign-in page.
 */

const AUTHORIZE = "https://accounts.google.com/o/oauth2/v2/auth";
// GOOGLE_TOKEN_URL lets local browser tests stand in for Google; a production build ignores it.
const TOKEN = (process.env.NODE_ENV !== "production" && process.env.GOOGLE_TOKEN_URL) || "https://oauth2.googleapis.com/token";
const ISSUERS = ["https://accounts.google.com", "accounts.google.com"];
const FLOW_COOKIE = "or_google";
const PENDING_COOKIE = "or_google_new";
const FLOW_TTL = 10 * MINUTE;
const PENDING_TTL = 30 * MINUTE;

export type SignUpRole = "donor" | "creator";

export const googleEnabled = () => Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

const random = () => randomBytes(32).toString("base64url");
const callbackUrl = (origin: string) => `${origin}/auth/google/callback`;

const cookieOptions = (ttl: number) => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  // Lax still sends it on the top-level GET back from Google.
  sameSite: "lax" as const,
  path: "/",
  maxAge: Math.floor(ttl / 1000),
});

interface Flow {
  state: string;
  nonce: string;
  verifier: string;
  next: string | null;
  role: SignUpRole | null;
  expires: number;
}

/** Sealed, so neither the verifier nor the pending identity can be read or forged in the browser. */
async function readSealed<T extends { expires: number }>(name: string): Promise<T | null> {
  const raw = (await cookies()).get(name)?.value;
  if (!raw) return null;
  try {
    const value = JSON.parse(unseal(raw)) as T;
    return value.expires > Date.now() ? value : null;
  } catch {
    return null;
  }
}

/** Where to send the browser to choose a Google account. */
export async function googleAuthorizeUrl(origin: string, next: string | null, role: SignUpRole | null): Promise<string> {
  const flow: Flow = { state: random(), nonce: random(), verifier: random(), next, role, expires: Date.now() + FLOW_TTL };
  (await cookies()).set(FLOW_COOKIE, seal(JSON.stringify(flow)), cookieOptions(FLOW_TTL));
  const url = new URL(AUTHORIZE);
  url.search = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!,
    redirect_uri: callbackUrl(origin),
    response_type: "code",
    scope: "openid email profile",
    state: flow.state,
    nonce: flow.nonce,
    code_challenge: createHash("sha256").update(flow.verifier).digest("base64url"),
    code_challenge_method: "S256",
    prompt: "select_account",
  }).toString();
  return url.toString();
}

export interface GoogleIdentity {
  sub: string;
  email: string;
  firstName: string;
  lastName: string;
  /** Where Google serves the account's picture; google-picture.ts fetches it. */
  picture: string | null;
}

export type GoogleResult =
  | { ok: true; identity: GoogleIdentity; next: string | null; role: SignUpRole | null }
  | { ok: false; reason: "cancelled" | "failed" | "unverified" };

/** The ID token's claims. Only read after the token came straight from Google's token endpoint. */
function claimsOf(idToken: string): Record<string, unknown> | null {
  try {
    return JSON.parse(Buffer.from(idToken.split(".")[1], "base64url").toString("utf8"));
  } catch {
    return null;
  }
}

/** The callback's half: every check, then who signed in. Uses the round-trip cookie once. */
export async function finishGoogle(origin: string, params: URLSearchParams): Promise<GoogleResult> {
  const flow = await readSealed<Flow>(FLOW_COOKIE);
  (await cookies()).delete(FLOW_COOKIE);
  if (params.get("error")) return { ok: false, reason: "cancelled" };
  const code = params.get("code");
  if (!flow || !code || params.get("state") !== flow.state) return { ok: false, reason: "failed" };

  const response = await fetch(TOKEN, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      code_verifier: flow.verifier,
      redirect_uri: callbackUrl(origin),
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
    }),
    cache: "no-store",
  }).catch(() => null);
  if (!response?.ok) return { ok: false, reason: "failed" };
  const { id_token: idToken } = (await response.json()) as { id_token?: string };
  const claims = idToken ? claimsOf(idToken) : null;
  if (
    !claims ||
    !ISSUERS.includes(String(claims.iss)) ||
    claims.aud !== process.env.GOOGLE_CLIENT_ID ||
    typeof claims.exp !== "number" ||
    claims.exp * 1000 < Date.now() ||
    claims.nonce !== flow.nonce ||
    typeof claims.sub !== "string" ||
    typeof claims.email !== "string"
  ) {
    return { ok: false, reason: "failed" };
  }
  if (claims.email_verified !== true) return { ok: false, reason: "unverified" };

  const email = claims.email.toLowerCase();
  const fullName = typeof claims.name === "string" ? claims.name.trim() : "";
  const firstName = (typeof claims.given_name === "string" && claims.given_name.trim()) || fullName.split(" ")[0] || email.split("@")[0];
  const lastName = (typeof claims.family_name === "string" && claims.family_name.trim()) || fullName.split(" ").slice(1).join(" ");
  // It waits in a cookie during sign-up, and browsers drop a cookie over 4 KB.
  const picture = typeof claims.picture === "string" && claims.picture.length <= 1000 ? claims.picture : null;
  return { ok: true, identity: { sub: claims.sub, email, firstName, lastName, picture }, next: flow.next, role: flow.role };
}

interface Pending extends GoogleIdentity {
  next: string | null;
  role: SignUpRole | null;
  expires: number;
}

/** A Google account with no OneRaise account yet, held while /signup/google asks the rest. */
export async function holdPendingSignUp(identity: GoogleIdentity, next: string | null, role: SignUpRole | null): Promise<void> {
  const pending: Pending = { ...identity, next, role, expires: Date.now() + PENDING_TTL };
  (await cookies()).set(PENDING_COOKIE, seal(JSON.stringify(pending)), cookieOptions(PENDING_TTL));
}

export const pendingSignUp = () => readSealed<Pending>(PENDING_COOKIE);

export async function clearPendingSignUp(): Promise<void> {
  (await cookies()).delete(PENDING_COOKIE);
}
