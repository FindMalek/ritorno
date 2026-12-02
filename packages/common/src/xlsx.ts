import { Unzip, UnzipInflate, UnzipPassThrough } from "fflate"

/** Inflated bytes of all parts together: the size a zip declares is the attacker's to choose, so this counts real output. */
const MAX_INFLATED_BYTES = 40_000_000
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
  [...xml.replace(/<rPh[\s\S]*?<\/rPh>/g, "").matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)]
    .map((match) => decode(match[1] ?? ""))
    .join("")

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

const WANTED = /^xl\/(worksheets\/[^/]+\.xml|sharedStrings\.xml|styles\.xml|workbook\.xml|_rels\/workbook\.xml\.rels)$/

/** The wanted parts of the zip, inflated in a stream that stops as soon as the real output passes the cap. */
function unzipParts(bytes: Uint8Array): Record<string, Uint8Array> {
  const chunks: Record<string, Uint8Array[]> = {}
  let total = 0
  const unzip = new Unzip()
  unzip.register(UnzipInflate)
  unzip.register(UnzipPassThrough)
  unzip.onfile = (file) => {
    if (!WANTED.test(file.name)) return
    const list: Uint8Array[] = []
    chunks[file.name] = list
    file.ondata = (error, chunk) => {
      if (error) throw error
      total += chunk.length
      if (total > MAX_INFLATED_BYTES) {
        file.terminate()
        throw new Error("Too big")
      }
      list.push(chunk)
    }
    file.start()
  }
  unzip.push(bytes, true)
  return Object.fromEntries(
    Object.entries(chunks).map(([name, list]) => {
      const out = new Uint8Array(list.reduce((sum, chunk) => sum + chunk.length, 0))
      let at = 0
      for (const chunk of list) {
        out.set(chunk, at)
        at += chunk.length
      }
      return [name, out]
    }),
  )
}

/** The first visible sheet in the order of `workbook.xml`, not the lowest `sheetN.xml` file name. */
function firstSheet(files: Record<string, Uint8Array>, text: (name: string) => string): string | undefined {
  const targets = new Map(
    [...text("xl/_rels/workbook.xml.rels").matchAll(/<Relationship\s[^>]*>/g)].map((match) => [
      /\bId="([^"]*)"/.exec(match[0])?.[1],
      /\bTarget="([^"]*)"/.exec(match[0])?.[1],
    ]),
  )
  for (const match of text("xl/workbook.xml").matchAll(/<sheet\s[^>]*>/g)) {
    if (/\bstate="(hidden|veryHidden)"/.test(match[0])) continue
    const target = targets.get(/\br:id="([^"]*)"/.exec(match[0])?.[1])
    const name = target?.startsWith("/") ? target.slice(1) : target && `xl/${target}`
    if (name && files[name]) return name
  }
  return Object.keys(files).find((name) => name.startsWith("xl/worksheets/"))
}

/**
 * The first visible sheet of an .xlsx file as rows of text: shared and inline strings, numbers, dates as YYYY-MM-DD and
 * merged cells (only their top left cell holds a value). Throws on anything that is not a workbook or inflates too big.
 */
export function parseXlsx(bytes: Uint8Array): string[][] {
  let files: Record<string, Uint8Array>
  try {
    files = unzipParts(bytes)
  } catch {
    throw new Error("Not a workbook")
  }
  const text = (name: string) => (files[name] ? new TextDecoder().decode(files[name]) : "")
  const sheet = firstSheet(files, text)
  if (!sheet) throw new Error("Not a workbook")

  const shared = [...text("xl/sharedStrings.xml").matchAll(/<si(?:\s[^>]*)?>([\s\S]*?)<\/si>/g)].map((m) =>
    textOf(m[1] ?? ""),
  )
  const dates = dateStyles(text("xl/styles.xml"))
  const rows: string[][] = []
  for (const rowMatch of text(sheet).matchAll(/<row(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    if (rows.length >= MAX_ROWS) break
    const attrs = /\br="(\d+)"/.exec(rowMatch[1] ?? "")
    const at = attrs ? Number(attrs[1]) - 1 : rows.length
    while (rows.length < at && rows.length < MAX_ROWS) rows.push([])
    const row: string[] = []
    let next = 0
    for (const cellMatch of (rowMatch[2] ?? "").matchAll(/<c(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/c>)/g)) {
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
