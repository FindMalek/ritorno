import { expect, test } from "bun:test"
import { strToU8, zipSync } from "fflate"
import { guessImportColumns, importTable } from "../guest-import"
import { parseXlsx } from "../xlsx"

const c = (r: string, i: number) => `<c r="${r}" t="s"><v>${i}</v></c>`
const sheetXml = (rows: string) => `<worksheet><sheetData>${rows}</sheetData></worksheet>`
const book = (sheet: string, shared: string[] = []) =>
  zipSync({
    "xl/worksheets/sheet1.xml": strToU8(sheetXml(sheet)),
    "xl/sharedStrings.xml": strToU8(`<sst>${shared.map((s) => `<si>${s}</si>`).join("")}</sst>`),
    "xl/styles.xml": strToU8(
      '<styleSheet><cellXfs count="2"><xf numFmtId="0"/><xf numFmtId="14"/></cellXfs></styleSheet>',
    ),
  })
const label = (n: number) => `Column ${n}`

test("a title row, a gap column, entities and a date cell are read and keep their sheet lines", () => {
  const bytes = book(
    `<row r="1">${c("A1", 0)}<c r="B1" t="s"><v>5</v></c></row>
     <row r="3">${c("A3", 1)}${c("B3", 2)}${c("D3", 3)}</row>
     <row r="4">${c("A4", 4)}<c r="B4"><v>21620123456</v></c><c r="D4" s="1"><v>46235</v></c></row>`,
    ["<t>Guests July</t>", "<t>Nom</t>", "<t>Téléphone</t>", "<t>Départ</t>", "<t>Amel &amp; Co</t>", "<t>2026</t>"],
  )
  const rows = parseXlsx(bytes)
  expect(rows[3]).toEqual(["Amel & Co", "21620123456", "", "2026-08-01"])
  const { table, lines } = importTable(rows, label)
  expect(lines).toEqual([4])
  expect(table[0]).toEqual(["Nom", "Téléphone", "Column 3", "Départ"])
  expect(guessImportColumns(table[0] ?? [], table.slice(1)).mapping).toMatchObject({
    name: 0,
    phone: 1,
    stayCheckOut: 3,
  })
})

test("self closing empty rows do not swallow the next row", () => {
  const rows = parseXlsx(
    book(
      `<row r="1"><c r="A1" t="inlineStr"><is><t>Nom</t></is></c></row><row r="2"/>
       <row r="3"><c r="A3" t="inlineStr"><is><t>Bob</t></is></c></row><row r="4"><c r="A4" t="inlineStr"><is><t>Eve</t></is></c></row>`,
    ),
  )
  expect(rows.map((row) => row[0] ?? "")).toEqual(["Nom", "", "Bob", "Eve"])
})

test("booleans, numbers, formulas, errors, inline strings and phonetic text read as plain cells", () => {
  const rows = parseXlsx(
    book(
      `<row r="1"><c r="A1" t="b"><v>1</v></c><c r="B1"><v>1</v></c><c r="C1" t="str"><f>A1&amp;B1</f><v>x</v></c><c r="D1" t="e"><v>#N/A</v></c><c r="E1" t="inlineStr"><is><t>in</t></is></c><c r="F1" t="s"><v>0</v></c></row>`,
      ["<r><t>Amel</t></r><rPh><t>アメル</t></rPh>"],
    ),
  )
  expect(rows[0]).toEqual(["TRUE", "1", "x", "", "in", "Amel"])
})

test("the first visible sheet in workbook order is read, not the lowest sheet file", () => {
  const sheet = (value: string) => sheetXml(`<row r="1"><c r="A1" t="inlineStr"><is><t>${value}</t></is></c></row>`)
  const bytes = zipSync({
    "xl/workbook.xml": strToU8(
      '<workbook><sheets><sheet name="Old" sheetId="1" state="hidden" r:id="rId1"/><sheet name="Guests" sheetId="2" r:id="rId2"/><sheet name="Other" sheetId="3" r:id="rId3"/></sheets></workbook>',
    ),
    "xl/_rels/workbook.xml.rels": strToU8(
      '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="worksheets/sheet3.xml"/><Relationship Id="rId3" Target="worksheets/sheet2.xml"/></Relationships>',
    ),
    "xl/worksheets/sheet1.xml": strToU8(sheet("hidden")),
    "xl/worksheets/sheet2.xml": strToU8(sheet("other")),
    "xl/worksheets/sheet3.xml": strToU8(sheet("guests")),
  })
  expect(parseXlsx(bytes)).toEqual([["guests"]])
})

test("a file that is not a workbook is refused", () => {
  expect(() => parseXlsx(strToU8("name,phone"))).toThrow("Not a workbook")
})

test("a small zip that inflates huge is refused, even when its declared size lies", () => {
  const bomb = zipSync({ "xl/worksheets/sheet1.xml": new Uint8Array(60_000_000) })
  expect(bomb.length).toBeLessThan(200_000)
  expect(() => parseXlsx(bomb)).toThrow("Not a workbook")

  const view = new DataView(bomb.buffer, bomb.byteOffset, bomb.byteLength)
  for (let i = 0; i < bomb.length - 28; i++) {
    const signature = view.getUint32(i, true)
    if (signature === 0x04034b50) view.setUint32(i + 22, 10, true)
    if (signature === 0x02014b50) view.setUint32(i + 24, 10, true)
  }
  expect(() => parseXlsx(bomb)).toThrow("Not a workbook")
})
