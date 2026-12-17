import { loadPdfjs, PDF_WASM } from "./pdf"

export type PageImage = { mime: "image/jpeg"; data: string }

function toJpeg(canvas: HTMLCanvasElement): PageImage {
  return { mime: "image/jpeg", data: canvas.toDataURL("image/jpeg", 0.8).split(",")[1] }
}

/** Draws the given 1-based pages of a PDF as JPEGs, scaled so the longest side is about maxSide pixels. */
export async function renderPdfPages(blob: Blob, pages: number[], maxSide = 1400): Promise<Map<number, PageImage>> {
  const pdfjs = await loadPdfjs()
  const task = pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()), wasmUrl: PDF_WASM, verbosity: 0 })
  const out = new Map<number, PageImage>()
  try {
    const doc = await task.promise
    for (const n of pages) {
      if (n < 1 || n > doc.numPages) continue
      const page = await doc.getPage(n)
      const base = page.getViewport({ scale: 1 })
      const viewport = page.getViewport({ scale: maxSide / Math.max(base.width, base.height) })
      const canvas = document.createElement("canvas")
      canvas.width = Math.ceil(viewport.width)
      canvas.height = Math.ceil(viewport.height)
      await page.render({ canvas, viewport }).promise
      out.set(n, toJpeg(canvas))
      page.cleanup()
    }
  } finally {
    await task.destroy()
  }
  return out
}

/** Re-encodes a stored picture as a JPEG no larger than maxSide, so requests stay small. */
export async function shrinkImage(blob: Blob, maxSide = 1400): Promise<PageImage> {
  const bmp = await createImageBitmap(blob)
  const k = Math.min(1, maxSide / Math.max(bmp.width, bmp.height))
  const canvas = document.createElement("canvas")
  canvas.width = Math.max(1, Math.round(bmp.width * k))
  canvas.height = Math.max(1, Math.round(bmp.height * k))
  const g = canvas.getContext("2d")!
  g.fillStyle = "#fff"
  g.fillRect(0, 0, canvas.width, canvas.height)
  g.drawImage(bmp, 0, 0, canvas.width, canvas.height)
  bmp.close()
  return toJpeg(canvas)
}
