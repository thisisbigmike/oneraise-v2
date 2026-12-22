import { describe, expect, it } from "vitest";
import { US_DOLLARS, currencyOfCountry, isCurrency, partsInDollars, show, showRate, signOf, toDollars, type Money } from "./currencies";
import { parseDonationAmount } from "./donation";

const naira: Money = { currency: "NGN", perUsd: 1460 };
const pounds: Money = { currency: "GBP", perUsd: 0.7945 };
const shillings: Money = { currency: "UGX", perUsd: 4326.73 };
/** Reads better in a test than a space that doesn't break. */
const plain = (text: string) => text.replaceAll("\u00a0", " ");

describe("show", () => {
  it("leaves dollars exactly as they were", () => {
    expect([0, 10, 252_880, 1_234_567, -5].map((n) => show(n, US_DOLLARS))).toEqual(["$0", "$10", "$252,880", "$1,234,567", "−$5"]);
  });

  it("rounds an estimate to three figures, and shortens millions", () => {
    expect([0, 1, 10, 25, 109, 1000, 20_000, 252_880, 5_000_000].map((n) => show(n, naira))).toEqual([
      "₦0", "₦1,460", "₦14,600", "₦36,500", "₦159,000", "₦1.46M", "₦29.2M", "₦369M", "₦7.3B",
    ]);
    expect([1, 10, 25, 1000, 252_880].map((n) => show(n, pounds))).toEqual(["£1", "£8", "£20", "£795", "£201,000"]);
    expect(plain(show(130, shillings))).toBe("USh 562,000");
    // 999,600 rounds up to a million, so it reads as one.
    expect(show(1, { currency: "NGN", perUsd: 999_600 })).toBe("₦1M");
  });

  it("is never nothing when there's a dollar, nor something when there isn't", () => {
    for (const money of [naira, pounds, shillings, { currency: "KWD", perUsd: 0.307 }]) {
      expect(plain(show(0, money))).toMatch(/\D0$/);
      expect(plain(show(0.4, money))).toMatch(/\D0$/);
      expect(plain(show(3, money))).not.toMatch(/\D0$/);
    }
  });

  it("puts the minus first", () => {
    expect(show(-25, naira)).toBe("−₦36,500");
    expect(show(-0, naira)).toBe("₦0");
  });
});

describe("signOf and showRate", () => {
  it("uses the sign people know, or the code, with a space after letters", () => {
    expect(["NGN", "GHS", "ZAR", "KES", "CAD", "MAD", "EUR"].map((c) => plain(`${signOf(c)}5`))).toEqual(["₦5", "GH₵5", "R5", "KSh 5", "CA$5", "MAD 5", "€5"]);
  });

  it("gives a rate enough figures to check an amount by", () => {
    expect([naira, pounds, { currency: "INR", perUsd: 101.255 }, { currency: "GHS", perUsd: 12.4 }].map(showRate)).toEqual(["₦1,460", "£0.79", "₹101.3", "GH₵12.40"]);
  });
});

describe("currencyOfCountry", () => {
  it("knows the countries accounts can be opened from, and their neighbours", () => {
    expect(["NG", "GH", "KE", "ZA", "GB", "IE", "US", "CA", "DE", "IN", "BJ", "CM", "ug"].map(currencyOfCountry)).toEqual([
      "NGN", "GHS", "KES", "ZAR", "GBP", "EUR", "USD", "CAD", "EUR", "INR", "XOF", "XAF", "UGX",
    ]);
  });

  it("falls back to dollars for the unknown", () => {
    for (const code of [null, undefined, "", "XX", "T1", "CU", "IR", "KP"]) expect(currencyOfCountry(code)).toBe("USD");
  });

  it("lists each country once, all by two letters", () => {
    const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
    const found = letters.flatMap((a) => letters.map((b) => a + b)).filter((code) => currencyOfCountry(code) !== "USD");
    expect(found.length).toBe(222);
    expect(found.every((code) => isCurrency(currencyOfCountry(code)))).toBe(true);
  });

  it("accepts only currencies it knows", () => {
    expect(["NGN", "USD", "XOF"].every(isCurrency)).toBe(true);
    for (const value of ["ngn", "BTC", "", "NGN; Path=/", null, 5, {}]) expect(isCurrency(value)).toBe(false);
  });
});

describe("typed amounts", () => {
  it("become the nearest whole dollar", () => {
    expect([14_600, 20_000, 5_000_000].map((n) => toDollars(n, naira))).toEqual([10, 14, 3425]);
  });

  it("split into stages that add up exactly", () => {
    for (const parts of [[1_500_000, 2_000_000, 1_500_000], [1, 1, 1], [3_333_333, 3_333_333, 3_333_334], [700, 299_300]]) {
      const total = toDollars(parts.reduce((a, b) => a + b), naira);
      const dollars = partsInDollars(parts, total);
      expect(dollars.reduce((a, b) => a + b)).toBe(total);
      dollars.forEach((d, i) => expect(Math.abs(d - parts[i] / 1460)).toBeLessThan(1.01));
    }
    expect(partsInDollars([], 100)).toEqual([]);
    expect(partsInDollars([0, 0], 0)).toEqual([0, 0]);
    // Dollars stay as they were typed.
    expect(partsInDollars([12_000, 16_000, 14_000, 18_000], 60_000)).toEqual([12_000, 16_000, 14_000, 18_000]);
  });
});

describe("parseDonationAmount in another currency", () => {
  it("takes what's typed as that currency, never as dollars", () => {
    expect(parseDonationAmount("20,000", naira)).toEqual({ ok: true, amount: 14 });
    expect(parseDonationAmount("₦ 36,500", naira)).toEqual({ ok: true, amount: 25 });
    expect(parseDonationAmount("KSh 3,250", { currency: "KES", perUsd: 130 })).toEqual({ ok: true, amount: 25 });
  });

  it("names the limits in that currency", () => {
    expect(parseDonationAmount("5000", naira)).toEqual({ ok: false, error: "The smallest donation is ₦14,600." });
    expect(parseDonationAmount("9000000000", naira)).toEqual({ ok: false, error: "The most you can donate in one go is ₦1.46B." });
    expect(parseDonationAmount("14,600", naira)).toEqual({ ok: true, amount: 10 });
    expect(parseDonationAmount("$50", naira).ok).toBe(false);
    expect(parseDonationAmount("9".repeat(30), naira).ok).toBe(false);
    expect(parseDonationAmount("20000.50", naira)).toEqual({ ok: false, error: "Enter a whole number, digits only." });
  });
});
