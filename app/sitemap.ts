import type { MetadataRoute } from "next";
import { catalog, CATALOG_IS_SAMPLE } from "@/lib/catalog";
import { siteUrl } from "@/lib/server/links";

/** The pages worth finding from a search. The shop joins them once its prices are real. */
export default function sitemap(): MetadataRoute.Sitemap {
  const site = siteUrl();
  if (!site) return [];
  const shop = CATALOG_IS_SAMPLE ? [] : ["/shop", ...catalog.map(({ slug }) => `/shop/${slug}`)];
  return ["/", "/custom", "/repairs", "/story", "/visit", ...shop].map((path) => ({ url: `${site}${path}` }));
}
