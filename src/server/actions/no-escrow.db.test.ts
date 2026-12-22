import pg from "pg";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { Mail } from "../mail";
import type { Viewer } from "@/lib/view-models";

/**
 * A campaign whose creator went without escrow, from the form to a takedown,
 * against a freshly seeded Postgres. Donors are promised in writing what
 * happens to their money, so it's checked here. Same safety rules as
 * ledger.db.test.ts.
 */
const url = process.env.DATABASE_URL ?? "";
const host = url ? new URL(url).hostname : "";
const safe = process.env.ONERAISE_TEST_DB === "1" && ["localhost", "127.0.0.1", "::1", "postgres"].includes(host);

const DAY = 86_400_000;
let viewer: Viewer | null = null;
let slug = "";
const sent: Mail[] = [];
const afterwards: (() => unknown)[] = [];

vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => ({ value: slug }), set: (_: string, value: string) => void (slug = value) }), headers: async () => new Headers() }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`redirected to ${to}`);
  },
}));
vi.mock("next/server", async (actual) => ({ ...(await actual<object>()), connection: async () => {}, after: (task: () => unknown) => void afterwards.push(task) }));
vi.mock("../auth", async (actual) => ({ ...(await actual<object>()), getViewer: async () => viewer, destroySession: async () => {} }));
vi.mock("../mail", () => ({ sendMail: async (mail: Mail) => (sent.push(mail), true) }));
vi.mock("../files", async (actual) => ({ ...(await actual<object>()), storeDataUrl: async () => "campaigns/test.jpg", removeFile: async () => {} }));

describe.skipIf(!safe)("a campaign without escrow", () => {
  let db: typeof import("../db");
  let domain: typeof import("../domain");
  let creatorActions: typeof import("./creator");
  let createPledge: typeof import("./public").createPledge;
  let closeAccount: typeof import("./donor").closeAccount;
  let publicPages: typeof import("../queries/public");
  let creatorPages: typeof import("../queries/creator");
  let getDonorPledges: typeof import("../queries/donor").getDonorPledges;
  let getEscrowLedger: typeof import("../queries/admin").getEscrowLedger;
  let exportLedger: typeof import("@/app/admin/escrow/export/route").GET;
  let creator: Viewer;
  let amina: Viewer;
  let direct = "";

  const viewerFor = async (email: string): Promise<Viewer> => {
    const u = (await db.get<{ id: number; name: string; role: Viewer["role"]; creatorId: number | null }>(
      `SELECT u.id, u.name, u.role, c.id AS "creatorId" FROM users u LEFT JOIN creators c ON c.owner_user_id = u.id WHERE u.email = ?`,
      email,
    ))!;
    return { ...u, email, initials: "", roleLabel: "", displayName: u.name, photoUrl: null, emailVerified: true, managesAdmins: false, twoFactor: false, permissions: [] };
  };
  const create = async (title: string, extra: Record<string, string>) => {
    viewer = creator;
    const form = new FormData();
    const fields = { title, category: "Community", location: "Accra, Ghana", summary: "A summary that is long enough to pass.", imageData: "data:image/jpeg;base64,/9j/4AAQ", goal: "1000", currency: "USD", duration: "30", milestones: "[]", ...extra };
    for (const [k, v] of Object.entries(fields)) form.set(k, v);
    expect(await creatorActions.createCampaign({}, form)).toMatchObject({ ok: true });
    return slug;
  };
  const publish = async (which: string) => {
    viewer = creator;
    const form = new FormData();
    form.set("slug", which);
    await creatorActions.publishCampaign(form);
    return (await campaign(which)).status;
  };
  const donate = (who: Viewer, amount: number, to = direct) => {
    viewer = who;
    const form = new FormData();
    form.set("campaign", to);
    form.set("amount", String(amount));
    return createPledge({}, form);
  };
  const campaign = async (which = direct) => (await domain.campaignBySlug(which))!;

  beforeAll(async () => {
    const client = new pg.Client({ connectionString: url });
    await client.connect();
    await client.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
    await client.end();
    db = await import("../db");
    domain = await import("../domain");
    creatorActions = await import("./creator");
    ({ createPledge } = await import("./public"));
    ({ closeAccount } = await import("./donor"));
    publicPages = await import("../queries/public");
    creatorPages = await import("../queries/creator");
    ({ getDonorPledges } = await import("../queries/donor"));
    ({ getEscrowLedger } = await import("../queries/admin"));
    ({ GET: exportLedger } = await import("@/app/admin/escrow/export/route"));
    const owner = (await db.get<{ email: string }>(
      "SELECT u.email FROM creators cr JOIN users u ON u.id = cr.owner_user_id WHERE cr.kyc_status = 'verified' AND cr.payout_account IS NOT NULL ORDER BY cr.id LIMIT 1",
    ))!;
    creator = await viewerFor(owner.email);
    amina = await viewerFor("amina@example.org");
  });

  it("has no stages, whatever else the form sent", async () => {
    direct = await create("Straight to the workshop", { escrow: "off", milestones: JSON.stringify([{ label: "Left over", amount: "1000", note: "" }]) });
    expect(await campaign()).toMatchObject({ escrow: 0, status: "draft" });
    expect((await domain.milestonesByCampaign([(await campaign()).id])).get((await campaign()).id)).toEqual([]);
  });

  it("is only ever chosen on purpose", async () => {
    for (const extra of [{}, { escrow: "on" }, { escrow: "" }] as Record<string, string>[]) {
      const c = await campaign(await create(`Held as usual ${Object.values(extra).join() || "x"}`, extra));
      expect(c.escrow).toBe(1);
      expect((await domain.milestonesByCampaign([c.id])).get(c.id)).toMatchObject([{ label: "Whole project", amount: 1000 }]);
    }
  });

  it("pays every donation straight to the creator and holds nothing", async () => {
    expect(await publish(direct)).toBe("live");
    const held = (await getEscrowLedger()).totalHeld;
    const reply = await donate(amina, 25);
    expect(reply).toMatchObject({ ok: true });
    expect(reply.message).toContain("goes straight to the creator");
    expect(reply.message).not.toMatch(/stage|funding closes/);
    await donate(amina, 25);
    await donate(amina, 100);

    const c = await campaign();
    expect([c.raised, c.released, domain.available(c), domain.escrowBalance(c)]).toEqual([150, 150, 0, 0]);
    expect((await getEscrowLedger()).totalHeld).toBe(held);
    expect((await getDonorPledges(amina)).find((p) => p.campaignSlug === direct)).toMatchObject({ escrow: false, inEscrow: "$0", released: "$150", stageNote: "Paid straight to the creator" });
  });

  it("says so to anyone looking, and in the receipt", async () => {
    const { detail } = (await publicPages.getCampaignPage(direct, null))!;
    expect(detail).toMatchObject({ escrow: false, canPledge: true, milestones: [] });
    expect(detail.figures.map((f) => f.value)).toEqual(["$150", "None", "Ask the creator"]);
    expect((await publicPages.getDiscoverCampaigns()).find((x) => x.slug === direct)!.stageLabel).toBe("No escrow");
    // The sign-in screens explain escrow beside a campaign, so never beside this one unless that's where the visitor was.
    expect((await publicPages.getContextCampaign())!.escrow).toBe(true);
    expect(await publicPages.getContextCampaign(direct)).toMatchObject({ slug: direct, escrow: false, milestones: [] });

    for (const task of afterwards.splice(0)) await task();
    const receipt = sent.find((m) => m.to === amina.email && m.subject.includes("$100"))!;
    expect(receipt.paragraphs.join(" ")).toContain("doesn't use escrow, so OneRaise isn't holding your donation and can't refund it");
    expect(receipt.paragraphs.join(" ")).not.toMatch(/held in escrow|released/);
  });

  it("lists what it paid by the day, less 2.5% overall", async () => {
    const c = await campaign();
    await db.run("UPDATE pledges SET created_at = created_at - ? WHERE campaign_id = ? AND amount = 25", 5 * DAY, c.id);
    viewer = creator;
    slug = direct;
    const { history, next, escrow } = (await creatorPages.getCreatorPayouts(creator))!;
    expect({ next, escrow }).toEqual({ next: null, escrow: false });
    // $150 at 2.5% is $3.75: $4 in all, of which $1 belongs to the first $50.
    expect(history.map((h) => [h.stage, h.gross, h.fee, h.net, h.status])).toEqual([
      ["1 donation", "$100", "−$3", "$97", "Pending"],
      ["2 donations", "$50", "−$1", "$49", "Paid"],
    ]);
    expect(await creatorPages.getCreatorOverview(creator)).toMatchObject({ escrow: false, stage: null, ladder: [] });
  });

  it("stops taking donations while its creator can't be paid", async () => {
    const id = (await campaign()).creator_id;
    const held = await create("Escrow, same creator", {});
    await publish(held);
    for (const [column, value] of [["kyc_status", "stale"], ["payout_account", null]] as const) {
      const before = (await db.get<Record<string, string>>(`SELECT ${column} FROM creators WHERE id = ?`, id))![column];
      await db.run(`UPDATE creators SET ${column} = ? WHERE id = ?`, value, id);
      expect((await donate(amina, 20)).error, column).toBe("This campaign isn't taking donations right now.");
      expect((await donate(amina, 20, held)).ok, column).toBe(true);
      await db.run(`UPDATE creators SET ${column} = ? WHERE id = ?`, before, id);
    }
    expect((await donate(amina, 20)).ok).toBe(true);
  });

  it("can't go live with nowhere to pay donations", async () => {
    const id = (await campaign()).creator_id;
    const draft = (await campaign(await create("Nowhere to pay yet", { escrow: "off" }))).id;
    const account = (await campaign()).payout_account;
    await db.run("UPDATE creators SET payout_account = NULL WHERE id = ?", id);
    expect(await domain.launchCampaign(draft)).toBe(false);
    await db.run("UPDATE creators SET payout_account = ? WHERE id = ?", account, id);
    expect(await domain.launchCampaign(draft)).toBe(true);
  });

  it("never keeps a donor's account open", async () => {
    const now = Date.now();
    const newcomer = await db.run("INSERT INTO users (email, password_hash, name, role, password_changed_at, created_at) VALUES ('direct@example.org', 'x', 'Dede Only', 'donor', ?, ?) RETURNING id", now, now);
    const dede = await viewerFor("direct@example.org");
    expect(dede.id).toBe(newcomer.lastId);
    await donate(dede, 40);
    viewer = dede;
    await expect(closeAccount()).rejects.toThrow("redirected to /");
  });

  it("refunds nobody when it's taken down, and doesn't claim to", async () => {
    const c = await campaign();
    const actor = { id: null, name: "Test", source: "test" };
    expect(await domain.refundCampaign(c.id, actor, "Policy", "Campaign taken down", "taken_down", "Takedown")).toBeNull();
    expect(await db.get("SELECT 1 FROM refund_batches WHERE campaign_id = ?", c.id)).toBeUndefined();
    expect(domain.displayStatus(await campaign())).toBe("closed");
    expect((await donate(amina, 20)).error).toBeTruthy();
    expect((await getDonorPledges(amina)).find((p) => p.campaignSlug === direct)).toMatchObject({ status: "closed", refunded: null });
  });

  it("stays out of the escrow ledger and its download", async () => {
    viewer = { ...creator, role: "admin", twoFactor: true, permissions: ["escrow"] };
    const download = await (await exportLedger()).text();
    expect(download).toContain("Escrow, same creator");
    expect(download).not.toContain("Straight to the workshop");
    // With every other campaign gone there's nothing to list.
    await db.run("UPDATE campaigns SET status = 'draft' WHERE escrow = 1");
    expect((await getEscrowLedger()).largest).toEqual([]);
  });
});
