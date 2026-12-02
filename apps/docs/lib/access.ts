import { createHash, timingSafeEqual } from "node:crypto"
import type { nextEnv } from "@ritorno/env/next"

type Env = ReturnType<typeof nextEnv>

/** Set by the proxy on every request it lets through, never trusted from the client. */
export const ACCESS_HEADER = "x-docs-access"

/** Only the hotel staff guide is public; the rest of the docs is internal. */
export const GUIDE_PATH = /^\/docs\/guide(?:\/[^/]+)*?(?:\.mdx?)?\/?$/

/** Open in local dev, tests and previews: only staging and production lock. */
export function isLocked(env: Pick<Env, "DEPLOY_ENV">): boolean {
  return env.DEPLOY_ENV === "staging" || env.DEPLOY_ENV === "production"
}

export function isGuidePath(pathname: string): boolean {
  const segments = pathname.split("/")
  const clean = segments.every((segment) => {
    let decoded = segment
    try {
      decoded = decodeURIComponent(segment)
    } catch {
      return false
    }
    return decoded !== ".." && decoded !== "." && !decoded.includes("/") && !decoded.includes("\\")
  })
  return clean && GUIDE_PATH.test(pathname)
}

const digest = (value: string) => createHash("sha256").update(value).digest()

/** Compares sha256 digests, so the time does not depend on how much of the password matched. */
export function passwordMatches(authorization: string | null, password: string): boolean {
  const [scheme, encoded = ""] = (authorization ?? "").split(" ")
  if (scheme?.toLowerCase() !== "basic") return false
  const credentials = Buffer.from(encoded, "base64").toString("utf8")
  const colon = credentials.indexOf(":")
  if (colon < 0) return false
  return timingSafeEqual(digest(credentials.slice(colon + 1)), digest(password))
}
