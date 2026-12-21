import pg from "pg";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Mail } from "./mail";

/**
 * Who gets which email, against a freshly seeded Postgres, with sending
 * replaced by a recorder. Same safety rules as ledger.db.test.ts.
 */
const url = process.env.DATABASE_URL ?? "";
const host = url ? new URL(url).hostname : "";
const safe = process.env.ONERAISE_TEST_DB === "1" && ["localhost", "127.0.0.1", "::1", "postgres"].includes(host);

const sent: Mail[] = [];
vi.mock("./mail", () => ({ sendMail: async (mail: Mail) => (sent.push(mail), true) }));

type Db = typeof import("./db");
type Notify = typeof import("./notify");
type Domain = typeof import("./domain");
const actor = { id: null, name: "Notify test", source: "test" };

describe.skipIf(!safe)("notifications", () => {
  let db: Db;
  let notify: Notify;
  let domain: Domain;
  const AMINA = "amina@example.org";

  beforeAll(async () => {
    const client = new pg.Client({ connectionString: url });
    await client.connect();
    await client.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
    await client.end();
    db = await import("./db");
    notify = await import("./notify");
    domain = await import("./domain");
    await db.all("SELECT 1");
  });
  beforeEach(() => {
    sent.length = 0;
  });

  const setPrefs = (email: string, prefs: Record<string, boolean>) => db.run("UPDATE users SET notify_prefs = ? WHERE email = ?", JSON.stringify(prefs), email);

  it("sends a donation receipt, and the creator a note only when they asked for one", async () => {
    const p = (await db.get<{ id: number; owner: string }>(
      `SELECT p.id, ou.email AS owner FROM pledges p JOIN users u ON u.id = p.user_id JOIN campaigns c ON c.id = p.campaign_id
       JOIN creators cr ON cr.id = c.creator_id JOIN users ou ON ou.id = cr.owner_user_id WHERE u.email = ? LIMIT 1`,
      AMINA,
    ))!;
    await setPrefs(p.owner, { every_pledge: false });
    await notify.notifyPledge(p.id);
    expect(sent.map((m) => m.to)).toEqual([AMINA]);
    expect(sent[0].subject).toMatch(/^Your \$[\d,]+ donation to /);

    sent.length = 0;
    await setPrefs(p.owner, { every_pledge: true });
    await notify.notifyPledge(p.id);
    expect(sent.map((m) => m.to)).toEqual([AMINA, p.owner]);
  });

  it("tells donors a stage is ready for review, unless they turned that off", async () => {
    const m = (await db.get<{ id: number }>(
      `SELECT m.id FROM milestones m JOIN pledges p ON p.campaign_id = m.campaign_id JOIN users u ON u.id = p.user_id
       WHERE u.email = ? AND m.state = 'submitted' LIMIT 1`,
      AMINA,
    ))!;
    expect(m).toBeTruthy();
    await setPrefs(AMINA, {});
    await notify.notifyStageSubmitted(m.id);
    expect(sent.map((x) => x.to)).toContain(AMINA);
    expect(sent.find((x) => x.to === AMINA)!.action?.href).toBe("/donor");

    sent.length = 0;
    await setPrefs(AMINA, { window_closing: false });
    await notify.notifyStageSubmitted(m.id);
    expect(sent.map((x) => x.to)).not.toContain(AMINA);
    await setPrefs(AMINA, {});
  });

  it("reminds donors once, about 12 hours before a window closes", async () => {
    const m = (await db.get<{ id: number }>(
      `SELECT m.id FROM milestones m JOIN pledges p ON p.campaign_id = m.campaign_id JOIN users u ON u.id = p.user_id
       WHERE u.email = ? AND m.state = 'submitted' LIMIT 1`,
      AMINA,
    ))!;
    const now = Date.now();
    await db.run("UPDATE milestones SET window_reminded_at = NULL, window_ends_at = ? WHERE id = ?", now + 6 * 3_600_000, m.id);
    expect(await notify.remindClosingWindows(now)).toBeGreaterThanOrEqual(1);
    expect(sent.filter((x) => x.to === AMINA && /Last day to review/.test(x.subject))).toHaveLength(1);

    sent.length = 0;
    await notify.remindClosingWindows(now);
    expect(sent.filter((x) => x.to === AMINA)).toHaveLength(0);
  });

  it("tells the creator what a release pays them", async () => {
    const m = (await db.get<{ id: number; owner: string }>(
      `SELECT m.id, ou.email AS owner FROM milestones m JOIN campaigns c ON c.id = m.campaign_id JOIN creators cr ON cr.id = c.creator_id
       JOIN users ou ON ou.id = cr.owner_user_id WHERE m.state = 'submitted' ORDER BY m.id DESC LIMIT 1`,
    ))!;
    await domain.releaseMilestone(m.id, actor, "Notify test release");
    await notify.notifyStageReleased(m.id);
    const payout = (await db.get<{ net: number }>("SELECT net FROM payouts WHERE milestone_id = ?", m.id))!;
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe(m.owner);
    expect(sent[0].heading).toBe(`$${payout.net.toLocaleString("en-US")} is on its way`);
  });

  it("tells each donor their share of a refund", async () => {
    const c = (await db.get<{ id: number }>(
      `SELECT c.id FROM campaigns c JOIN pledges p ON p.campaign_id = c.id JOIN users u ON u.id = p.user_id
       WHERE u.email = ? AND c.status IN ('live', 'paused') LIMIT 1`,
      AMINA,
    ))!;
    const code = await domain.refundCampaign(c.id, actor, "Notify test refund", "Campaign cancelled", "refunded", "Refund");
    await notify.notifyRefund(code);
    const share = (await db.get<{ amount: number }>(
      `SELECT SUM(r.amount) AS amount FROM refunds r JOIN refund_batches b ON b.id = r.batch_id JOIN pledges p ON p.id = r.pledge_id
       JOIN users u ON u.id = p.user_id WHERE b.code = ? AND u.email = ?`,
      code!,
      AMINA,
    ))!;
    const mail = sent.find((x) => x.to === AMINA)!;
    expect(mail.subject).toBe(`$${share.amount.toLocaleString("en-US")} is being refunded from ${mail.subject.split(" from ")[1]}`);
    expect(sent.every((x) => x.to !== AMINA || x === mail)).toBe(true);
  });
});
