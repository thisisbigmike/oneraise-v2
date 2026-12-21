import Rollbar from "rollbar";

/**
 * The browser half of error tracking: uncaught errors and rejected promises,
 * plus whatever the error pages catch (error.tsx, global-error.tsx). The client
 * token can only post errors, which is why it's safe to ship to browsers.
 */
const token = process.env.NEXT_PUBLIC_ROLLBAR_ONERAISE_V2_CLIENT_TOKEN_1797837797;

export const rollbar = token
  ? new Rollbar({
      accessToken: token,
      captureUncaught: true,
      captureUnhandledRejections: true,
      payload: { environment: process.env.NEXT_PUBLIC_VERCEL_ENV ?? "development" },
    })
  : null;
