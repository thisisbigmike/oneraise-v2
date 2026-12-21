import { describe, expect, it } from "vitest";
import { MAX_DONATION, MIN_DONATION, parseDonationAmount } from "./donation";

describe("parseDonationAmount", () => {
  it("accepts whole dollars, with or without a $ sign and commas", () => {
    expect(parseDonationAmount("250")).toEqual({ ok: true, amount: 250 });
    expect(parseDonationAmount("$1,250")).toEqual({ ok: true, amount: 1250 });
    expect(parseDonationAmount(" 40 ")).toEqual({ ok: true, amount: 40 });
  });

  it("refuses cents, words and blanks", () => {
    expect(parseDonationAmount("12.50").ok).toBe(false);
    expect(parseDonationAmount("ten").ok).toBe(false);
    expect(parseDonationAmount("").ok).toBe(false);
    expect(parseDonationAmount("-20").ok).toBe(false);
  });

  it("keeps to the minimum and maximum", () => {
    expect(parseDonationAmount(String(MIN_DONATION - 1)).ok).toBe(false);
    expect(parseDonationAmount(String(MIN_DONATION))).toEqual({ ok: true, amount: MIN_DONATION });
    expect(parseDonationAmount(String(MAX_DONATION))).toEqual({ ok: true, amount: MAX_DONATION });
    expect(parseDonationAmount(String(MAX_DONATION + 1)).ok).toBe(false);
    expect(parseDonationAmount("9".repeat(30)).ok).toBe(false);
  });
});
