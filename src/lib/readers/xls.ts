import type { Unit } from "./index"
import { decodeLatin, decodeUtf16, openOle, u16, u32 } from "./bytes"
import { MAX_FILE_BYTES, ReadError } from "./zip"

const MAX_ROWS = 5000

/** Reads strings that may continue into the next record (the shared string table does this). */
class Chunks {
  private ci = 0
  private off = 0
  constructor(private parts: Uint8Array[]) {}
  private cur() { return this.parts[this.ci] }
  get done() { return this.ci >= this.parts.length || (this.ci === this.parts.length - 1 && this.off >= this.cur().length) }
  u8() {
    while (this.ci < this.parts.length && this.off >= this.cur().length) { this.ci++; this.off = 0 }
    if (this.ci >= this.parts.length) throw new RangeError("end of data")
    return this.cur()[this.off++]
  }
  u16() { return this.u8() | (this.u8() << 8) }
  u32() { return (this.u16() | (this.u16() << 16)) >>> 0 }
  skip(n: number) { while (n-- > 0) this.u8() }
  chars(n: number, wide: boolean) {
    let out = ""
    while (n > 0) {
      if (this.off >= this.cur().length) {
        // the next record starts with a fresh "wide" flag for the rest of this string
        this.ci++
        if (this.ci >= this.parts.length) throw new RangeError("end of data")
        wide = (this.parts[this.ci][0] & 1) === 1
        this.off = 1
        continue
      }
      const size = wide ? 2 : 1
      const take = Math.min(n, Math.floor((this.cur().length - this.off) / size))
      if (take <= 0) { this.off = this.cur().length; continue }
      const slice = this.cur().subarray(this.off, this.off + take * size)
      out += wide ? decodeUtf16(slice) : decodeLatin(slice)
      this.off += take * size
      n -= take
    }
    return out
  }
}

function rk(v: number): number {
  let n: number
  if (v & 2) n = v >> 2
  else {
    const buf = new DataView(new ArrayBuffer(8))
    buf.setUint32(4, (v & 0xfffffffc) >>> 0, true)
    n = buf.getFloat64(0, true)
  }
  return v & 1 ? n / 100 : n
}

const num = (n: number) => String(+n.toPrecision(15))

/** Excel 97-2003 (.xls): the text and numbers in each visible sheet. Dates appear as serial numbers. */
export async function readXls(file: File): Promise<Unit[]> {
  if (file.size > MAX_FILE_BYTES) throw new ReadError("This file is over 50 MB, which is too large to read here.")
  const get = await openOle(file, "Excel")
  const wb = get("/Workbook", "/Book")
  if (!wb) throw new ReadError("This doesn't look like an Excel 97-2003 file. Open it in Excel and save a copy as .xlsx.")

  type Rec = { type: number; at: number; len: number }
  const records: Rec[] = []
  for (let p = 0; p + 4 <= wb.length; ) {
    const len = u16(wb, p + 2)
    if (p + 4 + len > wb.length) break
    records.push({ type: u16(wb, p), at: p + 4, len })
    p += 4 + len
  }
  if (!records.length || records[0].type !== 0x0809) throw new ReadError("This Excel file is too old or damaged to read. Open it in Excel and save a copy as .xlsx.")

  const sheets: { name: string; pos: number; hidden: boolean; kind: number }[] = []
  const sst: string[] = []
  for (let i = 0; i < records.length; i++) {
    const r = records[i]
    if (r.type === 0x002f) throw new ReadError("This Excel file is password-protected.")
    if (r.type === 0x000a) break // end of the workbook-level section
    if (r.type === 0x0085) {
      const pos = u32(wb, r.at)
      const cch = wb[r.at + 6]
      const wide = wb[r.at + 7] & 1
      const raw = wb.subarray(r.at + 8, r.at + 8 + cch * (wide ? 2 : 1))
      sheets.push({ name: wide ? decodeUtf16(raw) : decodeLatin(raw), pos, hidden: wb[r.at + 4] !== 0, kind: wb[r.at + 5] })
    } else if (r.type === 0x00fc) {
      const parts = [wb.subarray(r.at, r.at + r.len)]
      while (records[i + 1]?.type === 0x003c) { i++; parts.push(wb.subarray(records[i].at, records[i].at + records[i].len)) }
      try {
        const c = new Chunks(parts)
        c.skip(4)
        const unique = c.u32()
        for (let k = 0; k < unique && !c.done; k++) {
          const cch = c.u16()
          const flags = c.u8()
          const runs = flags & 8 ? c.u16() : 0
          const ext = flags & 4 ? c.u32() : 0
          sst.push(c.chars(cch, (flags & 1) === 1))
          c.skip(runs * 4 + ext)
        }
      } catch {
        /* a damaged table: keep the strings read so far */
      }
    }
  }

  const byPos = new Map<number, number>()
  records.forEach((r, i) => byPos.set(r.at - 4, i))
  const units: Unit[] = []
  for (const sh of sheets) {
    if (sh.hidden || sh.kind !== 0) continue
    let i = byPos.get(sh.pos)
    if (i === undefined || records[i].type !== 0x0809) continue
    const grid = new Map<number, Map<number, string>>()
    const put = (row: number, col: number, v: string) => {
      if (!v) return
      let r = grid.get(row)
      if (!r) grid.set(row, (r = new Map()))
      r.set(col, v.replace(/[\t\r\n]+/g, " ").trim())
    }
    let depth = 0
    let lastFormula: [number, number] | null = null
    for (; i < records.length; i++) {
      const r = records[i]
      const { at } = r
      if (r.type === 0x0809) depth++
      else if (r.type === 0x000a) { if (--depth <= 0) break }
      else if (depth === 1) {
        const row = u16(wb, at)
        const col = u16(wb, at + 2)
        if (r.type === 0x00fd) put(row, col, sst[u32(wb, at + 6)] ?? "")
        else if (r.type === 0x0203) put(row, col, num(new DataView(wb.buffer, wb.byteOffset + at + 6, 8).getFloat64(0, true)))
        else if (r.type === 0x027e) put(row, col, num(rk(u32(wb, at + 6))))
        else if (r.type === 0x00bd) {
          const last = u16(wb, at + r.len - 2)
          for (let c = col; c <= last; c++) put(row, c, num(rk(u32(wb, at + 4 + (c - col) * 6 + 2))))
        } else if (r.type === 0x0204) {
          const cch = u16(wb, at + 6)
          const wide = wb[at + 8] & 1
          const raw = wb.subarray(at + 9, at + 9 + cch * (wide ? 2 : 1))
          put(row, col, wide ? decodeUtf16(raw) : decodeLatin(raw))
        } else if (r.type === 0x0205) {
          if (wb[at + 7] === 0) put(row, col, wb[at + 6] ? "TRUE" : "FALSE")
        } else if (r.type === 0x0006) {
          if (wb[at + 12] === 0xff && wb[at + 13] === 0xff) {
            if (wb[at + 6] === 0) lastFormula = [row, col] // the text follows in a STRING record
            else if (wb[at + 6] === 1) put(row, col, wb[at + 8] ? "TRUE" : "FALSE")
          } else put(row, col, num(new DataView(wb.buffer, wb.byteOffset + at + 6, 8).getFloat64(0, true)))
        } else if (r.type === 0x0207 && lastFormula) {
          const cch = u16(wb, at)
          const wide = wb[at + 2] & 1
          const raw = wb.subarray(at + 3, at + 3 + cch * (wide ? 2 : 1))
          put(lastFormula[0], lastFormula[1], wide ? decodeUtf16(raw) : decodeLatin(raw))
          lastFormula = null
        }
      }
    }
    const lines: string[] = []
    for (const row of [...grid.keys()].sort((a, b) => a - b)) {
      if (lines.length >= MAX_ROWS) { lines.push(`(only the first ${MAX_ROWS} rows are shown)`); break }
      const cells = grid.get(row)!
      const max = Math.max(...cells.keys())
      lines.push(Array.from({ length: max + 1 }, (_, c) => cells.get(c) ?? "").join("\t"))
    }
    units.push({ label: sh.name, text: lines.join("\n") })
  }
  if (!units.length) throw new ReadError("No sheets were found in this file.")
  return units
}
