import { loader } from "fumadocs-core/source"
import { defineDocs } from "fumadocs-mdx/macro"

export const docs = defineDocs({
  dir: "content/docs",
  docs: { postprocess: { includeProcessedMarkdown: { output: "function", headingIds: false } } },
})

const all = docs.toFumadocsSource()

export const source = loader({ baseUrl: "/docs", source: all })

/** The staff guide alone: what search, the sidebar, llms.txt and the sitemap show to anyone without the password. */
export const publicSource = loader({
  baseUrl: "/docs",
  source: {
    ...all,
    files: all.files.filter((file) => file.path.startsWith("guide/") || file.path === "meta.json"),
  },
})
