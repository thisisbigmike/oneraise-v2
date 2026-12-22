import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** The cookie jar `next/headers` would give a route handler. */
const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)! } : undefined),
    set: (name: string, value: string) => void jar.set(name, value),
    delete: (name: string) => void jar.delete(name),
  }),
}));

process.env.ONERAISE_ENCRYPTION_KEY = randomBytes(32).toString("base64");
process.env.GOOGLE_CLIENT_ID = "client-123.apps.googleusercontent.com";
process.env.GOOGLE_CLIENT_SECRET = "secret";
const { finishGoogle, googleAuthorizeUrl, holdPendingSignUp, pendingSignUp } = await import("./google");

const ORIGIN = "https://www.oneraiseapp.com";
const b64 = (v: object) => Buffer.from(JSON.stringify(v)).toString("base64url");
const idToken = (claims: object) => `${b64({ alg: "RS256" })}.${b64(claims)}.signature`;

/** Starts a round trip and returns what Google would be sent. */
async function start(next: string | null = "/campaigns/x", role: "donor" | "creator" | null = null) {
  const url = new URL(await googleAuthorizeUrl(ORIGIN, next, role));
  return { url, state: url.searchParams.get("state")!, nonce: url.searchParams.get("nonce")! };
}

function googleReturns(claims: object | null, ok = true) {
  const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async () => new Response(JSON.stringify(claims ? { id_token: idToken(claims) } : {}), { status: ok ? 200 : 400 }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const valid = (nonce: string) => ({
  iss: "https://accounts.google.com",
  aud: process.env.GOOGLE_CLIENT_ID,
  exp: Math.floor(Date.now() / 1000) + 600,
  nonce,
  sub: "1234567890",
  email: "Amina@Example.org",
  email_verified: true,
  given_name: "Amina",
  family_name: "Bello",
});

beforeEach(() => jar.clear());
afterEach(() => vi.unstubAllGlobals());

describe("googleAuthorizeUrl", () => {
  it("asks for an OpenID code with PKCE, state and nonce, and keeps them sealed", async () => {
    const { url, state, nonce } = await start();
    expect(url.origin + url.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    expect(url.searchParams.get("redirect_uri")).toBe(`${ORIGIN}/auth/google/callback`);
    expect(url.searchParams.get("scope")).toBe("openid email profile");
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(state).toHaveLength(43);
    const cookie = jar.get("or_google")!;
    expect(cookie).not.toContain(state);
    expect(cookie).not.toContain(nonce);
  });
});

describe("finishGoogle", () => {
  it("returns the Google account after every check passes, and sends the verifier", async () => {
    const { state, nonce } = await start("/campaigns/x", "creator");
    const fetchMock = googleReturns(valid(nonce));
    const result = await finishGoogle(ORIGIN, new URLSearchParams({ code: "abc", state }));
    expect(result).toEqual({
      ok: true,
      identity: { sub: "1234567890", email: "amina@example.org", firstName: "Amina", lastName: "Bello", picture: null },
      next: "/campaigns/x",
      role: "creator",
    });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://oauth2.googleapis.com/token");
    expect(new URLSearchParams(String(init?.body)).get("code_verifier")).toHaveLength(43);
    expect(jar.has("or_google")).toBe(false);
  });

  it("refuses a state that doesn't match, without asking Google", async () => {
    await start();
    const fetchMock = googleReturns(null);
    expect(await finishGoogle(ORIGIN, new URLSearchParams({ code: "abc", state: "forged" }))).toEqual({ ok: false, reason: "failed" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refuses a callback with no round trip in progress", async () => {
    googleReturns(null);
    expect(await finishGoogle(ORIGIN, new URLSearchParams({ code: "abc", state: "x" }))).toEqual({ ok: false, reason: "failed" });
  });

  it("uses each round trip once", async () => {
    const { state, nonce } = await start();
    googleReturns(valid(nonce));
    expect((await finishGoogle(ORIGIN, new URLSearchParams({ code: "abc", state }))).ok).toBe(true);
    expect((await finishGoogle(ORIGIN, new URLSearchParams({ code: "abc", state }))).ok).toBe(false);
  });

  it("reports a cancelled consent screen", async () => {
    const { state } = await start();
    expect(await finishGoogle(ORIGIN, new URLSearchParams({ error: "access_denied", state }))).toEqual({ ok: false, reason: "cancelled" });
  });

  it.each([
    ["another nonce", { nonce: "other" }],
    ["another audience", { aud: "someone-else.apps.googleusercontent.com" }],
    ["another issuer", { iss: "https://evil.example" }],
    ["an expired token", { exp: Math.floor(Date.now() / 1000) - 1 }],
  ])("refuses %s", async (_label, change) => {
    const { state, nonce } = await start();
    googleReturns({ ...valid(nonce), ...change });
    expect(await finishGoogle(ORIGIN, new URLSearchParams({ code: "abc", state }))).toEqual({ ok: false, reason: "failed" });
  });

  it("refuses an unverified email", async () => {
    const { state, nonce } = await start();
    googleReturns({ ...valid(nonce), email_verified: false });
    expect(await finishGoogle(ORIGIN, new URLSearchParams({ code: "abc", state }))).toEqual({ ok: false, reason: "unverified" });
  });

  it("refuses when the token exchange fails", async () => {
    const { state, nonce } = await start();
    googleReturns(valid(nonce), false);
    expect(await finishGoogle(ORIGIN, new URLSearchParams({ code: "abc", state }))).toEqual({ ok: false, reason: "failed" });
  });

  it("passes on where the account's picture is, unless it wouldn't fit in the sign-up cookie", async () => {
    for (const [picture, kept] of [["https://lh3.googleusercontent.com/a/x=s96-c", "https://lh3.googleusercontent.com/a/x=s96-c"], [`https://lh3.googleusercontent.com/${"x".repeat(1000)}`, null], [42, null]]) {
      const { state, nonce } = await start();
      googleReturns({ ...valid(nonce), picture });
      const result = await finishGoogle(ORIGIN, new URLSearchParams({ code: "abc", state }));
      expect(result.ok && result.identity.picture).toBe(kept);
    }
  });

  it("splits a single name when Google gives no parts", async () => {
    const { state, nonce } = await start();
    googleReturns({ ...valid(nonce), given_name: undefined, family_name: undefined, name: "Ngozi Okafor Eze" });
    const result = await finishGoogle(ORIGIN, new URLSearchParams({ code: "abc", state }));
    expect(result.ok && result.identity).toMatchObject({ firstName: "Ngozi", lastName: "Okafor Eze" });
  });
});

describe("pending sign-up", () => {
  it("round-trips through a sealed cookie and rejects a tampered one", async () => {
    await holdPendingSignUp({ sub: "1", email: "a@example.org", firstName: "A", lastName: "B", picture: null }, null, "donor");
    expect(await pendingSignUp()).toMatchObject({ sub: "1", email: "a@example.org", role: "donor" });
    jar.set("or_google_new", jar.get("or_google_new")!.slice(0, -4) + "AAAA");
    expect(await pendingSignUp()).toBeNull();
  });
});
