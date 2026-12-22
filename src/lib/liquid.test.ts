import { describe, expect, it } from "vitest";
import { advance, drag, isCalm, outline, pour, splash, tilt, type Liquid } from "./liquid";

const WIDTH = 531;
/** Runs it in 60 Hz frames, and says how long it took to settle. */
function settle(liquid: Liquid, limit = 20) {
  let time = 0;
  for (; !isCalm(liquid) && time < limit; time += 1 / 60) advance(liquid, 1 / 60);
  return time;
}

describe("the footer's liquid", () => {
  it("is still until something touches it", () => {
    const liquid = pour(WIDTH, 40);
    expect(isCalm(liquid)).toBe(true);
    advance(liquid, 1);
    expect(liquid.level).toBe(40);
    expect(liquid.heights.every((h) => h === 0)).toBe(true);
  });

  it("rises to a new level and stays there", () => {
    const liquid = pour(WIDTH, 0);
    liquid.target = 45;
    expect(settle(liquid)).toBeLessThan(2);
    expect(liquid.level).toBeCloseTo(45, 0);
  });

  it("sends a wave outwards from a splash, the same both ways", () => {
    const liquid = pour(WIDTH, 40);
    const last = liquid.heights.length - 1;
    splash(liquid, 24 * 11, 200);
    advance(liquid, 0.1);
    expect(liquid.heights[last / 2]).toBeLessThan(-2);
    expect(Math.abs(liquid.heights[2])).toBeLessThan(0.1);
    let reached = 0;
    for (let t = 0; t < 1.5; t += 1 / 60) {
      advance(liquid, 1 / 60);
      reached = Math.max(reached, Math.abs(liquid.heights[2]));
      expect(liquid.heights[2]).toBeCloseTo(liquid.heights[last - 2], 6);
    }
    expect(reached).toBeGreaterThan(1);
  });

  it("piles up ahead of what's dragged through it", () => {
    const liquid = pour(WIDTH, 40);
    drag(liquid, 264, 20, 0);
    advance(liquid, 0.05);
    expect(liquid.heights[26]).toBeGreaterThan(0.5);
    expect(liquid.heights[22]).toBeLessThan(-0.5);
  });

  it("always comes to rest within five seconds, however hard it's shaken", () => {
    const liquid = pour(WIDTH, 0);
    liquid.target = 45;
    for (let i = 0; i < 300; i++) {
      splash(liquid, (i * 97) % WIDTH, 5000);
      drag(liquid, (i * 53) % WIDTH, 900 * (i % 2 ? 1 : -1), 900);
      tilt(liquid, 4000);
      advance(liquid, 1 / 60);
      expect(Math.max(...liquid.heights.map(Math.abs))).toBeLessThanOrEqual(26);
    }
    expect(settle(liquid)).toBeLessThan(5);
  });

  it("moves the same on a 60 Hz screen and a 144 Hz one", () => {
    const [slow, fast] = [pour(WIDTH, 40), pour(WIDTH, 40)];
    for (const liquid of [slow, fast]) splash(liquid, 200, 200);
    for (let i = 0; i < 60; i++) advance(slow, 1 / 60);
    for (let i = 0; i < 144; i++) advance(fast, 1 / 144);
    slow.heights.forEach((height, i) => expect(Math.abs(height - fast.heights[i])).toBeLessThan(0.6));
  });

  it("draws one closed shape as wide as the name", () => {
    const liquid = pour(WIDTH, 40);
    for (const behind of [false, true]) {
      const path = outline(liquid, 264, 182, behind);
      expect(path).toMatch(/^M264 [\d.]+(Q[\d.]+ [\d.]+ [\d.]+ [\d.]+)+L792 [\d.]+V186H264Z$/);
      const ys = [...path.matchAll(/Q[\d.]+ ([\d.]+)/g)].map((m) => Number(m[1]));
      expect(Math.min(...ys)).toBeGreaterThan(135);
      expect(Math.max(...ys)).toBeLessThan(146);
    }
  });
});
