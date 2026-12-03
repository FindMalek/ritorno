import { expect, test } from "bun:test"
import { Glob } from "bun"
import ar from "../messages/ar.json"
import en from "../messages/en.json"
import fr from "../messages/fr.json"

const APPS = `${import.meta.dir}/../../../../apps`

test("no route has a title written in one language", async () => {
  const literal = /(?:metadata[^=\n]*=|return)\s*\{[^}]*\btitle:\s*["'`]/
  const offenders: string[] = []
  for (const app of ["web", "dashboard"]) {
    for await (const file of new Glob("app/**/page.tsx").scan({ cwd: `${APPS}/${app}` })) {
      if (literal.test(await Bun.file(`${APPS}/${app}/${file}`).text())) offenders.push(`${app}/${file}`)
    }
  }
  expect(offenders).toEqual([])
})

test("page titles and the status page have every string in en, fr and ar", () => {
  for (const namespace of ["titles", "status"] as const) {
    for (const key of Object.keys(en[namespace])) {
      expect(Object.hasOwn(fr[namespace], key)).toBe(true)
      expect(Object.hasOwn(ar[namespace], key)).toBe(true)
    }
  }
})
