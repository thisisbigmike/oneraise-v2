/**
 * The liquid in the footer's giant name: a water line made of columns, each on
 * a spring and pulled by its neighbours, so a push at one spot travels outwards
 * as a wave and dies away. No drawing here, so it can be tested on its own
 * (liquid.test.ts).
 *
 * Lengths are in the drawing's units, times in seconds, and up is positive.
 */

/** How far apart the columns stand. */
const GAP = 11;
/** Pulls a column back to the water line. Sets how fast it bobs: about once a second. */
const SPRING = 34;
/** Takes the energy out. A splash is over in about three seconds. */
const DRAG = 2.8;
/** How hard neighbours pull on each other. Sets how fast a wave travels: along the whole name in under two seconds. */
const SPREAD = 760;
/** The furthest a wave may stand from the water line, and the fastest it may move. */
const TALLEST = 26;
const FASTEST = 320;
/** The physics runs in steps this long, whatever the screen's refresh rate. */
const STEP = 1 / 120;

export interface Liquid {
  /** How high the water line stands, and where it's heading. */
  level: number;
  target: number;
  rising: number;
  /** Each column's distance from the water line, and its speed. */
  heights: number[];
  speeds: number[];
  /** Time handed in that didn't fill a whole step yet. */
  spare: number;
}

export function pour(width: number, level: number): Liquid {
  const columns = Math.round(width / GAP) + 1;
  return { level, target: level, rising: 0, heights: Array(columns).fill(0), speeds: Array(columns).fill(0), spare: 0 };
}

const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value));

function push(liquid: Liquid, at: number, reach: number, strength: (offset: number) => number) {
  liquid.speeds.forEach((speed, i) => {
    const offset = (i * GAP - at) / reach;
    liquid.speeds[i] = clamp(speed + strength(offset) * Math.exp(-(offset * offset) / 2), FASTEST);
  });
}

/** Something drops in at `x`: the surface is knocked down there, and rebounds. */
export function splash(liquid: Liquid, x: number, force: number) {
  push(liquid, x, GAP * 2.2, () => -force);
}

/** Something is dragged through at `x`: water piles up ahead of it and dips behind. */
export function drag(liquid: Liquid, x: number, across: number, up: number) {
  push(liquid, x, GAP * 2.4, (offset) => clamp(across * 5, 150) * offset + clamp(up * 4, 90));
}

/** The whole vessel is jolted: one side goes up, the other down. */
export function tilt(liquid: Liquid, force: number) {
  const last = liquid.speeds.length - 1;
  liquid.speeds.forEach((speed, i) => (liquid.speeds[i] = clamp(speed + force * (1 - (2 * i) / last), FASTEST)));
}

export function advance(liquid: Liquid, seconds: number) {
  const { heights, speeds } = liquid;
  const last = heights.length - 1;
  liquid.spare += seconds;
  for (; liquid.spare >= STEP; liquid.spare -= STEP) {
    liquid.rising += ((liquid.target - liquid.level) * 46 - liquid.rising * 9.5) * STEP;
    liquid.level += liquid.rising * STEP;
    // Every speed from the same heights, and only then the heights: otherwise waves would lean one way.
    for (let i = 0; i <= last; i++) {
      const neighbours = heights[Math.max(0, i - 1)] + heights[Math.min(last, i + 1)] - 2 * heights[i];
      speeds[i] += (SPREAD * neighbours - SPRING * heights[i] - DRAG * speeds[i]) * STEP;
    }
    for (let i = 0; i <= last; i++) heights[i] = clamp(heights[i] + speeds[i] * STEP, TALLEST);
  }
}

/** Nothing moves any more that anyone could see. */
export function isCalm(liquid: Liquid) {
  return (
    Math.abs(liquid.target - liquid.level) < 0.1 &&
    Math.abs(liquid.rising) < 0.5 &&
    liquid.heights.every((height) => Math.abs(height) < 0.1) &&
    liquid.speeds.every((speed) => Math.abs(speed) < 0.5)
  );
}

/**
 * A smooth up and down between -1 and 1. Plain arithmetic instead of Math.sin,
 * whose last digit differs between browsers and would make the server's drawing
 * and the browser's disagree.
 */
function swell(turns: number) {
  const t = turns - Math.floor(turns);
  return t < 0.5 ? 16 * t * (0.5 - t) : -16 * (t - 0.5) * (1 - t);
}

const tenth = (value: number) => Math.round(value * 10) / 10;

/**
 * The outline of the liquid as an SVG path, from `left` and down to `bottom`.
 * Even at rest its surface has a gentle swell. `behind` draws a second layer:
 * the same waves mirrored, a little higher, so the liquid has some depth.
 */
export function outline(liquid: Liquid, left: number, bottom: number, behind = false) {
  const { heights, level } = liquid;
  const last = heights.length - 1;
  const points = heights.map((height, i) => {
    const x = i * GAP;
    const wave = behind ? heights[last - i] * 0.7 + 2.6 : height;
    const rest = behind ? 2.4 * swell(x / 210 + 0.4) : 2.2 * swell(x / 260) + swell(x / 97 + 0.3);
    return [tenth(left + x), tenth(bottom - level - wave - rest)] as const;
  });
  let path = `M${points[0].join(" ")}`;
  for (let i = 1; i < last; i++) {
    const [x, y] = points[i];
    const [nextX, nextY] = points[i + 1];
    path += `Q${x} ${y} ${tenth((x + nextX) / 2)} ${tenth((y + nextY) / 2)}`;
  }
  const [endX, endY] = points[last];
  return `${path}L${endX} ${endY}V${bottom + 4}H${left}Z`;
}
