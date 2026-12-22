"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from "react";
import { createPortal } from "react-dom";
import { Icon } from "@/components/ui/icon";
import styles from "./select.module.css";

const ROW = 36;
const MAX_HEIGHT = 340;
const GAP = 6;

/**
 * The app's dropdown, in place of the native <select> and its OS-drawn list.
 *
 * Keyboard follows the WAI-ARIA select-only combobox pattern: focus stays on
 * the trigger, arrows/Home/End move the highlight (aria-activedescendant),
 * Enter or Space picks, Escape closes, Tab picks and moves on, and typing
 * jumps to the next option that starts with what was typed.
 *
 * With `name`, a hidden input carries the value, so a surrounding form and
 * its Server Action receive it exactly as they did from the <select>. The
 * list renders into <body> at a fixed position, so a card with
 * `overflow: hidden` cannot clip it, and opens upward when there is more
 * room above the trigger than below.
 */
export function Select({
  id,
  name,
  options,
  value,
  defaultValue,
  placeholder,
  onChange,
  style,
  "aria-describedby": describedBy,
  "aria-invalid": invalid,
}: {
  id: string;
  name?: string;
  options: readonly string[];
  /** Controlled value; pair with `onChange`. */
  value?: string;
  /** Starting value when uncontrolled. Defaults to the first option, or to none when there is a placeholder. */
  defaultValue?: string;
  /** Shown, muted, until something is picked; the submitted value is "" until then. */
  placeholder?: string;
  onChange?: (value: string) => void;
  style?: CSSProperties;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
}) {
  const listId = useId();
  const initial = defaultValue ?? (placeholder !== undefined ? "" : (options[0] ?? ""));
  const [inner, setInner] = useState(initial);
  const current = value ?? inner;
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [placement, setPlacement] = useState<CSSProperties | null>(null);
  const [dark, setDark] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const hiddenRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const typed = useRef({ text: "", at: 0 });

  const optionId = (i: number) => `${listId}-${i}`;
  const selectedIndex = Math.max(0, options.indexOf(current));

  const measure = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    // The list is drawn outside the trigger's surroundings, so it's told when those are dark (the footer).
    setDark(trigger.closest(".dark") !== null);
    const r = trigger.getBoundingClientRect();
    const below = window.innerHeight - r.bottom - GAP - 8;
    const above = r.top - GAP - 8;
    const wanted = Math.min(MAX_HEIGHT, options.length * ROW + 10);
    const up = below < wanted && above > below;
    setPlacement({
      position: "fixed",
      left: r.left,
      width: r.width,
      maxHeight: Math.max(ROW * 3, Math.min(MAX_HEIGHT, up ? above : below)),
      overflowY: "auto",
      zIndex: 100,
      ...(up ? { bottom: window.innerHeight - r.top + GAP } : { top: r.bottom + GAP }),
    });
  }, [options.length]);

  const show = (index: number) => {
    measure();
    setActive(index);
    setOpen(true);
  };

  const choose = (next: string) => {
    setOpen(false);
    if (value === undefined) setInner(next);
    if (next !== current) onChange?.(next);
  };

  // Follow the trigger while the page scrolls or resizes; close on a press elsewhere.
  useLayoutEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!triggerRef.current?.contains(target) && !listRef.current?.contains(target)) setOpen(false);
    };
    window.addEventListener("scroll", measure, { capture: true, passive: true });
    window.addEventListener("resize", measure);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      window.removeEventListener("scroll", measure, { capture: true });
      window.removeEventListener("resize", measure);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open, measure]);

  // Keep the highlighted row in view as the arrows move it.
  useEffect(() => {
    if (open) listRef.current?.children[active]?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  // A form reset (including the one React does after every action) returns an
  // uncontrolled dropdown to its starting value, as a <select> would. The value
  // is read off the element: React resets the form as soon as it has updated the
  // page, before effects run, so `initial` here would still be the old one and a
  // refused form would lose what was picked.
  useEffect(() => {
    const form = hiddenRef.current?.form;
    if (!form || value !== undefined) return;
    const onReset = () => setInner(hiddenRef.current?.dataset.initial ?? "");
    form.addEventListener("reset", onReset);
    return () => form.removeEventListener("reset", onReset);
  }, [value]);

  /** Next option starting with what has been typed in the last half second. */
  const match = (key: string, from: number) => {
    const now = Date.now();
    const text = (now - typed.current.at < 500 ? typed.current.text : "") + key.toLowerCase();
    typed.current = { text, at: now };
    // A single repeated letter cycles through the options that start with it.
    const start = text.length === 1 ? from + 1 : from;
    for (let k = 0; k < options.length; k++) {
      const i = (start + k) % options.length;
      if (options[i].toLowerCase().startsWith(text)) return i;
    }
    return -1;
  };

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    const last = options.length - 1;
    const typing = e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey;
    const midWord = Date.now() - typed.current.at < 500;

    if (!open) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Enter" || (e.key === " " && !midWord)) {
        e.preventDefault();
        show(selectedIndex);
      } else if (e.key === "Home" || e.key === "End") {
        e.preventDefault();
        show(e.key === "Home" ? 0 : last);
      } else if (typing) {
        const i = match(e.key, selectedIndex);
        if (i >= 0) show(i);
      }
      return;
    }

    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        setActive((a) => Math.min(a + 1, last));
        return;
      case "ArrowUp":
        e.preventDefault();
        if (e.altKey) choose(options[active]);
        else setActive((a) => Math.max(a - 1, 0));
        return;
      case "Home":
      case "End":
        e.preventDefault();
        setActive(e.key === "Home" ? 0 : last);
        return;
      case "PageDown":
      case "PageUp":
        e.preventDefault();
        setActive((a) => Math.max(0, Math.min(last, a + (e.key === "PageDown" ? 10 : -10))));
        return;
      case "Enter":
        e.preventDefault();
        choose(options[active]);
        return;
      case "Escape":
        // Close the list without closing a dialog the dropdown sits in.
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
        return;
      case "Tab":
        choose(options[active]);
        return;
    }
    if (e.key === " " && !midWord) {
      e.preventDefault();
      choose(options[active]);
    } else if (typing) {
      const i = match(e.key, active);
      if (i >= 0) setActive(i);
    }
  };

  return (
    <>
      {name && <input ref={hiddenRef} type="hidden" name={name} value={current} data-initial={initial} />}
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open ? optionId(active) : undefined}
        aria-describedby={describedBy}
        aria-invalid={invalid}
        className={`ms-input ${styles.trigger}`}
        style={style}
        onClick={() => (open ? setOpen(false) : show(selectedIndex))}
        onKeyDown={onKeyDown}
        // Space activates a button on keyup; the keydown above already handled it.
        onKeyUp={(e) => e.key === " " && e.preventDefault()}
      >
        <span className={`${styles.value} ${current ? "" : styles.placeholder}`}>{current || placeholder}</span>
        <span className={styles.chevron} aria-hidden="true">
          <Icon name="chevron-down" size={16} style={{ width: 16, height: 16 }} />
        </span>
      </button>
      {open &&
        placement &&
        createPortal(
          <ul ref={listRef} id={listId} role="listbox" className={`ms-menu__content ${styles.list} ${dark ? "dark" : ""}`} style={placement}>
            {options.map((option, i) => (
              <li
                key={option}
                id={optionId(i)}
                role="option"
                aria-selected={option === current}
                data-highlighted={i === active || undefined}
                className={`ms-menu__item ${styles.option}`}
                // Keep focus on the trigger so the keyboard keeps working after a click.
                onMouseDown={(e) => e.preventDefault()}
                onMouseMove={() => i !== active && setActive(i)}
                onClick={() => choose(option)}
              >
                {option === current && (
                  <span className="ms-menu__check" aria-hidden="true">
                    <Icon name="check" size={16} strokeWidth={2.5} />
                  </span>
                )}
                {option}
              </li>
            ))}
          </ul>,
          document.body,
        )}
    </>
  );
}
