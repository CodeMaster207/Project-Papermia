"use client"

import { useMemo, useState } from "react"
import { FindingCard } from "@/components/FindingCard"
import { Icon } from "@/components/Icon"
import { ListTable, type Row } from "@/components/ListTable"
import { Pager } from "@/components/PageViewer"
import Link from "next/link"
import { btnDanger, btnGhost, btnPrimary, btnSmall, card, Empty, PageTitle, Section, SplitLayout } from "@/components/ui"
import { fmtDMY } from "@/lib/dates"
import { analyseTopic, type NewFinding } from "@/lib/analyst"
import { writeRule } from "@/lib/writer"
import { guessVision } from "@/lib/ai"
import { resolveConnection } from "@/lib/agents"
import { ruleForTopic, topicsOfRule, topicStats, useStore } from "@/lib/store"
import type { Finding, Rule } from "@/lib/types"

function Analyse({ topicId }: { topicId: string }) {
  const { state, act } = useStore()
  const [step, setStep] = useState<string | null>(null)
  const [result, setResult] = useState<{ ok: boolean; text: string; notes?: string[] } | null>(null)
  const topic = state.topics.find((t) => t.id === topicId)
  const conn = resolveConnection(state, "analyst")
  const vision = conn ? conn.vision ?? guessVision(conn.provider, conn.model) : false
  const files = state.materials.filter((m) => m.topicId === topicId).length

  async function run() {
    if (!topic || !conn) return
    setResult(null)
    setStep("Starting...")
    try {
      const r = await analyseTopic(topic, state.materials, ruleForTopic(state, topicId), conn, vision, setStep)
      if (!r.ok) { act.recordAgentError("analyst", `Analysing ${topic.name}`, r.error); return setResult({ ok: false, text: r.error }) }
      act.setFindings(topicId, r.findings, conn.model)
      act.recordAgentUse("analyst", `Analysed ${topic.name}`)
      setResult({ ok: true, text: `Found ${r.findings.length} important section${r.findings.length === 1 ? "" : "s"}.`, notes: r.notes })
    } catch (e) {
      const msg = e instanceof Error ? e.message : "The analysis failed."
      act.recordAgentError("analyst", `Analysing ${topic.name}`, msg)
      setResult({ ok: false, text: msg })
    } finally {
      setStep(null)
    }
  }

  return (
    <section className={`${card} space-y-2 p-4`}>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={btnPrimary} disabled={!conn || step !== null || files === 0} onClick={run}>
          <Icon name="sparkle" className="size-4" /> {step ? "Analysing..." : "Analyse this topic"}
        </button>
        <p className="text-sm font-semibold text-stem-700">
          {conn
            ? <>Analyst uses <strong>{conn.label}</strong> · {vision ? "reads scanned pages" : "text only"}</>
            : <>No model paired. <Link href="/ai" className="underline">Pair one</Link> to run the analysis.</>}
        </p>
      </div>
      {step && <p role="status" className="text-sm font-bold text-stem-700">{step}</p>}
      {result && (
        <p role="status" className={`rounded-xl px-3 py-2 text-sm font-semibold ${result.ok ? "bg-vine-100 text-vine-700" : "bg-plum-100 text-plum-500"}`}>{result.text}</p>
      )}
      {result?.notes?.map((n) => <p key={n} className="text-xs font-semibold text-plum-500">{n}</p>)}
      <p className="text-xs font-semibold text-stem-500">Sends the text of this topic&apos;s files, and images of scanned pages, to {conn ? conn.model : "the paired model"}&apos;s provider.</p>
    </section>
  )
}

/** The three blocks of the wireframe for a list of findings: important notes, where they appear, and the summary. */
function FindingsView({ findings }: { findings: Omit<Finding, "id" | "topicId">[] }) {
  const [fi, setFi] = useState(0)
  const [ai, setAi] = useState(0)
  const f = findings[Math.min(fi, findings.length - 1)]
  if (!f) return null
  const anyRef = findings.some((x) => x.important.ref || x.appears.some((y) => y.ref))
  const why = (hasRef: boolean, label: string) =>
    hasRef ? undefined
    : f.source !== "ai" ? "Sample finding, so there is no real page to show."
    : anyRef ? `The model called this page “${label || "(no label)"}”, which does not match any of your files, and its quoted words were not found either, so only its text is shown.`
    : "These findings were made before pages could be highlighted. Press “Analyse this topic” again to get the highlighted pages."
  const nextF = findings.length > 1 ? findings[(fi + 1) % findings.length] : undefined
  const aIdx = Math.min(ai, f.appears.length - 1)
  const a = f.appears[aIdx]
  const nextA = f.appears.length > 1 ? f.appears[(aIdx + 1) % f.appears.length] : undefined
  return (
    <>
      <Section title="Most important notes:">
        <FindingCard item={f.important} next={nextF?.important} tone="notes" why={why(!!f.important.ref, f.important.label)} />
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <Pager index={fi} total={findings.length} onIndex={(i) => { setFi(i); setAi(0) }} />
          <button type="button" className={`${btnGhost} ${btnSmall}`} onClick={() => { setFi((fi + 1) % findings.length); setAi(0) }}>
            Next important section <Icon name="right" className="size-4" />
          </button>
        </div>
      </Section>
      <Section title="Where does it appear:">
        <FindingCard item={a} next={nextA} tone="pyp" why={why(!!a.ref, a.label)} />
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <Pager index={aIdx} total={f.appears.length} onIndex={setAi} />
          <button type="button" className={`${btnGhost} ${btnSmall}`} onClick={() => setAi((aIdx + 1) % f.appears.length)}>
            Next similar questions <Icon name="right" className="size-4" />
          </button>
        </div>
      </Section>
      <Section title="Summary:">
        <p className="font-semibold text-stem-700">{f.summary}</p>
        <p className="mt-2 text-xs font-semibold text-stem-500">
          {f.source === "ai"
            ? `Written by ${f.model} on ${new Date(f.madeAt ?? Date.now()).toLocaleDateString()}. AI can be wrong, so check it against your notes.`
            : "Sample finding. Press \"Analyse this topic\" to replace it with a real one."}
        </p>
      </Section>
    </>
  )
}

function Findings({ topicId }: { topicId: string }) {
  const { state } = useStore()
  const findings = useMemo(() => state.findings.filter((f) => f.topicId === topicId), [state.findings, topicId])
  // a new set of findings starts again from the first one
  const key = findings.map((f) => f.id).join(",")
  return (
    <div className="space-y-4">
      <Analyse topicId={topicId} />
      {findings.length === 0 ? (
        <Section><Empty>No findings for this topic yet. Press &ldquo;Analyse this topic&rdquo; once you have notes and past papers uploaded.</Empty></Section>
      ) : (
        <FindingsView key={key} findings={findings} />
      )}
    </div>
  )
}

/** Lets the Rule writer agent turn a plain wish into the name and description of a rule. */
function RuleWriter({ onWritten, autoFocus }: { onWritten: (name: string, description: string) => void; autoFocus?: boolean }) {
  const { state, act } = useStore()
  const conn = resolveConnection(state, "rule-writer")
  const [wish, setWish] = useState("")
  const [step, setStep] = useState<string | null>(null)
  const [error, setError] = useState("")

  async function write() {
    if (!conn) return
    setError("")
    setStep("Starting...")
    try {
      const r = await writeRule(conn, wish, setStep)
      if (!r.ok) { act.recordAgentError("rule-writer", "Writing a rule", r.error); return setError(r.error) }
      onWritten(r.name, r.description)
      act.recordAgentUse("rule-writer", `Wrote the rule "${r.name}"`)
    } catch (e) {
      const msg = e instanceof Error ? e.message : "The rule could not be written."
      act.recordAgentError("rule-writer", "Writing a rule", msg)
      setError(msg)
    } finally {
      setStep(null)
    }
  }

  return (
    <div className="space-y-2 rounded-xl border-2 border-dashed border-tomato-300 bg-tomato-50 p-3">
      <label className="block text-sm font-bold">Write it with AI
        <textarea
          value={wish} onChange={(e) => setWish(e.target.value)} rows={2} autoFocus={autoFocus} className="mt-1 w-full bg-white"
          placeholder="Say what matters to you, e.g. I only have time for questions worth 10 marks or more"
        />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={btnPrimary} disabled={!conn || !wish.trim() || step !== null} onClick={write}>
          <Icon name="sparkle" className="size-4" /> {step ? "Writing..." : "Write the rule"}
        </button>
        <p className="text-xs font-semibold text-stem-700">
          {conn ? <>Rule writer uses <strong>{conn.label}</strong>. You can edit the result below.</> : <>No model paired. <Link href="/ai" className="underline">Pair one</Link>.</>}
        </p>
      </div>
      {step && <p role="status" className="text-sm font-bold text-stem-700">{step}</p>}
      {error && <p role="status" className="rounded-xl bg-plum-100 px-3 py-2 text-sm font-semibold text-plum-500">{error}</p>}
    </div>
  )
}

function RuleEditor({ rule, onClose, autoFocusAi }: { rule: Rule | null; onClose: (id?: string) => void; autoFocusAi?: boolean }) {
  const { state, act } = useStore()
  const [name, setName] = useState(rule?.name ?? "")
  const [description, setDescription] = useState(rule?.description ?? "")
  const [topicIds, setTopicIds] = useState<string[]>(rule?.topicIds ?? [])
  const toggle = (id: string) => setTopicIds((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]))
  return (
    <Section title={rule ? "Edit rule" : "New rule"}>
      <div className="space-y-3">
        <RuleWriter autoFocus={autoFocusAi} onWritten={(n, d) => { setName(n); setDescription(d) }} />
        <label className="block text-sm font-bold">Name
          <input value={name} onChange={(e) => setName(e.target.value)} className="mt-1 w-full" placeholder="e.g. Focus on high-mark questions" />
        </label>
        <label className="block text-sm font-bold">How should it pick the most important points?
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={4} className="mt-1 w-full" placeholder="Describe it in your own words" />
        </label>
        <fieldset>
          <legend className="text-sm font-bold">Topics that use this rule</legend>
          <div className="mt-1 space-y-1">
            {state.topics.length === 0 && <p className="text-sm font-semibold text-stem-700">No topics yet.</p>}
            {state.topics.map((t) => (
              <label key={t.id} className="flex items-center gap-2 text-sm font-semibold">
                <input type="checkbox" checked={topicIds.includes(t.id)} onChange={() => toggle(t.id)} className="size-4 accent-tomato-300" /> {t.name}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="flex gap-2">
          <button
            type="button"
            className={btnPrimary}
            disabled={!name.trim() || !description.trim()}
            onClick={() => onClose(act.saveRule({ id: rule?.id, name: name.trim(), description: description.trim(), topicIds }))}
          >
            Save rule
          </button>
          <button type="button" className={btnGhost} onClick={() => onClose()}>Cancel</button>
        </div>
      </div>
    </Section>
  )
}

/** Tries a rule on one topic with the Analyst, and shows what it would pick. Nothing is saved. */
function RulePreview({ rule }: { rule: Rule }) {
  const { state, act } = useStore()
  const topics = state.topics.filter((t) => state.materials.some((m) => m.topicId === t.id && m.kind === "notes") && state.materials.some((m) => m.topicId === t.id && m.kind === "pyp"))
  const [topicId, setTopicId] = useState("")
  const [step, setStep] = useState<string | null>(null)
  const [result, setResult] = useState<{ topic: string; findings: NewFinding[] } | null>(null)
  const [error, setError] = useState("")
  const conn = resolveConnection(state, "analyst")
  const vision = conn ? conn.vision ?? guessVision(conn.provider, conn.model) : false
  const pick = topics.find((t) => t.id === topicId) ?? topics[0]

  async function run() {
    if (!conn || !pick) return
    setError("")
    setResult(null)
    setStep("Starting...")
    try {
      const r = await analyseTopic(pick, state.materials, rule, conn, vision, setStep)
      if (!r.ok) { act.recordAgentError("analyst", `Previewing a rule on ${pick.name}`, r.error); return setError(r.error) }
      setResult({ topic: pick.name, findings: r.findings })
      act.recordAgentUse("analyst", `Previewed the rule "${rule.name}" on ${pick.name}`)
    } catch (e) {
      setError(e instanceof Error ? e.message : "The preview failed.")
    } finally {
      setStep(null)
    }
  }

  return (
    <Section title="Preview">
      {topics.length === 0 ? (
        <Empty>Upload lecture notes and past papers for a topic first. The preview tries this rule on them.</Empty>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-end gap-3">
            <label className="min-w-0 flex-1 text-sm font-bold">Try this rule on
              <select value={pick?.id ?? ""} onChange={(e) => { setTopicId(e.target.value); setResult(null) }} className="mt-1 w-full font-semibold">
                {topics.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </label>
            <button type="button" className={btnPrimary} disabled={!conn || step !== null} onClick={run}>
              <Icon name="sparkle" className="size-4" /> {step ? "Working..." : "Preview with AI"}
            </button>
          </div>
          <p className="text-xs font-semibold text-stem-500">
            {conn ? <>Analyst uses <strong>{conn.label}</strong>. This is only a preview: nothing is saved.</> : <>No model paired. <Link href="/ai" className="underline">Pair one</Link>.</>}
          </p>
          {step && <p role="status" className="text-sm font-bold text-stem-700">{step}</p>}
          {error && <p role="status" className="rounded-xl bg-plum-100 px-3 py-2 text-sm font-semibold text-plum-500">{error}</p>}
          {result && (
            <div className="space-y-4">
              <p role="status" className="rounded-xl bg-vine-100 px-3 py-2 text-sm font-semibold text-vine-700">With &ldquo;{rule.name}&rdquo;, {result.topic} has {result.findings.length} important section{result.findings.length === 1 ? "" : "s"}.</p>
              <FindingsView findings={result.findings} />
            </div>
          )}
        </div>
      )}
    </Section>
  )
}

function Rules({ topicId }: { topicId: string | null }) {
  const { state, act } = useStore()
  const [sort, setSort] = useState("date")
  const [sel, setSel] = useState<string | null>(null)
  const [editing, setEditing] = useState<"new" | "write" | "edit" | null>(null)

  const rules = useMemo(() => {
    const l = [...state.rules]
    l.sort((a, b) => (sort === "name" ? a.name.localeCompare(b.name) : b.createdAt.localeCompare(a.createdAt)))
    return l
  }, [state.rules, sort])
  const rows: Row[] = rules.map((r) => {
    const ts = topicsOfRule(state, r)
    return { id: r.id, label: r.name, cells: [ts.length, fmtDMY(r.createdAt.slice(0, 10)), r.by], sub: sel === r.id || (!sel && r.builtIn) ? ts.map((t) => ({ id: t.id, label: t.name })) : [] }
  })
  const current = state.rules.find((r) => r.id === sel) ?? state.rules.find((r) => r.builtIn) ?? state.rules[0]
  const used = topicId ? ruleForTopic(state, topicId) : null

  return (
    <SplitLayout
      left={
        <div className="space-y-3">
          <ListTable
            headers={["Topics applied", "Date added", "by"]}
            rows={rows}
            selectedId={current?.id}
            onSelect={(id) => { setSel(id); setEditing(null) }}
            sort={sort}
            onSort={setSort}
            sortOptions={[{ value: "date", label: "Date added" }, { value: "name", label: "Name" }]}
          />
          <div className="flex items-center gap-3">
            <button type="button" className={btnPrimary} onClick={() => setEditing("new")}>
              <Icon name="plus" className="size-4" /> New rule
            </button>
            <button type="button" className={btnGhost} onClick={() => setEditing("write")}>
              <Icon name="sparkle" className="size-4" /> Write a rule with AI
            </button>
          </div>
        </div>
      }
      right={
        editing ? (
          <RuleEditor key={editing + current?.id} rule={editing === "edit" ? current : null} autoFocusAi={editing === "write"} onClose={(id) => { setEditing(null); if (id) setSel(id) }} />
        ) : current ? (
          <div className="space-y-4">
            <section className={`${card} p-4`}>
              <h2 className="text-xl font-extrabold underline decoration-tomato-300 decoration-4 underline-offset-4">{current.name}</h2>
              <p className="mt-2 text-sm font-semibold text-stem-700">Date added: {fmtDMY(current.createdAt.slice(0, 10))}</p>
              <p className="text-sm font-semibold text-stem-700">by: {current.by}</p>
              {!current.builtIn && (
                <div className="mt-3 flex gap-2">
                  <button type="button" className={`${btnGhost} ${btnSmall}`} onClick={() => setEditing("edit")}><Icon name="edit" className="size-4" /> Edit</button>
                  <button type="button" className={`${btnDanger} ${btnSmall}`} onClick={() => { if (confirm(`Delete the rule "${current.name}"?`)) { act.deleteRule(current.id); setSel(null) } }}><Icon name="trash" className="size-4" /> Delete</button>
                </div>
              )}
            </section>
            <Section title="Description"><p className="font-semibold text-stem-700">{current.description}</p></Section>
            <RulePreview key={current.id} rule={current} />
            {used && <p className="text-sm font-semibold text-stem-700">The selected topic currently uses: <strong>{used.name}</strong></p>}
          </div>
        ) : null
      }
    />
  )
}

export default function AnalysisPage() {
  const { state, ready } = useStore()
  const [view, setView] = useState<"findings" | "rules">("findings")
  const [sort, setSort] = useState("materials")
  const [selected, setSelected] = useState<string | null>(null)

  const rows: Row[] = useMemo(() => {
    const data = state.topics.map((t) => ({ t, s: topicStats(state, t.id) }))
    data.sort((a, b) =>
      sort === "name" ? a.t.name.localeCompare(b.t.name)
      : b.s.notesCount + b.s.pypCount - (a.s.notesCount + a.s.pypCount),
    )
    return data.map(({ t, s }) => ({ id: t.id, label: t.name, cells: [s.notesCount, s.pypCount] }))
  }, [state, sort])

  if (!ready) return null
  const topicId = selected && state.topics.some((t) => t.id === selected) ? selected : state.topics[0]?.id ?? null
  const used = topicId ? ruleForTopic(state, topicId) : null

  return (
    <>
      <PageTitle icon="analysis" title="PYP/Tutorial analysis" sub="See which notes matter most and where they show up in past papers." />
      {view === "rules" ? (
        <>
          <button type="button" className={`${btnGhost} mb-4`} onClick={() => setView("findings")}>
            <Icon name="left" className="size-4" /> Back to findings
          </button>
          <Rules topicId={topicId} />
        </>
      ) : (
        <SplitLayout
          left={
            <div className="space-y-3">
              <ListTable
                headers={["Number of lecture notes", "Number of Tutorial / PYP papers"]}
                rows={rows}
                selectedId={topicId}
                onSelect={setSelected}
                sort={sort}
                onSort={setSort}
                sortOptions={[{ value: "materials", label: "Number of materials" }, { value: "name", label: "Name" }]}
                empty="No topics yet. Upload some material first."
              />
              <button type="button" onClick={() => setView("rules")} className={`${card} flex w-full items-center gap-3 p-3 text-left hover:bg-tomato-50`}>
                <span className="grid size-10 place-items-center rounded-full bg-tomato-100 text-stem-700"><Icon name="cog" /></span>
                <span>
                  <span className="block font-extrabold">Set custom rules here</span>
                  <span className="block text-sm font-semibold text-stem-700">Currently using: {used?.name ?? "Default"}</span>
                </span>
              </button>
            </div>
          }
          right={topicId ? <Findings key={topicId} topicId={topicId} /> : null}
        />
      )}
    </>
  )
}
