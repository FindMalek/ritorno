import { expect, test } from "bun:test"
import { guideHref } from "@/lib/guide"

test("a guide link is the docs origin plus the section anchor", () => {
  expect(guideHref("https://docs.example.com/")).toBe("https://docs.example.com/docs/guide")
  expect(guideHref("https://docs.example.com", "qr")).toBe(
    "https://docs.example.com/docs/guide/manager#print-your-qr-codes",
  )
})
