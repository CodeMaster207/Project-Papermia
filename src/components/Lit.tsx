"use client"

import { useEffect, useId, useRef } from "react"
import { highlightDom } from "@/lib/highlight"
import { SPOT_RGBA, type Spot, type Tone } from "./PdfPage"

/** Scrolls the scrollable boxes between `el` and `root` (not the whole page) so that `el` sits in the middle of each. */
function centreWithin(el: HTMLElement, root: HTMLElement) {
  const r = el.getBoundingClientRect()
  for (let a: HTMLElement | null = el.parentElement; a; a = a === root ? null : a.parentElement) {
    const cs = getComputedStyle(a)
    const box = a.getBoundingClientRect()
    if (a.scrollHeight > a.clientHeight + 2 && /auto|scroll/.test(cs.overflowY)) a.scrollTop += r.top - box.top - a.clientHeight / 2 + r.height / 2
    if (a.scrollWidth > a.clientWidth + 2 && /auto|scroll/.test(cs.overflowX)) a.scrollLeft += r.left - box.left - a.clientWidth / 2 + r.width / 2
  }
}

/** Highlights a quote inside whatever a viewer draws (slides, Word pages, grids, Markdown), once it has appeared. */
export function Lit({ quote, tone, onSpot, again, children }: { quote?: string; tone: Tone; onSpot: (s: Spot) => void; /** Changes when the frame is resized, so the spot is brought back into view */ again?: unknown; children: React.ReactNode }) {
  const root = useRef<HTMLDivElement>(null)
  const name = `pm${useId().replace(/\W/g, "")}`
  const report = useRef(onSpot)
  report.current = onSpot

  useEffect(() => {
    const el = root.current
    if (!el || !quote) {
      report.current("none")
      return
    }
    let timer: number | undefined
    const run = () => {
      const hit = highlightDom(el, quote, name)
      report.current(hit ? "found" : "missing")
      // drawing settles after every change of the content, so the spot is brought back into view each time
      if (hit) centreWithin(hit, el)
    }
    const later = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(run, 250)
    }
    // slides and Word pages are drawn a moment after they mount, so look again whenever the content changes
    const mo = new MutationObserver(later)
    mo.observe(el, { childList: true, subtree: true, characterData: true })
    later()
    return () => {
      window.clearTimeout(timer)
      mo.disconnect()
      if (typeof CSS !== "undefined" && "highlights" in CSS) CSS.highlights.delete(name)
      el.querySelectorAll(`[data-pm-spot="${name}"]`).forEach((e) => e.removeAttribute("data-pm-spot"))
    }
  }, [quote, name, again])

  return (
    <div ref={root} className="size-full">
      <style>{`::highlight(${name}){background-color:${SPOT_RGBA[tone]};color:inherit}[data-pm-spot="${name}"]{background-color:${SPOT_RGBA[tone]};outline:2px solid ${tone === "notes" ? "#ff6347" : "#a3206b"};border-radius:2px}`}</style>
      {children}
    </div>
  )
}
