import { createFromSource } from "fumadocs-core/search/server"
import { headers } from "next/headers"
import { ACCESS_HEADER } from "@/lib/access"
import { publicSource, source } from "@/lib/source"

export const dynamic = "force-dynamic"

const full = createFromSource(source)
const guide = createFromSource(publicSource)

/** The proxy marks the request internal once the password checked out; anyone else searches the guide only. */
export async function GET() {
  const internal = (await headers()).get(ACCESS_HEADER) === "internal"
  return (internal ? full : guide).staticGET()
}
