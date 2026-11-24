import type { MetadataRoute } from "next";
import { indexablePages } from "@/lib/portfolioPages";
import { pageUrl } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return indexablePages.map((path) => ({ url: pageUrl(path) }));
}
