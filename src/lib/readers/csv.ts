import type { Unit } from "./index"
import { MAX_FILE_BYTES, ReadError } from "./zip"

const ROWS_PER_UNIT = 40
const MAX_ROWS = 20000

function decode(buf: ArrayBuffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buf).replace(/^\uFEFF/, "")
  } catch {
    return new TextDecoder("windows-1252").decode(buf) // older spreadsheet exports
  }
}

/** Reads comma, semicolon or tab separated values, including quoted cells that contain commas or line breaks. */
export function parseCsv(text: string): string[][] {
  const first = text.slice(0, 2000).split(/\r?\n/)[0] ?? ""
  const delim = [",", ";", "\t"].map((d) => [d, first.split(d).length] as const).sort((a, b) => b[1] - a[1])[0][0]
  const rows: string[][] = []
  let row: string[] = []
  let cell = ""
  let quoted = false
  const endCell = () => { row.push(cell); cell = "" }
  const endRow = () => { endCell(); if (row.some((c) => c.trim())) rows.push(row); row = [] }
  for (let i = 0; i < text.length && rows.length < MAX_ROWS; i++) {
    const ch = text[i]
    if (quoted) {
      if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++ } else quoted = false } else cell += ch
    } else if (ch === '"' && !cell) quoted = true
    else if (ch === delim) endCell()
    else if (ch === "\n") endRow()
    else if (ch !== "\r") cell += ch
  }
  if (cell || row.length) endRow()
  return rows
}

/** A CSV is split into groups of rows, each starting with the header row so it makes sense on its own. */
export async function readCsv(file: File): Promise<Unit[]> {
  if (file.size > MAX_FILE_BYTES) throw new ReadError("This file is over 50 MB, which is too large to read here.")
  const rows = parseCsv(decode(await file.arrayBuffer()))
  if (!rows.length) throw new ReadError("No rows were found in this file.")
  const line = (r: string[]) => r.map((c) => c.replace(/[\t\r\n]+/g, " ").trim()).join("\t")
  const [header, ...body] = rows
  if (body.length <= ROWS_PER_UNIT) return [{ label: "All rows", text: rows.map(line).join("\n") }]
  const units: Unit[] = []
  for (let i = 0; i < body.length; i += ROWS_PER_UNIT) {
    const part = body.slice(i, i + ROWS_PER_UNIT)
    units.push({ label: `Rows ${i + 1}-${i + part.length}`, text: [header, ...part].map(line).join("\n") })
  }
  return units
}
