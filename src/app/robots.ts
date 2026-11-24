import type { MetadataRoute } from "next";
import { pageUrl } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/" },
    sitemap: pageUrl("/sitemap.xml"),
  };
}
