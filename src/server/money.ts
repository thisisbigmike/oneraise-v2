import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { rateFor } from "./rates";
import { US_DOLLARS, currencyOfCountry, isCurrency, show, type Money, type VisitorMoney } from "@/lib/currencies";

/** Holds the currency someone picked, when the one from their location isn't what they want. */
export const CURRENCY_COOKIE = "or_currency";

/** A currency at today's rate, or null when there's no rate to be had. */
export async function moneyIn(currency: string): Promise<(Money & Pick<VisitorMoney, "source">) | null> {
  if (currency === "USD") return { ...US_DOLLARS, source: null };
  try {
    const rate = await rateFor(currency);
    return rate && { currency, perUsd: rate.perUsd, source: rate.source };
  } catch (error) {
    console.error(`Looking up the ${currency} rate failed`, error);
    return null;
  }
}

/**
 * The money this visitor sees: the currency they picked, or else the one of the
 * country their connection is in, which Vercel looks up from the IP address.
 * Dollars when that's unknown (as it is off Vercel) or there's no rate.
 */
export const visitorMoney = cache(async (): Promise<VisitorMoney> => {
  const [jar, sent] = await Promise.all([cookies(), headers()]);
  const local = currencyOfCountry(sent.get("x-vercel-ip-country"));
  const choice = jar.get(CURRENCY_COOKIE)?.value;
  const picked = isCurrency(choice) ? choice : null;
  const money = (await moneyIn(picked ?? local)) ?? { ...US_DOLLARS, source: null };
  return { ...money, local, picked };
});

export type ShowMoney = (dollars: number) => string;

/** Turns stored dollars into what this visitor reads. Admin pages and emails use `usd` instead: those are the books. */
export async function localMoney(): Promise<ShowMoney> {
  const money = await visitorMoney();
  return (dollars) => show(dollars, money);
}
