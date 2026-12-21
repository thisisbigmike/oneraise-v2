import "server-only";
import { checkBotId } from "botid/server";
import { all, run } from "./db";
import { clientIp } from "./auth";
import { HOUR, MINUTE } from "@/lib/format";

/**
 * Abuse protection for the forms anyone can submit: sign-in, sign-up, password
 * reset, unlock links, two-factor codes, contact, reports and the newsletter.
 *
 * Two layers, both checked before the action does any work:
 *   1. Vercel BotID. instrumentation-client.ts attaches its challenge to every
 *      POST the site makes (server actions post to the page they're on), and
 *      checkBotId() returns the verdict. Outside Vercel it always says human.
 *   2. A fixed-window count per action and client IP, kept in Postgres, so a
 *      human-looking script still can't hammer a form.
 */

const LIMITS = {
  "sign-in": { max: 20, window: 10 * MINUTE },
  "sign-up": { max: 5, window: HOUR },
  "password-reset": { max: 5, window: HOUR },
  unlock: { max: 5, window: HOUR },
  "two-factor": { max: 20, window: 10 * MINUTE },
  contact: { max: 5, window: HOUR },
  report: { max: 10, window: HOUR },
  newsletter: { max: 5, window: HOUR },
} as const;

export type GuardedForm = keyof typeof LIMITS;

const BOT_MESSAGE = "We couldn't confirm this came from a person using the site. Reload the page and try again.";

/** Null when the request may go ahead, otherwise the message to show instead. */
export async function guardForm(form: GuardedForm): Promise<string | null> {
  try {
    const verdict = await checkBotId();
    if (verdict.isBot && !verdict.isVerifiedBot) return BOT_MESSAGE;
  } catch (error) {
    // A BotID outage shouldn't lock everyone out; the rate limit below still applies.
    console.error("BotID check failed", error);
  }

  const { max, window } = LIMITS[form];
  const now = Date.now();
  const windowStart = now - (now % window);
  const [row] = await all<{ count: number }>(
    `INSERT INTO rate_limits (key, window_start, count) VALUES (?, ?, 1)
     ON CONFLICT (key, window_start) DO UPDATE SET count = rate_limits.count + 1
     RETURNING count`,
    `${form}:${await clientIp()}`,
    windowStart,
  );
  // Now and then, drop counts no window still needs.
  if (Math.random() < 0.02) await run("DELETE FROM rate_limits WHERE window_start < ?", now - 2 * HOUR);
  if (row.count > max) {
    const minutes = Math.ceil((windowStart + window - now) / MINUTE);
    return `Too many attempts from your connection. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`;
  }
  return null;
}
