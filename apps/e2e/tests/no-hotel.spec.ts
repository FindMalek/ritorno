import { expect, test } from "@playwright/test"
import { DEFAULT_DEMO_PASSWORD, DEMO_SUPER_ADMIN_EMAIL } from "@ritorno/common/demo"
import { URLS } from "../env"

/** Every page that needs a hotel on screen, with an id where the page takes one. */
const HOTEL_PAGES = [
  "/guests",
  "/guests/new",
  "/guests/import",
  "/guests/x",
  "/guests/x/edit",
  "/redeem",
  "/offers",
  "/offers/new",
  "/offers/x/edit",
  "/campaigns",
  "/campaigns/new",
  "/campaigns/x",
  "/campaigns/x/edit",
  "/messages",
  "/feedback/x",
  "/qr-codes",
  "/activity",
  "/metrics",
  "/emails",
  "/holidays",
  "/usage",
  "/data",
]

test("the app admin with no hotel open gets the picker state on every hotel page", async ({ page }) => {
  await page.goto(`${URLS.dashboard}/sign-in`)
  await page.getByLabel("Email").fill(DEMO_SUPER_ADMIN_EMAIL)
  await page.getByLabel("Password", { exact: true }).fill(DEFAULT_DEMO_PASSWORD)
  await page.getByRole("button", { name: "Sign in" }).click()
  await expect(page).not.toHaveURL(/sign-in/)

  for (const path of HOTEL_PAGES) {
    await page.goto(`${URLS.dashboard}${path}`)
    await expect(page.locator("#main").getByText("Pick a hotel", { exact: true }), path).toBeVisible()
    await expect(page.locator("#main"), path).not.toContainText("Something went wrong")
  }
})
