import { DocsLayout } from "fumadocs-ui/layouts/docs"
import { headers } from "next/headers"
import type { ReactNode } from "react"
import { ACCESS_HEADER } from "@/lib/access"
import { baseOptions } from "@/lib/layout.shared"
import { publicSource, source } from "@/lib/source"

export default async function Layout({ children }: { children: ReactNode }) {
  const internal = (await headers()).get(ACCESS_HEADER) === "internal"
  return (
    <DocsLayout {...baseOptions} tree={(internal ? source : publicSource).getPageTree()}>
      {children}
    </DocsLayout>
  )
}
