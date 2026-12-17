"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"
import { Icon } from "./Icon"

/** The header is always shown; the body (the heavy preview) is only drawn once the user has reached the file. */
export type StripItem = { key: string; title: string; header: ReactNode; body: ReactNode }

/**
 * Files side by side: one fills the frame and the others wait off to the right.
 * A file is only drawn once the user has scrolled to it, so a long list stays quick.
 */
export function FileStrip({ items, label = "file", start = 0 }: { items: StripItem[]; label?: string; /** Open at this file instead of the first */ start?: number }) {
  const strip = useRef<HTMLUListElement>(null)
  const first = Math.max(0, Math.min(start, items.length - 1))
  const [active, setActive] = useState(first)
  // the files from the lowest to the highest one visited are drawn; the rest wait until they are reached
  const [seen, setSeen] = useState<[number, number]>([first, first])
  const at = Math.min(active, Math.max(0, items.length - 1))

  useEffect(() => {
    setSeen(([lo, hi]) => [Math.min(lo, at), Math.max(hi, at)])
  }, [at])

  // when opened at a later file, put it in view at once
  useEffect(() => {
    const el = strip.current
    if (el && first > 0) el.scrollTo({ left: first * el.clientWidth, behavior: "instant" })
  }, [first])

  const go = (i: number) => {
    const el = strip.current
    if (!el) return
    const next = Math.max(0, Math.min(items.length - 1, i))
    el.scrollTo({ left: next * el.clientWidth, behavior: "smooth" })
  }

  if (items.length === 0) return null
  const btn = "grid size-8 place-items-center rounded-lg border-2 border-tomato-300 bg-white text-stem-700 hover:bg-tomato-100 disabled:opacity-40"
  return (
    <div className="space-y-2">
      {items.length > 1 && (
        <div className="flex items-center justify-between gap-2">
          <button type="button" className={btn} aria-label={`Previous ${label}`} disabled={at <= 0} onClick={() => go(at - 1)}>
            <Icon name="left" className="size-4" />
          </button>
          <p className="min-w-0 truncate text-center text-xs font-bold text-stem-700" title={items[at].title}>
            {label[0].toUpperCase() + label.slice(1)} {at + 1} of {items.length}
          </p>
          <button type="button" className={btn} aria-label={`Next ${label}`} disabled={at >= items.length - 1} onClick={() => go(at + 1)}>
            <Icon name="right" className="size-4" />
          </button>
        </div>
      )}
      <ul
        ref={strip}
        onScroll={(e) => setActive(Math.round(e.currentTarget.scrollLeft / Math.max(1, e.currentTarget.clientWidth)))}
        className="flex snap-x snap-mandatory items-start overflow-x-auto overflow-y-hidden"
        style={{ scrollbarWidth: "none" }}
      >
        {items.map((it, i) => (
          <li key={it.key} className="w-full min-w-full shrink-0 snap-center snap-always px-0.5" aria-hidden={i !== at} inert={i !== at}>
            <div className="space-y-3 rounded-2xl border-2 border-tomato-200 bg-white p-3">
              {it.header}
              {i >= seen[0] && i <= seen[1] ? it.body : <p className="grid h-40 place-items-center text-sm font-semibold text-stem-500">Scroll here to open this file.</p>}
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}
