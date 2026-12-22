"use client";

import { createContext, useContext, type ReactNode } from "react";
import { US_DOLLARS, type VisitorMoney } from "@/lib/currencies";

/** The currency this visitor sees, worked out once per request in the root layout (src/server/money.ts). */
const MoneyContext = createContext<VisitorMoney>({ ...US_DOLLARS, source: null, local: "USD", picked: null });

export function MoneyProvider({ money, children }: { money: VisitorMoney; children: ReactNode }) {
  return <MoneyContext.Provider value={money}>{children}</MoneyContext.Provider>;
}

export const useMoney = () => useContext(MoneyContext);
