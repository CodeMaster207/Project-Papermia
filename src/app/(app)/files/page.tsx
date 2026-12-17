"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { ListTable, type Row } from "@/components/ListTable"
import { FileStrip } from "@/components/FileStrip"
import { buildItems, PageViewer } from "@/components/PageViewer"
import { btnDanger, btnGhost, btnSmall, card, Empty, PageTitle, Section, SplitLayout } from "@/components/ui"
import { useMaterialUnits, useMaterialUrls } from "@/lib/blobs"
import { ACCEPT, FORMAT_NAME, formatOf, readDocument, UNIT_NAME, type Unit } from "@/lib/readers"
import { topicStats, useStore } from "@/lib/store"
import type { Kind, Material, Ref } from "@/lib/types"

function FileHeader({ mat }: { mat: Material }) {
  const format = formatOf(mat)
  return (
    <div className="flex items-baseline justify-between gap-2">
      <p className="min-w-0 truncate font-extrabold" title={mat.name}>{mat.name}</p>
      <p className="shrink-0 text-xs font-semibold text-stem-500">
        {FORMAT_NAME[format]} · {mat.pages ?? 1} {UNIT_NAME[format]}{(mat.pages ?? 1) === 1 ? "" : "s"}
      </p>
    </div>
  )
}

/** One file: a header, and a body with its own pager and buttons. */
function FileBody({ mat, kind, url, texts, spot }: { mat: Material; kind: Kind; url: string | undefined; texts: Unit[] | undefined; spot?: Ref }) {
  const { act } = useStore()
  const items = useMemo(() => buildItems([mat], url ? { [mat.id]: url } : {}, texts ? { [mat.id]: texts } : {}), [mat, url, texts])
  const [index, setIndex] = useState(0)
  const [jumped, setJumped] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const pick = useRef<HTMLInputElement>(null)
  // opened from a finding: go to its page once the pages are known
  useEffect(() => {
    if (jumped || !spot || spot.materialId !== mat.id || !items.length) return
    const i = items.findIndex((x) => x.page === spot.page)
    if (i >= 0) setIndex(i)
    setJumped(true)
  }, [jumped, spot, mat.id, items])
  const item = items[Math.min(index, Math.max(0, items.length - 1))]
  return (
    <div className="space-y-3">
      <PageViewer items={items} kind={kind} index={index} onIndex={setIndex} spot={spot?.materialId === mat.id ? spot : undefined} empty="Every page of this file has been left out. Use Restore all below." />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          className={`${btnGhost} ${btnSmall}`}
          disabled={!item || item.whole}
          title={item?.whole ? "A Word document is shown whole. Replace or delete the file instead." : "Leaves this page out of the topic (the file itself is not changed)"}
          onClick={() => item && act.togglePage(mat.id, item.page)}
        >
          Delete page
        </button>
        <div className="flex gap-2">
          <input
            ref={pick}
            type="file"
            accept={ACCEPT}
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0]
              e.target.value = ""
              if (!f) return
              try {
                setProblem(null)
                await act.replaceMaterial(mat.id, f, await readDocument(f))
                setIndex(0)
              } catch (err) {
                setProblem(`${f.name}: ${err instanceof Error ? err.message : "could not be read."}`)
              }
            }}
          />
          <button type="button" className={`${btnGhost} ${btnSmall}`} onClick={() => pick.current?.click()}>Replace</button>
          <button
            type="button"
            className={`${btnDanger} ${btnSmall}`}
            onClick={() => { if (confirm(`Delete ${mat.name} from this topic?`)) act.removeMaterial(mat.id) }}
          >
            Delete
          </button>
        </div>
      </div>
      {problem && <p role="alert" className="rounded-xl bg-plum-100 px-3 py-2 text-sm font-semibold text-plum-500">{problem}</p>}
    </div>
  )
}

/** All the files of one kind, side by side. Scroll sideways (or use the arrows) to reach the next file. */
function Group({ topicId, kind, title, spot }: { topicId: string; kind: Kind; title: string; spot?: Ref }) {
  const { state, act } = useStore()
  const mats = useMemo(() => state.materials.filter((m) => m.topicId === topicId && m.kind === kind), [state.materials, topicId, kind])
  const urls = useMaterialUrls(mats.map((m) => ({ id: m.id, v: m.addedAt })))
  const texts = useMaterialUnits(mats.map((m) => ({ id: m.id, v: m.addedAt })))
  const excluded = mats.reduce((n, m) => n + m.excluded.length, 0)

  return (
    <Section title={title}>
      {mats.length === 0 ? (
        <Empty>No files in this topic yet. Add some on the Upload page.</Empty>
      ) : (
        <FileStrip
          start={Math.max(0, mats.findIndex((m) => m.id === spot?.materialId))}
          items={mats.map((m) => ({ key: m.id, title: m.name, header: <FileHeader mat={m} />, body: <FileBody mat={m} kind={kind} url={urls[m.id]} texts={texts[m.id]} spot={spot} /> }))}
        />
      )}
      {excluded > 0 && (
        <p className="mt-2 text-xs font-semibold text-stem-700">
          {excluded} page{excluded === 1 ? "" : "s"} left out of this topic.{" "}
          <button type="button" className="font-bold underline" onClick={() => mats.forEach((m) => act.restorePages(m.id))}>Restore all</button>
        </p>
      )}
    </Section>
  )
}

export default function FilesPage() {
  const { state, ready } = useStore()
  const [sort, setSort] = useState("materials")
  const [selected, setSelected] = useState<string | null>(null)
  const [spot, setSpot] = useState<Ref | null>(null)

  // the analysis links here with ?file=&page=&q=&box= to show a finding in its file
  useEffect(() => {
    if (!ready) return
    const q = new URLSearchParams(window.location.search)
    const mat = state.materials.find((m) => m.id === q.get("file"))
    if (!mat) return
    const box = (q.get("box") ?? "").split(",").map(Number)
    setSelected(mat.topicId)
    setSpot({
      materialId: mat.id, page: Math.max(1, Number(q.get("page")) || 1), quote: q.get("q") || undefined,
      box: box.length === 4 && box.every((n) => Number.isFinite(n)) ? (box as Ref["box"]) : undefined,
    })
    // only once, when the page opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready])

  const rows: Row[] = useMemo(() => {
    const data = state.topics.map((t) => ({ t, s: topicStats(state, t.id) }))
    data.sort((a, b) =>
      sort === "name" ? a.t.name.localeCompare(b.t.name)
      : sort === "date" ? b.t.createdAt.localeCompare(a.t.createdAt)
      : b.s.notesCount + b.s.pypCount - (a.s.notesCount + a.s.pypCount),
    )
    return data.map(({ t, s }) => ({ id: t.id, label: t.name, cells: [s.notesCount, s.pypCount] }))
  }, [state, sort])

  if (!ready) return null
  const topicId = selected && state.topics.some((t) => t.id === selected) ? selected : state.topics[0]?.id ?? null

  return (
    <>
      <PageTitle icon="files" title="Files" sub="Everything you have uploaded, by topic." />
      <SplitLayout
        left={
          <ListTable
            headers={["Number of lecture notes", "Number of Tutorial / PYP papers"]}
            rows={rows}
            selectedId={topicId}
            onSelect={setSelected}
            sort={sort}
            onSort={setSort}
            sortOptions={[{ value: "materials", label: "Number of materials" }, { value: "name", label: "Name" }, { value: "date", label: "Date added" }]}
            empty="No topics yet."
          />
        }
        right={
          topicId ? (
            <div className="space-y-4" key={topicId}>
              {spot && state.materials.some((m) => m.id === spot.materialId && m.topicId === topicId) && (
                <p role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-tomato-100 px-3 py-2 text-sm font-bold text-stem-700">
                  <span>Opened from the analysis{spot.quote || spot.box ? ". The spot is highlighted on page " + spot.page : ", at page " + spot.page}.</span>
                  <button type="button" className="underline" onClick={() => setSpot(null)}>Clear</button>
                </p>
              )}
              <Group topicId={topicId} kind="notes" title="Lecture notes" spot={spot ?? undefined} />
              <Group topicId={topicId} kind="pyp" title="Tutorial / PYP" spot={spot ?? undefined} />
              <section className={`${card} p-4`}>
                <h2 className="font-extrabold underline decoration-tomato-300 decoration-4 underline-offset-4">Details:</h2>
                <p className="mt-2 text-sm font-semibold text-stem-700">
                  How many PYP points relate to the chosen page will show here once the analysis step is connected.
                </p>
              </section>
            </div>
          ) : null
        }
      />
    </>
  )
}
