"use client";

import { useId, useOptimistic, useTransition } from "react";
import { useMoney } from "@/components/money-context";
import { Select } from "@/components/ui/select";
import { chooseCurrency } from "@/server/actions/currency";
import { CURRENCY_NAMES } from "@/lib/countries";
import { showRate } from "@/lib/currencies";
import styles from "./currency-picker.module.css";

/**
 * Which currency amounts show in, and the rate behind them. It starts at the
 * one where the visitor is, which can be wrong (a VPN, a trip), so they can
 * change it.
 */
export function CurrencyPicker() {
  const money = useMoney();
  const id = useId();
  const [pending, start] = useTransition();
  const wanted = money.picked ?? money.local;
  const [choice, setChoice] = useOptimistic(wanted);

  // Every option starts with its code, and picking the one they're in means "go by where I am".
  const label = (code: string) => [code, code === money.local ? "where you are" : CURRENCY_NAMES[code]].filter(Boolean).join(" · ");
  const options = [...new Set([money.local, ...Object.keys(CURRENCY_NAMES), wanted])].map(label);
  const choose = (option: string) =>
    start(async () => {
      const code = option.slice(0, 3);
      setChoice(code);
      await chooseCurrency(code === money.local ? "auto" : code);
    });

  return (
    <div className={styles.row}>
      <div className={styles.field} aria-busy={pending}>
        <label htmlFor={id} className="sr-only">
          Currency
        </label>
        <Select
          id={id}
          options={options}
          value={label(choice)}
          onChange={choose}
          style={{ height: 36, borderRadius: "var(--radius-pill)", paddingLeft: 14, background: "transparent", fontSize: 13 }}
        />
      </div>
      {money.currency !== "USD" ? (
        <span className={styles.note}>
          Estimates at {showRate(money)} to $1{money.source ? ` (${money.source})` : ""}. Donations are recorded in US dollars.
        </span>
      ) : wanted !== "USD" ? (
        <span className={styles.note}>There&apos;s no {wanted} rate right now, so amounts are in US dollars.</span>
      ) : null}
    </div>
  );
}
