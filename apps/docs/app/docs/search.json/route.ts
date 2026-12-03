import { createFromSource } from "fumadocs-core/search/server"
import { ACCESS_HEADER } from "@/lib/access"
import { publicSource, source } from "@/lib/source"

export const dynamic = "force-dynamic"

const full = createFromSource(source)
const guide = createFromSource(publicSource)

/** The proxy marks the request internal once the password checked out; anyone else searches the guide only. */
export async function GET(request: Request) {
  const internal = request.headers.get(ACCESS_HEADER) === "internal"
  const res = await (internal ? full : guide).staticGET()
  const headers = new Headers(res.headers)
  headers.set("Cache-Control", "private, no-store")
  return new Response(res.body, { status: res.status, headers })
}
