import type { Metadata } from "next"
import { notFound } from "next/navigation"

export const metadata: Metadata = { robots: { index: false, follow: false } }

/** Where `/r/<token>` sends a link nobody has, so the answer is the guest not found page with its 404. */
export default function Page() {
  notFound()
}
