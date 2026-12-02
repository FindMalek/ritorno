import { afterEach, beforeEach, expect, jest, test } from "bun:test"
import { shipLogs } from "../openobserve"

const env = {
  OPENOBSERVE_URL: "http://openobserve.test",
  OPENOBSERVE_ORG: "default",
  OPENOBSERVE_USER: "ingest",
  OPENOBSERVE_PASSWORD: "x",
  DEPLOY_ENV: "staging",
}

beforeEach(() => jest.useFakeTimers())
afterEach(() => jest.useRealTimers())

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
  jest.advanceTimersByTime(2000)

  expect(local).toHaveLength(2)
  expect(posts).toHaveLength(1)
  expect(posts[0]?.url).toBe("http://openobserve.test/api/default/default/_json")
  expect(JSON.parse(posts[0]?.body ?? "[]")).toEqual([
    { level: "info", msg: "request", requestId: "req-12345678", trace_id: "abc", service: "worker", env: "staging" },
  ])
})

test("a bad line or a failing OpenObserve never throws inside a logger call", () => {
  const local: string[] = []
  const send = (async () => {
    throw new Error("down")
  }) as unknown as typeof fetch
  const write = shipLogs(env, "api", (line) => local.push(line), send)

  expect(() => write("{not json")).not.toThrow()
  write(JSON.stringify({ msg: "ok" }))
  expect(() => jest.advanceTimersByTime(2000)).not.toThrow()
  expect(local).toEqual(["{not json", JSON.stringify({ msg: "ok" })])
})
