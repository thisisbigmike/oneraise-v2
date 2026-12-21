import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

/** Public pages are crawlable; dashboards, account and auth steps aren't worth indexing. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/admin", "/donor", "/creator/", "/account", "/api/", "/two-factor", "/reset-password", "/verify-email", "/locked-account", "/welcome"],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
