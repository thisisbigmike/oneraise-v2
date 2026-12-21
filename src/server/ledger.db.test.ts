import pg from "pg";
import { beforeAll, describe, expect, it } from "vitest";
import { escrowAvailable, pledgeShares } from "@/lib/money";

/**
 * Real releases and refunds against a freshly seeded Postgres. Run with
 * `npm run test:db`; CI points DATABASE_URL at a service container.
 *
 * These tests wipe and write the database, so they only run when
 * ONERAISE_TEST_DB=1 and the database is on this machine (or CI's container).
 */
const url = process.env.DATABASE_URL ?? "";
const host = url ? new URL(url).hostname : "";
const safe = process.env.ONERAISE_TEST_DB === "1" && ["localhost", "127.0.0.1", "::1", "postgres"].includes(host);

type Db = typeof import("./db");
type Domain = typeof import("./domain");
const actor = { id: null, name: "Ledger test", source: "test" };

describe.skipIf(!safe)("escrow ledger", () => {
  let db: Db;
  let domain: Domain;

  beforeAll(async () => {
    const client = new pg.Client({ connectionString: url });
    await client.connect();
    await client.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
    await client.end();
    db = await import("./db");
    domain = await import("./domain");
    await db.all("SELECT 1"); // creates the schema and seeds it
  });

  /** Every campaign's figures agree with the rows behind them, and nothing is overdrawn. */
  async function expectLedgerBalances() {
    for (const c of await domain.campaignsWhere()) {
      const pledges = await db.all<{ id: number; amount: number; refunded: number }>(
        `SELECT p.id, p.amount, COALESCE((SELECT SUM(amount) FROM refunds r WHERE r.pledge_id = p.id), 0) AS refunded
         FROM pledges p WHERE p.campaign_id = ?`,
        c.id,
      );
      const payouts = await db.all<{ gross: number; fee: number; net: number }>(
        "SELECT po.gross, po.fee, po.net FROM payouts po JOIN milestones m ON m.id = po.milestone_id WHERE m.campaign_id = ?",
        c.id,
      );
      expect(c.raised).toBe(pledges.reduce((s, p) => s + p.amount, 0));
      expect(c.released).toBe(payouts.reduce((s, p) => s + p.gross, 0));
      expect(c.refunded_total).toBe(pledges.reduce((s, p) => s + p.refunded, 0));
      for (const p of payouts) expect(p.net).toBe(p.gross - p.fee);
      // Money out never exceeds money in.
      expect(c.released + c.refunded_total).toBeLessThanOrEqual(c.raised);
      // Each donation's exact remaining share adds up to what the campaign holds. (Shares can dip a
      // little below zero: refunds are whole dollars, see splitRefund.)
      const exactHeld = pledges.reduce((s, p) => s + p.amount - pledgeShares(p.amount, 0, c).released - p.refunded, 0);
      expect(exactHeld).toBeCloseTo(c.raised - c.released - c.refunded_total, 6);
    }
  }

  it("balances for every seeded campaign", async () => {
    await expectLedgerBalances();
  });

  it("releases a stage: pays its amount less 2.5%, and escrow drops by the same", async () => {
    const m = (await db.get<{ id: number; campaign_id: number; amount: number }>(
      "SELECT id, campaign_id, amount FROM milestones WHERE state = 'submitted' ORDER BY id LIMIT 1",
    ))!;
    expect(m).toBeTruthy();
    const before = (await domain.campaignById(m.campaign_id))!;
    const gross = await domain.releaseMilestone(m.id, actor, "Ledger test release");

    expect(gross).toBe(Math.min(m.amount, escrowAvailable(before)));
    const payout = (await db.get<{ gross: number; fee: number; net: number }>("SELECT gross, fee, net FROM payouts WHERE milestone_id = ?", m.id))!;
    expect(payout).toEqual({ gross, fee: Math.round(gross * 0.025), net: gross - Math.round(gross * 0.025) });
    const after = (await domain.campaignById(m.campaign_id))!;
    expect(after.released).toBe(before.released + gross);
    expect(escrowAvailable(after)).toBe(escrowAvailable(before) - gross);
    expect((await db.get<{ state: string }>("SELECT state FROM milestones WHERE id = ?", m.id))!.state).toBe("released");
    await expect(domain.releaseMilestone(m.id, actor, "again")).rejects.toThrow(/no longer awaiting release/);
    await expectLedgerBalances();
  });

  it("refunds a failed stage across donors, never more than each holds", async () => {
    const m = (await db.get<{ id: number; campaign_id: number; amount: number }>(
      "SELECT id, campaign_id, amount FROM milestones WHERE state IN ('submitted', 'current') ORDER BY id LIMIT 1",
    ))!;
    expect(m).toBeTruthy();
    const before = (await domain.campaignById(m.campaign_id))!;
    const heldBefore = new Map(
      (await db.all<{ id: number; amount: number; refunded: number }>(
        `SELECT p.id, p.amount, COALESCE((SELECT SUM(amount) FROM refunds r WHERE r.pledge_id = p.id), 0) AS refunded
         FROM pledges p WHERE p.campaign_id = ?`,
        m.campaign_id,
      )).map((p) => [p.id, pledgeShares(p.amount, p.refunded, before).inEscrow]),
    );

    const code = await domain.refundMilestone(m.id, actor, "Ledger test refund");
    expect(code).toMatch(/^R/);
    const rows = await db.all<{ pledge_id: number; amount: number }>(
      "SELECT r.pledge_id, r.amount FROM refunds r JOIN refund_batches b ON b.id = r.batch_id WHERE b.code = ?",
      code!,
    );
    const expected = Math.min(m.amount, Math.floor([...heldBefore.values()].reduce((s, h) => s + h, 0)));
    expect(rows.reduce((s, r) => s + r.amount, 0)).toBe(expected);
    // Each donation gets its proportional share of the refund, to within a dollar.
    const totalHeldBefore = [...heldBefore.values()].reduce((s, h) => s + h, 0);
    for (const r of rows) expect(Math.abs(r.amount - (heldBefore.get(r.pledge_id)! * expected) / totalHeldBefore)).toBeLessThan(1);

    const after = (await domain.campaignById(m.campaign_id))!;
    expect(after.refunded_total).toBe(before.refunded_total + expected);
    expect((await db.get<{ state: string }>("SELECT state FROM milestones WHERE id = ?", m.id))!.state).toBe("refunded");
    await expectLedgerBalances();
  });

  it("refunds a whole campaign down to zero held", async () => {
    const c = (await domain.campaignsWhere("c.status IN ('live', 'paused')")).find((x) => escrowAvailable(x) >= 1)!;
    expect(c).toBeTruthy();
    await domain.refundCampaign(c.id, actor, "Ledger test full refund", "Ledger test", "refunded", "Refund");
    const after = (await domain.campaignById(c.id))!;
    expect(escrowAvailable(after)).toBeLessThan(1);
    await expectLedgerBalances();
  });
});
