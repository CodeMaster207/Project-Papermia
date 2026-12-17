import type { Unit } from "./index"
import { all, kids, openZip, readXml } from "./zip"

const CHUNK = 2000

/** Text of one paragraph, with tabs and line breaks kept. */
function paragraphText(p: Element): string {
  let out = ""
  for (const n of all(p, "*")) {
    if (n.localName === "t") out += n.textContent ?? ""
    else if (n.localName === "tab") out += "\t"
    else if (n.localName === "br" || n.localName === "cr") out += "\n"
  }
  return out.trim()
}

function headingLevel(p: Element): number {
  const style = all(p, "pStyle")[0]?.getAttribute("w:val") ?? ""
  const m = style.match(/^(?:Heading|heading)\s?(\d)$/)
  if (m) return Number(m[1])
  return /^Title$/i.test(style) ? 1 : 0
}

/** Word has no pages, so the text is split into sections: at headings, or about every 2000 characters. */
export async function readDocx(file: File): Promise<Unit[]> {
  const zip = await openZip(file)
  const doc = await readXml(zip, "word/document.xml")
  if (!doc) throw new Error("This does not look like a Word (.docx) file.")
  const body = all(doc, "body")[0]
  if (!body) throw new Error("No text was found in this file.")

  const units: Unit[] = []
  let label = ""
  let lines: string[] = []
  let size = 0
  const flush = () => {
    const text = lines.join("\n").trim()
    if (text) units.push({ label: label || `Section ${units.length + 1}`, text })
    lines = []
    size = 0
    label = ""
  }
  const add = (line: string, isHeading: boolean) => {
    if (!line) return
    if (isHeading) { flush(); label = line.slice(0, 50) }
    else if (size > CHUNK) flush()
    lines.push(line)
    size += line.length
  }

  for (const el of Array.from(body.children)) {
    if (el.localName === "p") {
      const lvl = headingLevel(el)
      add(paragraphText(el), lvl >= 1 && lvl <= 2)
    } else if (el.localName === "tbl") {
      for (const row of all(el, "tr")) {
        const cells = kids(row, "tc").map((tc) => all(tc, "p").map(paragraphText).filter(Boolean).join(" "))
        add(cells.join(" | "), false)
      }
    }
  }
  flush()
  if (units.length === 0) throw new Error("No text was found in this file.")
  return units
}
