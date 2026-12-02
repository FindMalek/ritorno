import { afterAll, beforeAll, expect, test } from "bun:test"
import { parseCsv } from "@ritorno/common/csv"
import { guessImportColumns, importTable } from "@ritorno/common/guest-import"
import { parseXlsx } from "@ritorno/common/xlsx"
import { strToU8, zipSync } from "fflate"
import { createTestApp, type TestApp } from "../../testing"

let app: TestApp
beforeAll(async () => {
  app = await createTestApp()
})
afterAll(() => app.close())

const SHEET: string[][] = [
  ["Nom", "Téléphone", "Accepte WhatsApp"],
  ["Amel", "20 123 456", "oui"],
  ["Bad", "12", "non"],
  ["Amel bis", "+216 20 123 456", "non"],
]

const csv = SHEET.map((row) => row.join(";")).join("\r\n")
const xlsx = zipSync({
  "xl/worksheets/sheet1.xml": strToU8(
    `<worksheet><sheetData>${SHEET.map(
      (row, r) =>
        `<row r="${r + 1}">${row.map((_, c) => `<c r="${"ABC"[c]}${r + 1}" t="inlineStr"><is><t>${row[c]}</t></is></c>`).join("")}</row>`,
    ).join("")}</sheetData></worksheet>`,
  ),
})

async function importFile(slug: string, rows: string[][]) {
  const owner = await app.signUp(`${slug}@ritorno.test`)
  const hotelId = await app.createHotel(slug, owner)
  const { client } = await app.joinHotel(owner, hotelId, "owner")
  const { table } = importTable(rows, (n) => `Column ${n}`)
  const { mapping } = guessImportColumns(table[0] ?? [], table.slice(1))
  const cell = (row: string[], index: number) => (index >= 0 ? row[index] : undefined)
  return client.guests.import({
    rows: table.slice(1).map((row, i) => ({
      line: i + 2,
      name: cell(row, mapping.name),
      phone: cell(row, mapping.phone),
      whatsappConsent: cell(row, mapping.whatsappConsent),
    })),
    defaultLanguage: "fr",
    confirmConsent: true,
  })
}

test("the same rows from a csv and from an xlsx give the same import result", async () => {
  const fromCsv = await importFile("import-csv", parseCsv(csv))
  const fromXlsx = await importFile("import-xlsx", parseXlsx(xlsx))
  expect(fromXlsx).toEqual(fromCsv)
  expect(fromCsv).toMatchObject({ created: 1, merged: 1, errors: [{ line: 3 }] })
})
