import pg from "pg";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";
import type { GoogleIdentity } from "../google";
import type { Viewer } from "@/lib/view-models";

/**
 * Coming in with Google brings a donor's Google picture along, once, unless
 * they'd rather not. Against a freshly seeded Postgres, with Google and the
 * file store stood in for. Same safety rules as ledger.db.test.ts.
 */
const url = process.env.DATABASE_URL ?? "";
const host = url ? new URL(url).hostname : "";
const safe = process.env.ONERAISE_TEST_DB === "1" && ["localhost", "127.0.0.1", "::1", "postgres"].includes(host);

let viewer: Viewer | null = null;
let identity: GoogleIdentity;
let next: string | null = null;
let storeDown = false;
const store = new Map<string, Buffer>();

vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {} }), headers: async () => new Headers() }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`redirected to ${to}`);
  },
}));
vi.mock("next/server", async (actual) => ({ ...(await actual<object>()), connection: async () => {}, after: () => {} }));
vi.mock("../auth", async (actual) => ({ ...(await actual<object>()), getViewer: async () => viewer, createSession: async () => {}, clientIp: async () => "test" }));
vi.mock("../guard", () => ({ guardForm: async () => null }));
vi.mock("../google", async (actual) => ({
  ...(await actual<object>()),
  googleEnabled: () => true,
  finishGoogle: async () => ({ ok: true, identity, next, role: null }),
  holdPendingSignUp: async () => {},
  pendingSignUp: async () => ({ ...identity, next, role: null }),
  clearPendingSignUp: async () => {},
}));
vi.mock("../files", async (actual) => ({
  ...(await actual<object>()),
  storeFile: async (folder: string, bytes: Buffer) => {
    if (storeDown) throw new Error("the file store is down");
    const path = `${folder}/${crypto.randomUUID()}.jpg`;
    store.set(path, bytes);
    return path;
  },
  removeFile: async (path: string | null) => void (path && store.delete(path)),
}));

const jpeg = (fill: number) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(2000, fill)]);
const dataUrl = (bytes: Buffer) => `data:image/jpeg;base64,${bytes.toString("base64")}`;

describe.skipIf(!safe)("a Google account's picture", () => {
  let db: typeof import("../db");
  let auth: typeof import("./auth");
  let donor: typeof import("./donor");
  let admin: typeof import("./admin");
  let callback: typeof import("@/app/auth/google/callback/route").GET;
  const fetched = vi.fn();

  const person = (name: string): GoogleIdentity => ({ sub: `google-${name}`, email: `${name}@example.org`, firstName: name, lastName: "Test", picture: `https://lh3.googleusercontent.com/a/${name}=s96-c` });
  const account = async (name: string) => (await db.get<{ id: number; photo_path: string | null; photo_declined: number }>("SELECT id, photo_path, photo_declined FROM users WHERE email = ?", `${name}@example.org`))!;
  const pictureOf = async (name: string) => store.get((await account(name)).photo_path ?? "") ?? null;
  const went = (promise: Promise<unknown>) => promise.then(() => "stayed", (error: Error) => error.message.replace("redirected to ", ""));
  const make = (name: string, role = "donor", extra = "") =>
    db.run(`INSERT INTO users (email, password_hash, name, role, country, password_changed_at, created_at, email_verified_at${extra && ", two_factor, totp_secret"}) VALUES (?, 'x', ?, ?, 'Ghana', 0, 0, 1${extra})`, `${name}@example.org`, name, role);
  const signIn = (name: string) => {
    identity = person(name);
    return went(callback({ nextUrl: new URL("http://localhost/auth/google/callback?code=x") } as unknown as NextRequest) as Promise<unknown>);
  };
  const signUp = (name: string, photo: string, role = "donor") => {
    identity = person(name);
    const form = new FormData();
    for (const [k, v] of Object.entries({ firstName: name, lastName: "Test", country: "Ghana", terms: "on", role, photo })) form.set(k, v);
    return went(auth.finishGoogleSignUp({}, form));
  };
  const as = async (name: string, more: Partial<Viewer> = {}) => {
    viewer = { id: (await account(name)).id, name, email: "", role: "donor", initials: "", roleLabel: "", creatorId: null, displayName: name, photoUrl: null, emailVerified: true, managesAdmins: false, twoFactor: false, permissions: [], ...more };
  };

  beforeAll(async () => {
    const client = new pg.Client({ connectionString: url });
    await client.connect();
    await client.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
    await client.end();
    db = await import("../db");
    auth = await import("./auth");
    donor = await import("./donor");
    admin = await import("./admin");
    ({ GET: callback } = await import("@/app/auth/google/callback/route"));
  });
  beforeEach(() => {
    next = null;
    storeDown = false;
    fetched.mockReset().mockImplementation(async () => new Response(new Uint8Array(jpeg(7))));
    vi.stubGlobal("fetch", fetched);
  });

  it("is added when a donor without a picture signs in, and they're told", async () => {
    await make("ama");
    expect(await signIn("ama")).toBe("/donor?picture=google");
    expect(await pictureOf("ama")).toEqual(jpeg(7));
    // The next time there's nothing to add, or to ask Google for.
    fetched.mockClear();
    expect(await signIn("ama")).toBe("/donor");
    expect(fetched).not.toHaveBeenCalled();
  });

  it("doesn't change where they were going", async () => {
    await make("yaa");
    next = "/campaigns/x";
    expect(await signIn("yaa")).toBe("/campaigns/x");
    expect(await pictureOf("yaa")).toEqual(jpeg(7));
  });

  it("never replaces a donor's own picture", async () => {
    await make("esi");
    await as("esi");
    const form = new FormData();
    for (const [k, v] of Object.entries({ name: "Esi Test", country: "Ghana", photo: dataUrl(jpeg(1)) })) form.set(k, v);
    await donor.updateDonorProfile({}, form);
    expect(await signIn("esi")).toBe("/donor");
    expect(await pictureOf("esi")).toEqual(jpeg(1));
  });

  it("doesn't come back once it's been taken away, by them or by support", async () => {
    await as("ama");
    const form = new FormData();
    for (const [k, v] of Object.entries({ name: "Ama Test", country: "Ghana", photo: "remove" })) form.set(k, v);
    await donor.updateDonorProfile({}, form);
    expect(await signIn("ama")).toBe("/donor");
    expect(await pictureOf("ama")).toBeNull();

    const { id } = await account("yaa");
    await as("ama", { role: "admin", twoFactor: true, managesAdmins: true, permissions: ["users"] });
    const removal = new FormData();
    removal.set("user", String(id));
    expect(await admin.removePhoto({}, removal)).toMatchObject({ ok: true });
    expect(await signIn("yaa")).toBe("/donor");
    expect(await pictureOf("yaa")).toBeNull();
  });

  it("is for donors only", async () => {
    await make("maker", "creator");
    await db.run("INSERT INTO creators (owner_user_id, name, initials, location, country, created_at) SELECT id, 'maker', 'M', 'Accra', 'Ghana', 0 FROM users WHERE email = 'maker@example.org'");
    await make("boss", "admin");
    expect(await signIn("maker")).toBe("/creator");
    expect(await signIn("boss")).toBe("/admin");
    expect([await pictureOf("maker"), await pictureOf("boss")]).toEqual([null, null]);
    expect(fetched).not.toHaveBeenCalled();
  });

  it("waits until two-factor is passed", async () => {
    await make("careful", "donor", ", 1, 'x'");
    expect(await signIn("careful")).toBe("/two-factor");
    expect(await pictureOf("careful")).toBeNull();
  });

  it("never stands in the way of signing in", async () => {
    await make("unlucky");
    vi.spyOn(console, "error").mockImplementation(() => {});
    fetched.mockRejectedValue(new Error("no network"));
    expect(await signIn("unlucky")).toBe("/donor");
    fetched.mockImplementation(async () => new Response(new Uint8Array(jpeg(7))));
    storeDown = true;
    expect(await signIn("unlucky")).toBe("/donor");
    storeDown = false;
    expect(await signIn("unlucky")).toBe("/donor?picture=google");
  });

  it("is kept, changed or refused on the sign-up form", async () => {
    expect(await signUp("kept", dataUrl(jpeg(7)))).toBe("/welcome");
    expect(await pictureOf("kept")).toEqual(jpeg(7));

    expect(await signUp("refused", "remove")).toBe("/welcome");
    expect(await signIn("refused")).toBe("/donor");
    expect(await pictureOf("refused")).toBeNull();

    // Google was too slow to show it on the form, so they haven't refused anything.
    expect(await signUp("later", "")).toBe("/welcome");
    expect(await signIn("later")).toBe("/donor?picture=google");

    expect(await signUp("studio", dataUrl(jpeg(7)), "creator")).toBe("/welcome");
    expect(await pictureOf("studio")).toBeNull();
  });
});
