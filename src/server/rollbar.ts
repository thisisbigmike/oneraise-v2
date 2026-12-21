import "server-only";
import Rollbar from "rollbar";

/**
 * Server errors go to Rollbar (added through the Vercel Marketplace, which set
 * this token for Production and Preview only, under the name below). Locally
 * there is no token and nothing is sent.
 */
const token = process.env.ROLLBAR_ONERAISE_V2_SERVER_TOKEN_1797837797;

const rollbar = token
  ? new Rollbar({ accessToken: token, environment: process.env.VERCEL_ENV ?? "development", captureUncaught: false, captureUnhandledRejections: false })
  : null;

/** Report one error and wait for Rollbar to take it, so a serverless instance can't freeze mid-send. */
export function reportError(error: unknown, extra: Record<string, unknown> = {}): Promise<void> {
  if (!rollbar) return Promise.resolve();
  return new Promise((resolve) => {
    rollbar.error(error instanceof Error ? error : String(error), extra, () => resolve());
  });
}
