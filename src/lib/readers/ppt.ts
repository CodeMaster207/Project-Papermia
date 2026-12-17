import type { Unit } from "./index"
import { decodeLatin, decodeUtf16, openOle, u16, u32 } from "./bytes"
import { MAX_FILE_BYTES, ReadError } from "./zip"

const TEXT_CHARS = 4000
const TEXT_BYTES = 4008
const SLIDE_LIST = 4080
const SLIDE_PERSIST = 1011
const SLIDE = 1006

/** Calls fn for each record in [start, end). Returning false stops it descending into a container. */
function walk(b: Uint8Array, start: number, end: number, fn: (type: number, inst: number, at: number, len: number) => boolean | void) {
  let p = start
  while (p + 8 <= end) {
    const verInst = u16(b, p)
    const type = u16(b, p + 2)
    const len = u32(b, p + 4)
    const at = p + 8
    if (at + len > end) return
    if (fn(type, verInst >> 4, at, len) !== false && (verInst & 0xf) === 0xf) walk(b, at, at + len, fn)
    p = at + len
  }
}

function atomText(b: Uint8Array, type: number, at: number, len: number): string {
  const raw = type === TEXT_CHARS ? decodeUtf16(b.subarray(at, at + len)) : decodeLatin(b.subarray(at, at + len))
  return raw.replace(/[\r\v]/g, "\n").replace(/[\u0000-\u0008\u000c-\u001f]/g, "").trim()
}

/** PowerPoint 97-2003 (.ppt): the text on each slide. Pictures, charts and speaker notes are not included. */
export async function readPpt(file: File): Promise<Unit[]> {
  if (file.size > MAX_FILE_BYTES) throw new ReadError("This file is over 50 MB, which is too large to read here.")
  const get = await openOle(file, "PowerPoint")
  const s = get("/PowerPoint Document")
  if (!s) throw new ReadError("This doesn't look like a PowerPoint 97-2003 file. Open it in PowerPoint and save a copy as .pptx.")
  if (get("/EncryptedSummary")) throw new ReadError("This PowerPoint file is password-protected.")

  const listed: string[][] = [] // text from the slide list, one entry per slide in order
  const boxes: string[][] = [] // text boxes found inside each slide itself
  walk(s, 0, s.length, (type, inst, at, len) => {
    if (type === SLIDE_LIST && inst === 0) {
      walk(s, at, at + len, (t, _i, a, l) => {
        if (t === SLIDE_PERSIST) listed.push([])
        else if ((t === TEXT_CHARS || t === TEXT_BYTES) && listed.length) {
          const text = atomText(s, t, a, l)
          if (text) listed[listed.length - 1].push(text)
        }
      })
      return false
    }
    if (type === SLIDE) {
      const found: string[] = []
      walk(s, at, at + len, (t, _i, a, l) => {
        if (t === TEXT_CHARS || t === TEXT_BYTES) {
          const text = atomText(s, t, a, l)
          if (text) found.push(text)
        }
      })
      boxes.push(found)
      return false
    }
  })

  // a slide's own text boxes line up with the slide list when the counts agree
  const count = Math.max(listed.length, boxes.length)
  const same = listed.length === boxes.length
  const units: Unit[] = []
  for (let i = 0; i < count; i++) {
    const lines = [...(listed[i] ?? []), ...(same || !listed.length ? boxes[i] ?? [] : [])]
    const seen = new Set<string>()
    const text = lines.filter((l) => (seen.has(l) ? false : (seen.add(l), true))).join("\n")
    units.push({ label: `Slide ${i + 1}`, text })
  }
  if (!same && listed.length && boxes.length) {
    const extra = boxes.flat()
    if (extra.length) units.push({ label: "Other text", text: extra.join("\n") })
  }
  if (!units.length) throw new ReadError("No slides were found in this file.")
  return units
}
