import type { Unit } from "./index"
import { chunkText, decodeLatin, decodeUtf16, openOle, u16, u32 } from "./bytes"
import { MAX_FILE_BYTES, ReadError } from "./zip"

/** Turns Word's raw text into plain text: paragraph marks, table cells, and field codes are handled. */
function clean(raw: string): string {
  let out = ""
  const stack: ("code" | "result")[] = []
  for (const ch of raw) {
    const c = ch.charCodeAt(0)
    if (c === 0x13) { stack.push("code"); continue }
    if (c === 0x14) { if (stack.length) stack[stack.length - 1] = "result"; continue }
    if (c === 0x15) { stack.pop(); continue }
    if (stack.includes("code")) continue
    if (c === 0x0d || c === 0x0b) out += "\n"
    else if (c === 0x07) out += "\t"
    else if (c === 0x0c) out += "\n\n"
    else if (c === 0x1e) out += "-"
    else if (c === 0x09 || c === 0x0a || c >= 0x20) out += ch
  }
  return out.replace(/\t+\n/g, "\n").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n")
}

/** Word 97-2003 (.doc): the main text, read through the piece table. Pictures and formatting are not included. */
export async function readDoc(file: File): Promise<Unit[]> {
  if (file.size > MAX_FILE_BYTES) throw new ReadError("This file is over 50 MB, which is too large to read here.")
  const get = await openOle(file, "Word")
  const w = get("/WordDocument")
  if (!w || w.length < 0x1b0 || u16(w, 0) !== 0xa5ec) throw new ReadError("This Word file is too old to read, or isn't a Word document. Open it in Word and save a copy as .docx.")
  const flags = u16(w, 0x0a)
  if (flags & 0x0100) throw new ReadError("This Word file is password-protected.")
  const table = get(flags & 0x0200 ? "/1Table" : "/0Table")
  if (!table) throw new ReadError("This Word file is damaged: its text index is missing.")

  const ccpText = u32(w, 0x4c)
  const fcClx = u32(w, 0x1a2)
  const lcbClx = u32(w, 0x1a6)
  let pos = fcClx
  const end = Math.min(fcClx + lcbClx, table.length)
  while (pos < end && table[pos] === 1) pos += 3 + u16(table, pos + 1) // skip formatting groups
  if (pos >= end || table[pos] !== 2) throw new ReadError("This Word file is damaged: its text index could not be read.")
  const lcb = u32(table, pos + 1)
  const plc = pos + 5
  const n = Math.floor((lcb - 4) / 12)
  if (n < 1 || plc + lcb > table.length) throw new ReadError("This Word file is damaged: its text index is incomplete.")

  let raw = ""
  for (let i = 0; i < n; i++) {
    const cpStart = u32(table, plc + 4 * i)
    if (cpStart >= ccpText) break
    const cpEnd = Math.min(u32(table, plc + 4 * (i + 1)), ccpText)
    const len = cpEnd - cpStart
    const fc = u32(table, plc + 4 * (n + 1) + 8 * i + 2)
    if (fc & 0x40000000) {
      const at = (fc & 0x3fffffff) >>> 1
      raw += decodeLatin(w.subarray(at, at + len))
    } else {
      raw += decodeUtf16(w.subarray(fc, fc + len * 2))
    }
  }
  const units = chunkText(clean(raw))
  if (!units.length) throw new ReadError("No text was found in this file.")
  return units
}
