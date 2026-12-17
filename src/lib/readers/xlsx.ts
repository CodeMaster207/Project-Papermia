import type { Unit } from "./index"
import { all, kids, openZip, readRels, readXml, resolvePath } from "./zip"

const MAX_ROWS = 5000

/** "C5" -> column index 2 */
function columnOf(ref: string) {
  const letters = ref.match(/^[A-Z]+/i)?.[0].toUpperCase() ?? "A"
  let n = 0
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64)
  return n - 1
}

export async function readXlsx(file: File): Promise<Unit[]> {
  const zip = await openZip(file)
  const wb = await readXml(zip, "xl/workbook.xml")
  if (!wb) throw new Error("This does not look like an Excel (.xlsx) file.")

  // shared strings: cells store an index into this list
  const sst = await readXml(zip, "xl/sharedStrings.xml")
  const shared = sst ? all(sst, "si").map((si) => all(si, "t").map((t) => t.textContent ?? "").join("")) : []

  const rels = await readRels(zip, "xl/_rels/workbook.xml.rels")
  const units: Unit[] = []
  for (const sheet of all(wb, "sheet")) {
    if (sheet.getAttribute("state") === "hidden" || sheet.getAttribute("state") === "veryHidden") continue
    const name = sheet.getAttribute("name") ?? `Sheet ${units.length + 1}`
    const target = rels.get(sheet.getAttribute("r:id") ?? "")
    if (!target) continue
    const ws = await readXml(zip, resolvePath("xl", target))
    if (!ws) continue

    const lines: string[] = []
    let truncated = false
    for (const row of all(ws, "row")) {
      if (lines.length >= MAX_ROWS) { truncated = true; break }
      const cells: string[] = []
      for (const c of kids(row, "c")) {
        const type = c.getAttribute("t")
        const v = kids(c, "v")[0]?.textContent ?? ""
        let value = v
        // numbers are stored as binary fractions; trim the noise (0.1+0.2 style digits)
        if ((!type || type === "n") && v !== "" && Number.isFinite(Number(v))) value = String(+Number(v).toPrecision(15))
        if (type === "s") value = shared[Number(v)] ?? ""
        else if (type === "inlineStr") value = all(c, "t").map((t) => t.textContent ?? "").join("")
        else if (type === "b") value = v === "1" ? "TRUE" : "FALSE"
        else if (type === "e") value = ""
        const col = columnOf(c.getAttribute("r") ?? "A1")
        while (cells.length < col) cells.push("")
        cells[col] = value.replace(/[\t\r\n]+/g, " ").trim()
      }
      while (cells.length && cells[cells.length - 1] === "") cells.pop()
      if (cells.length) lines.push(cells.join("\t"))
    }
    if (truncated) lines.push(`(only the first ${MAX_ROWS} rows are shown)`)
    units.push({ label: name, text: lines.join("\n") })
  }
  if (units.length === 0) throw new Error("No sheets were found in this file.")
  return units
}
