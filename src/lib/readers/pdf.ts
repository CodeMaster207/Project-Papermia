import type { Unit } from "./index"
import { MAX_FILE_BYTES, ReadError } from "./zip"

const MAX_PAGES = 2000

/** Where pdf.js finds its image decoders (JBIG2 and JPEG 2000 scans). The files are copied into public/pdfjs. */
export const PDF_WASM = "/pdfjs/wasm/"

/** pdf.js is loaded on demand: it needs the browser and is large. */
export async function loadPdfjs() {
  const pdfjs = await import("pdfjs-dist")
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString()
  return pdfjs
}

export async function readPdf(file: File): Promise<Unit[]> {
  if (file.size > MAX_FILE_BYTES) throw new ReadError("This file is over 50 MB, which is too large to read here.")
  const pdfjs = await loadPdfjs()

  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), wasmUrl: PDF_WASM, verbosity: 0 })
  let doc
  try {
    doc = await task.promise
  } catch (e) {
    const name = (e as { name?: string })?.name
    throw new ReadError(
      name === "PasswordException" ? "This PDF is password-protected." : "This PDF could not be opened. It may be damaged.",
    )
  }
  try {
    const total = Math.min(doc.numPages, MAX_PAGES)
    const units: Unit[] = []
    for (let i = 1; i <= total; i++) {
      const page = await doc.getPage(i)
      const content = await page.getTextContent()
      let text = ""
      for (const item of content.items) {
        if ("str" in item) text += item.str + (item.hasEOL ? "\n" : " ")
      }
      units.push({ label: `Page ${i}`, text: text.replace(/[ \t]+\n/g, "\n").trim() })
      page.cleanup()
    }
    return units
  } finally {
    await task.destroy()
  }
}
