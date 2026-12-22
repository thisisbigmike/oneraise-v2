import pg from "pg";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Viewer } from "@/lib/view-models";

/**
 * Donors' profile pictures: who can add one, who sees it and when it's gone,
 * against a freshly seeded Postgres with the file store stood in for. The
 * privacy policy promises this, so it's checked here. Same safety rules as
 * ledger.db.test.ts.
 */
const url = process.env.DATABASE_URL ?? "";
const host = url ? new URL(url).hostname : "";
const safe = process.env.ONERAISE_TEST_DB === "1" && ["localhost", "127.0.0.1", "::1", "postgres"].includes(host);

let viewer: Viewer | null = null;
let slug = "";
const store = new Map<string, Buffer>();
let storeDown = false;
let deletesFail = false;

vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => ({ value: slug }) }), headers: async () => new Headers() }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`redirected to ${to}`);
  },
}));
vi.mock("next/server", async (actual) => ({ ...(await actual<object>()), connection: async () => {}, after: () => {} }));
vi.mock("../auth", async (actual) => ({ ...(await actual<object>()), getViewer: async () => viewer, createSession: async () => {}, destroySession: async () => {} }));
vi.mock("../guard", () => ({ guardForm: async () => null }));
vi.mock("../files", async (actual) => ({
  ...(await actual<object>()),
  storeFile: async (folder: string, bytes: Buffer) => {
    if (storeDown) throw new Error("the file store is down");
    const path = `${folder}/${crypto.randomUUID()}.jpg`;
    store.set(path, bytes);
    return path;
  },
  removeFile: async (path: string | null) => void (path && !deletesFail && store.delete(path)),
  fileResponse: async (path: string) => (store.has(path) ? new Response(new Uint8Array(store.get(path)!)) : null),
}));

const jpeg = (fill: number, size = 2000) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(size, fill)]);
const dataUrl = (bytes: Buffer, type = "image/jpeg") => `data:${type};base64,${bytes.toString("base64")}`;

describe.skipIf(!safe)("a donor's profile picture", () => {
  let db: typeof import("../db");
  let auth: typeof import("./auth");
  let donor: typeof import("./donor");
  let removePhoto: typeof import("./admin").removePhoto;
  let getCampaignPage: typeof import("../queries/public").getCampaignPage;
  let getCreatorDonors: typeof import("../queries/creator").getCreatorDonors;
  let openPicture: typeof import("@/app/donor-image/[id]/route").GET;

  const signUp = async (email: string, extra: Record<string, string> = {}) => {
    const form = new FormData();
    for (const [k, v] of Object.entries({ role: "donor", firstName: "Efua", lastName: "Mensah", email, country: "Ghana", password: "a-long-enough-1", terms: "on", ...extra })) form.set(k, v);
    try {
      return { state: await auth.signUp({}, form), went: null };
    } catch (error) {
      return { state: null, went: (error as Error).message };
    }
  };
  const account = (email: string) => db.get<{ id: number; name: string; photo_path: string | null }>("SELECT id, name, photo_path FROM users WHERE email = ?", email);
  const signedIn = async (email: string) => {
    const u = (await account(email))!;
    viewer = { id: u.id, name: u.name, email, role: "donor", initials: "", roleLabel: "", creatorId: null, displayName: u.name, photoUrl: null, emailVerified: true, managesAdmins: false, twoFactor: false, permissions: [] };
  };
  const saveProfile = (photo: string) => {
    const form = new FormData();
    for (const [k, v] of Object.entries({ name: "Efua Mensah", country: "Ghana", photo })) form.set(k, v);
    return donor.updateDonorProfile({}, form);
  };
  const open = async (address: string) => {
    const response = await openPicture(new Request("http://localhost"), { params: Promise.resolve({ id: address.split("/").pop()! }) });
    return response.ok ? Buffer.from(await response.arrayBuffer()) : response.status;
  };

  beforeAll(async () => {
    const client = new pg.Client({ connectionString: url });
    await client.connect();
    await client.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
    await client.end();
    db = await import("../db");
    auth = await import("./auth");
    donor = await import("./donor");
    ({ removePhoto } = await import("./admin"));
    ({ getCampaignPage } = await import("../queries/public"));
    ({ getCreatorDonors } = await import("../queries/creator"));
    ({ GET: openPicture } = await import("@/app/donor-image/[id]/route"));
  });
  beforeEach(() => {
    storeDown = deletesFail = false;
  });

  it("can be added while signing up, by donors only", async () => {
    expect((await signUp("efua@example.org", { photo: dataUrl(jpeg(1)) })).went).toBe("redirected to /welcome");
    const efua = (await account("efua@example.org"))!;
    expect(store.get(efua.photo_path!)).toEqual(jpeg(1));

    expect((await signUp("plain@example.org")).went).toBe("redirected to /welcome");
    expect((await account("plain@example.org"))!.photo_path).toBeNull();
    expect((await signUp("maker@example.org", { role: "creator", photo: dataUrl(jpeg(2)) })).went).toBe("redirected to /welcome");
    expect((await account("maker@example.org"))!.photo_path).toBeNull();
    expect(store.size).toBe(1);
  });

  it("has to be a small JPEG", async () => {
    const bad = [dataUrl(jpeg(1), "image/svg+xml"), dataUrl(Buffer.from("<script>alert(1)</script>")), dataUrl(jpeg(1, 200 * 1024)), "https://example.com/me.jpg", "data:image/jpeg;base64,"];
    for (const photo of bad) {
      expect((await signUp("bad@example.org", { photo })).state?.fieldErrors?.photo, photo.slice(0, 40)).toBeTruthy();
    }
    expect(await account("bad@example.org")).toBeUndefined();
    expect(store.size).toBe(1);
  });

  it("never costs someone their account when it can't be stored", async () => {
    storeDown = true;
    vi.spyOn(console, "error").mockImplementationOnce(() => {});
    expect((await signUp("unlucky@example.org", { photo: dataUrl(jpeg(3)) })).went).toBe("redirected to /welcome");
    expect(await account("unlucky@example.org")).toMatchObject({ photo_path: null });
  });

  it("shows wherever the donor's name does, and goes when the name is hidden", async () => {
    const efua = (await account("efua@example.org"))!;
    const c = (await db.get<{ id: number; slug: string; creator_id: number }>("SELECT id, slug, creator_id FROM campaigns WHERE status = 'live' ORDER BY id LIMIT 1"))!;
    slug = c.slug;
    const gift = await db.run("INSERT INTO pledges (campaign_id, user_id, backer_name, amount, created_at) VALUES (?, ?, ?, 30, ?) RETURNING id", c.id, efua.id, efua.name, Date.now());
    const listed = async () => (await getCampaignPage(c.slug, null))!.detail.backers.find((b) => b.id === gift.lastId)!;

    const shown = await listed();
    expect(shown.name).toBe("Efua Mensah");
    expect(await open(shown.photoUrl!)).toEqual(jpeg(1));

    await db.run("UPDATE pledges SET hide_name = 1 WHERE id = ?", gift.lastId);
    expect(await listed()).toMatchObject({ name: "Anonymous", photoUrl: null });
    expect(JSON.stringify(await getCampaignPage(c.slug, null))).not.toContain(shown.photoUrl!.split("/").pop());
    // The campaign's creator still sees who gave.
    const creator = { creatorId: c.creator_id, role: "creator" } as Viewer;
    expect((await getCreatorDonors(creator))!.donors.find((d) => d.id === gift.lastId)).toMatchObject({ name: "Efua Mensah", photoUrl: shown.photoUrl });
  });

  it("can be replaced or removed, and the old address stops working", async () => {
    await signedIn("efua@example.org");
    const address = async () => `/donor-image/${(await account("efua@example.org"))!.photo_path!.slice("donors/".length, -".jpg".length)}`;
    const first = await address();
    expect(await saveProfile("")).toMatchObject({ ok: true });
    expect(await address()).toBe(first);

    expect(await saveProfile(dataUrl(jpeg(4)))).toMatchObject({ ok: true });
    const second = await address();
    expect(await open(second)).toEqual(jpeg(4));
    expect(await open(first)).toBe(404);
    expect(store.size).toBe(1);

    expect((await saveProfile("not a picture")).fieldErrors?.photo).toBeTruthy();
    expect(await saveProfile("remove")).toMatchObject({ ok: true });
    expect(await open(second)).toBe(404);
    expect(store.size).toBe(0);
    expect(await open("/donor-image/..%2Fidentity")).toBe(404);

    // Even when the store fails to delete the file.
    await saveProfile(dataUrl(jpeg(7)));
    const third = await address();
    deletesFail = true;
    await saveProfile("remove");
    expect(store.size).toBe(1);
    expect(await open(third)).toBe(404);
    store.clear();
  });

  it("can be taken down by support staff, and nobody else", async () => {
    await signedIn("efua@example.org");
    await saveProfile(dataUrl(jpeg(6)));
    const efua = viewer!;
    const takeDown = (who: Partial<Viewer>) => {
      viewer = { ...efua, ...who };
      const form = new FormData();
      form.set("user", String(efua.id));
      return removePhoto({}, form);
    };
    const tomi = { ...(await account("tomi@example.org"))!, role: "admin" as const, twoFactor: true };
    expect((await takeDown({})).error).toBeTruthy();
    expect((await takeDown({ ...tomi, permissions: ["escrow"] })).error).toBeTruthy();
    expect(store.size).toBe(1);
    expect(await takeDown({ ...tomi, permissions: ["users"] })).toMatchObject({ ok: true });
    expect(store.size).toBe(0);
    expect(await db.get("SELECT 1 FROM audit_log WHERE action = 'Account' AND target = 'Efua Mensah · profile picture removed'")).toBeTruthy();
  });

  it("is deleted with the account", async () => {
    await signedIn("plain@example.org");
    await saveProfile(dataUrl(jpeg(5)));
    expect(store.size).toBe(1);
    await expect(donor.closeAccount()).rejects.toThrow("redirected to /");
    expect(store.size).toBe(0);
    expect(await db.get("SELECT 1 FROM users WHERE id = ? AND photo_path IS NULL", viewer!.id)).toBeTruthy();
  });
});
