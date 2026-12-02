import type { MetadataRoute } from "next"
import { listedSource, markdownPath } from "@/lib/llms"

export const dynamic = "force-dynamic"

export default function sitemap(): MetadataRoute.Sitemap {
  const base = (process.env.DOCS_URL ?? "http://localhost:3003").replace(/\/$/, "")
  return [
    { url: base },
    ...listedSource()
      .getPages()
      .flatMap((page) => [{ url: `${base}${page.url}` }, { url: `${base}${markdownPath(page.url)}` }]),
    { url: `${base}/llms.txt` },
    { url: `${base}/llms-full.txt` },
  ]
}
