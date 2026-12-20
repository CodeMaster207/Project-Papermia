"use client"

import { useEffect, useRef, useState } from "react"
import ReactMarkdown from "react-markdown"
import rehypeKatex from "rehype-katex"
import remarkGfm from "remark-gfm"
import remarkMath from "remark-math"
import "katex/dist/katex.min.css"
import type { DocFormat } from "@/lib/types"

/** Shows a file the way it looks in its own program, as far as a browser can. */

const note = "grid h-full place-items-center px-4 text-center text-sm font-semibold text-stem-700"

async function bytesOf(url: string) {
  const res = await fetch(url)
  return res.arrayBuffer()
}

function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(0)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(() => setW(Math.floor(el.clientWidth)))
    ro.observe(el)
    setW(Math.floor(el.clientWidth))
    return () => ro.disconnect()
  }, [])
  return [ref, w] as const
}

// ---------- PowerPoint: one slide at a time ----------

function Slide({ url, page, text, maxH }: { url: string; page: number; text: string; maxH?: string }) {
  const [box, width] = useWidth()
  const host = useRef<HTMLDivElement>(null)
  const prev = useRef<{ render: (i: number) => void; destroy: () => void } | null>(null)
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading")
  const [count, setCount] = useState(0)

  useEffect(() => {
    if (!width || !host.current) return
    let dead = false
    setState("loading")
    ;(async () => {
      try {
        const { init } = await import("pptx-preview")
        const el = host.current!
        el.innerHTML = ""
        const p = init(el, { width, height: Math.round((width * 9) / 16), mode: "slide" })
        await p.load(await bytesOf(url))
        if (dead) return p.destroy()
        // the library draws into a fixed 16:9 box; make it the deck's real shape so nothing is clipped, and let the frame scroll
        const size = p.pptx as unknown as { width: number; height: number }
        const h = Math.max(1, Math.round((width * size.height) / size.width))
        ;(p.htmlRender as unknown as { options: { viewPort: { height: number } } }).options.viewPort.height = h
        p.wrapper.style.height = `${h}px`
        p.wrapper.style.overflowY = "visible"
        prev.current = { render: (i) => p.renderSingleSlide(i), destroy: () => p.destroy() }
        // a deck the library cannot make sense of loads without error but has nothing to draw
        if (!p.slideCount) throw new Error("no slides")
        setCount(p.slideCount)
        setState("ready")
      } catch {
        if (!dead) setState("failed")
      }
    })()
    return () => {
      dead = true
      prev.current?.destroy()
      prev.current = null
    }
  }, [url, width])

  useEffect(() => {
    if (state !== "ready" || page - 1 >= count) return
    prev.current?.render(page - 1)
    box.current?.scrollTo({ top: 0 })
    // if nothing was drawn (a deck missing the parts the library needs), show the text instead of an empty black frame
    const id = window.setTimeout(() => {
      const wrap = host.current?.querySelector(".pptx-preview-wrapper")
      if (wrap && wrap.childElementCount === 0) setState("failed")
    }, 600)
    return () => window.clearTimeout(id)
  }, [state, page, count, box])

  return (
    <div
      ref={box}
      className={`relative overflow-auto bg-stem-900/5 ${maxH ? "" : "size-full"}`}
      style={maxH ? { maxHeight: maxH, minHeight: state === "ready" ? undefined : "8rem", scrollbarGutter: "stable" } : undefined}
    >
      <div ref={host} className="pptx-host mx-auto" />
      {state === "loading" && <p className="absolute inset-0 grid place-items-center text-sm font-bold text-stem-700">Drawing the slide...</p>}
      {state === "failed" && (
        <div className="absolute inset-0 flex flex-col bg-white">
          <p className="border-b-2 border-tomato-100 bg-tomato-50 px-3 py-1 text-xs font-semibold text-stem-700">This slide could not be drawn, so its text is shown instead.</p>
          <pre className="min-h-0 flex-1 overflow-auto whitespace-pre-wrap break-words px-3 py-2 font-sans text-sm font-semibold">{text.trim() ? text : "No text on this slide."}</pre>
        </div>
      )}
    </div>
  )
}

// ---------- Word: the whole document ----------

function WordDoc({ url }: { url: string }) {
  const [box, width] = useWidth()
  const host = useRef<HTMLDivElement>(null)
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading")

  useEffect(() => {
    if (!width || !host.current) return
    let dead = false
    setState("loading")
    ;(async () => {
      try {
        const { renderAsync } = await import("docx-preview")
        const el = host.current!
        el.innerHTML = ""
        await renderAsync(await bytesOf(url), el, undefined, { inWrapper: true, ignoreWidth: false, breakPages: true, useBase64URL: true })
        if (dead) return
        // shrink the pages to fit the pane
        const page = el.querySelector("section.docx") as HTMLElement | null
        const pageW = page?.offsetWidth ?? 794
        el.style.zoom = String(Math.min(1, (width - 8) / pageW))
        setState("ready")
      } catch {
        if (!dead) setState("failed")
      }
    })()
    return () => { dead = true }
  }, [url, width])

  return (
    <div ref={box} className="relative size-full overflow-auto bg-stem-900/5">
      <div ref={host} className="docx-host" />
      {state === "loading" && <p className="absolute inset-0 grid place-items-center text-sm font-bold text-stem-700">Drawing the document...</p>}
      {state === "failed" && <p className={`absolute inset-0 bg-white ${note}`}>This document could not be drawn.</p>}
    </div>
  )
}

// ---------- Excel and CSV: a grid ----------

const colName = (i: number) => {
  let s = ""
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s
  return s
}

function Grid({ text, startRow, header }: { text: string; startRow: number; header: boolean }) {
  const rows = text.split("\n").map((l) => l.split("\t"))
  const cols = Math.max(1, ...rows.map((r) => r.length))
  const th = "sticky top-0 z-10 border border-tomato-200 bg-tomato-100 px-2 py-1 text-xs font-bold text-stem-700"
  return (
    <table className="w-max min-w-full border-collapse text-sm font-semibold">
      <thead>
        <tr>
          <th className={`${th} left-0 z-20 w-10`} />
          {Array.from({ length: cols }, (_, c) => <th key={c} className={th}>{colName(c)}</th>)}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i} className={header && i === 0 ? "bg-tomato-50 font-extrabold" : ""}>
            <td className="sticky left-0 border border-tomato-200 bg-tomato-100 px-2 py-1 text-center text-xs font-bold text-stem-700">{startRow + i}</td>
            {Array.from({ length: cols }, (_, c) => (
              <td key={c} className={`max-w-72 border border-tomato-100 px-2 py-1 align-top ${/^-?[\d.,]+%?$/.test(r[c] ?? "") ? "text-right tabular-nums" : ""}`}>{r[c] ?? ""}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

// ---------- Markdown and notebooks ----------

function Markdown({ text }: { text: string }) {
  return (
    <div className="md-view px-4 py-3 text-sm font-semibold leading-relaxed [&_pre]:overflow-x-auto [&_table]:block [&_table]:overflow-x-auto">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex]}
        components={{
          // pictures that sit next to the original file are not available here
          img: ({ alt }) => <span className="rounded bg-tomato-100 px-1 text-xs text-stem-700">[image{alt ? `: ${alt}` : ""}]</span>,
          a: ({ href, children }) => <a href={href} target="_blank" rel="noreferrer" className="underline">{children}</a>,
        }}
      >
        {text}
      </ReactMarkdown>
    </div>
  )
}

// ---------- the switch ----------

export function RichView({ format, url, page, label, text, maxH }: { format: DocFormat; url?: string; page: number; label: string; text: string; /** PowerPoint only: the frame hugs the slide up to this height */ maxH?: string }) {
  if (format === "pptx" && url) return <Slide key={url} url={url} page={page} text={text} maxH={maxH} />
  if (format === "docx" && url) return <WordDoc key={url} url={url} />
  if (format === "xlsx" || format === "xls" || format === "csv") {
    return (
      <div className="flex h-full flex-col bg-white">
        <p className="border-b-2 border-tomato-100 px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-stem-500">{format === "csv" ? label : `Sheet: ${label}`}</p>
        <div className="min-h-0 flex-1 overflow-auto">
          {text.trim() ? <Grid text={text} startRow={1} header={format === "csv"} /> : <p className={note}>This sheet is empty.</p>}
        </div>
      </div>
    )
  }
  if (format === "md" || format === "ipynb") {
    return (
      <div className="flex h-full flex-col bg-white">
        <p className="border-b-2 border-tomato-100 px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-stem-500">{label}</p>
        <div className="min-h-0 flex-1 overflow-auto">{text.trim() ? <Markdown text={text} /> : <p className={note}>Nothing here.</p>}</div>
      </div>
    )
  }
  // older Word and PowerPoint files, or anything that could not be drawn: the text only
  const old = format === "doc" || format === "ppt"
  return (
    <div className="flex h-full flex-col bg-white">
      <p className="border-b-2 border-tomato-100 px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-stem-500">{label}</p>
      <pre className="min-h-0 flex-1 overflow-auto whitespace-pre-wrap break-words px-3 py-2 font-sans text-sm font-semibold">
        {text.trim() ? text : "No text on this part."}
      </pre>
      {old && <p className="border-t-2 border-tomato-100 bg-tomato-50 px-3 py-1 text-xs font-semibold text-stem-700">Older file format: only its text can be shown. Save a copy as {format === "doc" ? ".docx" : ".pptx"} to see it in full.</p>}
    </div>
  )
}
