import { afterEach, describe, expect, test } from "bun:test"
import { NextRequest } from "next/server"
import proxy from "../proxy"

const saved = { ...process.env }
afterEach(() => {
  process.env = { ...saved }
})

const basic = (password: string) => `Basic ${Buffer.from(`docs:${password}`).toString("base64")}`
const call = (path: string, authorization?: string) =>
  proxy(new NextRequest(`https://docs.test${path}`, { headers: authorization ? { authorization } : {} }))
const lock = () => {
  process.env.DEPLOY_ENV = "production"
  process.env.DOCS_INTERNAL_PASSWORD = "correct horse"
}

describe("internal docs lock", () => {
  test("an internal page asks for the password and stays out of search engines", () => {
    lock()
    const res = call("/docs/pitch")
    expect(res.status).toBe(401)
    expect(res.headers.get("www-authenticate")).toContain("Basic")
    expect(res.headers.get("x-robots-tag")).toContain("noindex")
  })

  test("the staff guide, its markdown and its search stay open", () => {
    lock()
    for (const path of [
      "/docs/guide",
      "/docs/guide/owner",
      "/docs/guide/owner.md",
      "/og/guide/owner",
      "/docs/search.json",
      "/llms.txt",
    ]) {
      const res = call(path)
      expect(res.status, path).toBe(200)
      expect(res.headers.get("x-robots-tag"), path).toBeNull()
    }
    expect(call("/docs/guide/%2e%2e/pitch").status).toBe(401)
    expect(call("/docs/guidebook").status).toBe(401)
  })

  test("llms.mdx, og pitch and markdown rewrite stay locked", () => {
    lock()
    for (const path of ["/llms.mdx/pitch", "/og/pitch", "/docs/pitch"]) expect(call(path).status, path).toBe(401)
    const md = (authorization?: string) =>
      proxy(
        new NextRequest("https://docs.test/docs/pitch", {
          headers: { accept: "text/markdown", ...(authorization ? { authorization } : {}) },
        }),
      )
    expect(md().status).toBe(401)
    const res = md(basic("correct horse"))
    expect(res.headers.get("x-middleware-rewrite")).toContain("/llms.mdx/pitch")
  })

  test("a wrong password is refused and the right one lets the page through", () => {
    lock()
    expect(call("/docs/secrets", basic("wrong")).status).toBe(401)
    const res = call("/docs/secrets", basic("correct horse"))
    expect(res.status).toBe(200)
    expect(res.headers.get("x-robots-tag")).toContain("noindex")
  })

  test("a locked site without a password refuses instead of opening", () => {
    process.env.DEPLOY_ENV = "staging"
    process.env.DOCS_INTERNAL_PASSWORD = ""
    expect(call("/docs/pitch").status).toBe(503)
  })

  test("local dev and previews stay open", () => {
    process.env.DEPLOY_ENV = "local"
    expect(call("/docs/pitch").status).toBe(200)
    process.env.DEPLOY_ENV = "pr-12"
    expect(call("/docs/pitch").status).toBe(200)
  })
})
