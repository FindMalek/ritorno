import { expect, test } from "@playwright/test"
import { URLS } from "../env"
import { expectLocaleLayout, LOCALES } from "../fixtures"

test.use({ viewport: { width: 360, height: 800 } })

const BROKEN = ["/u/nope.nope", "/s/nope.nope", "/o/nope.nope", "/r/nope.nope", "/q/nope", "/h/no-such-hotel"]

for (const locale of LOCALES) {
  for (const path of BROKEN) {
    test(`${path} answers 404 in ${locale} with the language switcher`, async ({ page }) => {
      const response = await page.goto(`${URLS.web}${path}?lang=${locale}`)
      expect(response?.status()).toBe(404)
      await expectLocaleLayout(page, locale)
      await expect(page.locator("nav a[hreflang]")).toHaveCount(3)
      if (locale !== "en") {
        const local = await page.locator("h1").innerText()
        await page.goto(`${URLS.web}${path}?lang=en`)
        expect(local).not.toBe(await page.locator("h1").innerText())
      }
    })
  }
}

test("a broken link follows the phone's language when `?lang` is missing", async ({ browser }) => {
  const context = await browser.newContext({ locale: "ar", extraHTTPHeaders: { "accept-language": "ar" } })
  const page = await context.newPage()
  expect((await page.goto(`${URLS.web}/u/nope.nope`))?.status()).toBe(404)
  await expectLocaleLayout(page, "ar")
  await context.close()
})

test("the QR page of a hotel reads Arabic with `dir` on the document", async ({ page }) => {
  expect((await page.goto(`${URLS.web}/h/dar-zitouna?lang=ar`))?.status()).toBe(200)
  await expectLocaleLayout(page, "ar")
})
