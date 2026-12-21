/**
 * The site's own address, for links that must be absolute (sitemap, robots).
 * Vercel sets VERCEL_PROJECT_PRODUCTION_URL to the production domain
 * (www.oneraiseapp.com) in every environment; locally it's the dev server.
 */
export const SITE_URL = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  : "http://localhost:3000";
