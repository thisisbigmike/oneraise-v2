"use client";

import { useState, useSyncExternalStore, type ReactNode } from "react";
import styles from "@/styles/responsive.module.css";

const DESKTOP = "(min-width: 1024px)";

function subscribe(onChange: () => void) {
  const query = window.matchMedia(DESKTOP);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/**
 * One of a page's two layouts, desktop or phone (see responsive.module.css).
 *
 * The server can't tell which one a visitor needs, so it sends both and CSS
 * hides one. Once the page is running the hidden one is dropped. Left in, every
 * id would exist twice, and on a phone a label, a "Choose file" button or a
 * password manager would lead to the hidden desktop copy of the field.
 *
 * A layout that has been on screen stays, so turning a tablet and back doesn't
 * lose what was typed.
 */
export function Only({ layout, children }: { layout: "desktop" | "mobile"; children: ReactNode }) {
  const desktop = useSyncExternalStore(subscribe, () => window.matchMedia(DESKTOP).matches, () => null);
  const wanted = desktop === (layout === "desktop");
  const [shown, setShown] = useState(false);
  if (wanted && !shown) setShown(true);
  if (desktop !== null && !wanted && !shown) return null;
  const print = desktop === null ? "" : wanted ? styles.printed : styles.unprinted;
  return <div className={`${layout === "desktop" ? styles.desktopOnly : styles.mobileOnly} ${print}`}>{children}</div>;
}
