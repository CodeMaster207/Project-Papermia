import * as CFB from "cfb"
import { ReadError } from "./zip"

export const u16 = (b: Uint8Array, o: number) => b[o] | (b[o + 1] << 8)
export const u32 = (b: Uint8Array, o: number) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0

const latin = new TextDecoder("windows-1252")
const utf16 = new TextDecoder("utf-16le")
export const decodeLatin = (b: Uint8Array) => latin.decode(b)
export const decodeUtf16 = (b: Uint8Array) => utf16.decode(b)

/** Opens an old-style Office file (an OLE2 container) and returns a way to fetch its streams by name. */
export async function openOle(file: File, what: string) {
  const bytes = new Uint8Array(await file.arrayBuffer())
  let container: CFB.CFB$Container
  try {
    container = CFB.read(bytes, { type: "array" })
  } catch {
    throw new ReadError(`This ${what} file could not be opened. It may be damaged, or it may not be an older Office file.`)
  }
  return (...names: string[]): Uint8Array | null => {
    for (const n of names) {
      const e = CFB.find(container, n)
      if (e?.content) return Uint8Array.from(e.content as ArrayLike<number>)
    }
    return null
  }
}

/** Splits long text into sections of about `size` characters at paragraph breaks. */
export function chunkText(text: string, prefix = "Section", size = 2000): { label: string; text: string }[] {
  const out: { label: string; text: string }[] = []
  let cur = ""
  const push = () => {
    if (cur.trim()) out.push({ label: `${prefix} ${out.length + 1}`, text: cur.trim() })
    cur = ""
  }
  for (const para of text.split(/\n+/)) {
    if (cur && cur.length + para.length > size) push()
    cur += para + "\n"
  }
  push()
  return out
}
