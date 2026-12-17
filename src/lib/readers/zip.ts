import JSZip from "jszip"

export class ReadError extends Error {}

export const MAX_FILE_BYTES = 50 * 1024 * 1024
const MAX_ENTRIES = 5000
const MAX_XML_CHARS = 30_000_000

export async function openZip(file: File): Promise<JSZip> {
  if (file.size > MAX_FILE_BYTES) throw new ReadError("This file is over 50 MB, which is too large to read here.")
  let zip: JSZip
  try {
    zip = await JSZip.loadAsync(await file.arrayBuffer())
  } catch {
    throw new ReadError("This file could not be opened. It may be damaged or password-protected.")
  }
  if (Object.keys(zip.files).length > MAX_ENTRIES) throw new ReadError("This file has too many parts to read safely.")
  return zip
}

/** Reads and parses one XML part of an Office file. Returns null when the part does not exist. */
export async function readXml(zip: JSZip, path: string): Promise<Document | null> {
  const entry = zip.file(path)
  if (!entry) return null
  const text = await entry.async("string")
  if (text.length > MAX_XML_CHARS) throw new ReadError("A part of this file is too large to read safely.")
  const doc = new DOMParser().parseFromString(text, "application/xml")
  if (doc.getElementsByTagName("parsererror").length > 0) throw new ReadError("This file contains unreadable content.")
  return doc
}

/** All descendants with this local name, ignoring the namespace prefix. */
export const all = (root: Document | Element, name: string): Element[] =>
  Array.from(root.getElementsByTagNameNS("*", name))

/** Direct children with this local name. */
export const kids = (el: Element, name: string): Element[] =>
  Array.from(el.children).filter((c) => c.localName === name)

/** Resolves a relationship target against the folder of the part that owns it. */
export function resolvePath(baseDir: string, target: string) {
  if (target.startsWith("/")) return target.slice(1)
  const parts = `${baseDir}/${target}`.split("/")
  const out: string[] = []
  for (const p of parts) {
    if (p === "..") out.pop()
    else if (p && p !== ".") out.push(p)
  }
  return out.join("/")
}

/** Reads a .rels part into a map of relationship id to target. */
export async function readRels(zip: JSZip, relsPath: string) {
  const doc = await readXml(zip, relsPath)
  const map = new Map<string, string>()
  if (doc) for (const r of all(doc, "Relationship")) map.set(r.getAttribute("Id") ?? "", r.getAttribute("Target") ?? "")
  return map
}
