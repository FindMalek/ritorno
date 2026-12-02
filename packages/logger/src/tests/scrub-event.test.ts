import { expect, test } from "bun:test"
import { scrubEvent, sentryOptions } from "../scrub-event"

test("an error report loses the query params and any phone or email before it leaves", () => {
  const event = scrubEvent({
    type: undefined,
    exception: {
      values: [
        { type: "Error", value: 'Failed query: insert into "guests"\nparams: hotel-1,Amel Ben Salah,+21620123456' },
        { type: "PostgresError", value: "Key (hotel_id, phone_e164)=(hotel-1, +216 20 123 456) already exists." },
      ],
    },
    extra: { guest: { phone: "+21620123456", email: "amel@example.test" } },
    request: {
      url: "/rpc/guests/create",
      headers: { cookie: "session=secret-cookie" },
      cookies: { session: "secret-cookie" },
    },
  })

  const sent = JSON.stringify(event)
  expect(sent).toContain('Failed query: insert into \\"guests\\"')
  expect(sent).not.toContain("Amel")
  expect(sent).not.toContain("123")
  expect(sent).not.toContain("secret-cookie")
})

test("the url query, user, tags and contexts lose guest data", () => {
  const sent = JSON.stringify(
    scrubEvent({
      request: { url: "https://app.test/guests?email=amel@example.test" },
      user: { id: "u1", email: "amel@example.test", ip_address: "10.0.0.1" },
      tags: { job: "birthday", email: "amel@example.test" },
      contexts: { guest: { phone: "+21620123456" } },
    }),
  )
  expect(sent).toContain("https://app.test/guests")
  expect(sent).toContain("birthday")
  for (const leaked of ["amel", "10.0.0.1", "123", "u1"]) expect(sent).not.toContain(leaked)
})

test("every sentry init scrubs events and transactions and keeps default pii off", () => {
  const options = sentryOptions("https://key@errors.test/1", "staging")
  expect(options).toMatchObject({ environment: "staging", sendDefaultPii: false })
  expect(options.beforeSend).toBe(scrubEvent)
  expect(options.beforeSendTransaction).toBe(scrubEvent)
})
