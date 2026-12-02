import { expect, test } from "bun:test"
import { shipLogs } from "../openobserve"

const env = {
  OPENOBSERVE_URL: "http://openobserve.test",
  OPENOBSERVE_ORG: "default",
  OPENOBSERVE_USER: "ingest",
  OPENOBSERVE_PASSWORD: "x",
  DEPLOY_ENV: "staging",
}

test("json log lines reach stdout and OpenObserve with the service and env, pretty lines stay local", async () => {
  const local: string[] = []
  const posts: Array<{ url: string; body: string }> = []
  const send = (async (url: string, init: RequestInit) => {
    posts.push({ url, body: String(init.body) })
    return new Response("{}")
  }) as unknown as typeof fetch
  const write = shipLogs(env, "worker", (line) => local.push(line), send)

  write(JSON.stringify({ level: "info", msg: "request", requestId: "req-12345678", trace_id: "abc" }))
  write("INFO  pretty line")
  await Bun.sleep(2300)

  expect(local).toHaveLength(2)
  expect(posts).toHaveLength(1)
  expect(posts[0]?.url).toBe("http://openobserve.test/api/default/default/_json")
  expect(JSON.parse(posts[0]?.body ?? "[]")).toEqual([
    { level: "info", msg: "request", requestId: "req-12345678", trace_id: "abc", service: "worker", env: "staging" },
  ])
})
