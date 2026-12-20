import { askJson, extractJson, listOf, str } from "./ask"
import type { Part } from "./ai-types"
import { getBlob, getUnits } from "./blobs"
import { squash } from "./highlight"
import { formatOf } from "./readers"
import { renderPdfPages, shrinkImage } from "./readers/render"
import type { AiConnection, Finding, Kind, Material, Ref, Rule, Topic } from "./types"

const UNIT_CAP = 6000
/** Cloud models take far more than a small local one. */
const CLOUD_SCALE = 2.5
const NOTES_BUDGET = 60000
const PYP_BUDGET = 40000
const MAX_SCANS = 32
/** Characters of image data per request. Hosts such as Vercel refuse request bodies over about 4.5 MB, so stay well under. */
const IMAGE_BUDGET = 3_000_000
const MAX_FINDINGS = 6

export type NewFinding = Omit<Finding, "id" | "topicId">
export type AnalystResult = { ok: true; findings: NewFinding[]; notes: string[] } | { ok: false; error: string }

type Item = { label: string; text: string }
type Scan = { label: string; mat: Material; page: number; kind: Kind }
/** Which file and page a label such as "Topic 1.pdf · Page 3" stands for. */
export type LabelIndex = Map<string, { materialId: string; page: number }>
/** One page, slide or sheet the model was shown. `flat` is its text squashed for searching. */
export type Entry = { materialId: string; kind: Kind; page: number; name: string; unit: string; flat: string }
/** Everything the model was shown, so its answer can be matched back to a real file and page. */
export type Catalog = { index: LabelIndex; entries: Entry[] }

const SYSTEM =
  "You are the Analyst in a study planner. You read a student's lecture notes and past exam papers, then find which parts of the notes matter most because they are tested, and where they appear in the papers. Use only the material you are given. Never invent questions or notes. Reply with JSON only."

const SHAPE = `Reply with one JSON object, and nothing else, shaped like this:
{"findings":[{"important":{"label":"<label of the notes section, copied exactly>","text":"<the key point, tightly quoted or paraphrased, at most 300 characters>","quote":"<the exact words on that page that carry the point>","box":[0.1,0.2,0.9,0.4]},"appears":[{"label":"<label of the past-paper page, copied exactly>","text":"<the matching question, at most 300 characters>","quote":"<the exact words of that question on the page>","box":[0.1,0.2,0.9,0.4]}],"summary":"<one or two sentences on why it matters and how it is tested>"}]}
Rules: give at most ${MAX_FINDINGS} findings, most important first. Each needs 1 to 4 "appears" entries. Only include a finding if a past-paper question really tests it. Write maths as $...$ LaTeX. Copy labels exactly as given.
"quote" is used to highlight the spot on the real page, so copy it character for character from the page text, at most 160 characters, and leave it out for a scanned page.
"box" is only for a scanned page (one shown as an image): the spot as [left, top, right, bottom], each a number from 0 to 1 measured from the top-left corner of the page. Leave it out for a page that has text.`

/** Splits a budget between files so that no one file crowds out the rest (small files keep everything they have). */
function shares(sizes: number[], budget: number): number[] {
  const out = sizes.map(() => 0)
  let left = budget
  let open = sizes.map((_, i) => i)
  while (open.length && left > 0) {
    const each = Math.floor(left / open.length)
    const done = open.filter((i) => sizes[i] - out[i] <= each)
    if (!done.length) {
      for (const i of open) out[i] += each
      break
    }
    for (const i of done) { left -= sizes[i] - out[i]; out[i] = sizes[i] }
    open = open.filter((i) => !done.includes(i))
  }
  return out
}

/** Collects the text (and the scanned pages that have none) of one topic's files. */
async function gather(materials: Material[], scale: number, kinds: Kind[]) {
  const notes: Item[] = []
  const pyp: Item[] = []
  const scans: Scan[] = []
  const warnings: string[] = []
  const index: LabelIndex = new Map()
  const entries: Entry[] = []
  let cut = false
  for (const kind of kinds) {
    const files = materials.filter((m) => m.kind === kind)
    const loaded: { mat: Material; units: { label: string; text: string }[] }[] = []
    for (const mat of files) {
      const units = (await getUnits(mat.id).catch(() => undefined)) ?? []
      const format = formatOf(mat)
      const keep: { label: string; text: string }[] = []
      units.forEach((u, i) => {
        const page = i + 1
        if (mat.excluded.includes(page)) return
        const label = `${mat.name} · ${u.label}`
        index.set(label, { materialId: mat.id, page })
        const text = u.text.trim()
        entries.push({ materialId: mat.id, kind, page, name: mat.name, unit: u.label, flat: squash(text.slice(0, UNIT_CAP)) })
        if (text.length >= 20) keep.push({ label, text: text.slice(0, UNIT_CAP) })
        else if (format === "pdf" || format === "image") scans.push({ label, mat, page, kind })
      })
      loaded.push({ mat, units: keep })
    }
    const sizes = loaded.map((f) => f.units.reduce((n, u) => n + u.text.length, 0))
    const budget = Math.round((kind === "notes" ? NOTES_BUDGET : PYP_BUDGET) * scale)
    const give = shares(sizes, budget)
    loaded.forEach((f, i) => {
      let left = give[i]
      for (const u of f.units) {
        if (left <= 0) { cut = true; break }
        const text = u.text.slice(0, left)
        if (text.length < u.text.length) cut = true
        left -= text.length
        ;(kind === "notes" ? notes : pyp).push({ label: u.label, text })
      }
    })
  }
  if (cut) warnings.push("Long files were shortened (each file keeps its first part) so that every file gets a fair share.")
  return { notes, pyp, scans, warnings, index, entries }
}

/** Picks up to `max` scanned pages, taking turns between files so every paper is represented. */
function spreadScans(scans: Scan[], max: number): Scan[] {
  const byFile = new Map<string, Scan[]>()
  for (const s of scans) byFile.set(s.mat.id, [...(byFile.get(s.mat.id) ?? []), s])
  const queues = [...byFile.values()]
  const picked = new Set<Scan>()
  for (let round = 0; picked.size < max; round++) {
    let any = false
    for (const q of queues) if (q[round] && picked.size < max) { picked.add(q[round]); any = true }
    if (!any) break
  }
  return scans.filter((s) => picked.has(s))
}

export type Loaded = { parts: Part[]; warnings: string[]; catalog: Catalog }

/**
 * Reads a topic's files into the parts of a request: labelled text, plus an image for each scanned page
 * when the model can read images. `need` lists the kinds that must have something readable.
 */
export async function loadMaterial(
  topic: Topic,
  materials: Material[],
  conn: AiConnection,
  vision: boolean,
  progress: (step: string) => void,
  opts: { use?: Kind[]; need?: Kind[] } = {},
): Promise<({ ok: true } & Loaded) | { ok: false; error: string }> {
  const use = opts.use ?? ["notes", "pyp"]
  const need = opts.need ?? use
  progress("Reading your files...")
  const { notes, pyp, scans, warnings, index, entries } = await gather(materials.filter((m) => m.topicId === topic.id), conn.provider === "ollama" ? 1 : CLOUD_SCALE, use)

  let useScans = scans
  if (scans.length && !vision) {
    useScans = []
    warnings.push(`${scans.length} scanned page${scans.length === 1 ? "" : "s"} skipped, because ${conn.label} can't read images.`)
  } else if (scans.length > MAX_SCANS) {
    useScans = spreadScans(scans, MAX_SCANS)
    warnings.push(`Only ${MAX_SCANS} of ${scans.length} scanned pages were sent, spread across your files.`)
  }
  const have = (k: Kind) => (k === "notes" ? notes : pyp).length > 0 || useScans.some((s) => s.kind === k)
  const missing = need.filter((k) => !have(k))
  if (missing.length) {
    const what = missing.map((k) => (k === "notes" ? "lecture notes" : "past papers or tutorial questions")).join(" and ")
    const skipped = scans.length && !vision
      ? ` ${scans.length} page${scans.length === 1 ? " is a scan" : "s are scans"}, and ${conn.label} can't read images. Pair a model that can on the AI Integration page and choose it for this agent on the AI Agents page.`
      : ""
    return { ok: false, error: `There is no readable text in the ${what} for this topic.${skipped}` }
  }

  // render the scanned pages once, grouped by file
  const images = new Map<Scan, { mime: "image/jpeg"; data: string }>()
  if (useScans.length) {
    progress(`Preparing ${useScans.length} scanned page${useScans.length === 1 ? "" : "s"}...`)
    const byMat = new Map<string, Scan[]>()
    for (const s of useScans) byMat.set(s.mat.id, [...(byMat.get(s.mat.id) ?? []), s])
    for (const [id, list] of byMat) {
      const blob = await getBlob(id).catch(() => undefined)
      if (!blob) { warnings.push(`${list[0].mat.name} could not be reopened.`); continue }
      try {
        if (formatOf(list[0].mat) === "image") images.set(list[0], await shrinkImage(blob))
        else {
          const pages = await renderPdfPages(blob, list.map((s) => s.page))
          for (const s of list) { const im = pages.get(s.page); if (im) images.set(s, im) }
        }
      } catch {
        warnings.push(`${list[0].mat.name} could not be drawn as images.`)
      }
    }
  }

  // keep the whole request small enough for the server to accept: drop scans from whichever kind has more image data
  let imageChars = [...images.values()].reduce((n, im) => n + im.data.length, 0)
  if (imageChars > IMAGE_BUDGET) {
    let dropped = 0
    const chars = (k: Kind) => [...images].filter(([s]) => s.kind === k).reduce((n, [, im]) => n + im.data.length, 0)
    while (imageChars > IMAGE_BUDGET) {
      const k: Kind = chars("notes") > chars("pyp") ? "notes" : "pyp"
      const last = [...images.keys()].reverse().find((s) => s.kind === k)
      if (!last) break
      imageChars -= images.get(last)!.data.length
      images.delete(last)
      dropped++
    }
    warnings.push(`${dropped} scanned page${dropped === 1 ? " was" : "s were"} left out to keep the request small enough to send.`)
  }

  const parts: Part[] = []
  const add = (title: string, items: Item[], scanned: Scan[]) => {
    parts.push({ type: "text", text: `\n=== ${title} ===\n` })
    for (const it of items) parts.push({ type: "text", text: `[${it.label}]\n${it.text}\n` })
    for (const s of scanned) {
      const im = images.get(s)
      if (!im) continue
      parts.push({ type: "text", text: `[${s.label}] (scanned page, shown as an image)` })
      parts.push({ type: "image", mime: im.mime, data: im.data })
    }
  }
  if (use.includes("notes")) add("LECTURE NOTES", notes, useScans.filter((s) => s.kind === "notes"))
  if (use.includes("pyp")) add("PAST PAPERS AND TUTORIAL QUESTIONS", pyp, useScans.filter((s) => s.kind === "pyp"))
  return { ok: true, parts, warnings, catalog: { index, entries } }
}

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim()

/** Finds the file and page a model's label stands for, forgiving small differences in spacing, case or dots. */
export function lookupLabel(index: LabelIndex, label: string): { materialId: string; page: number } | undefined {
  if (!label) return undefined
  const exact = index.get(label)
  if (exact) return exact
  const want = norm(label)
  const keys = [...index.keys()]
  const same = keys.find((k) => norm(k) === want)
  if (same) return index.get(same)
  // the model may have shortened or extended the label; accept it only when exactly one entry fits
  const near = keys.filter((k) => norm(k).includes(want) || want.includes(norm(k)))
  return near.length === 1 ? index.get(near[0]) : undefined
}

/** [left, top, right, bottom] as fractions of the page, or undefined when it is not a usable box. */
function parseBox(v: unknown): Ref["box"] {
  if (!Array.isArray(v) || v.length !== 4 || !v.every((n) => typeof n === "number" && Number.isFinite(n) && n >= 0)) return undefined
  let b = v as number[]
  const max = Math.max(...b)
  // some models answer in percent or per-mille instead of fractions
  if (max > 1) {
    if (max > 1000) return undefined
    b = b.map((n) => n / (max > 100 ? 1000 : 100))
  }
  const [l, t, r, bt] = b.map((n) => Math.min(1, n))
  if (r - l < 0.02 || bt - t < 0.01) return undefined
  return [l, t, r, bt]
}

const words = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()
const stripExt = (n: string) => n.replace(/\.[a-z0-9]{2,5}$/i, "")

/** Finds the file named in a label and the number given with it, however the model punctuated it ("Topic 1 - Slide 3", "slide 3 of Topic 1.pptx"). */
function byFileAndNumber(cat: Catalog, kind: Kind, label: string): { materialId: string; page: number } | undefined {
  const w = ` ${words(label)} `
  const files = new Map<string, { name: string; kind: Kind }>()
  for (const e of cat.entries) files.set(e.materialId, { name: e.name, kind: e.kind })
  let best: { id: string; len: number } | null = null
  const named: string[] = []
  for (const [id, f] of files) {
    for (const n of [words(f.name), words(stripExt(f.name))]) {
      if (n && w.includes(` ${n} `) && (!best || n.length > best.len)) best = { id, len: n.length }
    }
  }
  let id = best?.id
  if (id) for (const n of [words(files.get(id)!.name), words(stripExt(files.get(id)!.name))]) named.push(n)
  if (!id) {
    // no file named: fine when the topic has only one file of this kind
    const ofKind = [...files].filter(([, f]) => f.kind === kind)
    if (ofKind.length === 1) id = ofKind[0][0]
  }
  if (!id) return undefined
  let rest = w
  for (const n of named.sort((x, y) => y.length - x.length)) rest = rest.replace(` ${n} `, " ")
  const mine = cat.entries.filter((e) => e.materialId === id)
  const num = rest.match(/(?:page|slide|sheet|section|part|pg|p)\s*(\d+)/) ?? rest.match(/\b(\d+)\b/)
  const byNum = num ? mine.find((e) => e.page === Number(num[1])) : undefined
  const byName = mine.find((e) => { const u = words(e.unit); return u.length > 2 && rest.includes(u) })
  const hit = byNum ?? byName
  return hit ? { materialId: id, page: hit.page } : undefined
}

/** Finds the page whose text contains the quoted words. Used when the label is wrong or missing: the words do not depend on how the model wrote the label. */
function byQuote(cat: Catalog, kind: Kind, quote: string, near?: { materialId: string; page: number }): { materialId: string; page: number } | undefined {
  const q = squash(quote)
  if (q.length < 12) return undefined
  const probe = q.slice(0, 80) // a long quote may be changed near its end
  const hits = cat.entries.filter((e) => e.flat.includes(probe))
  if (!hits.length) return undefined
  if (near && hits.some((e) => e.materialId === near.materialId && e.page === near.page)) return near
  const ofKind = hits.filter((e) => e.kind === kind)
  const pool = ofKind.length ? ofKind : hits
  const sameFile = near && pool.find((e) => e.materialId === near.materialId)
  // with no label to go by, a quote that appears on several pages cannot be placed
  const pick = sameFile ?? (pool.length === 1 || near ? pool[0] : undefined)
  return pick ? { materialId: pick.materialId, page: pick.page } : undefined
}

function refFor(cat: Catalog | undefined, kind: Kind, o: Record<string, unknown> | undefined): Ref | undefined {
  if (!cat || !o) return undefined
  const label = str(o.label, 200)
  const quote = str(o.quote, 240)
  const box = parseBox(o.box)
  const named = lookupLabel(cat.index, label) ?? byFileAndNumber(cat, kind, label)
  const hit = byQuote(cat, kind, quote, named) ?? named
  if (!hit) return undefined
  return { materialId: hit.materialId, page: hit.page, ...(quote ? { quote } : {}), ...(box ? { box } : {}) }
}

/** Accepts only the expected shape; drops anything malformed rather than guessing. */
export function parseFindings(reply: string, catalog?: Catalog): NewFinding[] {
  const list = listOf(extractJson(reply), "findings")
  if (!list) throw new Error("the reply had no list of findings")
  const out: NewFinding[] = []
  for (const f of list.slice(0, MAX_FINDINGS) as Record<string, unknown>[]) {
    const imp = f?.important as Record<string, unknown> | undefined
    const important = { label: str(imp?.label, 160), text: str(imp?.text, 400), ref: refFor(catalog, "notes", imp) }
    const appears = (Array.isArray(f?.appears) ? (f.appears as Record<string, unknown>[]) : [])
      .slice(0, 4)
      .map((a) => ({ label: str(a?.label, 160), text: str(a?.text, 400), ref: refFor(catalog, "pyp", a) }))
      .filter((a) => a.text)
    const summary = str(f?.summary, 600)
    if (important.text && appears.length && summary) out.push({ important, appears, summary })
  }
  if (!out.length) throw new Error("no usable findings")
  return out
}

export async function analyseTopic(
  topic: Topic,
  materials: Material[],
  rule: Rule | undefined,
  conn: AiConnection,
  vision: boolean,
  progress: (step: string) => void,
): Promise<AnalystResult> {
  const loaded = await loadMaterial(topic, materials, conn, vision, progress)
  if (!loaded.ok) return loaded
  const parts: Part[] = [
    {
      type: "text",
      text:
        `Topic: ${topic.name}\n` +
        (rule && !rule.builtIn ? `The student's rule for what counts as important: ${rule.description}\n` : "") +
        "\nBelow is the material. Each piece has a label in square brackets.\n",
    },
    ...loaded.parts,
    { type: "text", text: `\n${SHAPE}` },
  ]
  progress(`Asking ${conn.label}...`)
  const r = await askJson(conn, SYSTEM, parts, (reply) => parseFindings(reply, loaded.catalog), { maxTokens: 4096, progress })
  if (!r.ok) return { ok: false, error: r.error.replace("this agent", "the Analyst") }
  return { ok: true, findings: r.value, notes: loaded.warnings }
}
