import { describe, expect, it } from "vitest";
import { PLATFORM_FEE, directPayouts, escrowAvailable, pledgeShares, releaseBreakdown, splitRefund } from "./money";

describe("pledgeShares", () => {
  it("gives each donation its proportional slice of releases", () => {
    // $250 of a $1,000 raise, after $400 released: $100 of it released, $150 held.
    expect(pledgeShares(250, 0, { raised: 1000, released: 400 })).toEqual({ released: 100, refunded: 0, inEscrow: 150 });
  });

  it("takes refunds off what's held", () => {
    expect(pledgeShares(250, 50, { raised: 1000, released: 400 }).inEscrow).toBe(100);
  });

  it("holds everything when nothing is raised or released yet", () => {
    expect(pledgeShares(80, 0, { raised: 0, released: 0 })).toEqual({ released: 0, refunded: 0, inEscrow: 80 });
  });

  it("never reports a negative balance", () => {
    expect(pledgeShares(100, 100, { raised: 1000, released: 500 }).inEscrow).toBe(0);
  });
});

describe("escrowAvailable", () => {
  it("is raised less released and refunded", () => {
    expect(escrowAvailable({ raised: 10_000, released: 3_000, refunded_total: 1_500 })).toBe(5_500);
  });

  it("never goes below zero", () => {
    expect(escrowAvailable({ raised: 100, released: 80, refunded_total: 40 })).toBe(0);
  });
});

describe("releaseBreakdown", () => {
  it("charges the platform fee on the stage amount", () => {
    expect(PLATFORM_FEE).toBe(0.025);
    expect(releaseBreakdown(4_000, 10_000)).toEqual({ gross: 4_000, fee: 100, net: 3_900 });
  });

  it("rounds the fee to whole dollars", () => {
    // 2.5% of $1,250 is $31.25.
    expect(releaseBreakdown(1_250, 5_000)).toEqual({ gross: 1_250, fee: 31, net: 1_219 });
  });

  it("pays no more than escrow still holds", () => {
    expect(releaseBreakdown(4_000, 2_600)).toEqual({ gross: 2_600, fee: 65, net: 2_535 });
  });

  it("pays nothing from an empty escrow", () => {
    expect(releaseBreakdown(4_000, 0)).toEqual({ gross: 0, fee: 0, net: 0 });
  });
});

describe("splitRefund", () => {
  it("splits in proportion to what each donation holds", () => {
    const { total, shares } = splitRefund(
      [
        { id: 1, held: 300 },
        { id: 2, held: 100 },
      ],
      200,
    );
    expect(total).toBe(200);
    expect(shares).toEqual([
      { id: 1, share: 150 },
      { id: 2, share: 50 },
    ]);
  });

  it("gives the leftover dollar to the donation that lost most to rounding", () => {
    // Exact shares 1.27 and 0.73: rounding down gives 1 and 0, and the spare dollar goes to the 0.73.
    const { shares } = splitRefund(
      [
        { id: 1, held: 1.9 },
        { id: 2, held: 1.1 },
      ],
      2,
    );
    expect(shares).toEqual([
      { id: 1, share: 1 },
      { id: 2, share: 1 },
    ]);
  });

  it("gives the dollars lost to rounding back out, so the parts add up", () => {
    const { total, shares } = splitRefund(
      [
        { id: 1, held: 1 },
        { id: 2, held: 1 },
        { id: 3, held: 1 },
      ],
      2,
    );
    expect(total).toBe(2);
    expect(shares.reduce((s, p) => s + p.share, 0)).toBe(2);
  });

  it("refunds no more than is held", () => {
    const { total, shares } = splitRefund([{ id: 1, held: 120 }], 500);
    expect(total).toBe(120);
    expect(shares).toEqual([{ id: 1, share: 120 }]);
  });

  it("does nothing when nothing is held", () => {
    expect(splitRefund([{ id: 1, held: 0 }], 100)).toEqual({ total: 0, shares: [] });
    expect(splitRefund([], 100)).toEqual({ total: 0, shares: [] });
  });

  it("always adds up exactly, never refunds a donation more than it holds", () => {
    // Deterministic pseudo-random cases, including fractional holdings from part-released campaigns.
    let seed = 42;
    const rand = () => ((seed = (seed * 1_103_515_245 + 12_345) % 2 ** 31) / 2 ** 31);
    for (let run = 0; run < 500; run++) {
      const held = Array.from({ length: 1 + Math.floor(rand() * 40) }, (_, id) => ({ id, held: Math.round(rand() * 5_000 * 100) / 100 }));
      const amount = Math.floor(rand() * 60_000);
      const { total, shares } = splitRefund(held, amount);
      const totalHeld = held.reduce((s, p) => s + p.held, 0);
      expect(total).toBe(Math.max(0, Math.min(amount, Math.floor(totalHeld))));
      expect(shares.reduce((s, p) => s + p.share, 0)).toBe(total);
      for (const s of shares) {
        expect(Number.isInteger(s.share)).toBe(true);
        expect(s.share).toBeGreaterThanOrEqual(0);
        // Within a dollar of its exact proportional share.
        expect(Math.abs(s.share - (held[s.id].held * total) / totalHeld)).toBeLessThan(1);
      }
    }
  });
});

describe("directPayouts", () => {
  const gift = (day: string, amount: number) => ({ day, amount });

  it("adds up each day's donations, oldest first", () => {
    expect(directPayouts([gift("1 Dec", 500), gift("1 Dec", 100), gift("3 Dec", 200)])).toEqual([
      { day: "1 Dec", donations: 2, gross: 600, fee: 15, net: 585 },
      { day: "3 Dec", donations: 1, gross: 200, fee: 5, net: 195 },
    ]);
    expect(directPayouts([])).toEqual([]);
  });

  it("charges 2.5% overall, however small the donations or many the days", () => {
    for (const amount of [5, 10, 20, 25, 30, 99]) {
      for (const perDay of [1, 7]) {
        const lines = directPayouts(Array.from({ length: 400 }, (_, i) => gift(`day ${Math.floor(i / perDay)}`, amount)));
        const sum = (k: "gross" | "fee" | "net") => lines.reduce((s, l) => s + l[k], 0);
        expect(sum("gross")).toBe(400 * amount);
        expect(Math.abs(sum("fee") - 400 * amount * PLATFORM_FEE)).toBeLessThanOrEqual(0.5);
        expect(sum("net")).toBe(sum("gross") - sum("fee"));
        expect(lines.every((l) => l.fee >= 0 && l.net >= 0)).toBe(true);
      }
    }
  });
});
