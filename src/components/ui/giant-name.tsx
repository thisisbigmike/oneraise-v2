"use client";

import { useEffect, useId, useRef } from "react";
import { advance, drag, isCalm, outline, pour, splash, tilt } from "@/lib/liquid";
import styles from "./giant-name.module.css";

/**
 * OneRaise, giant, along the foot of the page. It fills with lime in three
 * stages when you get there, then the ring opens: a campaign's life, in
 * miniature. The liquid sways when a mouse, a finger or a scroll disturbs it.
 *
 * Decoration only. The server draws it already full, and it stays that way
 * without JavaScript or for someone who asked for less motion.
 *
 * The letters are the ones in brand/oneraise-horizontal.svg, with the Open Ring
 * standing in for the O.
 */

const RING =
  "M275.63 115.52A44.6 44.6 0 1 0 344.17 115.52L330.46 129.24A25.34 25.34 0 1 1 289.34 129.24Z";
const ARC = "M338.44 100.67A44.6 44.6 0 0 0 281.36 100.67L295.08 114.38A25.34 25.34 0 0 1 324.72 114.38Z";
const NE =
  "M383.84 132.11V176.27Q383.84 178.3 384.36 179.21Q384.88 180.11 385.98 180.52L388.16 181.16Q390.07 182.02 390.07 183.73Q390.07 186.5 386.8 186.5H363.7Q362.05 186.5 361.21 185.78Q360.37 185.06 360.37 183.81Q360.37 182.84 360.92 182.16Q361.47 181.49 362.6 181.03L364.88 180.41Q365.97 180.01 366.51 179.13Q367.05 178.25 367.05 176.29V142.89Q367.05 141.25 366.55 140.55Q366.05 139.86 365.03 139.64L361.9 139.4Q360.84 139.09 360.33 138.51Q359.81 137.92 359.81 137.01Q359.81 135.96 360.46 135.28Q361.1 134.59 362.68 134.01L374.16 129.96Q376.28 129.16 377.65 128.78Q379.01 128.41 380.24 128.41Q381.99 128.41 382.92 129.43Q383.84 130.45 383.84 132.11ZM382.03 145.91 379.22 142.89 381.73 140.62Q389.02 133.95 394.43 131.03Q399.85 128.11 404.72 128.11Q411.98 128.11 416.02 132.88Q420.06 137.65 420.93 145.8L424.36 176.15Q424.58 178.17 425.06 179.11Q425.53 180.04 426.65 180.43L428.74 181.03Q429.86 181.5 430.41 182.17Q430.97 182.83 430.97 183.81Q430.97 185.06 430.14 185.78Q429.32 186.5 427.64 186.5H404.3Q401.02 186.5 401.02 183.73Q401.02 182.03 402.92 181.16L405.18 180.52Q406.34 180.11 406.96 179.17Q407.59 178.22 407.37 176.16L404.26 148.78Q403.66 143.62 401.63 141.08Q399.61 138.54 395.63 138.54Q393.11 138.54 390.32 139.82Q387.53 141.11 384.41 143.83ZM489.83 150.79Q489.83 154.05 487.95 155.79Q486.08 157.54 482.55 157.54H445.27V152.8H469.81Q472.96 152.8 472.96 149.9Q472.96 142.34 470.03 138.39Q467.09 134.44 462.39 134.44Q458.67 134.44 455.8 136.64Q452.93 138.84 451.31 143.04Q449.68 147.23 449.68 153.21Q449.68 164.77 455.11 170.6Q460.54 176.44 469.44 176.44Q474.86 176.44 478.91 174.15Q482.96 171.87 485.06 167.98Q486.05 166.89 486.67 166.48Q487.3 166.07 487.96 166.08Q488.84 166.09 489.31 166.85Q489.78 167.61 489.76 168.85Q489.54 173.98 486.23 178.34Q482.91 182.71 477.21 185.34Q471.5 187.97 464.05 187.97Q455.28 187.97 448.6 184.36Q441.93 180.76 438.19 174.26Q434.45 167.76 434.45 159.11Q434.45 150.07 438.07 143.09Q441.69 136.1 448.46 132.11Q455.23 128.11 464.63 128.11Q472.46 128.11 478.11 131.05Q483.76 133.98 486.8 139.1Q489.83 144.21 489.83 150.79Z";
const RAISE =
  "M573.97 130.71Q573.97 136.47 571.37 141.21Q568.78 145.95 564.05 149.15Q559.32 152.34 552.83 153.53Q550.36 153.96 548.27 154.51Q546.18 155.06 544.05 155.47Q541.92 155.87 539.25 155.87Q535.54 155.87 532.15 155.35Q528.77 154.83 525.92 153.85Q523.06 152.87 520.9 151.55L521.23 145.84Q523.18 147.16 525.57 147.99Q527.96 148.82 530.65 149.2Q533.34 149.58 536.11 149.58Q544.94 149.58 549.89 144.83Q554.83 140.07 554.83 130.89Q554.83 124.12 551.91 118.86Q548.99 113.59 543.68 110.58Q538.37 107.57 531.23 107.57H525.92V175.42Q525.92 177.09 526.67 177.99Q527.43 178.9 528.89 179.41L532.7 180.19Q534.09 180.77 534.62 181.54Q535.15 182.3 535.15 183.46Q535.15 186.5 531.36 186.5H502Q500.08 186.5 499.15 185.68Q498.21 184.85 498.21 183.46Q498.21 181.08 500.83 180.13L504.12 179.33Q505.68 178.86 506.5 177.95Q507.32 177.05 507.32 175.42V112.5Q507.32 110.91 506.5 110.02Q505.68 109.13 504.12 108.67L500.83 107.87Q498.21 106.92 498.21 104.54Q498.21 103.11 499.15 102.3Q500.08 101.5 502 101.5H531.93Q545.43 101.5 554.81 105.26Q564.2 109.02 569.08 115.61Q573.97 122.2 573.97 130.71ZM539.28 153.08 557.32 150.94 572.79 175.78Q573.94 177.61 575.17 178.55Q576.4 179.48 578.38 180.1Q580.23 180.7 580.93 181.47Q581.64 182.23 581.64 183.46Q581.64 184.85 580.69 185.68Q579.74 186.5 577.79 186.5H552.39Q548.7 186.5 548.7 183.46Q548.7 182.64 549.15 182.05Q549.59 181.46 550.5 180.99L552.32 180.51Q553.52 180 553.72 179.14Q553.91 178.29 553.04 176.78ZM621.81 178.84V177.44L620.61 177.04V141.73Q620.61 137.55 618.47 135.28Q616.32 133 612.45 133Q608.9 133 606.98 134.52Q605.05 136.04 605.05 138.23V143.08Q605.05 146.68 602.65 148.67Q600.25 150.66 595.94 150.66Q592.26 150.66 590.35 148.88Q588.45 147.11 588.45 144.02Q588.45 140.21 591.58 136.57Q594.72 132.93 600.83 130.56Q606.95 128.18 615.89 128.18Q626.69 128.18 631.97 132.68Q637.26 137.18 637.26 144.86V175.81Q637.26 177.4 637.94 178.24Q638.62 179.09 639.88 179.09Q641.05 179.09 641.68 178.56Q642.3 178.03 642.74 177.4Q643.06 177.05 643.4 176.8Q643.75 176.54 644.23 176.54Q645.05 176.54 645.47 177.13Q645.9 177.72 645.9 178.68Q645.9 180.71 644.48 182.86Q643.06 185.01 640.32 186.49Q637.58 187.96 633.57 187.96Q628.24 187.96 625.03 185.51Q621.81 183.06 621.81 178.84ZM585.86 173.84Q585.86 166.31 592.58 161.67Q599.3 157.04 611.31 157.04Q615.11 157.04 618.23 157.66Q621.34 158.29 623.62 159.33L622.29 163.45Q620.22 162.54 618.08 162Q615.93 161.47 613.4 161.47Q608.52 161.47 605.73 163.99Q602.95 166.5 602.95 170.94Q602.95 175.36 605.34 177.69Q607.73 180.02 611.48 180.02Q614.76 180.02 617.74 178.52Q620.72 177.01 622.76 174.39L624.08 178.13Q620.77 182.84 615.21 185.4Q609.64 187.97 603.38 187.97Q595.56 187.97 590.71 184.07Q585.86 180.18 585.86 173.84ZM674.08 132.11V176.27Q674.08 178.24 674.62 179.13Q675.16 180.03 676.24 180.41L678.44 181.01Q679.59 181.46 680.14 182.14Q680.7 182.82 680.7 183.81Q680.7 185.06 679.86 185.78Q679.03 186.5 677.34 186.5H653.93Q652.29 186.5 651.45 185.78Q650.61 185.06 650.61 183.81Q650.61 182.84 651.16 182.16Q651.71 181.48 652.83 181.03L655.12 180.41Q656.21 180.01 656.75 179.13Q657.28 178.25 657.28 176.29V142.89Q657.28 141.25 656.79 140.55Q656.29 139.86 655.27 139.64L652.14 139.4Q651.08 139.09 650.57 138.51Q650.05 137.92 650.05 137.01Q650.05 135.96 650.7 135.28Q651.34 134.59 652.92 134.01L664.4 129.96Q666.59 129.14 667.94 128.77Q669.29 128.41 670.39 128.41Q672.21 128.41 673.14 129.43Q674.08 130.45 674.08 132.11ZM664.41 119.33Q659.62 119.33 656.73 116.81Q653.83 114.3 653.83 110.22Q653.83 106.16 656.73 103.69Q659.62 101.21 664.41 101.21Q669.24 101.21 672.15 103.69Q675.06 106.17 675.06 110.22Q675.06 114.3 672.15 116.81Q669.23 119.33 664.41 119.33ZM712.49 182.27Q716.57 182.27 718.81 180.25Q721.04 178.23 721.04 175.15Q721.04 173.1 720.05 171.49Q719.06 169.88 716.65 168.6Q714.25 167.31 710.01 166.28Q701.24 164.35 696.14 161.52Q691.04 158.68 688.88 154.89Q686.72 151.09 686.72 146.32Q686.72 138.03 692.54 133.08Q698.36 128.12 709.52 128.12Q713.44 128.12 716.02 128.8Q718.6 129.49 720.26 130.19Q721.91 130.88 723.08 130.88Q724.26 130.88 725.04 130.18Q725.81 129.48 726.58 128.78Q727.36 128.07 728.54 128.07Q729.57 128.07 730.4 128.75Q731.22 129.42 731.77 131.15L735.33 142.54Q736.1 144.8 735.76 146.27Q735.41 147.73 733.98 148.27Q732.59 148.77 731.35 148.23Q730.11 147.7 729.1 146.26Q726.56 141.8 723.61 139.05Q720.66 136.29 717.36 135.02Q714.05 133.75 710.38 133.75Q705.42 133.75 702.97 135.86Q700.53 137.97 700.53 141.41Q700.53 143.6 701.7 145.31Q702.87 147.01 705.72 148.37Q708.58 149.72 713.59 150.9Q721.16 152.48 725.81 155.11Q730.46 157.75 732.6 161.55Q734.75 165.35 734.75 170.46Q734.75 175.63 732.06 179.57Q729.36 183.51 724.58 185.72Q719.79 187.93 713.47 187.93Q709.38 187.93 706.86 187.16Q704.35 186.38 702.83 185.62Q701.3 184.85 700.19 184.85Q699.02 184.85 698.14 185.61Q697.26 186.37 696.42 187.14Q695.58 187.9 694.5 187.9Q693.53 187.9 692.82 187.21Q692.11 186.52 691.76 184.86L689.49 173.77Q689.03 171.44 689.32 170.07Q689.61 168.7 690.97 168.22Q692.29 167.75 693.42 168.44Q694.55 169.12 695.66 170.85Q699.15 176.88 703.45 179.58Q707.75 182.27 712.49 182.27ZM798.26 150.79Q798.26 154.05 796.38 155.79Q794.51 157.54 790.98 157.54H753.7V152.8H778.24Q781.39 152.8 781.39 149.9Q781.39 142.34 778.45 138.39Q775.52 134.44 770.82 134.44Q767.1 134.44 764.23 136.64Q761.36 138.84 759.73 143.04Q758.1 147.23 758.1 153.21Q758.1 164.77 763.53 170.6Q768.96 176.44 777.87 176.44Q783.29 176.44 787.34 174.15Q791.39 171.87 793.49 167.98Q794.48 166.89 795.1 166.48Q795.72 166.07 796.39 166.08Q797.27 166.09 797.74 166.85Q798.21 167.61 798.19 168.85Q797.97 173.98 794.66 178.34Q791.34 182.71 785.64 185.34Q779.93 187.97 772.47 187.97Q763.71 187.97 757.03 184.36Q750.36 180.76 746.62 174.26Q742.88 167.76 742.88 159.11Q742.88 150.07 746.5 143.09Q750.12 136.1 756.89 132.11Q763.66 128.11 773.05 128.11Q780.89 128.11 786.54 131.05Q792.19 133.98 795.22 139.1Q798.26 144.21 798.26 150.79Z";

interface Drawing {
  /** Moves "Raise" under "One" on a phone, where one line would be tiny. */
  raise?: string;
  view: { left: number; top: number; width: number; height: number };
  /** Where the water line stands after each stage, up from the bottom edge. */
  stages: number[];
}

const ONE_LINE: Drawing = { view: { left: 264, top: 87, width: 537, height: 95 }, stages: [15, 29, 43] };
const TWO_LINES: Drawing = {
  raise: "translate(-231.5 100)",
  view: { left: 264, top: 87, width: 306, height: 195 },
  stages: [42, 92, 134],
};

/** Seconds between one stage and the next. */
const STAGE = 0.8;
/** Where each stage pours in, as a fraction of the width, and how hard. */
const POURS = [
  [0.2, 200],
  [0.78, 230],
  [0.42, 250],
];

function Name({ drawing, className }: { drawing: Drawing; className: string }) {
  const { view, stages, raise } = drawing;
  const letters = useId();
  const box = useRef<HTMLDivElement>(null);
  const front = useRef<SVGPathElement>(null);
  const back = useRef<SVGPathElement>(null);

  const bottom = view.top + view.height;
  const full = pour(view.width, stages[stages.length - 1]);

  useEffect(() => {
    const element = box.current;
    const lessMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!element || lessMotion.matches) return;

    const liquid = pour(view.width, stages[stages.length - 1]);
    let onScreen = false;
    let empty = false;
    /** Seconds since it started to fill, or null when it isn't filling. */
    let filling: number | null = null;
    let poured = 0;
    let frame = 0;
    let last = 0;

    const draw = () => {
      front.current?.setAttribute("d", outline(liquid, view.left, view.top + view.height));
      back.current?.setAttribute("d", outline(liquid, view.left, view.top + view.height, true));
    };

    const tick = (now: number) => {
      const seconds = Math.min(Math.max(now - last, 0) / 1000, 0.05);
      last = now;
      if (filling !== null) {
        filling += seconds;
        if (poured < stages.length && filling >= poured * STAGE) {
          const [at, force] = POURS[poured];
          liquid.target = stages[poured];
          splash(liquid, at * view.width, force);
          poured += 1;
        }
        if (filling >= stages.length * STAGE) {
          element.dataset.ring = "open";
          filling = null;
        }
      }
      advance(liquid, seconds);
      draw();
      frame = onScreen && (filling !== null || !isCalm(liquid)) ? requestAnimationFrame(tick) : 0;
    };
    const wake = () => {
      if (frame || !onScreen) return;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    };

    let looked = false;
    const observer = new IntersectionObserver(
      ([entry]) => {
        onScreen = entry.isIntersecting;
        if (!looked && !onScreen) {
          // Nobody has seen it yet, so it can be emptied for when they do.
          empty = true;
          liquid.level = liquid.target = -6;
          element.dataset.ring = "closed";
          draw();
        }
        looked = true;
        if (onScreen && empty) {
          empty = false;
          filling = 0;
        }
        wake();
      },
      { threshold: 0.45 },
    );
    observer.observe(element);

    let pointer: { x: number; y: number } | null = null;
    const place = (event: PointerEvent) => {
      const rect = element.getBoundingClientRect();
      const scale = view.width / rect.width;
      return { x: (event.clientX - rect.left) * scale, y: (event.clientY - rect.top) * scale };
    };
    const onMove = (event: PointerEvent) => {
      const to = place(event);
      if (pointer) drag(liquid, to.x, to.x - pointer.x, pointer.y - to.y);
      pointer = to;
      wake();
    };
    const onLeave = () => (pointer = null);
    const onDown = (event: PointerEvent) => {
      splash(liquid, place(event).x, 320);
      wake();
    };
    let scrolled = window.scrollY;
    const onScroll = () => {
      const by = window.scrollY - scrolled;
      scrolled = window.scrollY;
      if (!onScreen) return;
      tilt(liquid, Math.max(-30, Math.min(30, by * 0.8)));
      wake();
    };

    element.addEventListener("pointermove", onMove);
    element.addEventListener("pointerleave", onLeave);
    element.addEventListener("pointerdown", onDown);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      element.removeEventListener("pointermove", onMove);
      element.removeEventListener("pointerleave", onLeave);
      element.removeEventListener("pointerdown", onDown);
      window.removeEventListener("scroll", onScroll);
    };
  }, [view, stages]);

  return (
    <div ref={box} className={`${styles.name} ${className}`}>
      <svg viewBox={`${view.left} ${view.top} ${view.width} ${view.height}`} className={styles.drawing} focusable="false">
        <clipPath id={letters}>
          <path d={RING} />
          <path d={NE} />
          <path d={RAISE} transform={raise} />
        </clipPath>
        <g clipPath={`url(#${letters})`}>
          <rect x={view.left} y={view.top} width={view.width} height={view.height} className={styles.glass} />
          <path ref={back} d={outline(full, view.left, bottom, true)} className={styles.behind} />
          <path ref={front} d={outline(full, view.left, bottom)} className={styles.liquid} />
        </g>
        <path d={ARC} className={styles.arc} />
      </svg>
    </div>
  );
}

export function GiantName() {
  return (
    <div className={styles.foot} aria-hidden="true">
      <Name drawing={ONE_LINE} className={styles.oneLine} />
      <Name drawing={TWO_LINES} className={styles.twoLines} />
    </div>
  );
}
