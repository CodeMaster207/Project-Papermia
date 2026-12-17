"use client"

import { useEffect, useMemo, useState } from "react"
import { Calculator } from "@/components/Calculator"
import { Graph } from "@/components/Graph"
import { Icon } from "@/components/Icon"
import { ListTable, type Row } from "@/components/ListTable"
import { MathText } from "@/components/MathText"
import { Pager } from "@/components/PageViewer"
import { QuestionWriter } from "@/components/QuestionWriter"
import { btnDanger, btnGhost, btnPrimary, card, Empty, PageTitle, Section, SplitLayout } from "@/components/ui"
import { fmtDMY, fmtTime12, todayISO } from "@/lib/dates"
import { topicStats, useStore } from "@/lib/store"
import type { Question } from "@/lib/types"

const LETTERS = ["A", "B", "C", "D"] as const

function QuestionView({ q, index, total, onIndex, onEdit, onNew }: {
  q: Question; index: number; total: number; onIndex: (i: number) => void; onEdit: () => void; onNew: () => void
}) {
  const { act } = useStore()
  const [picked, setPicked] = useState<number | null>(null)

  function answer(i: number) {
    if (picked !== null) return
    setPicked(i)
    act.recordAttempt(q, i === q.correct)
  }
  const style = (i: number) => {
    if (picked === null) return "border-tomato-200 bg-white hover:bg-tomato-50"
    if (i === q.correct) return "border-vine-500 bg-vine-100"
    if (i === picked) return "border-plum-500 bg-plum-100"
    return "border-tomato-100 bg-white opacity-60"
  }

  return (
    <div className="space-y-4">
      <Section title="Questions">
        <div className="rounded-xl border-2 border-tomato-300 px-4 py-3 text-lg font-bold"><MathText text={q.text} /></div>
        <div className="mt-3"><Pager index={index} total={total} onIndex={(i) => { onIndex(i); setPicked(null) }} /></div>
        {q.source === "ai" && (
          <p className="mt-2 text-xs font-semibold text-stem-500">
            Written by {q.model ?? "an AI model"}
            {q.checked ? ", and checked against your notes by the Critic" : ", not checked by a Critic (it may be wrong)"}
            {q.from ? `. From ${q.from}` : ""}.
          </p>
        )}
      </Section>

      <Section title="Answers">
        <div className="grid gap-3 sm:grid-cols-2">
          {q.answers.map((a, i) => (
            <button key={i} type="button" onClick={() => answer(i)} disabled={picked !== null && picked !== i && i !== q.correct}
              className={`rounded-2xl border-2 px-4 py-5 text-left font-bold transition ${style(i)}`}>
              <span className="mr-2">{LETTERS[i]}.</span><MathText text={a} />
            </button>
          ))}
        </div>
        {picked !== null && (
          <div role="status" className={`mt-3 flex items-center justify-between rounded-xl px-3 py-2 text-sm font-bold ${picked === q.correct ? "bg-vine-100 text-vine-700" : "bg-plum-100 text-plum-500"}`}>
            <span>{picked === q.correct ? "Correct!" : `Not quite. The answer is ${LETTERS[q.correct]}.`}</span>
            <button type="button" className="underline" onClick={() => setPicked(null)}>Try again</button>
          </div>
        )}
      </Section>

      <div className="grid gap-4 md:grid-cols-2">
        {q.showCalculator && <Section title="Calculator"><Calculator /></Section>}
        <div className="space-y-4">
          <Section title="Hint (if any):">
            {q.hint ? <p className="font-semibold text-stem-700"><MathText text={q.hint} /></p> : <p className="text-sm font-semibold text-stem-500">No hint for this question.</p>}
          </Section>
          {q.showGraph && q.graph && <Section title="Graphs (if any):"><Graph expr={q.graph} /></Section>}
        </div>
      </div>

      <div className="flex items-center justify-between">
        <button type="button" className={btnGhost} onClick={onEdit}><Icon name="edit" className="size-4" /> Edit question</button>
        <button type="button" className={btnPrimary} onClick={onNew}>Create a new question! <Icon name="plus" className="size-4" /></button>
      </div>
    </div>
  )
}

const blank = (topicId: string): Omit<Question, "id"> => ({
  topicId, text: "", answers: ["", "", "", ""], correct: 0, hint: "", showCalculator: false, showGraph: false, graph: "",
})

function QuestionEditor({ initial, topicId, index, total, onDone }: {
  initial: Question | null; topicId: string; index: number; total: number; onDone: (id?: string) => void
}) {
  const { act } = useStore()
  const [q, setQ] = useState<Omit<Question, "id"> & { id?: string }>(initial ?? blank(topicId))
  const set = <K extends keyof Question>(k: K, v: Question[K]) => setQ((p) => ({ ...p, [k]: v }))
  const setAnswer = (i: number, v: string) => set("answers", q.answers.map((a, j) => (j === i ? v : a)) as Question["answers"])
  const valid = q.text.trim() && q.answers.every((a) => a.trim()) && (!q.showGraph || q.graph.trim())

  return (
    <div className="space-y-4">
      <Section title="Questions">
        <textarea value={q.text} onChange={(e) => set("text", e.target.value)} rows={2} className="w-full font-bold" placeholder="Write the question. Use $...$ for maths, e.g. $x^2$" aria-label="Question" />
        <p className="mt-1 text-xs font-semibold text-stem-500">{initial ? `Question ${index + 1} of ${total}` : "New question"}</p>
      </Section>

      <Section title="Answers">
        <p className="mb-2 text-xs font-semibold text-stem-500">Pick the circle next to the correct answer.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {q.answers.map((a, i) => (
            <label key={i} className={`flex items-center gap-2 rounded-2xl border-2 px-3 py-3 ${q.correct === i ? "border-vine-500 bg-vine-100" : "border-tomato-200"}`}>
              <input type="radio" name="correct" checked={q.correct === i} onChange={() => set("correct", i as Question["correct"])} className="size-4 accent-tomato-300" aria-label={`Answer ${LETTERS[i]} is correct`} />
              <span className="font-bold">{LETTERS[i]}.</span>
              <input value={a} onChange={(e) => setAnswer(i, e.target.value)} className="min-w-0 flex-1" aria-label={`Answer ${LETTERS[i]}`} />
            </label>
          ))}
        </div>
      </Section>

      <Section title="Additional components">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-3">
            <label className="flex items-center gap-2 font-bold"><input type="checkbox" checked={q.showCalculator} onChange={(e) => set("showCalculator", e.target.checked)} className="size-5 accent-tomato-300" /> Show calculator</label>
            <label className="flex items-center gap-2 font-bold"><input type="checkbox" checked={q.showGraph} onChange={(e) => set("showGraph", e.target.checked)} className="size-5 accent-tomato-300" /> Show graph</label>
            {q.showGraph && (
              <label className="block text-sm font-bold">Graph of y =
                <input value={q.graph} onChange={(e) => set("graph", e.target.value)} className="mt-1 w-full" placeholder="x^2 - 3x" />
              </label>
            )}
            <QuestionWriter topicId={topicId} count={1} onWritten={(qs) => setQ((p) => ({ ...qs[0], id: p.id }))} />
          </div>
          <label className="block text-sm font-bold">Hint
            <textarea value={q.hint} onChange={(e) => set("hint", e.target.value)} rows={5} className="mt-1 w-full" placeholder="Write down something here to refresh the memory..." />
          </label>
        </div>
        {q.showGraph && q.graph && <div className="mt-3 max-w-sm"><Graph expr={q.graph} /></div>}
      </Section>

      <div className="flex items-center justify-between">
        <div className="flex gap-2">
          <button type="button" className={btnGhost} onClick={() => onDone()}>Cancel</button>
          {initial && (
            <button type="button" className={btnDanger} onClick={() => { if (confirm("Delete this question?")) { act.deleteQuestion(initial.id); onDone() } }}>
              <Icon name="trash" className="size-4" /> Delete
            </button>
          )}
        </div>
        <button
          type="button" className={btnPrimary} disabled={!valid}
          onClick={() => {
            // an edited AI question is no longer the one the Critic checked
            const edited = !!initial && (initial.text !== q.text.trim() || initial.correct !== q.correct || initial.answers.some((a, i) => a !== q.answers[i]))
            onDone(act.saveQuestion({ ...q, text: q.text.trim(), ...(edited && q.source === "ai" ? { checked: false } : {}) }))
          }}
        >
          Done!
        </button>
      </div>
    </div>
  )
}

/** Quizzes are planned here. They show up on the To-Do page and tick themselves off when the topic's quiz is finished. */
function QuizPlanner({ topicId, topicName }: { topicId: string; topicName: string }) {
  const { state, act } = useStore()
  const [date, setDate] = useState(todayISO())
  const [time, setTime] = useState("19:00")
  const tasks = state.tasks.filter((t) => t.kind === "quiz" && t.topicId === topicId).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
  const hasQuestions = state.questions.some((q) => q.topicId === topicId)

  return (
    <Section title="Plan this quiz">
      <p className="mb-3 text-sm font-semibold text-stem-700">
        Pick when you will do the quiz on {topicName}. It appears on your To-Do page with a reminder, and is ticked off when you have answered every question.
      </p>
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-sm font-bold">Date<input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="mt-1 block" /></label>
        <label className="text-sm font-bold">Time<input type="time" value={time} onChange={(e) => setTime(e.target.value)} className="mt-1 block" /></label>
        <button
          type="button" className={btnPrimary} disabled={!date || !time || !hasQuestions}
          title={hasQuestions ? undefined : "Add a question to this topic first"}
          onClick={() => act.saveTask({ topicId, title: "Do quiz", kind: "quiz", date, time, done: false })}
        >
          <Icon name="plus" className="size-4" /> Add to my to-do
        </button>
      </div>
      {!hasQuestions && <p className="mt-2 text-xs font-semibold text-stem-500">This topic has no questions yet.</p>}
      {tasks.length > 0 && (
        <ul className="mt-3 space-y-2">
          {tasks.map((t) => (
            <li key={t.id} className="flex items-center gap-3 rounded-xl border-2 border-tomato-200 px-3 py-2">
              <input type="checkbox" checked={t.done} onChange={() => act.toggleTask(t.id)} className="size-5 accent-tomato-300" aria-label={`Mark the quiz on ${fmtDMY(t.date)} done`} />
              <span className={`flex-1 font-bold ${t.done ? "line-through opacity-60" : ""}`}>{fmtDMY(t.date)} at {fmtTime12(t.time)}</span>
              <button type="button" className="text-sm font-bold text-stem-700 hover:text-plum-500" aria-label={`Remove the quiz on ${fmtDMY(t.date)}`} onClick={() => act.deleteTask(t.id)}>Remove</button>
            </li>
          ))}
        </ul>
      )}
    </Section>
  )
}

export default function QuizPage() {
  const { state, ready, act } = useStore()
  const [sort, setSort] = useState("quiz")
  const [selected, setSelected] = useState<string | null>(null)
  const [qi, setQi] = useState(0)
  const [mode, setMode] = useState<"view" | "edit" | "new">("view")

  const rows: Row[] = useMemo(() => {
    const data = state.topics.map((t) => ({ t, s: topicStats(state, t.id) }))
    data.sort((a, b) => (sort === "name" ? a.t.name.localeCompare(b.t.name) : b.s.quizTotal - a.s.quizTotal))
    return data.map(({ t, s }) => ({ id: t.id, label: t.name, cells: [s.quizTotal, s.quizAvailable, s.quizDone] }))
  }, [state, sort])

  // the To-Do page links here with ?topic=
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("topic")
    if (t) setSelected(t)
  }, [])

  if (!ready) return null
  const topicId = selected && state.topics.some((t) => t.id === selected) ? selected : state.topics[0]?.id ?? null
  const questions = state.questions.filter((q) => q.topicId === topicId)
  const idx = Math.min(qi, Math.max(0, questions.length - 1))
  const q = questions[idx]

  return (
    <>
      <PageTitle icon="quiz" title="Quiz" sub="Practise with questions for each topic." />
      <SplitLayout
        left={
          <div className="space-y-4">
          <ListTable
            headers={["Number of quiz", "Available", "Done"]}
            rows={rows}
            selectedId={topicId}
            onSelect={(id) => { setSelected(id); setQi(0); setMode("view") }}
            sort={sort}
            onSort={setSort}
            sortOptions={[{ value: "quiz", label: "Number of quiz" }, { value: "name", label: "Name" }]}
            empty="No topics yet. Upload some material first."
          />
          {topicId && <QuizPlanner key={topicId} topicId={topicId} topicName={state.topics.find((t) => t.id === topicId)?.name ?? ""} />}
          </div>
        }
        right={
          !topicId ? null : mode !== "view" ? (
            <QuestionEditor
              key={mode + (q?.id ?? "")}
              initial={mode === "edit" ? q ?? null : null}
              topicId={topicId}
              index={idx}
              total={questions.length}
              onDone={(id) => {
                setMode("view")
                if (id) { const i = state.questions.filter((x) => x.topicId === topicId).findIndex((x) => x.id === id); setQi(i >= 0 ? i : questions.length) }
              }}
            />
          ) : q ? (
            <div className="space-y-4">
              <QuestionView key={q.id} q={q} index={idx} total={questions.length} onIndex={setQi} onEdit={() => setMode("edit")} onNew={() => setMode("new")} />
              <Section title="Write more with AI">
                <QuestionWriter key={topicId} topicId={topicId} onWritten={(qs) => { qs.forEach((n) => act.saveQuestion(n)); setQi(questions.length) }} />
              </Section>
            </div>
          ) : (
            <div className="space-y-4">
              <section className={`${card} space-y-3 p-4`}>
                <Empty>No questions for this topic yet.</Empty>
                <button type="button" className={btnPrimary} onClick={() => setMode("new")}>Create a new question! <Icon name="plus" className="size-4" /></button>
              </section>
              <Section title="Or let AI write them">
                <QuestionWriter key={topicId} topicId={topicId} onWritten={(qs) => { qs.forEach((n) => act.saveQuestion(n)); setQi(0) }} />
              </Section>
            </div>
          )
        }
      />
    </>
  )
}
