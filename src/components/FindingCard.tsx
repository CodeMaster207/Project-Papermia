"use client"

import Link from "next/link"
import { useState } from "react"
import { useMaterialUnits, useMaterialUrls } from "@/lib/blobs"
import { formatOf } from "@/lib/readers"
import { useStore } from "@/lib/store"
import type { Ref } from "@/lib/types"
import { MathText } from "./MathText"
import { Pager } from "./PageViewer"
import { Lit } from "./Lit"
import { PdfPage, SPOT, type Spot, type Tone } from "./PdfPage"
import { RichView } from "./RichView"

/** A stand-in card with the text of a finding, used when the real page is not available (sample findings, deleted files). */
export function Sheet({ label, text, tone }: { label: string; text: string; tone: Tone }) {
  const hl = tone === "notes" ? "border-tomato-500 bg-tomato-100" : "border-plum-500 bg-plum-100"
  return (
    <div className="rounded-2xl border-2 border-tomato-200 bg-white p-4">
      <p className="mb-2 text-xs font-bold uppercase tracking-wide text-stem-500">{label}</p>
      <p className={`rounded-lg border-2 px-3 py-4 font-semibold ${hl}`}><MathText text={text} /></p>
      <div className="mt-3 space-y-2" aria-hidden>
        <div className="h-2 w-5/6 rounded bg-tomato-100" />
        <div className="h-2 w-2/3 rounded bg-tomato-100" />
        <div className="h-2 w-3/4 rounded bg-tomato-100" />
      </div>
    </div>
  )
}

function ImageSpot({ url, name, box, tone, maxH }: { url: string; name: string; box?: Ref["box"]; tone: Tone; maxH: string }) {
  return (
    <div className="grid place-items-center overflow-auto bg-stem-900/5" style={{ maxHeight: maxH }}>
      <div className="relative max-h-full max-w-full">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={url} alt={name} className="block max-w-full bg-white" style={{ maxHeight: maxH }} />
        {box && (
          <span
            className={`pointer-events-none absolute rounded-md outline ${SPOT[tone]}`}
            style={{ left: `${box[0] * 100}%`, top: `${box[1] * 100}%`, width: `${(box[2] - box[0]) * 100}%`, height: `${(box[3] - box[1]) * 100}%` }}
          />
        )}
      </div>
    </div>
  )
}

/** The real page a finding points at, with the spot highlighted. The pager moves through the rest of the file. */
function RealPage({ target, tone, faint, tall }: { target: Ref; tone: Tone; faint?: boolean; tall?: boolean }) {
  const { state } = useStore()
  const mat = state.materials.find((m) => m.id === target.materialId)!
  const [page, setPage] = useState(target.page)
  const [spot, setSpot] = useState<Spot>("none")
  const urls = useMaterialUrls([{ id: mat.id, v: mat.addedAt }])
  const units = useMaterialUnits([{ id: mat.id, v: mat.addedAt }])[mat.id]
  const format = formatOf(mat)
  const url = urls[mat.id]
  const whole = format === "docx"
  const total = whole ? 1 : Math.max(1, mat.pages ?? 1)
  // pages, slides and pictures hug their own shape (up to a limit); other formats fill a fixed frame
  const fit = format === "pdf" || format === "pptx" || format === "image"
  const maxH = tall ? "34rem" : "18rem"
  const here = page === target.page
  const unit = units?.[page - 1]
  const quote = here ? target.quote : undefined
  const box = here ? target.box : undefined
  const openHref = `/files?file=${encodeURIComponent(mat.id)}&page=${page}${quote ? `&q=${encodeURIComponent(quote)}` : ""}${box ? `&box=${box.map((n) => n.toFixed(3)).join(",")}` : ""}`

  return (
    <div className="space-y-2">
      <div data-frame={tall ? "big" : "small"} className={`${fit ? "" : tall ? "h-[34rem]" : "h-72"} overflow-hidden rounded-2xl border-2 ${tone === "notes" ? "border-tomato-300 bg-tomato-50" : "border-plum-500 bg-plum-100/40"}`}>
        {!url ? (
          <p className="grid h-full min-h-32 place-items-center text-sm font-bold text-stem-700">Opening the file...</p>
        ) : format === "pdf" ? (
          <PdfPage url={url} page={page} quote={quote} box={box} tone={tone} onSpot={setSpot} again={tall} maxH={maxH} />
        ) : format === "image" ? (
          <ImageSpot url={url} name={mat.name} box={box} tone={tone} maxH={maxH} />
        ) : (
          <Lit quote={quote} tone={tone} onSpot={setSpot} again={tall}>
            <RichView
              format={format} url={url} page={page} maxH={maxH}
              label={whole ? "Whole document" : unit?.label ?? `Part ${page}`}
              text={whole ? (units ?? []).map((u) => u.text).join("\n\n") : unit?.text ?? ""}
            />
          </Lit>
        )}
      </div>
      {!faint && (
        <>
          {total > 1 && <Pager index={page - 1} total={total} onIndex={(i) => setPage(i + 1)} />}
          <p className="truncate text-center text-xs font-semibold text-stem-700" title={mat.name}>
            {mat.name} · {whole ? "whole document" : unit?.label ?? `Part ${page}`}
          </p>
          <p className="text-center text-xs font-bold">
            <Link href={openHref} className="underline">Open the whole file at this page</Link>
          </p>
          {!here && (
            <p className="text-center text-xs font-semibold">
              <button type="button" className="underline" onClick={() => setPage(target.page)}>Back to the highlighted page</button>
            </p>
          )}
          {here && spot === "missing" && (
            <p className="text-center text-xs font-semibold text-stem-500">The exact words could not be found on this page, so nothing is highlighted. The text below says what to look for.</p>
          )}
          {here && !quote && !box && format !== "docx" && (
            <p className="text-center text-xs font-semibold text-stem-500">The model did not point at an exact spot on this page.</p>
          )}
        </>
      )}
    </div>
  )
}

type Side = { label: string; text: string; ref?: Ref }

/** A finding's page as in the wireframe: the highlighted page, with the next one peeking in faintly beside it. */
export function FindingCard({ item, next, tone, why }: { item: Side; next?: Side; tone: Tone; /** Said under the text card when there is no real page to show */ why?: string }) {
  const { state } = useStore()
  const [big, setBig] = useState(false)
  const real = (s?: Side) => !!s?.ref && state.materials.some((m) => m.id === s.ref!.materialId)

  if (!real(item)) {
    return (
      <div className="space-y-2">
        <Sheet label={item.label} text={item.text} tone={tone} />
        {why && <p role="note" className="rounded-xl bg-tomato-100 px-3 py-2 text-xs font-bold text-stem-700">{why}</p>}
      </div>
    )
  }
  return (
    <div className="space-y-2">
      <div className={`grid items-start gap-3 ${big ? "grid-cols-[minmax(0,1fr)]" : "grid-cols-[minmax(0,2fr)_minmax(0,1fr)]"}`}>
        <RealPage key={`${item.ref!.materialId}:${item.ref!.page}:${item.ref!.quote ?? ""}`} target={item.ref!} tone={tone} tall={big} />
        {big ? null : real(next) ? (
          <div className="pointer-events-none opacity-50" aria-hidden inert>
            <RealPage key={`${next!.ref!.materialId}:${next!.ref!.page}:${next!.ref!.quote ?? ""}`} target={next!.ref!} tone={tone} faint />
          </div>
        ) : <span />}
      </div>
      <div className="flex justify-end">
        <button type="button" className="text-xs font-bold text-stem-700 underline" onClick={() => setBig(!big)} aria-pressed={big}>
          {big ? "Make the page smaller" : "Make the page larger"}
        </button>
      </div>
      <div className="rounded-xl bg-tomato-50 px-3 py-2">
        <p className="text-xs font-bold uppercase tracking-wide text-stem-500">{item.label}</p>
        <p className="font-semibold"><MathText text={item.text} /></p>
      </div>
    </div>
  )
}
