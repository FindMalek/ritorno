import { unzipSync } from "fflate"

const MAX_PART_BYTES = 30_000_000
const MAX_COLUMNS = 200
const MAX_ROWS = 20_000

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" }
const decode = (text: string) =>
  text.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, entity: string) => {
    if (entity[0] !== "#") return ENTITIES[entity.toLowerCase()] ?? ""
    const code = entity[1]?.toLowerCase() === "x" ? Number.parseInt(entity.slice(2), 16) : Number(entity.slice(1))
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : ""
  })

/** All the `<t>` text of one rich or plain string item. */
const textOf = (xml: string) =>
  [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((match) => decode(match[1] ?? "")).join("")

const BUILT_IN_DATES = new Set([
  14, 15, 16, 17, 18, 19, 20, 21, 22, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 45, 46, 47, 50, 51, 52, 53, 54, 55, 56,
  57, 58,
])

/** Style index to "is a date", read from the number formats of `styles.xml`. */
function dateStyles(xml: string): Set<number> {
  const custom = new Set<number>()
  for (const match of xml.matchAll(/<numFmt\s[^>]*>/g)) {
    const id = /numFmtId="(\d+)"/.exec(match[0])?.[1]
    const code = /formatCode="([^"]*)"/.exec(match[0])?.[1] ?? ""
    const bare = decode(code).replace(/"[^"]*"|\[[^\]]*\]|\\./g, "")
    if (id && /[dmyh]/i.test(bare)) custom.add(Number(id))
  }
  const cellXfs = /<cellXfs[^>]*>([\s\S]*?)<\/cellXfs>/.exec(xml)?.[1] ?? ""
  const dates = new Set<number>()
  for (const [index, xf] of [...cellXfs.matchAll(/<xf\s[^>]*?(?:\/>|>)/g)].entries()) {
    const id = Number(/numFmtId="(\d+)"/.exec(xf[0])?.[1] ?? 0)
    if (BUILT_IN_DATES.has(id) || custom.has(id)) dates.add(index)
  }
  return dates
}

const column = (reference: string) => {
  let index = 0
  for (const char of reference.replace(/[^A-Za-z]/g, "").toUpperCase()) index = index * 26 + char.charCodeAt(0) - 64
  return index - 1
}

function numberText(raw: string, isDate: boolean): string {
  const value = Number(raw)
  if (!Number.isFinite(value)) return raw
  if (isDate && value >= 1)
    return new Date(Date.UTC(1899, 11, 30) + Math.floor(value) * 86_400_000).toISOString().slice(0, 10)
  return Number.isInteger(value) && Math.abs(value) < 1e15 ? String(value) : raw
}

/**
 * The first sheet of an .xlsx file as rows of text: shared and inline strings, numbers, dates as YYYY-MM-DD and
 * merged cells (only their top left cell holds a value). Throws on anything that is not a workbook.
 */
export function parseXlsx(bytes: Uint8Array): string[][] {
  let files: Record<string, Uint8Array>
  try {
    files = unzipSync(bytes, {
      filter: (file) =>
        file.originalSize <= MAX_PART_BYTES &&
        (/^xl\/worksheets\/sheet\d+\.xml$/.test(file.name) ||
          file.name === "xl/sharedStrings.xml" ||
          file.name === "xl/styles.xml"),
    })
  } catch {
    throw new Error("Not a workbook")
  }
  const text = (name: string) => (files[name] ? new TextDecoder().decode(files[name]) : "")
  const sheet = Object.keys(files)
    .filter((name) => name.startsWith("xl/worksheets/"))
    .sort((a, b) => Number(/(\d+)\.xml$/.exec(a)?.[1]) - Number(/(\d+)\.xml$/.exec(b)?.[1]))[0]
  if (!sheet) throw new Error("Not a workbook")

  const shared = [...text("xl/sharedStrings.xml").matchAll(/<si(?:\s[^>]*)?>([\s\S]*?)<\/si>/g)].map((m) =>
    textOf(m[1] ?? ""),
  )
  const dates = dateStyles(text("xl/styles.xml"))
  const rows: string[][] = []
  for (const rowMatch of text(sheet).matchAll(/<row(?:\s[^>]*)?>([\s\S]*?)<\/row>/g)) {
    if (rows.length >= MAX_ROWS) break
    const attrs = /<row\s[^>]*?\br="(\d+)"/.exec(rowMatch[0])
    const at = attrs ? Number(attrs[1]) - 1 : rows.length
    while (rows.length < at && rows.length < MAX_ROWS) rows.push([])
    const row: string[] = []
    let next = 0
    for (const cellMatch of (rowMatch[1] ?? "").matchAll(/<c(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attributes = cellMatch[1] ?? ""
      const ref = /\br="([A-Za-z]+\d*)"/.exec(attributes)?.[1]
      const index = ref ? column(ref) : next
      next = index + 1
      if (index >= MAX_COLUMNS) continue
      const type = /\bt="(\w+)"/.exec(attributes)?.[1]
      const style = Number(/\bs="(\d+)"/.exec(attributes)?.[1] ?? -1)
      const inner = cellMatch[2] ?? ""
      const raw = decode(/<v>([\s\S]*?)<\/v>/.exec(inner)?.[1] ?? "")
      let value = ""
      if (type === "s") value = shared[Number(raw)] ?? ""
      else if (type === "inlineStr") value = textOf(inner)
      else if (type === "b") value = raw === "1" ? "TRUE" : "FALSE"
      else if (type === "str" || type === "e") value = type === "e" ? "" : raw
      else if (raw) value = numberText(raw, dates.has(style))
      while (row.length < index) row.push("")
      row[index] = value
    }
    rows.push(row)
  }
  return rows
}
