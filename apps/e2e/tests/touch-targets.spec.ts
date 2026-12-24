import { devices, expect, type Page, test } from "@playwright/test"
import { DEFAULT_DEMO_PASSWORD, DEMO_SUPER_ADMIN_EMAIL, demoOwnerEmail } from "@ritorno/common/demo"
import { URLS } from "../env"

const MIN = 44

/**
 * Elements allowed under 44px, each with the reason. Keep it short: fix the component instead.
 * - links inside a sentence: WCAG 2.5.8 "inline" exception, the line height is the text's
 * - the skip link: only visible while focused, never tapped
 */
const EXCEPTIONS = [
  { selector: "p a", reason: "link inside a sentence" },
  { selector: "[data-skip-link], a[href='#main']", reason: "skip link, shown on keyboard focus only" },
]

const OWNER_ROUTES = [
  "/",
  "/guests",
  "/guests/new",
  "/guests/import",
  "/messages",
  "/holidays",
  "/offers",
  "/offers/new",
  "/campaigns",
  "/hotel",
  "/team",
  "/feedback",
  "/settings",
  "/qr-codes",
  "/emails",
  "/usage",
  "/activity",
  "/data",
  "/metrics",
]
const ADMIN_ROUTES = ["/audit-log", "/admin/hotels", "/admin/overview", "/admin/billing"]

// 390px wide, touch: the width the shared components size for. The profile only matters for `pointer: coarse`.
test.use({ ...devices["iPhone 14"], defaultBrowserType: "chromium", viewport: { width: 390, height: 844 } })

async function signIn(page: Page, email: string) {
  await page.goto(`${URLS.dashboard}/sign-in`, { waitUntil: "networkidle" })
  await page.getByLabel("Email").fill(email)
  await page.getByLabel("Password", { exact: true }).fill(DEFAULT_DEMO_PASSWORD)
  await page.getByRole("button", { name: "Sign in" }).click()
  await expect(page).not.toHaveURL(/sign-in/)
}

/** Interactive elements whose tappable area (the element plus its hit slop) is under 44px either way. */
async function smallTargets(page: Page): Promise<string[]> {
  return page.evaluate(
    ({ min, exceptions }) => {
      const INTERACTIVE =
        "a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=tab], [role=switch], [role=checkbox], [role=radio], [role=menuitem], [role=link]:not([aria-disabled=true])"
      const small: string[] = []
      for (const el of Array.from(document.querySelectorAll<HTMLElement>(INTERACTIVE))) {
        if (el.matches(exceptions.join(","))) continue
        const style = getComputedStyle(el)
        if (style.visibility === "hidden" || style.display === "none" || el.closest("[inert], [aria-hidden=true]"))
          continue
        const first = el.getBoundingClientRect()
        if (first.width <= 1 || first.height <= 1) continue
        if (first.width >= min - 0.5 && first.height >= min - 0.5) continue
        el.scrollIntoView({ block: "center", inline: "center" })
        const r = el.getBoundingClientRect()
        const vw = document.documentElement.clientWidth
        const vh = window.innerHeight
        const owns = (x: number, y: number) => {
          const top = document.elementFromPoint(Math.min(Math.max(x, 0), vw - 1), Math.min(Math.max(y, 0), vh - 1))
          if (!top) return false
          if (el.contains(top)) return true
          const labels = (el as HTMLInputElement).labels
          return !!labels && Array.from(labels).some((l) => l.contains(top))
        }
        const cx = r.left + r.width / 2
        const cy = r.top + r.height / 2
        const half = min / 2 - 1
        const wide = owns(cx - half, cy) && owns(cx + half, cy)
        const tall = owns(cx, cy - half) && owns(cx, cy + half)
        if (wide && tall) continue
        const label = (el.getAttribute("aria-label") ?? el.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 30)
        small.push(`${el.tagName.toLowerCase()} "${label}" ${Math.round(r.width)}x${Math.round(r.height)}`)
      }
      return small
    },
    { min: MIN, exceptions: EXCEPTIONS.map((e) => e.selector) },
  )
}

/** Every route is checked before failing, so one run lists all the offenders. Repeats collapse to one line with a count. */
async function collectSmallTargets(page: Page, routes: string[], into: Record<string, string[]>) {
  for (const route of routes) {
    await page.goto(`${URLS.dashboard}${route}`, { waitUntil: "networkidle" })
    await expect(page.locator("#main")).toBeVisible()
    await record(page, route, into)
  }
}

async function record(page: Page, route: string, into: Record<string, string[]>) {
  const counts = new Map<string, number>()
  for (const t of await smallTargets(page)) counts.set(t, (counts.get(t) ?? 0) + 1)
  if (counts.size) into[route] = [...counts].map(([t, n]) => (n > 1 ? `${t} (x${n})` : t))
}

test("hotel pages have no touch target under 44px", async ({ page }) => {
  test.setTimeout(240_000)
  const found: Record<string, string[]> = {}
  await signIn(page, demoOwnerEmail("dar-zitouna"))
  await collectSmallTargets(page, OWNER_ROUTES, found)

  // The guest page holds the withdraw consent buttons.
  await page.goto(`${URLS.dashboard}/guests`, { waitUntil: "networkidle" })
  await page.locator("#main a[href^='/guests/']:not([href$='/new']):not([href$='/import'])").first().click()
  await page.waitForLoadState("networkidle")
  await record(page, "/guests/[id]", found)
  expect(found, `touch targets under ${MIN}px`).toEqual({})
})

test("admin pages have no touch target under 44px", async ({ page }) => {
  test.setTimeout(120_000)
  const found: Record<string, string[]> = {}
  await signIn(page, DEMO_SUPER_ADMIN_EMAIL)
  await collectSmallTargets(page, ADMIN_ROUTES, found)
  expect(found, `touch targets under ${MIN}px`).toEqual({})
})
