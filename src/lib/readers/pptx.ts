import type { Unit } from "./index"
import { all, openZip, readRels, readXml, resolvePath } from "./zip"

/** The text of each paragraph (a:p) under a node, one per line. */
function paragraphs(root: Element | Document): string[] {
  return all(root, "p")
    .flatMap((p) => {
      let text = ""
      // a line break (a:br) inside a paragraph is a new line, not a join
      for (const n of Array.from(p.getElementsByTagName("*"))) {
        if (n.localName === "t") text += n.textContent ?? ""
        else if (n.localName === "br") text += "\n"
      }
      return text.split("\n").map((l) => l.trim())
    })
    .filter(Boolean)
}

export async function readPptx(file: File): Promise<Unit[]> {
  const zip = await openZip(file)
  const pres = await readXml(zip, "ppt/presentation.xml")
  if (!pres) throw new Error("This does not look like a PowerPoint (.pptx) file.")

  // slide order comes from presentation.xml, not from the file names
  const rels = await readRels(zip, "ppt/_rels/presentation.xml.rels")
  let slidePaths = all(pres, "sldId")
    .map((s) => rels.get(s.getAttribute("r:id") ?? ""))
    .filter((t): t is string => !!t)
    .map((t) => resolvePath("ppt", t))
  if (slidePaths.length === 0) {
    slidePaths = Object.keys(zip.files)
      .filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
      .sort((a, b) => Number(a.match(/\d+/)![0]) - Number(b.match(/\d+/)![0]))
  }

  const units: Unit[] = []
  for (const [i, path] of slidePaths.entries()) {
    const slide = await readXml(zip, path)
    if (!slide) continue
    const lines = paragraphs(slide)

    // speaker notes live in a separate part linked from the slide
    const slideRels = await readRels(zip, path.replace(/([^/]+)$/, "_rels/$1.rels"))
    const notesRel = [...slideRels.values()].find((t) => t.includes("notesSlide"))
    if (notesRel) {
      const notes = await readXml(zip, resolvePath(path.slice(0, path.lastIndexOf("/")), notesRel))
      if (notes) {
        const body = all(notes, "sp").filter((sp) => all(sp, "ph").some((ph) => ph.getAttribute("type") === "body"))
        const noteLines = body.flatMap((sp) => paragraphs(sp))
        if (noteLines.length) lines.push("", "Speaker notes:", ...noteLines)
      }
    }
    units.push({ label: `Slide ${i + 1}`, text: lines.join("\n") })
  }
  if (units.length === 0) throw new Error("No slides were found in this file.")
  return units
}
