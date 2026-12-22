"use client";

import { useEffect, useReducer, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { getImageProps } from "next/image";
import { Icon } from "@/components/ui/icon";
import styles from "./hero.module.css";

/*
 * The photos behind the hero. All five are from Unsplash, free to use, and
 * kept in public/images/hero rather than hot-linked, so the page's largest
 * image isn't a third-party request. They stand for kinds of cause; none of
 * them is a OneRaise campaign.
 *
 *   shore   Kim Ampie: volunteers clearing a beach, Costa Rica        unsplash.com/photos/Gczo7KYsY3U
 *   flood   Iqro Rinaldi: a rescue team in Jakarta, March 2025        unsplash.com/photos/_hlDpQwfQnY
 *   care    National Cancer Institute: a girl having chemotherapy     unsplash.com/photos/yg1Zayn0Few
 *   school  Emmanuel Ikwuegbu: a charity's school visit, Port Harcourt  unsplash.com/photos/VC6MGt9ZoBA
 *   water   Wietse Jongsma: a village hand pump                       unsplash.com/photos/iY1lQrSFtag
 *
 * Each has two crops: <file>-wide.jpg (16:9), with faces above or beside the
 * text, and <file>-phone.jpg (square) for the top of a phone. Give a new crop a
 * new name: the old one stays in browsers and the image optimiser's cache.
 */
const SLIDES = [
  { file: "shore", alt: "People carry a heavy load together along a shore covered in driftwood" },
  { file: "flood", alt: "Rescuers in life jackets paddle people to safety through a flooded neighbourhood" },
  { file: "care", alt: "A young girl being treated for cancer smiles from her hospital bed" },
  { file: "school", alt: "A student in a yellow uniform reads aloud in a full classroom" },
  { file: "water", alt: "A woman with a baby on her back at a village hand pump" },
];

/** How long each picture stays, in milliseconds. */
const HOLD = 6500;

interface Show {
  now: number;
  /** The picture on its way out, or -1. */
  was: number;
  /** 1 when the new picture comes in from the right, -1 from the left. */
  from: 1 | -1;
  /** Asked for, but still downloading. */
  wanted: { to: number; from: 1 | -1 } | null;
  /** Downloaded and decoded. */
  ready: number[];
  /** Pictures up to this one are on the page; the rest haven't been downloaded. */
  reach: number;
}

type Step = { type: "go"; to: number; from: 1 | -1 } | { type: "ready"; at: number } | { type: "prepare" };

function show(s: Show, to: number, from: 1 | -1): Show {
  return to === s.now ? { ...s, wanted: null } : { ...s, now: to, was: s.now, from, wanted: null };
}

/** A picture only slides in once it can be drawn, so a slow connection never shows an empty one. */
function advance(s: Show, step: Step): Show {
  switch (step.type) {
    case "go":
      return s.ready.includes(step.to)
        ? show(s, step.to, step.from)
        : { ...s, wanted: { to: step.to, from: step.from }, reach: Math.max(s.reach, step.to) };
    case "ready": {
      const next = s.ready.includes(step.at) ? s : { ...s, ready: [...s.ready, step.at] };
      return s.wanted?.to === step.at ? show(next, step.at, s.wanted.from) : next;
    }
    case "prepare":
      return { ...s, reach: Math.max(s.reach, Math.min(s.now + 1, SLIDES.length - 1)) };
  }
}

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

function onMotionChange(callback: () => void) {
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener("change", callback);
  return () => query.removeEventListener("change", callback);
}

/** Someone who asked for less motion, or to save data, keeps the first picture until they press play. */
function prefersStill() {
  const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } };
  return window.matchMedia(REDUCED_MOTION).matches || connection?.saveData === true;
}

function Photo({ file, alt, first, onReady }: { file: string; alt: string; first: boolean; onReady: () => void }) {
  const common = { alt, sizes: "100vw" };
  const phone = getImageProps({ ...common, src: `/images/hero/${file}-phone.jpg`, width: 1200, height: 1200 }).props;
  const { props } = getImageProps({
    ...common,
    src: `/images/hero/${file}-wide.jpg`,
    width: 2400,
    height: 1350,
    loading: "eager",
    fetchPriority: first ? "high" : "low",
    // Drawn in the same step as the slide it's on. Left to itself the browser may draw the slide first and the photo later.
    decoding: "sync",
  });
  return (
    <picture>
      <source media="(max-width: 639.98px)" srcSet={phone.srcSet} />
      {/* eslint-disable-next-line jsx-a11y/alt-text -- alt is in the props getImageProps returns. */}
      <img
        {...props}
        className={styles.photo}
        draggable={false}
        // Downloaded isn't yet drawable: without decode() a big photo slides in as an empty strip.
        onLoad={(event) => event.currentTarget.decode().catch(() => {}).then(onReady)}
      />
    </picture>
  );
}

/** The hero's sliding photos and their controls, with the hero's text between them. */
export function HeroSlides({ children }: { children: ReactNode }) {
  const root = useRef<HTMLElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const [{ now, was, from, reach }, step] = useReducer(advance, { now: 0, was: -1, from: 1, wanted: null, ready: [0], reach: 0 });
  const [onScreen, setOnScreen] = useState(true);
  const [choice, setChoice] = useState<"play" | "pause" | null>(null);
  const still = useSyncExternalStore(onMotionChange, prefersStill, () => false);
  const playing = choice ? choice === "play" : !still;
  const moving = playing && onScreen;

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting), { threshold: 0.2 });
    observer.observe(root.current!);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!moving) return;
    // The next picture starts downloading once the page itself has finished.
    const prepare = () => step({ type: "prepare" });
    const early = document.readyState === "complete" ? window.setTimeout(prepare) : undefined;
    window.addEventListener("load", prepare);
    const timer = window.setTimeout(() => step({ type: "go", to: (now + 1) % SLIDES.length, from: 1 }), HOLD);
    return () => {
      window.clearTimeout(early);
      window.clearTimeout(timer);
      window.removeEventListener("load", prepare);
    };
  }, [moving, now]);

  return (
    <section
      ref={root}
      className={styles.hero}
      onPointerDown={(event) => {
        touch.current = event.pointerType === "touch" ? { x: event.clientX, y: event.clientY } : null;
      }}
      onPointerUp={(event) => {
        const start = touch.current;
        touch.current = null;
        if (!start) return;
        const across = event.clientX - start.x;
        if (Math.abs(across) < 48 || Math.abs(across) < Math.abs(event.clientY - start.y) * 1.5) return;
        const side = across < 0 ? 1 : -1;
        step({ type: "go", to: (now + side + SLIDES.length) % SLIDES.length, from: side });
      }}
    >
      <div
        className={styles.slides}
        role="group"
        aria-roledescription="slideshow"
        aria-label="People and causes worth backing"
        aria-live={moving ? "off" : "polite"}
        style={{ "--from": from } as React.CSSProperties}
      >
        {SLIDES.slice(0, reach + 1).map((slide, i) => (
          <div
            key={slide.file}
            className={`${styles.slide} ${i === now ? styles.current : i === was ? styles.leaving : ""} ${i === now && was >= 0 ? styles.entering : ""}`}
            aria-hidden={i !== now}
          >
            <Photo file={slide.file} alt={slide.alt} first={i === 0} onReady={() => step({ type: "ready", at: i })} />
          </div>
        ))}
      </div>
      <div className={styles.scrim} />

      {children}

      <div className={styles.controls}>
        <button
          type="button"
          className={styles.toggle}
          aria-label={playing ? "Pause the slideshow" : "Play the slideshow"}
          onClick={() => setChoice(playing ? "pause" : "play")}
        >
          <Icon name={playing ? "pause" : "play"} size={12} style={{ width: 12, height: 12, fill: "currentColor" }} />
        </button>
        {SLIDES.map((slide, i) => (
          <button
            key={slide.file}
            type="button"
            className={styles.dot}
            aria-label={`Show picture ${i + 1} of ${SLIDES.length}`}
            aria-current={i === now ? "true" : undefined}
            onClick={() => step({ type: "go", to: i, from: i > now ? 1 : -1 })}
          />
        ))}
      </div>
    </section>
  );
}
