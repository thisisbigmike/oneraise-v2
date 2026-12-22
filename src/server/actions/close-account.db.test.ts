import pg from "pg";
import { beforeAll, describe, expect, it, vi } from "vitest";

/**
 * What closing a donor's account leaves behind, against a freshly seeded
 * Postgres. The privacy policy promises this, so it's checked here. Same
 * safety rules as ledger.db.test.ts.
 */
const url = process.env.DATABASE_URL ?? "";
const host = url ? new URL(url).hostname : "";
const safe = process.env.ONERAISE_TEST_DB === "1" && ["localhost", "127.0.0.1", "::1", "postgres"].includes(host);

const AMINA = "amina@example.org";
const GOOGLE_ID = "google-account-1";
let viewer: { id: number; name: string; email: string; role: string };

vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }), headers: async () => new Headers() }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`redirected to ${to}`);
  },
}));
vi.mock("next/server", async (actual) => ({ ...(await actual<object>()), connection: async () => {} }));
vi.mock("../auth", async (actual) => ({ ...(await actual<object>()), getViewer: async () => viewer, destroySession: async () => {} }));

type Db = typeof import("../db");
type Domain = typeof import("../domain");
const actor = { id: null, name: "Close test", source: "test" };

describe.skipIf(!safe)("closing an account", () => {
  let db: Db;
  let domain: Domain;
  let closeAccount: typeof import("./donor").closeAccount;
  let getCampaignPage: typeof import("../queries/public").getCampaignPage;

  beforeAll(async () => {
    const client = new pg.Client({ connectionString: url });
    await client.connect();
    await client.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
    await client.end();
    db = await import("../db");
    domain = await import("../domain");
    ({ closeAccount } = await import("./donor"));
    ({ getCampaignPage } = await import("../queries/public"));
    viewer = (await db.get<typeof viewer>("SELECT id, name, email, role FROM users WHERE email = ?", AMINA))!;

    const now = Date.now();
    await db.run("UPDATE users SET google_sub = ?, two_factor = 1, totp_secret = 'sealed' WHERE id = ?", GOOGLE_ID, viewer.id);
    await db.run("INSERT INTO recovery_codes (user_id, code_hash) VALUES (?, 'hash')", viewer.id);
    await db.run("INSERT INTO sessions (id, user_id, created_at, expires_at) VALUES ('close-test', ?, ?, ?)", viewer.id, now, now + 60_000);
    await db.run("INSERT INTO login_attempts (email, at, ip, success) VALUES (?, ?, '203.0.113.9', 1)", AMINA, now);
    await db.run("INSERT INTO email_log (at, to_email, subject, status) VALUES (?, ?, 'Test', 'sent')", now, AMINA);
  });

  it("waits until none of their money is in escrow", async () => {
    expect(await closeAccount()).toEqual({ error: "Your account can close once every milestone you fund has settled." });
    expect((await db.get<{ email: string }>("SELECT email FROM users WHERE id = ?", viewer.id))!.email).toBe(AMINA);
  });

  it("deletes the email, sign-in history, Google ID and two-factor", async () => {
    const held = await db.all<{ id: number }>(
      "SELECT DISTINCT c.id FROM campaigns c JOIN pledges p ON p.campaign_id = c.id WHERE p.user_id = ? AND c.status IN ('live', 'paused')",
      viewer.id,
    );
    for (const c of held) await domain.refundCampaign(c.id, actor, "Close test", "Campaign cancelled", "refunded", "Refund");
    await expect(closeAccount()).rejects.toThrow("redirected to /");

    const account = (await db.get<Record<string, unknown>>("SELECT * FROM users WHERE id = ?", viewer.id))!;
    expect(account).toMatchObject({ name: "Closed account", google_sub: null, two_factor: 0, totp_secret: null });
    expect(account.email).toMatch(/^closed-\d+-[0-9a-f]{8}@deleted\.invalid$/);
    for (const [table, column] of [["users", "email"], ["login_attempts", "email"], ["email_log", "to_email"]])
      expect(await db.all(`SELECT 1 FROM ${table} WHERE ${column} = ?`, AMINA), table).toHaveLength(0);
    for (const table of ["sessions", "recovery_codes"]) expect(await db.all(`SELECT 1 FROM ${table} WHERE user_id = ?`, viewer.id), table).toHaveLength(0);
  });

  it("takes their name off campaign pages but keeps the donation record", async () => {
    const theirs = await db.all<{ backer_name: string; backer_location: string; recorded: string; slug: string }>(
      `SELECT ${domain.DONOR_NAME}, ${domain.DONOR_PLACE}, p.backer_name AS recorded, c.slug
       FROM pledges p JOIN campaigns c ON c.id = p.campaign_id ${domain.CLOSED_DONOR} WHERE p.user_id = ?`,
      viewer.id,
    );
    expect(theirs.length).toBeGreaterThan(0);
    for (const p of theirs) {
      expect(p).toMatchObject({ backer_name: "Closed account", backer_location: "", recorded: viewer.name });
      const shown = (await getCampaignPage(p.slug, null))?.detail.backers.map((b) => b.name) ?? [];
      expect(shown).not.toContain(viewer.name);
    }
    // Everyone else is shown as before.
    const others = await db.all<{ backer_name: string; recorded: string }>(
      `SELECT ${domain.DONOR_NAME}, p.backer_name AS recorded FROM pledges p ${domain.CLOSED_DONOR} WHERE p.user_id IS DISTINCT FROM ? LIMIT 50`,
      viewer.id,
    );
    for (const p of others) expect(p.backer_name).toBe(p.recorded);
  });

  it("lets the same Google account sign up again", async () => {
    await db.run(
      "INSERT INTO users (email, password_hash, name, role, google_sub, password_changed_at, created_at) VALUES (?, 'x', 'Amina Again', 'donor', ?, 0, 0)",
      AMINA,
      GOOGLE_ID,
    );
    expect((await db.get<{ name: string }>("SELECT name FROM users WHERE google_sub = ?", GOOGLE_ID))!.name).toBe("Amina Again");
  });
});
