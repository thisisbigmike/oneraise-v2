import pg from "pg";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Mail } from "./mail";
import type { Viewer } from "@/lib/view-models";

/**
 * Amounts in the visitor's own currency, against a freshly seeded Postgres with
 * the exchanges stood in for. What matters most: whatever people see, what's
 * stored is the dollar amount. Same safety rules as ledger.db.test.ts.
 */
const url = process.env.DATABASE_URL ?? "";
const host = url ? new URL(url).hostname : "";
const safe = process.env.ONERAISE_TEST_DB === "1" && ["localhost", "127.0.0.1", "::1", "postgres"].includes(host);

const MINUTE = 60_000;
let viewer: Viewer | null = null;
let country: string | null = null;
const jar = new Map<string, string>();
const cookieOptions: Record<string, unknown>[] = [];
const refreshed: string[] = [];
const sent: Mail[] = [];
const afterwards: (() => unknown)[] = [];

vi.mock("next/cache", () => ({ revalidatePath: (...path: string[]) => void refreshed.push(path.join(" ")) }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers(country ? { "x-vercel-ip-country": country } : {}),
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { value: jar.get(name) } : undefined),
    set: (name: string, value: string, options: Record<string, unknown>) => (jar.set(name, value), void cookieOptions.push(options)),
    delete: (name: string) => jar.delete(name),
  }),
}));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`redirected to ${to}`);
  },
}));
vi.mock("next/server", async (actual) => ({ ...(await actual<object>()), connection: async () => {}, after: (task: () => unknown) => void afterwards.push(task) }));
vi.mock("./auth", async (actual) => ({ ...(await actual<object>()), getViewer: async () => viewer }));
vi.mock("./mail", () => ({ sendMail: async (mail: Mail) => (sent.push(mail), true) }));
vi.mock("./files", async (actual) => ({ ...(await actual<object>()), storeDataUrl: async () => "campaigns/test.jpg", removeFile: async () => {} }));

const plain = (text: string) => text.replaceAll("\u00a0", " ");

describe.skipIf(!safe)("money in the visitor's currency", () => {
  let db: typeof import("./db");
  let money: typeof import("./money");
  let chooseCurrency: typeof import("./actions/currency").chooseCurrency;
  let createPledge: typeof import("./actions/public").createPledge;
  let createCampaign: typeof import("./actions/creator").createCampaign;
  let publicPages: typeof import("./queries/public");
  let donorPages: typeof import("./queries/donor");
  let getEscrowLedger: typeof import("./queries/admin").getEscrowLedger;
  let amina: Viewer;
  let creator: Viewer;

  /** Sellers' price on Binance and Bybit, and the bank market's; null when they have nothing or don't answer. */
  let price: { binance: number | null; bybit: number | null; market: number | null };
  /** How long they take to answer. */
  let slowness = 0;
  const asked = vi.fn();

  const row = (currency: string) => db.get<{ per_usd: number | null; source: string | null; fetched_at: number; asked_at: number }>("SELECT * FROM exchange_rates WHERE currency = ?", currency);
  const aged = (currency: string, minutes: number) => db.run("UPDATE exchange_rates SET fetched_at = fetched_at - ?, asked_at = asked_at - ? WHERE currency = ?", minutes * MINUTE, minutes * MINUTE, currency);
  const finish = async () => {
    for (const task of afterwards.splice(0)) await task();
  };
  const shown = async () => {
    const { currency, perUsd } = await money.visitorMoney();
    return `${currency} ${perUsd}`;
  };
  const viewerFor = async (email: string): Promise<Viewer> => {
    const u = (await db.get<{ id: number; name: string; role: Viewer["role"]; creatorId: number | null }>(
      `SELECT u.id, u.name, u.role, c.id AS "creatorId" FROM users u LEFT JOIN creators c ON c.owner_user_id = u.id WHERE u.email = ?`,
      email,
    ))!;
    return { ...u, email, initials: "", roleLabel: "", displayName: u.name, photoUrl: null, emailVerified: true, managesAdmins: false, twoFactor: false, permissions: [] };
  };

  beforeAll(async () => {
    const client = new pg.Client({ connectionString: url });
    await client.connect();
    await client.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
    await client.end();
    db = await import("./db");
    money = await import("./money");
    ({ chooseCurrency } = await import("./actions/currency"));
    ({ createPledge } = await import("./actions/public"));
    ({ createCampaign } = await import("./actions/creator"));
    publicPages = await import("./queries/public");
    donorPages = await import("./queries/donor");
    ({ getEscrowLedger } = await import("./queries/admin"));
    amina = await viewerFor("amina@example.org");
    creator = await viewerFor((await db.get<{ email: string }>("SELECT u.email FROM creators cr JOIN users u ON u.id = cr.owner_user_id WHERE cr.kyc_status = 'verified' ORDER BY cr.id LIMIT 1"))!.email);
  });

  beforeEach(async () => {
    country = null;
    jar.clear();
    afterwards.length = 0;
    sent.length = 0;
    asked.mockReset();
    price = { binance: 130, bybit: null, market: 128 };
    slowness = 0;
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal("fetch", async (address: string, init: RequestInit) => {
      const who = address.includes("binance") ? "binance" : address.includes("bybit") ? "bybit" : "market";
      if (who === "binance") asked(JSON.parse(String(init.body)).fiat);
      const p = price[who];
      if (slowness) await new Promise((resolve) => setTimeout(resolve, slowness));
      if (p === null && who === "market") throw new TypeError("fetch failed");
      const offers = p === null ? [] : Array(5).fill({ price: String(p), adv: { price: String(p) } });
      return Response.json(who === "market" ? { usd: { ngn: p, kes: p, gbp: p, eur: p } } : { data: offers, result: { items: offers } });
    });
    await db.run("DELETE FROM exchange_rates");
  });

  it("is dollars at home, abroad without an address, and off Vercel, without asking anyone", async () => {
    for (const code of [null, "US", "EC", "XX"]) {
      country = code;
      expect(await shown()).toBe("USD 1");
    }
    expect((await money.localMoney())(252_880)).toBe("$252,880");
    expect(asked).not.toHaveBeenCalled();
  });

  it("asks once for a new currency, then uses what it stored", async () => {
    country = "KE";
    expect(await shown()).toBe("KES 130");
    expect(plain((await money.localMoney())(25))).toBe("KSh 3,250");
    expect(await shown()).toBe("KES 130");
    expect(asked.mock.calls).toEqual([["KES"]]);
    expect(await row("KES")).toMatchObject({ per_usd: 130, source: "Binance P2P" });
  });

  it("gives everyone the rate when several people are the first, and still asks once", async () => {
    country = "KE";
    slowness = 400;
    expect(await Promise.all([shown(), shown(), shown(), shown()])).toEqual(Array(4).fill("KES 130"));
    expect(asked).toHaveBeenCalledTimes(1);
    slowness = 0;
    // When that one question fails, nobody hangs around for long, and those after it don't wait at all.
    await db.run("DELETE FROM exchange_rates");
    price = { binance: null, bybit: null, market: null };
    const started = Date.now();
    expect(await Promise.all([shown(), shown(), shown()])).toEqual(Array(3).fill("USD 1"));
    expect(Date.now() - started).toBeLessThan(4000);
    await aged("KES", 1);
    const later = Date.now();
    expect(await shown()).toBe("USD 1");
    expect(Date.now() - later).toBeLessThan(300);
    expect(asked).toHaveBeenCalledTimes(2);
  });

  it("answers at once with the last rate, and looks for a newer one afterwards", async () => {
    country = "KE";
    await shown();
    price.binance = 131;
    await aged("KES", 14);
    await shown();
    expect(afterwards).toHaveLength(0);
    await aged("KES", 2);
    // Several visitors at the same moment: one question.
    expect(await Promise.all([shown(), shown(), shown()])).toEqual(["KES 130", "KES 130", "KES 130"]);
    await finish();
    expect(asked).toHaveBeenCalledTimes(2);
    expect(await shown()).toBe("KES 131");
  });

  it("keeps the last rate when nobody answers, and doesn't pester them", async () => {
    country = "KE";
    await shown();
    price = { binance: null, bybit: null, market: null };
    await aged("KES", 60);
    expect(await shown()).toBe("KES 130");
    await finish();
    expect(await shown()).toBe("KES 130");
    expect(afterwards).toHaveLength(0);
    expect(asked).toHaveBeenCalledTimes(2);
    // Two days later that rate is too old to go by.
    await aged("KES", 48 * 60);
    expect(await money.visitorMoney()).toMatchObject({ currency: "USD", perUsd: 1, source: null, local: "KES", picked: null });
    price.market = 128;
    await aged("KES", 3);
    expect(await money.visitorMoney()).toMatchObject({ currency: "KES", perUsd: 128, source: "Market rate" });
  });

  it("doesn't jump to the bank rate because the sellers' prices are missing for a while", async () => {
    country = "KE";
    await shown();
    price = { binance: null, bybit: null, market: 120 };
    await aged("KES", 60);
    await shown();
    await finish();
    expect(await money.visitorMoney()).toMatchObject({ perUsd: 130, source: "Binance P2P" });
    await aged("KES", 48 * 60);
    expect(await money.visitorMoney()).toMatchObject({ perUsd: 120, source: "Market rate" });
    // And back to the sellers' as soon as there are some.
    price = { binance: 131, bybit: null, market: 120 };
    await aged("KES", 20);
    await shown();
    await finish();
    expect(await money.visitorMoney()).toMatchObject({ perUsd: 131, source: "Binance P2P" });
  });

  it("goes by what someone picks before where they are, until they undo it", async () => {
    country = "KE";
    price = { binance: 0.8, bybit: null, market: 0.79 };
    await chooseCurrency("GBP");
    expect(cookieOptions.at(-1)).toMatchObject({ httpOnly: true, sameSite: "lax", path: "/" });
    expect(refreshed.at(-1)).toBe("/ layout");
    expect(await money.visitorMoney()).toMatchObject({ currency: "GBP", local: "KES", picked: "GBP" });
    await chooseCurrency("USD");
    expect(await shown()).toBe("USD 1");
    await chooseCurrency("auto");
    expect(jar.size).toBe(0);
    expect(await money.visitorMoney()).toMatchObject({ local: "KES", picked: null });
    for (const bad of ["ngn", "BTC", "'; DROP TABLE users; --"]) {
      await chooseCurrency(bad);
      expect(jar.size).toBe(0);
      jar.set("or_currency", bad);
      expect((await money.visitorMoney()).picked).toBeNull();
      jar.clear();
    }
  });

  it("shows a campaign and a donor's figures in it, and the books in dollars", async () => {
    price = { binance: null, bybit: 1460, market: 1393 };
    const slug = (await db.get<{ slug: string }>("SELECT slug FROM campaigns WHERE status = 'live' AND escrow = 1 ORDER BY id LIMIT 1"))!.slug;
    const words = async () => JSON.stringify([(await publicPages.getCampaignPage(slug, amina)), await publicPages.getLandingData(), await donorPages.getDonorOverview(amina), await donorPages.getDonorRefunds(amina)]);
    expect(await words()).not.toContain("₦");
    country = "NG";
    const inNaira = await words();
    expect(inNaira).toContain("₦");
    expect(inNaira).not.toMatch(/\$\d/);
    // The amounts a choice stands for are still dollars.
    const { detail } = (await publicPages.getCampaignPage(slug, amina))!;
    for (const tier of detail.tiers) expect(tier.amount).toBe((await money.localMoney())(tier.amountValue));
    const pledges = await donorPages.getDonorPledges(amina);
    expect(pledges.some((p) => p.refunded === null)).toBe(true);
    expect(pledges.every((p) => p.refunded === null || /^₦[1-9]/.test(p.refunded))).toBe(true);
    const ledger = await getEscrowLedger();
    expect(ledger.totalHeld).toMatch(/^\$/);
    expect(ledger.byCurrency.find((c) => c.currency === "NGN")!.held).toMatch(/^₦/);
    expect(ledger.byCurrency.find((c) => c.currency === "NGN")!.usd).toMatch(/^\$/);
  });

  it("records a donation in dollars, whatever the donor sees", async () => {
    country = "NG";
    price = { binance: null, bybit: 1460, market: 1393 };
    viewer = amina;
    const slug = (await db.get<{ slug: string }>("SELECT c.slug FROM campaigns c WHERE c.status = 'live' AND c.ends_at > ? ORDER BY c.id LIMIT 1", Date.now()))!.slug;
    const form = new FormData();
    form.set("campaign", slug);
    form.set("amount", "25");
    expect((await createPledge({}, form)).message).toContain("Your ₦36,500 donation");
    expect(await db.get("SELECT amount FROM pledges ORDER BY id DESC LIMIT 1")).toEqual({ amount: 25 });
    await finish();
    expect(sent.map((mail) => mail.subject).join()).toContain("$25");
    expect(JSON.stringify(sent)).not.toContain("₦");
  });

  it("takes a campaign whose amounts were typed in any currency it knows", async () => {
    viewer = creator;
    const make = (currency: string) => {
      const form = new FormData();
      const fields = { title: `Typed in ${currency}`, category: "Community", location: "Enugu, Nigeria", summary: "A summary that is long enough to pass.", imageData: "data:image/jpeg;base64,/9j/4AAQ", goal: "3425", currency, duration: "30", milestones: "[]" };
      for (const [k, v] of Object.entries(fields)) form.set(k, v);
      return createCampaign({}, form);
    };
    for (const currency of ["NGN", "KES", "USD"]) expect(await make(currency)).toMatchObject({ ok: true });
    expect(await db.get("SELECT goal, currency FROM campaigns WHERE title = 'Typed in KES'")).toEqual({ goal: 3425, currency: "KES" });
    expect(await make("BTC")).toMatchObject({ error: expect.stringContaining("a currency") });
  });
});
