"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { CURRENCY_COOKIE } from "../money";
import { isCurrency } from "@/lib/currencies";

const YEAR = 365 * 24 * 60 * 60;

/** Shows amounts in the currency picked, or by location again for anything that isn't one. */
export async function chooseCurrency(choice: string): Promise<void> {
  const jar = await cookies();
  if (isCurrency(choice)) {
    jar.set(CURRENCY_COOKIE, choice, { path: "/", maxAge: YEAR, httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" });
  } else {
    jar.delete(CURRENCY_COOKIE);
  }
  // Every page shows money, and the layout hands the currency to all of them.
  revalidatePath("/", "layout");
}
