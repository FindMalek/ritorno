import { expect, test } from "bun:test"
import { strToU8, zipSync } from "fflate"
import { guessImportColumns, importTable } from "../guest-import"
import { parseXlsx } from "../xlsx"

const book = (sheet: string, shared: string[]) =>
  zipSync({
    "xl/worksheets/sheet1.xml": strToU8(`<worksheet><sheetData>${sheet}</sheetData></worksheet>`),
    "xl/sharedStrings.xml": strToU8(`<sst>${shared.map((s) => `<si><t>${s}</t></si>`).join("")}</sst>`),
    "xl/styles.xml": strToU8(
      '<styleSheet><cellXfs count="2"><xf numFmtId="0"/><xf numFmtId="14"/></cellXfs></styleSheet>',
    ),
  })

test("reads strings, numbers, dates and gaps, and a merged title row does not hide the header", () => {
  const bytes = book(
    `<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>5</v></c></row>
     <row r="3"><c r="A3" t="s"><v>1</v></c><c r="B3" t="s"><v>2</v></c><c r="D3" t="s"><v>3</v></c></row>
     <row r="4"><c r="A4" t="s"><v>4</v></c><c r="B4"><v>21620123456</v></c><c r="D4" s="1"><v>46235</v></c></row>`,
    ["Guests July", "Nom", "Téléphone", "Départ", "Amel &amp; Co", "2026"],
  )
  const rows = parseXlsx(bytes)
  expect(rows[3]).toEqual(["Amel & Co", "21620123456", "", "2026-08-01"])
  const { table, lines } = importTable(rows)
  expect(lines).toEqual([4])
  expect(table[0]).toEqual(["Nom", "Téléphone", "Column 3", "Départ"])
  expect(guessImportColumns(table[0] ?? [], table.slice(1)).mapping).toMatchObject({
    name: 0,
    phone: 1,
    stayCheckOut: 3,
  })
})

test("a file that is not a workbook is refused", () => {
  expect(() => parseXlsx(strToU8("name,phone"))).toThrow("Not a workbook")
})
