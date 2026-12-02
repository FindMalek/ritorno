import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { existsSync, readdirSync } from "node:fs"

// Needs `pnpm build` first (CI runs it right after the build). Skipped without build output.
const built = existsSync(".next/BUILD_ID")
const PORT = 4000 + Math.floor(Math.random() * 1000)
const LOCKED_PORT = PORT + 1000
const get = (path: string, port = PORT) => fetch(`http://localhost:${port}${path}`)
const servers: ReturnType<typeof Bun.spawn>[] = []

async function start(port: number, env: Record<string, string>) {
  servers.push(
    Bun.spawn(["node_modules/.bin/next", "start", "-p", String(port)], {
      env: { ...process.env, ...env },
      stdout: "ignore",
      stderr: "ignore",
    }),
  )
  for (let i = 0; i < 100; i++) {
    try {
      if ((await get("/llms.txt", port)).ok) return
    } catch {}
    await Bun.sleep(200)
  }
  throw new Error("next start did not come up")
}

beforeAll(async () => {
  if (!built) return
  await Promise.all([
    start(PORT, { DEPLOY_ENV: "local" }),
    start(LOCKED_PORT, { DEPLOY_ENV: "staging", DOCS_INTERNAL_PASSWORD: "test-password" }),
  ])
})

afterAll(() => {
  for (const server of servers) server.kill()
})

describe.skipIf(!built)("llms.txt against the build", () => {
  test("llms.txt and llms-full.txt list every docs page", async () => {
    // a folder's index.mdx is served at the folder url
    const slugs = readdirSync("content/docs", { recursive: true, encoding: "utf8" })
      .filter((file) => file.endsWith(".mdx"))
      .map((file) => file.replace(/\.mdx$/, "").replace(/\/index$/, ""))
    const index = await (await get("/llms.txt")).text()
    const full = await (await get("/llms-full.txt")).text()
    expect(slugs.length).toBeGreaterThan(0)
    for (const slug of slugs) {
      const path = slug === "index" ? "/docs/index.md" : `/docs/${slug}.md`
      expect(index).toContain(`${path})`)
      expect(full).toContain(path)
    }
  })
})

describe.skipIf(!built)("locked docs against the build", () => {
  test("llms.txt and the sitemap list the guide only, and internal pages ask for a password", async () => {
    const index = await (await get("/llms.txt", LOCKED_PORT)).text()
    const sitemap = await (await get("/sitemap.xml", LOCKED_PORT)).text()
    for (const text of [index, sitemap]) {
      expect(text).toContain("/docs/guide/owner.md")
      expect(text).not.toContain("/docs/pitch")
    }
    expect((await get("/docs/guide/owner", LOCKED_PORT)).status).toBe(200)
    expect((await get("/docs/pitch", LOCKED_PORT)).status).toBe(401)
    const auth = { authorization: `Basic ${btoa("docs:test-password")}` }
    expect((await fetch(`http://localhost:${LOCKED_PORT}/docs/pitch`, { headers: auth })).status).toBe(200)
  })
})
