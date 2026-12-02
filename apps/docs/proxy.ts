import { nextEnv } from "@ritorno/env/next"
import { isMarkdownPreferred } from "fumadocs-core/negotiation"
import { type NextRequest, NextResponse } from "next/server"
import { ACCESS_HEADER, isGuidePath, isLocked, passwordMatches } from "@/lib/access"

/** Served without a password even where the docs are locked: health, discovery files, icons and the guide's own search. */
const PUBLIC_PATHS = new Set([
  "/api/version",
  "/llms.txt",
  "/llms-full.txt",
  "/robots.txt",
  "/sitemap.xml",
  "/docs/search.json",
  "/favicon.ico",
  "/icon.svg",
  "/apple-icon.png",
  "/opengraph-image",
])

const NOINDEX = { "X-Robots-Tag": "noindex, nofollow" }

/** `/docs/guide/x` has an og image at `/og/guide/x`. */
const isPublicPath = (pathname: string) =>
  PUBLIC_PATHS.has(pathname) ||
  isGuidePath(pathname) ||
  isGuidePath(pathname.replace(/^\/og(?=\/guide(?:\/|$))/, "/docs"))

function deny(status: 401 | 503): NextResponse {
  const headers: Record<string, string> = { ...NOINDEX, "Cache-Control": "no-store" }
  if (status === 401) headers["WWW-Authenticate"] = 'Basic realm="Ritorno internal docs", charset="UTF-8"'
  return new NextResponse(status === 401 ? "Password required" : "Internal docs are not configured", {
    status,
    headers,
  })
}

/** Locks every docs page but the staff guide in staging and production, and answers `Accept: text/markdown`. */
export default function proxy(request: NextRequest) {
  const env = nextEnv()
  const { pathname } = request.nextUrl
  const locked = isLocked(env)
  const internal =
    !locked ||
    (!!env.DOCS_INTERNAL_PASSWORD && passwordMatches(request.headers.get("authorization"), env.DOCS_INTERNAL_PASSWORD))

  if (locked && !internal && pathname === "/") {
    return NextResponse.redirect(new URL("/docs/guide", request.nextUrl))
  }
  if (locked && !internal && !isPublicPath(pathname)) return deny(env.DOCS_INTERNAL_PASSWORD ? 401 : 503)

  const headers = new Headers(request.headers)
  headers.set(ACCESS_HEADER, internal ? "internal" : "public")
  // internal pages never reach a search index; the public guide stays indexable
  const response = { Vary: "Accept", ...(locked && !isPublicPath(pathname) ? NOINDEX : {}) }

  const isPage = pathname === "/docs" || (pathname.startsWith("/docs/") && pathname !== "/docs/search.json")
  if (!isPage || !isMarkdownPreferred(request)) return NextResponse.next({ request: { headers }, headers: response })
  const rest = pathname.slice("/docs".length).replace(/\/$/, "")
  return NextResponse.rewrite(new URL(`/llms.mdx${rest || "/index"}`, request.nextUrl), {
    request: { headers },
    headers: response,
  })
}

export const config = { matcher: ["/((?!_next/).*)"] }
