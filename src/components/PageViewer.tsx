"use client"

import { useState } from "react"
import type { DocFormat, Kind, Material, Ref } from "@/lib/types"
import { formatOf, UNIT_NAME, type Unit } from "@/lib/readers"
import { Icon } from "./Icon"
import { Empty } from "./ui"
import { Lit } from "./Lit"
import { PdfPage } from "./PdfPage"
import { RichView } from "./RichView"

export type ViewItem = {
  key: string
  materialId: string
  url?: string
  mime: string
  /** 1-based position inside the file: page, slide, sheet or section */
  page: number
  name: string
  /** "Slide 3", "Sheet: Budget" ... */
  unitLabel: string
  /** The extracted text of this part, used when a file is shown as text */
  text?: string
  /** Not a PDF or picture: drawn by RichView */
  textOnly?: boolean
  format: DocFormat
  /** The whole file is one view (Word documents), so single pages can't be removed */
  whole?: boolean
}

const tone: Record<Kind, string> = {
  notes: "border-tomato-300 bg-tomato-50",
  pyp: "border-plum-500 bg-plum-100/40",
}

/** Flattens materials into one scrollable list of pages (skipping excluded pages). */
export function buildItems(materials: Material[], urls: Record<string, string>, texts: Record<string, Unit[]> = {}): ViewItem[] {
  const out: ViewItem[] = []
  for (const m of materials) {
    const total = m.pages ?? 1
    const format = formatOf(m)
    const textOnly = format !== "pdf" && format !== "image"
    if (format === "docx") {
      // a Word document is drawn whole, so it is one view however many sections it was read as
      out.push({
        key: `${m.id}:1`, materialId: m.id, url: urls[m.id], mime: m.mime, page: 1, name: m.name, format, whole: true,
        unitLabel: "Whole document", text: (texts[m.id] ?? []).map((u) => u.text).join("\n\n"), textOnly,
      })
      continue
    }
    for (let p = 1; p <= total; p++) {
      if (m.excluded.includes(p)) continue
      const unit = texts[m.id]?.[p - 1]
      out.push({
        key: `${m.id}:${p}`, materialId: m.id, url: urls[m.id], mime: m.mime, page: p, name: m.name, format,
        unitLabel: unit?.label ?? `${UNIT_NAME[format][0].toUpperCase()}${UNIT_NAME[format].slice(1)} ${p}`,
        text: unit?.text, textOnly,
      })
    }
  }
  return out
}

/** Items for files that have just been chosen and are not saved yet. */
export function stagedItems(list: { id: string; file: File; url: string; format: DocFormat; units: Unit[] }[]): ViewItem[] {
  return list.flatMap((s): ViewItem[] => {
    const textOnly = s.format !== "pdf" && s.format !== "image"
    if (s.format === "docx") {
      return [{
        key: `${s.id}:1`, materialId: s.id, url: s.url, mime: s.file.type, page: 1, name: s.file.name, format: s.format, whole: true,
        unitLabel: "Whole document", text: s.units.map((u) => u.text).join("\n\n"), textOnly,
      }]
    }
    return s.units.map((u, i) => ({
      key: `${s.id}:${i + 1}`, materialId: s.id, url: s.url, mime: s.file.type, page: i + 1, name: s.file.name, format: s.format,
      unitLabel: u.label, text: u.text, textOnly,
    }))
  })
}

export function Pager({ index, total, onIndex }: { index: number; total: number; onIndex: (i: number) => void }) {
  const btn = "grid size-8 place-items-center rounded-lg border-2 border-tomato-300 bg-white text-stem-700 hover:bg-tomato-100 disabled:opacity-40"
  return (
    <div className="flex items-center justify-center gap-2">
      <button type="button" className={btn} aria-label="Previous" disabled={index <= 0} onClick={() => onIndex(index - 1)}>
        <Icon name="left" className="size-4" />
      </button>
      <span className="min-w-16 rounded-lg border-2 border-tomato-200 bg-white px-2 py-0.5 text-center text-sm font-bold">
        {total === 0 ? "0 / 0" : `${index + 1} / ${total}`}
      </span>
      <button type="button" className={btn} aria-label="Next" disabled={index >= total - 1} onClick={() => onIndex(index + 1)}>
        <Icon name="right" className="size-4" />
      </button>
    </div>
  )
}

/** One page of a PDF or image, with a pager that continues into the next document. */
export function PageViewer({
  items, kind, index: controlled, onIndex, empty = "Nothing to preview yet.", spot,
}: {
  items: ViewItem[]
  kind: Kind
  index?: number
  onIndex?: (i: number) => void
  empty?: string
  /** A spot to highlight (a finding of the analysis): shown on its page only */
  spot?: Pick<Ref, "materialId" | "page" | "quote" | "box">
}) {
  const [own, setOwn] = useState(0)
  const index = Math.min(controlled ?? own, Math.max(0, items.length - 1))
  const setIndex = onIndex ?? setOwn
  const item = items[index]

  if (!item) return <Empty>{empty}</Empty>
  const isPdf = item.mime === "application/pdf" || item.name.toLowerCase().endsWith(".pdf")
  // a slide is drawn at its own shape, so the frame fits it (up to the usual height) instead of leaving a gap under it
  const hug = item.format === "pptx" && !!item.url
  const lit = !!spot && spot.materialId === item.materialId && spot.page === item.page
  return (
    <div className="space-y-2">
      <div className={`${hug ? "" : "h-96"} overflow-hidden rounded-2xl border-2 ${tone[kind]}`}>
        {item.textOnly ? (
          <Lit quote={lit ? spot.quote : undefined} tone={kind} onSpot={() => {}}>
            <RichView format={item.format} url={item.url} page={item.page} label={item.unitLabel} text={item.text ?? ""} maxH={hug ? "24rem" : undefined} />
          </Lit>
        ) : isPdf && item.url ? (
          <PdfPage url={item.url} page={item.page} quote={lit ? spot.quote : undefined} box={lit ? spot.box : undefined} tone={kind} />
        ) : !item.url ? (
          <p className="grid h-full place-items-center px-4 text-center text-sm font-semibold text-stem-700">
            No preview available for {item.name}.
          </p>
        ) : item.mime.startsWith("image/") ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={item.url} alt={item.name} className="size-full bg-white object-contain" />
        ) : (
          <p className="grid h-full place-items-center px-4 text-center text-sm font-semibold text-stem-700">
            This file type cannot be previewed.
          </p>
        )}
      </div>
      <Pager index={index} total={items.length} onIndex={setIndex} />
      <p className="truncate text-center text-xs font-semibold text-stem-700" title={item.name}>
        {item.name} · {item.unitLabel}
      </p>
    </div>
  )
}
