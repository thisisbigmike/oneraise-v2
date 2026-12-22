import "server-only";
import { after } from "next/server";
import { get, run } from "./db";
import { HOUR, MINUTE } from "@/lib/format";

/**
 * What a dollar costs in another currency, from the people selling them.
 *
 * The rate is Binance P2P's: what sellers there ask for one USDT, a coin that
 * holds at one US dollar. Binance has no market for some currencies, the naira
 * and the cedi among them, and those use Bybit's, which works the same way.
 * If neither has enough sellers it's the bank market's rate.
 *
 * Neither exchange publishes these prices for programs to use. This reads what
 * their own websites read, so it can stop working without notice, and then the
 * site carries on with the last rate it had, or the bank market's.
 *
 * Nothing about the visitor is sent: only which currency.
 */

export type RateSource = "Binance P2P" | "Bybit P2P" | "Market rate";
export interface Rate {
  perUsd: number;
  source: RateSource;
  /** When it was fetched. */
  at: number;
}

const BINANCE = "https://p2p.binance.com/bapi/c2c/v2/friendly/c2c/adv/search";
const BYBIT = "https://api2.bybit.com/fiat/otc/item/online";
/** Daily rates for every currency, in one file. */
const MARKET = "https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.min.json";

/** A rate is asked for again after this long, while visitors keep getting the one we have. */
const FRESH = 15 * MINUTE;
/** Older than this, it isn't used at all. */
const EXPIRED = 48 * HOUR;
/** After asking, successful or not, wait this long before asking again. */
const PAUSE = 2 * MINUTE;
/** A visitor is only kept waiting for the first rate in a currency, and no longer than this. */
const PATIENCE = 2500;

/** Fewer sellers than this and one odd price could set the rate. */
const ENOUGH_SELLERS = 4;

async function ask(url: string, body?: object): Promise<unknown> {
  const response = await fetch(url, {
    method: body ? "POST" : "GET",
    headers: { "content-type": "application/json" },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(PATIENCE),
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`${new URL(url).hostname} answered ${response.status}`);
  return response.json();
}

/** The middle price, so a bait offer at the top of the list changes nothing. */
function middle(prices: number[]): number | null {
  const sorted = prices.filter((price) => Number.isFinite(price) && price > 0).sort((a, b) => a - b);
  if (sorted.length < ENOUGH_SELLERS) return null;
  const half = sorted.length / 2;
  return Number.isInteger(half) ? (sorted[half - 1] + sorted[half]) / 2 : sorted[Math.floor(half)];
}

const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

async function binance(currency: string) {
  const answer = (await ask(BINANCE, { fiat: currency, asset: "USDT", tradeType: "BUY", page: 1, rows: 20, countries: [], payTypes: [], publisherType: null })) as { data?: unknown };
  return middle(list(answer.data).map((offer) => Number((offer as { adv?: { price?: string } }).adv?.price)));
}

async function bybit(currency: string) {
  const answer = (await ask(BYBIT, { currencyId: currency, tokenId: "USDT", side: "1", page: "1", size: "20", payment: [], amount: "", userId: "" })) as { result?: { items?: unknown } };
  return middle(list(answer.result?.items).map((offer) => Number((offer as { price?: string }).price)));
}

async function market(currency: string) {
  const answer = (await ask(MARKET)) as { usd?: Record<string, number> };
  const rate = Number(answer.usd?.[currency.toLowerCase()]);
  return rate > 0 ? rate : null;
}

/** P2P prices can sit well away from the bank market's where dollars are scarce, but not this far. */
const believable = (price: number, bank: number | null) => bank === null || (price > bank * 0.6 && price < bank * 4);

/** Asks all three. Null when none has a rate; which one failed goes to the log. */
export async function fetchRate(currency: string): Promise<Omit<Rate, "at"> | null> {
  const quietly = (name: string, asking: Promise<number | null>) =>
    asking.catch((error: unknown) => {
      console.warn(`No ${currency} rate from ${name}: ${error instanceof Error ? error.message : error}`);
      return null;
    });
  const [fromBinance, fromBybit, bank] = await Promise.all([
    quietly("Binance", binance(currency)),
    quietly("Bybit", bybit(currency)),
    quietly("the market", market(currency)),
  ]);
  if (fromBinance && believable(fromBinance, bank)) return { perUsd: fromBinance, source: "Binance P2P" };
  if (fromBybit && believable(fromBybit, bank)) return { perUsd: fromBybit, source: "Bybit P2P" };
  return bank ? { perUsd: bank, source: "Market rate" } : null;
}

interface RateRow {
  per_usd: number | null;
  source: RateSource | null;
  fetched_at: number;
  asked_at: number;
}

async function stored(currency: string): Promise<{ rate: Rate | null; askedAt: number }> {
  const row = await get<RateRow>("SELECT per_usd, source, fetched_at, asked_at FROM exchange_rates WHERE currency = ?", currency);
  const usable = row?.per_usd && row.source && Date.now() - row.fetched_at <= EXPIRED;
  return { rate: usable ? { perUsd: row.per_usd!, source: row.source!, at: row.fetched_at } : null, askedAt: row?.asked_at ?? 0 };
}

async function refresh(currency: string): Promise<Rate | null> {
  const now = Date.now();
  // Only one of the requests arriving together gets to ask.
  const claimed = await run(
    `INSERT INTO exchange_rates (currency, asked_at) VALUES (?, ?)
     ON CONFLICT (currency) DO UPDATE SET asked_at = EXCLUDED.asked_at WHERE exchange_rates.asked_at <= ?`,
    currency,
    now,
    now - PAUSE,
  );
  if (!claimed.changes) {
    // If another visitor's request is asking right now, its answer is worth a moment. An earlier try that failed isn't.
    for (;;) {
      const { rate, askedAt } = await stored(currency);
      if (rate || Date.now() - askedAt > PATIENCE) return rate;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  const [rate, last] = [await fetchRate(currency), (await stored(currency)).rate];
  // The bank market's rate can be 5 or 10% away from the sellers'. Switching to it for a hiccup would make every
  // amount jump, so the last P2P rate stays until it's too old.
  if (!rate || (rate.source === "Market rate" && last && last.source !== "Market rate")) return last;
  await run("UPDATE exchange_rates SET per_usd = ?, source = ?, fetched_at = ? WHERE currency = ?", rate.perUsd, rate.source, now, currency);
  return { ...rate, at: now };
}

/** Today's rate for a currency, or null when there's none to be had and amounts have to stay in dollars. */
export async function rateFor(currency: string): Promise<Rate | null> {
  const { rate, askedAt } = await stored(currency);
  if (!rate) return refresh(currency);
  const now = Date.now();
  if (now - rate.at > FRESH && now - askedAt > PAUSE) after(() => refresh(currency).catch((error) => console.error("Refreshing a rate failed", error)));
  return rate;
}
