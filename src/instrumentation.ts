import type { Instrumentation } from "next";

/**
 * Every error the server catches while rendering a page, a route or a server
 * action goes to Rollbar. Only the method, path and route travel with it:
 * never headers, which carry the session cookie.
 */
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  const { reportError } = await import("./server/rollbar");
  await reportError(error, {
    digest: typeof error === "object" && error !== null && "digest" in error ? String(error.digest) : undefined,
    request: { method: request.method, path: request.path },
    route: { path: context.routePath, type: context.routeType, router: context.routerKind },
  });
};
