import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/server/links";

export default function robots(): MetadataRoute.Robots {
  const site = siteUrl();
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/bag", "/checkout", "/order", "/setup", "/studio"] },
    sitemap: site ? `${site}/sitemap.xml` : undefined,
  };
}
