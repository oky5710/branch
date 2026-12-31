import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  // Allow crawlers to read /admin's noindex and fetch published /admin/images.
  return {
    rules: { userAgent: "*", allow: "/", disallow: "/admin/api" },
    sitemap: siteUrl + "/sitemap.xml",
  };
}
