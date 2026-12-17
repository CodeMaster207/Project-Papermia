"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { Icon } from "@/components/Icon"
import { ListTable, type Row } from "@/components/ListTable"
import { FileStrip } from "@/components/FileStrip"
import { PageViewer, stagedItems } from "@/components/PageViewer"
import { btnGhost, btnPrimary, card, PageTitle } from "@/components/ui"
import { ACCEPT, FORMAT_NAME, readDocument, UNIT_NAME } from "@/lib/readers"
import { topicStats, useStore, type Staged } from "@/lib/store"
import type { Kind } from "@/lib/types"

type StagedFile = Staged & { url: string }

function useStaged() {
  const [list, setList] = useState<StagedFile[]>([])
  const [problems, setProblems] = useState<string[]>([])
  const [reading, setReading] = useState(0)
  const ref = useRef(list)
  ref.current = list
  useEffect(() => () => ref.current.forEach((s) => URL.revokeObjectURL(s.url)), [])

  const add = async (files: FileList | null) => {
    if (!files) return
    const picked = Array.from(files)
    setProblems([])
    setReading((n) => n + picked.length)
    for (const file of picked) {
      try {
        const read = await readDocument(file)
        setList((l) => [...l, { id: crypto.randomUUID(), file, url: URL.createObjectURL(file), ...read }])
      } catch (e) {
        setProblems((p) => [...p, `${file.name}: ${e instanceof Error ? e.message : "could not be read."}`])
      } finally {
        setReading((n) => n - 1)
      }
    }
  }
  const remove = (id: string) => {
    setList((l) => {
      l.filter((s) => s.id === id).forEach((s) => URL.revokeObjectURL(s.url))
      return l.filter((s) => s.id !== id)
    })
  }
  const clear = () => {
    list.forEach((s) => URL.revokeObjectURL(s.url))
    setList([])
    setProblems([])
  }
  return { list, problems, reading, add, remove, clear }
}

function Panel({ kind, title, staged }: { kind: Kind; title: string; staged: ReturnType<typeof useStaged> }) {
  const input = useRef<HTMLInputElement>(null)
  const border = kind === "notes" ? "border-tomato-300" : "border-plum-500"
  const btn =
    kind === "notes"
      ? "border-tomato-500 bg-tomato-100 text-tomato-500 hover:bg-tomato-200"
      : "border-plum-500 bg-plum-100 text-plum-500 hover:bg-plum-100/60"
  return (
    <section className={`rounded-3xl border-2 bg-white p-5 ${border}`}>
      <div className="flex flex-col items-center gap-2 text-center">
        <h2 className="text-lg font-extrabold">{title}</h2>
        <input ref={input} type="file" accept={ACCEPT} multiple hidden onChange={(e) => { staged.add(e.target.files); e.target.value = "" }} />
        <button type="button" onClick={() => input.current?.click()} className={`inline-flex items-center gap-2 rounded-xl border-2 px-5 py-1.5 font-bold ${btn}`}>
          <Icon name="upload" className="size-4" /> Upload
        </button>
        <p className="text-xs font-semibold text-stem-700">PDF, Word, PowerPoint, Excel (new or old), CSV, Markdown, Jupyter notebooks or images. You can pick several.</p>
      </div>

      {staged.problems.length > 0 && (
        <ul role="alert" className="mt-3 space-y-1 rounded-xl bg-plum-100 px-3 py-2 text-sm font-semibold text-plum-500">
          {staged.problems.map((p, i) => <li key={i}>{p}</li>)}
        </ul>
      )}

      <div className="mt-4">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="font-bold">Preview:</h3>
          {staged.list.length > 0 && (
            <button type="button" onClick={staged.clear} className="text-sm font-bold text-stem-700 hover:text-plum-500">
              Clear {staged.list.length} file{staged.list.length === 1 ? "" : "s"}
            </button>
          )}
        </div>
        {staged.reading > 0 && <p role="status" className="mb-2 text-sm font-bold text-stem-700">Reading {staged.reading} file{staged.reading === 1 ? "" : "s"}...</p>}
        {staged.list.length === 0 && <PageViewer items={[]} kind={kind} empty="Chosen files will be previewed here, side by side." />}
      </div>

      {staged.list.length > 0 && (
        <div className="mt-3">
          <FileStrip
            items={staged.list.map((s) => ({
              key: s.id,
              title: s.file.name,
              header: (
                <div className="flex items-start justify-between gap-2 text-sm">
                  <span className="min-w-0">
                    <span className="block truncate font-bold" title={s.file.name}>{s.file.name}</span>
                    <span className="block text-xs font-semibold text-stem-500">
                      {FORMAT_NAME[s.format]} · {s.units.length} {UNIT_NAME[s.format]}{s.units.length === 1 ? "" : "s"}
                    </span>
                    {s.warning && <span className="block text-xs font-semibold text-plum-500">{s.warning}</span>}
                  </span>
                  <button type="button" onClick={() => staged.remove(s.id)} className="shrink-0 text-xs font-bold text-stem-700 hover:text-plum-500" aria-label={`Remove ${s.file.name}`}>Remove</button>
                </div>
              ),
              body: <PageViewer items={stagedItems([s])} kind={kind} />,
            }))}
          />
        </div>
      )}
    </section>
  )
}

export default function UploadPage() {
  const { state, ready, act } = useStore()
  const notes = useStaged()
  const pyp = useStaged()
  const [existing, setExisting] = useState(false)
  const [existingId, setExistingId] = useState("")
  const [name, setName] = useState("")
  const [sort, setSort] = useState("materials")
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  const topicId = existing ? existingId || state.topics[0]?.id || "" : ""

  const rows: Row[] = useMemo(() => {
    const data = state.topics.map((t) => ({ t, s: topicStats(state, t.id) }))
    data.sort((a, b) =>
      sort === "name" ? a.t.name.localeCompare(b.t.name)
      : sort === "date" ? b.t.createdAt.localeCompare(a.t.createdAt)
      : b.s.notesCount + b.s.pypCount - (a.s.notesCount + a.s.pypCount),
    )
    return data.map(({ t, s }) => ({
      id: t.id, label: t.name, cells: [s.notesCount, s.notesPages, s.pypCount, s.pypPages],
    }))
  }, [state, sort])

  async function save(): Promise<boolean> {
    if (notes.reading + pyp.reading > 0) { setMsg({ ok: false, text: "Wait for the files to finish reading." }); return false }
    if (notes.list.length + pyp.list.length === 0) { setMsg({ ok: false, text: "Choose at least one file first." }); return false }
    if (existing ? !topicId : !name.trim()) { setMsg({ ok: false, text: existing ? "Pick an existing topic." : "Give the topic a name." }); return false }
    setBusy(true)
    try {
      await act.saveUpload({
        topicId: existing ? topicId : null,
        topicName: name,
        notes: notes.list,
        pyp: pyp.list,
      })
      setMsg({ ok: true, text: `Saved ${notes.list.length + pyp.list.length} file(s).` })
      notes.clear(); pyp.clear()
      return true
    } catch {
      setMsg({ ok: false, text: "Could not save the files in this browser." })
      return false
    } finally {
      setBusy(false)
    }
  }

  async function another() {
    if (notes.list.length + pyp.list.length > 0) { if (!(await save())) return }
    setName(""); setExisting(false); setMsg(null)
  }

  if (!ready) return null
  return (
    <>
      <PageTitle icon="upload" title="Upload" sub="Add lecture notes and past-year papers, one topic at a time." />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-2">
        <Panel kind="notes" title="Upload your lecture notes here!" staged={notes} />
        <Panel kind="pyp" title="Upload your PYP/tutorial questions here!" staged={pyp} />
      </div>

      <section className={`${card} mt-6 flex flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3`}>
        <label className="flex items-center gap-2 font-bold">
          <input type="checkbox" checked={existing} onChange={(e) => setExisting(e.target.checked)} className="size-5 accent-tomato-300" />
          Is an existing topic (add to the topic instead)
        </label>
        {existing ? (
          <select value={topicId} onChange={(e) => setExistingId(e.target.value)} className="min-w-56 font-semibold" aria-label="Existing topic">
            {state.topics.length === 0 && <option value="">No topics yet</option>}
            {state.topics.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        ) : (
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Topic name, e.g. Topic 5: Maclaurin Series" className="min-w-0 flex-1 sm:min-w-72" aria-label="Topic name" />
        )}
        <div className="ml-auto flex items-center gap-3">
          <button type="button" onClick={another} disabled={busy} className={btnGhost} title="Saves what you chose, then clears the form for the next topic">
            Upload another topic! <Icon name="plus" className="size-4" />
          </button>
          <button type="button" onClick={save} disabled={busy} className={btnPrimary}>Save topic</button>
        </div>
        {msg && (
          <p role="status" className={`basis-full rounded-xl px-3 py-2 text-sm font-semibold ${msg.ok ? "bg-vine-100 text-vine-700" : "bg-plum-100 text-plum-500"}`}>{msg.text}</p>
        )}
      </section>

      <div className="mt-6">
        <ListTable
          headers={["Number of lecture notes", "Total pages", "Number of Tutorial / PYP papers", "Total pages"]}
          rows={rows}
          sort={sort}
          onSort={setSort}
          sortOptions={[{ value: "materials", label: "Number of materials" }, { value: "name", label: "Name" }, { value: "date", label: "Date added" }]}
          empty="No topics yet. Upload some files and give them a topic name."
        />
      </div>
    </>
  )
}
