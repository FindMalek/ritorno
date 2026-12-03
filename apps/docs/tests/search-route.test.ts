import { describe, expect, mock, test } from "bun:test"
import { ACCESS_HEADER } from "../lib/access"

// the fumadocs-mdx source only compiles inside the bundler, so the index itself is stubbed
mock.module("../lib/source", () => ({ source: {}, publicSource: {} }))
mock.module("fumadocs-core/search/server", () => ({
  createFromSource: () => ({ staticGET: async () => Response.json([]) }),
}))

describe("docs search index", () => {
  test("both variants are private and never cached", async () => {
    const { GET } = await import("../app/docs/search.json/route")
    for (const access of ["internal", "public"]) {
      const res = await GET(new Request("https://docs.test/docs/search.json", { headers: { [ACCESS_HEADER]: access } }))
      expect(res.status, access).toBe(200)
      expect(res.headers.get("cache-control"), access).toBe("private, no-store")
    }
  })
})
