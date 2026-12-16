"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Icon } from "@/components/ui/icon";
import styles from "./location-autocomplete.module.css";

export function LocationAutocomplete({
  id, name, value, onChange, defaultValue = "", placeholder = "City, country", required = false,
}: {
  id: string; name?: string; value?: string; onChange?: (value: string) => void; defaultValue?: string; placeholder?: string; required?: boolean;
}) {
  const generatedId = useId().replace(/:/g, "");
  const listId = `${generatedId}-location-list`;
  const selectedValue = useRef("");
  const [internalValue, setInternalValue] = useState(defaultValue);
  const [dirty, setDirty] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const currentValue = value ?? internalValue;

  useEffect(() => {
    const query = currentValue.trim();
    if (!dirty || query.length < 3 || query === selectedValue.current) return;

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const response = await fetch(`/api/location-suggestions?q=${encodeURIComponent(query)}`, { signal: controller.signal });
        const result = await response.json() as { suggestions?: string[] };
        if (!controller.signal.aborted) {
          setSuggestions(result.suggestions ?? []);
          setOpen((result.suggestions?.length ?? 0) > 0);
          setActiveIndex(-1);
        }
      } catch {
        if (!controller.signal.aborted) setSuggestions([]);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 800);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [currentValue, dirty]);

  function updateValue(nextValue: string) {
    if (onChange) onChange(nextValue);
    else setInternalValue(nextValue);
  }

  function choose(suggestion: string) {
    selectedValue.current = suggestion;
    updateValue(suggestion);
    setDirty(false);
    setSuggestions([]);
    setOpen(false);
    setActiveIndex(-1);
  }

  return (
    <div className={styles.root}>
      <div className={styles.inputWrap}>
        <input
          id={id}
          name={name}
          type="text"
          className="ms-input"
          placeholder={placeholder}
          value={currentValue}
          required={required}
          autoComplete="off"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={listId}
          aria-activedescendant={activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined}
          onChange={(event) => {
            selectedValue.current = "";
            setDirty(true);
            setSuggestions([]);
            setOpen(false);
            setLoading(false);
            updateValue(event.target.value);
          }}
          onFocus={() => { if (suggestions.length) setOpen(true); }}
          onBlur={() => { window.setTimeout(() => setOpen(false), 120); }}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown" && suggestions.length) {
              event.preventDefault(); setOpen(true); setActiveIndex((index) => (index + 1) % suggestions.length);
            } else if (event.key === "ArrowUp" && suggestions.length) {
              event.preventDefault(); setActiveIndex((index) => (index <= 0 ? suggestions.length - 1 : index - 1));
            } else if (event.key === "Enter" && open && activeIndex >= 0) {
              event.preventDefault(); choose(suggestions[activeIndex]);
            } else if (event.key === "Escape") {
              setOpen(false);
            }
          }}
        />
        {loading && <span className={styles.loading} aria-label="Searching locations" />}
        {open && suggestions.length > 0 && (
          <ul className={styles.list} id={listId} role="listbox">
            {suggestions.map((suggestion, index) => (
              <li key={`${suggestion}-${index}`} id={`${listId}-${index}`} role="option" aria-selected={index === activeIndex}>
                <button type="button" className={index === activeIndex ? styles.activeOption : styles.option} onMouseDown={(event) => event.preventDefault()} onClick={() => choose(suggestion)}>
                  <Icon name="map-pin" size={16} style={{ width: 16, height: 16 }} />
                  <span>{suggestion}</span>
                </button>
              </li>
            ))}
            <li className={styles.attribution}>Location suggestions © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a></li>
          </ul>
        )}
      </div>
      <span className={styles.hint}>Start typing a city or town to see suggestions.</span>
    </div>
  );
}
