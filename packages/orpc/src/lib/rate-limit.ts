import { ORPCError } from "@orpc/server"

export interface RateLimitRule {
  limit: number
  windowMs: number
}

export interface RateLimitResult {
  ok: boolean
  remaining: number
  retryAfterMs: number
}

export interface RateLimiter {
  hit: (key: string, rule: RateLimitRule) => Promise<RateLimitResult>
}

/** Sensible defaults: every route is capped per caller, and the abusable ones get a tighter rule. */
export const RATE_LIMITS = {
  default: { limit: 120, windowMs: 60_000 },
  // The dashboard shell reads: one view or hotel switch renders the shell several times (link prefetch, refresh), so
  // the default is spent by ordinary clicking and the page errors.
  read: { limit: 600, windowMs: 60_000 },
  auth: { limit: 30, windowMs: 60_000 },
  waitlist: { limit: 5, windowMs: 10 * 60_000 },
  lead: { limit: 5, windowMs: 10 * 60_000 },
  feedback: { limit: 3, windowMs: 10 * 60_000 },
  feedbackAll: { limit: 30, windowMs: 60 * 60_000 },
  emailTest: { limit: 5, windowMs: 10 * 60_000 },
  // Keyed per hotel and ip: a whole hotel wifi is one ip, so this must fit a coach arriving at once.
  captureIp: { limit: 60, windowMs: 10 * 60_000 },
  surveyIp: { limit: 60, windowMs: 10 * 60_000 },
  // Every scan in a hotel comes from its one wifi ip. Low enough that guessing 8 character codes finds nothing.
  shortLinkIp: { limit: 300, windowMs: 10 * 60_000 },
  captureHotel: { limit: 200, windowMs: 60 * 60_000 },
  // A second tap on "send" must not message the guest, or charge the hotel, twice.
  offerSend: { limit: 1, windowMs: 5 * 60_000 },
  welcomeHotel: { limit: 60, windowMs: 60 * 60_000 },
  scanPhone: { limit: 5, windowMs: 24 * 60 * 60_000 },
  scanMessage: { limit: 1, windowMs: 24 * 60 * 60_000 },
  // Inbound guests from a sheet or Zapier: the ip cap counts only refused keys, so it slows key guessing, the hotel cap fits a bulk push of a full sheet.
  inboundIp: { limit: 30, windowMs: 60_000 },
  inboundHotel: { limit: 120, windowMs: 60_000 },
  scanHotel: { limit: 100, windowMs: 60 * 60_000 },
} satisfies Record<string, RateLimitRule>

const MAX_KEYS = 10_000

/** Sliding window log kept in memory. Per process, so use the upstash backend when you run several api replicas. */
export function createMemoryLimiter(now: () => number = Date.now): RateLimiter {
  const store = new Map<string, { hits: number[]; windowMs: number }>()

  function sweep(at: number) {
    for (const [key, entry] of store) {
      if ((entry.hits.at(-1) ?? 0) <= at - entry.windowMs) store.delete(key)
    }
  }

  return {
    async hit(key, { limit, windowMs }) {
      const at = now()
      if (store.size > MAX_KEYS) sweep(at)
      const hits = (store.get(key)?.hits ?? []).filter((time) => time > at - windowMs)
      if (hits.length >= limit) {
        store.set(key, { hits, windowMs })
        return { ok: false, remaining: 0, retryAfterMs: (hits[0] ?? at) + windowMs - at }
      }
      hits.push(at)
      store.set(key, { hits, windowMs })
      return { ok: true, remaining: limit - hits.length, retryAfterMs: 0 }
    },
  }
}

/** Fixed window counter on Upstash Redis (REST). Shared between replicas; fails open when Upstash is unreachable. */
export function createUpstashLimiter(config: { url: string; token: string; fetch?: typeof fetch }): RateLimiter {
  const doFetch = config.fetch ?? fetch
  return {
    async hit(key, { limit, windowMs }) {
      try {
        const response = await doFetch(`${config.url}/pipeline`, {
          method: "POST",
          headers: { authorization: `Bearer ${config.token}`, "content-type": "application/json" },
          body: JSON.stringify([
            ["INCR", `rl:${key}`],
            ["PEXPIRE", `rl:${key}`, windowMs, "NX"],
            ["PTTL", `rl:${key}`],
          ]),
        })
        const [count, , ttl] = (await response.json()) as { result: number }[]
        if (!count || !ttl) throw new Error(`unexpected reply (${response.status})`)
        const used = count.result
        return used > limit
          ? { ok: false, remaining: 0, retryAfterMs: Math.max(ttl.result, 0) }
          : { ok: true, remaining: limit - used, retryAfterMs: 0 }
      } catch (error) {
        console.error("[rate-limit] upstash failed, letting the request through", error)
        return { ok: true, remaining: limit, retryAfterMs: 0 }
      }
    },
  }
}

export function createRateLimiter(config: { upstashUrl?: string; upstashToken?: string }): RateLimiter {
  return config.upstashUrl && config.upstashToken
    ? createUpstashLimiter({ url: config.upstashUrl, token: config.upstashToken })
    : createMemoryLimiter()
}

/** First hop of `x-forwarded-for`. Only trust it behind a proxy that sets it (Dokploy, Vercel, Cloudflare do). */
export function clientIp(headers: Headers): string | null {
  return headers.get("x-forwarded-for")?.split(",")[0]?.trim() || headers.get("x-real-ip") || null
}

/** The last `x-forwarded-for` hop: the one our own proxy appended, which a caller cannot choose (the first hop it can). */
export function proxyHopIp(headers: Headers): string | null {
  return headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() || headers.get("x-real-ip") || null
}

/** Counts one hit on `key`. Throws 429 when over the rule. */
export async function enforceKey(limiter: RateLimiter, key: string, rule: RateLimitRule): Promise<void> {
  const result = await limiter.hit(key, rule)
  if (!result.ok) {
    const seconds = Math.ceil(result.retryAfterMs / 1000)
    throw new ORPCError("TOO_MANY_REQUESTS", {
      message: `Too many requests. Try again in ${seconds}s.`,
      data: { retryAfterMs: result.retryAfterMs },
    })
  }
}

/**
 * Counts a call per route and caller (user id when signed in, ip otherwise). Throws 429 when over the rule.
 * Callers with neither, like server components calling the api directly, are not counted: they would share one bucket.
 */
export async function enforceRateLimit(
  caller: { rateLimiter: RateLimiter; headers: Headers; session: { user: { id: string } } | null },
  route: string,
  rule: RateLimitRule,
): Promise<void> {
  const who = caller.session?.user.id ?? clientIp(caller.headers)
  if (who) await enforceKey(caller.rateLimiter, `${route}:${who}`, rule)
}
