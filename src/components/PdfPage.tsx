"use client"

import { useEffect, useRef, useState } from "react"
import type { PDFDocumentProxy } from "pdfjs-dist"
import { findQuote, squashChunks } from "@/lib/highlight"
import { loadPdfjs, PDF_WASM } from "@/lib/readers/pdf"

export type Tone = "notes" | "pyp"
export type Spot = "found" | "missing" | "none"

/** The colour of a highlighted spot, shared by every kind of page. */
export const SPOT: Record<Tone, string> = {
  notes: "bg-tomato-300/40 outline-2 outline-tomato-500",
  pyp: "bg-plum-500/30 outline-2 outline-plum-500",
}
export const SPOT_RGBA: Record<Tone, string> = { notes: "rgba(255,99,71,0.4)", pyp: "rgba(163,32,107,0.3)" }

type Rect = { left: number; top: number; width: number; height: number }

/**
 * One page of a PDF, drawn with pdf.js so the spot a finding points at can be highlighted.
 * A page with text is searched for the quote; a scanned page uses the box the model drew, if it drew one.
 */
export function PdfPage({ url, page, quote, box, tone, onSpot, again, maxH }: {
  url: string
  page: number
  quote?: string
  box?: [number, number, number, number]
  tone: Tone
  onSpot?: (s: Spot) => void
  /** Changes when the frame is resized, so the spot is brought back into view */
  again?: unknown
  /** The frame hugs the page and grows with it up to this height (a CSS length). Left out, it fills its parent. */
  maxH?: string
}) {
  const scroller = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [width, setWidth] = useState(0)
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null)
  const [failed, setFailed] = useState(false)
  const [drawn, setDrawn] = useState<{ w: number; h: number; rects: Rect[] } | null>(null)
  const report = useRef(onSpot)
  report.current = onSpot

  useEffect(() => {
    const el = scroller.current
    if (!el) return
    const ro = new ResizeObserver(() => setWidth(Math.floor(el.clientWidth)))
    ro.observe(el)
    setWidth(Math.floor(el.clientWidth))
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    let dead = false
    let destroy: (() => Promise<void>) | null = null
    setDoc(null)
    setFailed(false)
    ;(async () => {
      try {
        const pdfjs = await loadPdfjs()
        const data = new Uint8Array(await (await fetch(url)).arrayBuffer())
        const task = pdfjs.getDocument({ data, wasmUrl: PDF_WASM, verbosity: 0 })
        destroy = () => task.destroy()
        const d = await task.promise
        if (!dead) setDoc(d)
      } catch {
        if (!dead) setFailed(true)
      }
    })()
    return () => {
      dead = true
      destroy?.().catch(() => {})
    }
  }, [url])

  useEffect(() => {
    if (!doc || !width || page < 1 || page > doc.numPages) return
    let dead = false
    let cancel: (() => void) | null = null
    ;(async () => {
      try {
        const pdfjs = await loadPdfjs()
        const p = await doc.getPage(page)
        const css = width / p.getViewport({ scale: 1 }).width
        const view = p.getViewport({ scale: css })
        const dpr = Math.min(2, window.devicePixelRatio || 1)
        const c = canvas.current
        if (!c || dead) return
        c.width = Math.floor(view.width * dpr)
        c.height = Math.floor(view.height * dpr)
        const task = p.render({ canvas: c, viewport: p.getViewport({ scale: css * dpr }) })
        cancel = () => task.cancel()
        await task.promise

        const rects: Rect[] = []
        let found = false
        if (quote) {
          const content = await p.getTextContent()
          const items = content.items.filter((i): i is typeof i & { str: string; transform: number[]; width: number } => "str" in i)
          const { flat, owner, offset } = squashChunks(items.map((i) => i.str))
          const hit = findQuote(flat, quote)
          if (hit) {
            const span = new Map<number, [number, number]>()
            for (let k = hit[0]; k < hit[1]; k++) {
              const cur = span.get(owner[k])
              span.set(owner[k], cur ? [Math.min(cur[0], offset[k]), Math.max(cur[1], offset[k])] : [offset[k], offset[k]])
            }
            for (const [idx, [a, b]] of span) {
              const it = items[idx]
              const len = Math.max(1, it.str.length)
              const t = pdfjs.Util.transform(view.transform, it.transform)
              const h = Math.hypot(t[2], t[3])
              const w = it.width * css
              rects.push({ left: t[4] + (w * a) / len, top: t[5] - h * 0.9, width: Math.max(4, (w * (b + 1 - a)) / len), height: h * 1.15 })
            }
            found = rects.length > 0
          }
        }
        if (dead) return
        setDrawn({ w: view.width, h: view.height, rects })
        report.current?.(found || box ? "found" : quote ? "missing" : "none")
        p.cleanup()
      } catch {
        /* a cancelled draw (another page was asked for) is not an error */
      }
    })()
    return () => {
      dead = true
      cancel?.()
    }
  }, [doc, page, width, quote, box])

  // bring the highlight into view
  useEffect(() => {
    if (!drawn || !scroller.current) return
    const top = box && !drawn.rects.length ? box[1] * drawn.h : Math.min(...drawn.rects.map((r) => r.top), Infinity)
    if (Number.isFinite(top)) scroller.current.scrollTo({ top: Math.max(0, top - 48) })
    else scroller.current.scrollTo({ top: 0 })
  }, [drawn, box, again])

  return (
    <div
      ref={scroller}
      className={`relative overflow-auto bg-stem-900/5 ${maxH ? "" : "size-full"}`}
      style={{ scrollbarGutter: "stable", ...(maxH ? { maxHeight: maxH, minHeight: drawn || failed ? undefined : "8rem" } : {}) }}
    >
      <div className="relative mx-auto bg-white" style={{ width: drawn?.w ?? "100%", height: drawn?.h }}>
        <canvas ref={canvas} className="block" style={{ width: drawn?.w, height: drawn?.h }} />
        {drawn?.rects.map((r, i) => (
          <span key={i} className={`pointer-events-none absolute rounded-sm outline ${SPOT[tone]}`} style={{ left: r.left, top: r.top, width: r.width, height: r.height }} />
        ))}
        {drawn && box && !drawn.rects.length && (
          <span
            className={`pointer-events-none absolute rounded-md outline ${SPOT[tone]}`}
            style={{ left: `${box[0] * 100}%`, top: `${box[1] * 100}%`, width: `${(box[2] - box[0]) * 100}%`, height: `${(box[3] - box[1]) * 100}%` }}
          />
        )}
      </div>
      {!drawn && !failed && <p className="absolute inset-0 grid place-items-center text-sm font-bold text-stem-700">Drawing the page...</p>}
      {failed && <p className="absolute inset-0 grid place-items-center bg-white px-4 text-center text-sm font-semibold text-stem-700">This file could not be opened.</p>}
    </div>
  )
}
