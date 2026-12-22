import pg from "pg";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Viewer } from "@/lib/view-models";

/**
 * The photos and receipt behind a stage: what's accepted, who can open them
 * and when, against a freshly seeded Postgres with the file store stood in
 * for. Releases and refunds are decided on these, and the privacy policy
 * says who sees them. Same safety rules as ledger.db.test.ts.
 */
const url = process.env.DATABASE_URL ?? "";
const host = url ? new URL(url).hostname : "";
const safe = process.env.ONERAISE_TEST_DB === "1" && ["localhost", "127.0.0.1", "::1", "postgres"].includes(host);

let viewer: Viewer | null = null;
let slug = "";
let storeDown = false;
const store = new Map<string, { bytes: Buffer; type: string }>();

vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => ({ value: slug }), set: () => {} }), headers: async () => new Headers() }));
vi.mock("next/server", async (actual) => ({ ...(await actual<object>()), connection: async () => {}, after: () => {} }));
vi.mock("../auth", async (actual) => ({ ...(await actual<object>()), getViewer: async () => viewer }));
vi.mock("../rollbar", () => ({ reportError: async () => {} }));
vi.mock("../files", async (actual) => ({
  ...(await actual<object>()),
  storeFile: async (folder: string, bytes: Buffer, type: string) => {
    if (storeDown) throw new Error("the file store is down");
    const path = `${folder}/${crypto.randomUUID()}.${type === "application/pdf" ? "pdf" : "jpg"}`;
    store.set(path, { bytes, type });
    return path;
  },
  removeFile: async (path: string | null) => void (path && store.delete(path)),
  fileResponse: async (path: string, { cache = "never", download = "" } = {}) =>
    store.has(path) ? new Response(new Uint8Array(store.get(path)!.bytes), { headers: { "x-cache": cache, "x-name": download } }) : null,
}));

const jpeg = (fill: number, size = 3000) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(size, fill)]);
const pdf = (size = 3000) => Buffer.concat([Buffer.from("%PDF-1.7\n"), Buffer.alloc(size, 32)]);

describe.skipIf(!safe)("the evidence behind a stage", () => {
  let db: typeof import("../db");
  let domain: typeof import("../domain");
  let actions: typeof import("./creator");
  let publicPages: typeof import("../queries/public");
  let creatorPages: typeof import("../queries/creator");
  let donorPages: typeof import("../queries/donor");
  let adminPages: typeof import("../queries/admin");
  let openFile: typeof import("@/app/stage-proof/[stage]/[file]/route").GET;

  let kestrel: Viewer, other: Viewer, donor: Viewer, stranger: Viewer, reviewer: Viewer;
  /** Kestrel Forge's second stage, pulled back to draft. */
  let stage: { id: number; campaign_id: number; slug: string };

  const viewerFor = async (email: string): Promise<Viewer> => {
    const u = (await db.get<{ id: number; name: string; role: Viewer["role"]; creator_id: number | null }>(
      "SELECT u.id, u.name, u.role, cr.id AS creator_id FROM users u LEFT JOIN creators cr ON cr.owner_user_id = u.id WHERE u.email = ?",
      email,
    ))!;
    return { id: u.id, name: u.name, email, role: u.role, initials: "", roleLabel: "", creatorId: u.creator_id, displayName: u.name, photoUrl: null, emailVerified: true, managesAdmins: false, twoFactor: false, permissions: [] };
  };
  const add = (file: unknown, caption = "Blades, ground", extra: Record<string, string> = {}, who = kestrel, id = stage.id) => {
    viewer = who;
    const form = new FormData();
    form.set("milestone", String(id));
    form.set("caption", caption);
    if (Buffer.isBuffer(file)) form.set("file", new Blob([new Uint8Array(file)]), "anything.bin");
    else if (typeof file === "string") form.set("file", file);
    for (const [k, v] of Object.entries(extra)) form.set(k, v);
    return actions.addEvidence({}, form);
  };
  const remove = (photo: string, who = kestrel, id = stage.id) => {
    viewer = who;
    const form = new FormData();
    form.set("milestone", String(id));
    form.set("photo", photo);
    return actions.removeEvidence(form);
  };
  const act = (action: (prev: object, form: FormData) => Promise<object>, fields: Record<string, string>, who = kestrel) => {
    viewer = who;
    const form = new FormData();
    for (const [k, v] of Object.entries(fields)) form.set(k, v);
    return action({}, form) as Promise<{ ok?: boolean; error?: string }>;
  };
  const mine = async () => {
    viewer = kestrel;
    slug = stage.slug;
    return (await creatorPages.getCreatorOverview(kestrel))!.stage!;
  };
  const onThePage = async (who: Viewer | null, which = stage.slug, position = 2) => (await publicPages.getCampaignPage(which, who))!.detail.milestones[position - 1];
  const open = async (address: string, who: Viewer | null) => {
    viewer = who;
    const [, , id, file] = address.split("/");
    return openFile(new Request("http://localhost"), { params: Promise.resolve({ stage: id, file }) });
  };
  const status = async (address: string, who: Viewer | null) => (await open(address, who)).status;

  beforeAll(async () => {
    const client = new pg.Client({ connectionString: url });
    await client.connect();
    await client.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
    await client.end();
    db = await import("../db");
    domain = await import("../domain");
    actions = await import("./creator");
    publicPages = await import("../queries/public");
    creatorPages = await import("../queries/creator");
    donorPages = await import("../queries/donor");
    adminPages = await import("../queries/admin");
    ({ GET: openFile } = await import("@/app/stage-proof/[stage]/[file]/route"));
    kestrel = await viewerFor("kestrel@example.org");
    other = await viewerFor("bryn@example.org");
    stage = (await db.get<typeof stage>(
      "SELECT m.id, m.campaign_id, c.slug FROM milestones m JOIN campaigns c ON c.id = m.campaign_id WHERE c.creator_id = ? AND m.state = 'submitted'",
      kestrel.creatorId,
    ))!;
    for (const [email, name] of [["giver@example.org", "Efua Mensah"], ["stranger@example.org", "Kojo Asante"]]) {
      await db.run("INSERT INTO users (email, password_hash, name, role, country, password_changed_at, created_at) VALUES (?, 'x', ?, 'donor', 'Ghana', 0, 0)", email, name);
    }
    donor = await viewerFor("giver@example.org");
    stranger = await viewerFor("stranger@example.org");
    await db.run("INSERT INTO pledges (campaign_id, user_id, backer_name, amount, created_at) VALUES (?, ?, 'Efua Mensah', 50, ?)", stage.campaign_id, donor.id, Date.now());
    reviewer = { ...stranger, id: 0, role: "admin", twoFactor: true, permissions: ["disputes"] };
    expect(await act(actions.withdrawStage, { milestone: String(stage.id) })).toMatchObject({ ok: true });
  });
  beforeEach(() => {
    storeDown = false;
  });

  it("needs a real photo before a stage can be submitted", async () => {
    const before = await mine();
    expect(before.evidence.length).toBeGreaterThan(0); // the demo's captions
    expect(before.evidence.every((photo) => photo.url === null)).toBe(true);
    const note = "All 150 blades are ground, heat-treated and logged.";
    expect((await act(actions.submitStage, { milestone: String(stage.id), note })).error).toMatch(/at least one photo/);
    for (let left = before.evidence.length; left > 0; left--) await remove("demo-0");
    if (before.receipt) await remove("");
    expect((await mine()).evidence).toEqual([]);
    expect((await mine()).receipt).toBeNull();
  });

  it("takes only a JPEG as a photo, and a JPEG or PDF as a receipt, by what's in the file", async () => {
    const page = Buffer.from("<script>alert(1)</script>".repeat(200));
    for (const [file, extra] of [[page, {}], [pdf(), {}], [jpeg(1, 2 * 1024 * 1024), {}], [Buffer.alloc(0), {}], ["data:image/jpeg;base64,/9j/4AAQ", {}], [null, {}], [page, { kind: "receipt" }], [pdf(5 * 1024 * 1024), { kind: "receipt" }]] as [unknown, Record<string, string>][]) {
      expect((await add(file, "Blades", extra)).fieldErrors?.file, String(file).slice(0, 20)).toBeTruthy();
    }
    expect((await add(jpeg(1), " x ")).fieldErrors?.caption).toBeTruthy();
    expect(store.size).toBe(0);
    expect((await mine()).evidence).toEqual([]);
  });

  it("keeps a draft between its creator and the reviewers", async () => {
    expect(await add(jpeg(1), "Blades, batch one")).toEqual({ ok: true });
    expect(await add(pdf(), "Steel invoice", { kind: "receipt" })).toEqual({ ok: true });
    const { evidence, receipt } = await mine();
    expect(evidence).toMatchObject([{ caption: "Blades, batch one", addedLater: false }]);
    expect(Buffer.from(await (await open(evidence[0].url!, kestrel)).arrayBuffer())).toEqual(jpeg(1));

    for (const address of [evidence[0].url!, receipt!.url!]) {
      expect(await status(address, reviewer)).toBe(200);
      for (const [name, who] of Object.entries({ visitor: null, donor, other, "no two-factor": { ...reviewer, twoFactor: false }, "another area": { ...reviewer, permissions: ["newsletter"] as Viewer["permissions"] } })) {
        expect(await status(address, who), `${name} ${address}`).toBe(404);
      }
    }
    // Not even the captions leave the server.
    const sent = JSON.stringify(await onThePage(null));
    expect(sent).not.toMatch(/batch one|Steel invoice|stage-proof/);
  });

  it("belongs to its creator", async () => {
    expect((await add(jpeg(2), "Not mine to add", {}, other)).error).toMatch(/isn't one of yours/);
    await expect(remove((await mine()).evidence[0].id, other)).rejects.toThrow(/isn't one of yours/);
    expect(store.size).toBe(2);
    expect((await mine()).evidence).toHaveLength(1);
  });

  it("holds eight photos and one receipt, however fast they arrive", async () => {
    for (let i = 2; i <= 7; i++) expect(await add(jpeg(i), `Photo ${i}`)).toEqual({ ok: true });
    const results = await Promise.all([add(jpeg(80), "Eight a"), add(jpeg(81), "Eight b"), add(jpeg(82), "Eight c")]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.find((r) => r.error)?.error).toMatch(/up to 8/);
    expect((await mine()).evidence).toHaveLength(8);
    expect((await add(jpeg(9), "Second receipt", { kind: "receipt" })).error).toMatch(/already has a receipt/);
    expect(store.size).toBe(9); // what was refused isn't left behind
  });

  it("can be taken back while it's a draft, and the file goes with it", async () => {
    const { evidence } = await mine();
    const gone = evidence.at(-1)!;
    await remove(gone.id);
    expect(await status(gone.url!, kestrel)).toBe(404);
    expect((await mine()).evidence.map((photo) => photo.id)).toEqual(evidence.slice(0, -1).map((photo) => photo.id));
    expect(store.size).toBe(8);
  });

  it("saves nothing when the file store is down", async () => {
    storeDown = true;
    expect((await add(jpeg(3), "Lost photo")).error).toMatch(/couldn't save that file/);
    expect((await mine()).evidence).toHaveLength(7);
  });

  it("is public once submitted, except the receipt", async () => {
    expect(await act(actions.submitStage, { milestone: String(stage.id), note: "All 150 blades are ground, heat-treated and logged." })).toMatchObject({ ok: true });
    const seen = await onThePage(null);
    expect(seen.evidence).toHaveLength(7);
    const photo = await open(seen.evidence[0].url!, null);
    expect([photo.status, photo.headers.get("x-cache")]).toEqual([200, "day"]);
    for (const who of [stranger, donor, other, kestrel, reviewer]) expect(await status(seen.evidence[0].url!, who)).toBe(200);

    expect(seen.receipt).toEqual({ name: "Steel invoice", url: null, locked: true });
    expect((await onThePage(stranger)).receipt).toMatchObject({ url: null, locked: true });
    const address = (await onThePage(donor)).receipt!.url!;
    expect((await donorPages.getReviewQueue(donor)).find((item) => item.milestoneId === stage.id)?.receipt?.url).toBe(address);
    const receipt = await open(address, donor);
    expect([receipt.status, receipt.headers.get("x-cache"), receipt.headers.get("x-name")]).toEqual([200, "never", "Steel invoice.pdf"]);
    expect([await status(address, null), await status(address, stranger), await status(address, other), await status(address, kestrel), await status(address, reviewer)]).toEqual([404, 404, 404, 200, 200]);

    // And it's settled: nothing more goes in or out.
    expect((await mine()).evidenceAccess).toBe("none");
    expect((await add(jpeg(4), "Too late")).error).toMatch(/isn't taking evidence/);
    await remove(seen.evidence[0].id);
    await remove("");
    expect((await onThePage(null)).evidence).toHaveLength(7);
    expect(store.size).toBe(8);
  });

  it("only guesses at an address get nothing", async () => {
    const real = (await onThePage(null)).evidence[0].url!;
    const file = real.split("/").pop()!;
    for (const address of [`/stage-proof/${stage.id + 1}/${file}`, `/stage-proof/${stage.id}/${crypto.randomUUID()}`, `/stage-proof/${stage.id}/..%2F..%2Fdonors`, `/stage-proof/0 OR 1=1/${file}`]) {
      expect(await status(address, kestrel), address).toBe(404);
    }
  });

  it("reopens for adding when a moderator asks for more, but nothing can be taken away", async () => {
    const owner = await viewerFor("hollowclay@example.org");
    const m = (await db.get<{ id: number; slug: string; dispute: number; code: string }>(
      "SELECT m.id, c.slug, d.id AS dispute, d.code FROM disputes d JOIN milestones m ON m.id = d.milestone_id JOIN campaigns c ON c.id = m.campaign_id WHERE d.status = 'awaiting_creator' AND c.creator_id = ?",
      owner.creatorId,
    ))!;
    expect(await add(jpeg(5), "Wheel, running", {}, owner, m.id)).toEqual({ ok: true });
    const seen = (await adminPages.getDisputeCase(m.code))!.submission.evidence;
    expect(seen.at(-1)).toMatchObject({ caption: "Wheel, running", addedLater: true });
    await remove(seen.at(-1)!.id, owner, m.id);
    expect((await adminPages.getDisputeCase(m.code))!.submission.evidence).toHaveLength(seen.length);

    expect(await act(actions.respondToDispute, { dispute: String(m.dispute), response: "The wheel is running; see the new photo." }, owner)).toMatchObject({ ok: true });
    expect((await add(jpeg(6), "One more", {}, owner, m.id)).error).toMatch(/isn't taking evidence/);
  });

  it("goes dark when the campaign is taken down", async () => {
    await db.run("UPDATE milestones SET state = 'released', released_at = ? WHERE id = ?", Date.now(), stage.id);
    const address = (await onThePage(null)).evidence[0].url!;
    const receipt = (await onThePage(donor)).receipt!.url!;
    expect([await status(address, null), await status(receipt, donor)]).toEqual([200, 200]);
    await domain.refundCampaign(stage.campaign_id, { id: null, name: "Test", source: "test" }, "Not a real project", "Takedown", "taken_down", "Takedown");
    for (const file of [address, receipt]) {
      expect([await status(file, null), await status(file, donor), await status(file, kestrel), await status(file, reviewer)], file).toEqual([404, 404, 200, 200]);
    }
    expect(await onThePage(null)).toMatchObject({ evidence: [], evidenceNote: "", receipt: null });
  });

  it("dashboards and sign-in carry each campaign's own picture", async () => {
    const c = (await db.get<{ id: number; slug: string }>("SELECT c.id, c.slug FROM milestones m JOIN campaigns c ON c.id = m.campaign_id WHERE m.state = 'submitted' AND m.window_ends_at > ? ORDER BY m.id LIMIT 1", Date.now()))!;
    await db.run("UPDATE campaigns SET image_path = 'campaigns/1/abcdef12-0000-4000-8000-000000000000.jpg' WHERE id = ?", c.id);
    await db.run("INSERT INTO pledges (campaign_id, user_id, backer_name, amount, created_at) VALUES (?, ?, 'A stranger', 50, ?)", c.id, stranger.id, Date.now());
    await db.run("INSERT INTO reports (campaign_id, campaign_text, reason, details, created_at) VALUES (?, 'x', 'Something else', 'For the test', ?)", c.id, Date.now());
    const picture = `/campaign-image/${c.slug}?v=abcdef12`;
    expect((await donorPages.getDonorPledges(stranger)).find((p) => p.campaignSlug === c.slug)?.imageUrl).toBe(picture);
    expect((await donorPages.getReviewQueue(stranger)).find((p) => p.campaignSlug === c.slug)?.imageUrl).toBe(picture);
    expect((await publicPages.getContextCampaign(c.slug))?.imageUrl).toBe(picture);
    expect(JSON.stringify(await adminPages.getModerationQueue())).toContain(picture);
  });
});
