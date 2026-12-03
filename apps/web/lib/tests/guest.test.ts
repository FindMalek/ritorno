import { expect, test } from "bun:test"
import { parseGuestPath, pickGuestLanguage } from "../guest"

const none = { explicit: null, browser: null, own: null }

test("an unsubscribe link keeps the language the message was written in, whatever the phone says", () => {
  expect(pickGuestLanguage("u", { explicit: null, browser: "fr", own: "ar" })).toBe("ar")
})

test("an invalid link falls back to `?lang`, then the phone, then English", () => {
  expect(pickGuestLanguage("u", { ...none, explicit: "ar", browser: "fr" })).toBe("ar")
  expect(pickGuestLanguage("s", { ...none, browser: "fr" })).toBe("fr")
  expect(pickGuestLanguage("o", none)).toBe("en")
})

test("a survey or offer link follows `?lang` before the guest's own language", () => {
  expect(pickGuestLanguage("s", { explicit: "fr", browser: "ar", own: "en" })).toBe("fr")
  expect(pickGuestLanguage("o", { explicit: null, browser: "ar", own: "en" })).toBe("en")
})

test("the QR page asks the phone before the hotel", () => {
  expect(pickGuestLanguage("h", { explicit: null, browser: "ar", own: "fr" })).toBe("ar")
  expect(pickGuestLanguage("h", { ...none, own: "fr" })).toBe("fr")
})

test("a guest path names its kind and its token, and nothing else is a guest page", () => {
  expect(parseGuestPath("/o/abc.def")).toEqual({ kind: "o", segment: "abc.def" })
  expect(parseGuestPath("/fr/privacy")).toEqual({ kind: null, segment: null })
})
