import type { DocFormat } from "../types"
import { readDocx } from "./docx"
import { readPdf } from "./pdf"
import { readPptx } from "./pptx"
import { ReadError, MAX_FILE_BYTES } from "./zip"
import { readXlsx } from "./xlsx"
import { readIpynb, readMarkdown } from "./text"
import { readCsv } from "./csv"
import { readDoc } from "./doc"
import { readPpt } from "./ppt"
import { readXls } from "./xls"

export { ReadError }

/** One page, slide, sheet or section of a document, with its text. */
export type Unit = { label: string; text: string }

export type ReadResult = {
  format: DocFormat
  units: Unit[]
  /** Something the user should know, such as a scanned PDF with no selectable text. */
  warning?: string
}

export const ACCEPT = ".pdf,.docx,.pptx,.xlsx,.doc,.ppt,.xls,.csv,.tsv,.md,.markdown,.ipynb,image/*"

export function detectFormat(file: { name: string; type: string }): DocFormat | null {
  const ext = file.name.toLowerCase().split(".").pop() ?? ""
  if (file.type.startsWith("image/")) return "image"
  if (ext === "pdf" || file.type === "application/pdf") return "pdf"
  if (ext === "docx") return "docx"
  if (ext === "pptx") return "pptx"
  if (ext === "xlsx") return "xlsx"
  if (ext === "doc") return "doc"
  if (ext === "ppt") return "ppt"
  if (ext === "xls") return "xls"
  if (ext === "csv" || ext === "tsv") return "csv"
  if (ext === "md" || ext === "markdown") return "md"
  if (ext === "ipynb") return "ipynb"
  return null
}

/** The word used for one unit of each format. */
export const UNIT_NAME: Record<DocFormat, string> = {
  pdf: "page", docx: "section", pptx: "slide", xlsx: "sheet", doc: "section", ppt: "slide", xls: "sheet", csv: "block", md: "section", ipynb: "section", image: "image",
}

export const FORMAT_NAME: Record<DocFormat, string> = {
  pdf: "PDF", docx: "Word", pptx: "PowerPoint", xlsx: "Excel", doc: "Word (old)", ppt: "PowerPoint (old)", xls: "Excel (old)", csv: "CSV", md: "Markdown", ipynb: "Notebook", image: "Image",
}

/** Works out a saved material's format, including older saves that did not record one. */
export function formatOf(m: { format?: DocFormat; mime: string; name: string }): DocFormat {
  return m.format ?? detectFormat({ name: m.name, type: m.mime }) ?? "pdf"
}

export async function readDocument(file: File): Promise<ReadResult> {
  const format = detectFormat(file)
  if (!format) throw new ReadError("This file type isn't supported. Use PDF, Word (.docx), PowerPoint (.pptx), Excel (.xlsx), the older .doc, .ppt and .xls, CSV, Markdown, a Jupyter notebook or an image.")
  if (file.size > MAX_FILE_BYTES) throw new ReadError("This file is over 50 MB, which is too large to read here.")

  try {
    if (format === "image") return { format, units: [{ label: "Image", text: "" }], warning: "Images have no text to read. A model that can read images will look at it during analysis." }
    const units =
      format === "pdf" ? await readPdf(file)
      : format === "docx" ? await readDocx(file)
      : format === "pptx" ? await readPptx(file)
      : format === "xlsx" ? await readXlsx(file)
      : format === "doc" ? await readDoc(file)
      : format === "ppt" ? await readPpt(file)
      : format === "xls" ? await readXls(file)
      : format === "csv" ? await readCsv(file)
      : format === "md" ? await readMarkdown(file)
      : await readIpynb(file)
    const chars = units.reduce((n, u) => n + u.text.length, 0)
    const warning =
      chars < 20 * units.length && format === "pdf"
        ? "Little or no selectable text was found. This looks like a scan. A model that can read images will read it during analysis."
        : chars === 0
          ? "No text was found in this file."
          : undefined
    return { format, units, warning }
  } catch (e) {
    if (e instanceof ReadError) throw e
    throw new ReadError(e instanceof Error && e.message ? e.message : "This file could not be read.")
  }
}
