import { expect, test } from "@playwright/test"
import { URLS } from "../env"
import { expectLocaleLayout, LOCALES, webUrl } from "../fixtures"

const STATUS_TITLE = { en: "Status", fr: "État du service", ar: "حالة الخدمة" }

for (const locale of LOCALES) {
  test(`the status page reads ${locale}`, async ({ page }) => {
    expect((await page.goto(`${webUrl(locale)}/status`))?.status()).toBe(200)
    await expectLocaleLayout(page, locale)
    await expect(page).toHaveTitle(new RegExp(`^${STATUS_TITLE[locale]}`))
    await expect(page.locator("h1")).toHaveText(STATUS_TITLE[locale])
  })
}

test("a guest page tab carries the hotel name", async ({ page }) => {
  await page.goto(`${URLS.web}/h/dar-zitouna?lang=ar`)
  const hotel = await page.locator("header h1").innerText()
  await expect(page).toHaveTitle(new RegExp(`^${hotel}`))
})

test("a dashboard tab title is translated", async ({ page, context }) => {
  await context.addCookies([{ name: "NEXT_LOCALE", value: "fr", url: URLS.dashboard }])
  await page.goto(`${URLS.dashboard}/sign-in`)
  await expect(page).not.toHaveTitle(/Dashboard|Sign in/)
})
