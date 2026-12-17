import type { Unit } from "./index"
import { MAX_FILE_BYTES, ReadError } from "./zip"

const CHUNK = 2000

async function readText(file: File) {
  if (file.size > MAX_FILE_BYTES) throw new ReadError("This file is over 50 MB, which is too large to read here.")
  return (await file.text()).replace(/^\uFEFF/, "")
}

/** Splits long text into units at headings first, then at paragraph breaks near CHUNK characters. */
function splitMarkdown(text: string): Unit[] {
  const units: Unit[] = []
  let label = "Start"
  let buf: string[] = []
  let fence = false
  const flush = () => {
    const body = buf.join("\n").trim()
    buf = []
    if (!body) return
    if (body.length <= CHUNK * 1.5) return void units.push({ label, text: body })
    let part = 1
    let cur = ""
    for (const para of body.split(/\n{2,}/)) {
      if (cur && cur.length + para.length > CHUNK) {
        units.push({ label: `${label} (${part++})`, text: cur.trim() })
        cur = ""
      }
      cur += para + "\n\n"
    }
    if (cur.trim()) units.push({ label: part > 1 ? `${label} (${part})` : label, text: cur.trim() })
  }
  for (const line of text.split(/\r?\n/)) {
    if (/^\s*(```|~~~)/.test(line)) fence = !fence
    const h = !fence && /^(#{1,2})\s+(.+?)\s*#*\s*$/.exec(line)
    if (h) {
      flush()
      label = h[2].slice(0, 80)
    }
    buf.push(line)
  }
  flush()
  return units
}

export async function readMarkdown(file: File): Promise<Unit[]> {
  return splitMarkdown(await readText(file))
}

type Cell = { cell_type?: string; source?: string | string[]; outputs?: { output_type?: string; text?: string | string[]; data?: Record<string, string | string[]> }[] }

const join = (s: string | string[] | undefined) => (Array.isArray(s) ? s.join("") : s ?? "")

/** A Jupyter notebook: markdown cells, code, and plain-text outputs. Images and other binary outputs are skipped. */
export async function readIpynb(file: File): Promise<Unit[]> {
  let nb: { cells?: Cell[] }
  try {
    nb = JSON.parse(await readText(file))
  } catch {
    throw new ReadError("This notebook could not be opened. It may be damaged.")
  }
  if (!Array.isArray(nb.cells)) throw new ReadError("This doesn't look like a Jupyter notebook.")
  const units: Unit[] = []
  let heading = "Notebook"
  let buf: string[] = []
  const flush = () => {
    const body = buf.join("\n\n").trim()
    buf = []
    if (!body) return
    for (const u of splitMarkdown(body)) units.push({ label: u.label === "Start" ? heading : `${heading}: ${u.label}`, text: u.text })
  }
  for (const c of nb.cells) {
    const src = join(c.source).trim()
    if (c.cell_type === "markdown") {
      const h = /^#{1,2}\s+(.+)/m.exec(src)
      if (h) {
        flush()
        heading = h[1].trim().slice(0, 80)
      }
      buf.push(src)
    } else if (c.cell_type === "code" && src) {
      let block = "```\n" + src + "\n```"
      const out = (c.outputs ?? [])
        .map((o) => join(o.text) || join(o.data?.["text/plain"]))
        .join("\n")
        .trim()
      if (out) block += "\nOutput:\n" + out.slice(0, 1500)
      buf.push(block)
    }
  }
  flush()
  return units
}
