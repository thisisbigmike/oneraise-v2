import pg from "pg";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { Mail } from "../mail";
import type { Viewer } from "@/lib/view-models";

/**
 * Who still sees a donor who asked to be hidden, against a freshly seeded
 * Postgres. The privacy policy promises this, so it's checked here. Same
 * safety rules as ledger.db.test.ts.
 */
const url = process.env.DATABASE_URL ?? "";
const host = url ? new URL(url).hostname : "";
const safe = process.env.ONERAISE_TEST_DB === "1" && ["localhost", "127.0.0.1", "::1", "postgres"].includes(host);

const DONORS = ["amina@example.org", "tomi@example.org", "ruth@example.org"];
let viewer: Viewer | null = null;
let slug = "";
const sent: Mail[] = [];
const afterwards: (() => unknown)[] = [];

vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => ({ value: slug }) }), headers: async () => new Headers() }));
vi.mock("next/server", async (actual) => ({
  ...(await actual<object>()),
  connection: async () => {},
  after: (task: () => unknown) => void afterwards.push(task),
}));
vi.mock("../auth", async (actual) => ({ ...(await actual<object>()), getViewer: async () => viewer }));
vi.mock("../mail", () => ({ sendMail: async (mail: Mail) => (sent.push(mail), true) }));

type Db = typeof import("../db");

describe.skipIf(!safe)("hiding a donor's name", () => {
  let db: Db;
  let createPledge: typeof import("./public").createPledge;
  let setNameHidden: typeof import("./donor").setNameHidden;
  let getCampaignPage: typeof import("../queries/public").getCampaignPage;
  let getDonorPledges: typeof import("../queries/donor").getDonorPledges;
  let getCreatorDonors: typeof import("../queries/creator").getCreatorDonors;
  let exportDonors: typeof import("@/app/creator/donors/export/route").GET;
  let campaignId = 0;
  let amina: Viewer;
  let tomi: Viewer;
  let ruth: Viewer;
  let creator: Viewer;

  const viewerFor = async (email: string): Promise<Viewer> => {
    const u = (await db.get<{ id: number; name: string; role: Viewer["role"]; creatorId: number | null }>(
      `SELECT u.id, u.name, u.role, c.id AS "creatorId" FROM users u LEFT JOIN creators c ON c.owner_user_id = u.id WHERE u.email = ?`,
      email,
    ))!;
    return { ...u, email, initials: "", roleLabel: "", displayName: u.name, photoUrl: null, emailVerified: true, managesAdmins: false, twoFactor: false, permissions: [] };
  };

  const donate = (who: Viewer, amount: number, hideName: boolean) => {
    viewer = who;
    const form = new FormData();
    form.set("campaign", slug);
    form.set("amount", String(amount));
    if (hideName) form.set("hideName", "on");
    return createPledge({}, form);
  };

  const change = (who: Viewer | null, visibility: string, campaign = String(campaignId)) => {
    viewer = who;
    const form = new FormData();
    form.set("campaign", campaign);
    form.set("visibility", visibility);
    return setNameHidden({}, form);
  };

  /** One donor's donations as the public page lists them. */
  const listed = async (who: Viewer) => {
    const theirs = await db.all<{ id: number }>("SELECT id FROM pledges WHERE user_id = ? AND campaign_id = ?", who.id, campaignId);
    return (await getCampaignPage(slug, null))!.detail.backers.filter((b) => theirs.some((p) => p.id === b.id));
  };
  /** The same, as { amount: name }. */
  const names = async (who: Viewer) => Object.fromEntries((await listed(who)).map((b) => [b.amount, b.name]));

  beforeAll(async () => {
    const client = new pg.Client({ connectionString: url });
    await client.connect();
    await client.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
    await client.end();
    db = await import("../db");
    ({ createPledge } = await import("./public"));
    ({ setNameHidden } = await import("./donor"));
    ({ getCampaignPage } = await import("../queries/public"));
    ({ getDonorPledges } = await import("../queries/donor"));
    ({ getCreatorDonors } = await import("../queries/creator"));
    ({ GET: exportDonors } = await import("@/app/creator/donors/export/route"));

    // An open campaign none of the three has given to yet.
    const campaign = (await db.get<{ id: number; slug: string; owner: string }>(
      `SELECT c.id, c.slug, u.email AS owner FROM campaigns c
       JOIN creators cr ON cr.id = c.creator_id JOIN users u ON u.id = cr.owner_user_id
       WHERE c.status = 'live' AND c.ends_at > ? AND NOT EXISTS (
         SELECT 1 FROM pledges p JOIN users d ON d.id = p.user_id WHERE p.campaign_id = c.id AND d.email IN (?, ?, ?))
       ORDER BY c.id LIMIT 1`,
      Date.now() + 86_400_000,
      ...DONORS,
    ))!;
    ({ id: campaignId, slug } = campaign);
    [amina, tomi, ruth, creator] = await Promise.all([...DONORS, campaign.owner].map(viewerFor));
  });

  it("shows a name until its donor asks otherwise", async () => {
    expect((await donate(amina, 50, false)).ok).toBe(true);
    expect((await donate(tomi, 40, false)).ok).toBe(true);
    expect(await names(amina)).toEqual({ $50: amina.name });
    expect(await names(tomi)).toEqual({ $40: tomi.name });
  });

  it("hides it on all they gave to that campaign, and sends it to nobody's browser", async () => {
    expect((await donate(amina, 60, true)).message).toContain("This page shows it as Anonymous.");
    expect(await names(amina)).toEqual({ $50: "Anonymous", $60: "Anonymous" });
    expect((await listed(amina)).map((b) => b.initials)).toEqual(["AN", "AN"]);
    expect(await names(tomi)).toEqual({ $40: tomi.name });

    for (const visitor of [null, tomi, creator]) expect(JSON.stringify(await getCampaignPage(slug, visitor))).not.toContain(amina.name);
    // The box starts ticked for her next donation here.
    expect((await getCampaignPage(slug, amina))!.viewerState.nameHidden).toBe(true);
    // Other campaigns she gave to are left alone.
    expect(await db.all("SELECT 1 FROM pledges WHERE user_id = ? AND campaign_id != ? AND hide_name = 1", amina.id, campaignId)).toHaveLength(0);
  });

  it("never brings a hidden name back because the box was left unticked", async () => {
    await donate(amina, 70, false);
    expect(await names(amina)).toEqual({ $50: "Anonymous", $60: "Anonymous", $70: amina.name });
    // Her name is on the page, so her donations page has to say so and offer to hide it.
    expect((await getDonorPledges(amina)).find((p) => p.campaignSlug === slug)).toMatchObject({ nameHidden: false });
  });

  it("still tells the creator, marked as hidden", async () => {
    const hers = (await getCreatorDonors(creator))!.donors.filter((d) => d.name === amina.name);
    expect(Object.fromEntries(hers.map((d) => [d.amount, d.nameHidden]))).toEqual({ $50: true, $60: true, $70: false });

    viewer = creator;
    const [header, ...rows] = (await (await exportDonors()).text()).split("\n");
    expect(header).toMatch(/,"Name hidden from the public"$/);
    const cells = rows.map((r) => r.slice(1, -1).split('","')).filter(([name]) => name === amina.name);
    expect(Object.fromEntries(cells.map((c) => [c[2], c.at(-1)]))).toEqual({ 50: "Yes", 60: "Yes", 70: "No" });
  });

  it("lets a donor change it later, and nobody else", async () => {
    const before = await names(amina);
    expect(await change(tomi, "hide")).toEqual({ ok: true });
    expect(await names(tomi)).toEqual({ $40: "Anonymous" });
    // Someone who gave nothing here, nobody signed in, and campaigns that don't exist.
    for (const attempt of [change(ruth, "show"), change(null, "show"), change(amina, "show", "999999"), change(amina, "show", "x")])
      expect((await attempt).error).toBeTruthy();
    expect(await names(amina)).toEqual(before);

    expect(await change(amina, "hide")).toEqual({ ok: true });
    expect(await names(amina)).toEqual({ $50: "Anonymous", $60: "Anonymous", $70: "Anonymous" });
    expect((await getDonorPledges(amina)).find((p) => p.campaignSlug === slug)).toMatchObject({ nameHidden: true });
    expect(await change(amina, "show")).toEqual({ ok: true });
    expect(await names(amina)).toEqual({ $50: amina.name, $60: amina.name, $70: amina.name });
    // Anything but a clear "show" hides.
    await change(amina, "");
    expect(await names(amina)).toEqual({ $50: "Anonymous", $60: "Anonymous", $70: "Anonymous" });
  });

  it("asks the creator by email to keep it private", async () => {
    const mailsFor = async (donation: Promise<{ ok?: boolean }>) => {
      afterwards.length = sent.length = 0;
      expect((await donation).ok).toBe(true);
      for (const task of afterwards) await task();
      return sent.map((m) => ({ to: m.to, heading: m.heading, text: m.paragraphs.join(" ") }));
    };
    await db.run("UPDATE users SET notify_prefs = ? WHERE id = ?", JSON.stringify({ every_pledge: true }), creator.id);

    const [receipt, note] = await mailsFor(donate(amina, 80, true));
    expect(receipt).toMatchObject({ to: amina.email, text: expect.stringContaining("shows it as Anonymous") });
    expect(note).toMatchObject({ to: creator.email, heading: `$80 from ${amina.name}`, text: expect.stringContaining("Please don't share it.") });

    const shown = await mailsFor(donate(tomi, 45, false));
    expect(shown.map((m) => m.to)).toEqual([tomi.email, creator.email]);
    for (const mail of shown) expect(mail.text).not.toMatch(/Anonymous|hide/);
  });

  it("keeps a closed account's name off the page either way", async () => {
    await db.run("UPDATE users SET name = 'Closed account', email = 'closed-1-00000000@deleted.invalid' WHERE id = ?", tomi.id);
    expect(await names(tomi)).toEqual({ $40: "Anonymous", $45: "Closed account" });
    // Neither is a real name, so the "Amina, Kofi and 12 others" line only counts them.
    expect((await listed(tomi)).map((b) => b.anonymous)).toEqual([true, true]);
  });
});
