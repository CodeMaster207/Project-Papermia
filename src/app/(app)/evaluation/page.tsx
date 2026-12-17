"use client"

import Link from "next/link"
import { useMemo, useState } from "react"
import { Icon } from "@/components/Icon"
import { ListTable, type Row } from "@/components/ListTable"
import { MathText } from "@/components/MathText"
import { btnGhost, btnPrimary, btnSmall, Empty, PageTitle, Section, SplitLayout } from "@/components/ui"
import { resolveConnection } from "@/lib/agents"
import { addDays, daysBetween, fmtDMY, fmtTime12, todayISO } from "@/lib/dates"
import { nextExamForTopic, topicStats, useStore } from "@/lib/store"
import { askCoach } from "@/lib/writer"
import type { AppState } from "@/lib/types"

function topicEval(s: AppState, topicId: string) {
  const attempts = s.attempts.filter((a) => a.topicId === topicId)
  const correct = attempts.filter((a) => a.correct).length
  const accuracy = attempts.length ? Math.round((100 * correct) / attempts.length) : null
  // revision frequency: average gap between the days the topic was practised
  const days = [...new Set(attempts.map((a) => a.at.slice(0, 10)))].sort()
  const gaps = days.slice(1).map((d, i) => daysBetween(days[i], d))
  const frequency = gaps.length ? Math.round((gaps.reduce((n, g) => n + g, 0) / gaps.length) * 10) / 10 : null
  const wrong = s.questions
    .filter((q) => q.topicId === topicId)
    .map((q) => ({ q, n: attempts.filter((a) => a.questionId === q.id && !a.correct).length }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n)
  return { attempts: attempts.length, accuracy, frequency, wrong }
}

/** A plain-text summary of one topic, built only from the student's own data, for the Coach to read. */
function coachFacts(s: AppState, topicId: string, today: string) {
  const st = topicStats(s, topicId)
  const ev = topicEval(s, topicId)
  const exam = nextExamForTopic(s, topicId, today)
  const lines = [`Today: ${today}`]
  lines.push(exam ? `Next test: ${exam.name} on ${exam.date}, ${daysBetween(today, exam.date)} day(s) away.` : "No test date is set for this topic.")
  lines.push(`Preparation: ${st.preparation}% (the share of its questions whose most recent answer was right).`)
  lines.push(`Quiz: ${st.quizTotal} question(s), ${st.quizDone} answered at least once, ${st.quizAvailable} not tried yet.`)
  lines.push(ev.accuracy === null ? "Accuracy: no questions answered yet." : `Accuracy: ${ev.accuracy}% over ${ev.attempts} answer(s).`)
  lines.push(ev.frequency === null ? "Revision frequency: not enough practice days to tell." : `Revision frequency: practised on average every ${ev.frequency} day(s).`)
  if (ev.wrong.length) lines.push("Questions the student often gets wrong:", ...ev.wrong.slice(0, 5).map(({ q, n }) => `- ${q.text.slice(0, 200)} (wrong ${n} time${n === 1 ? "" : "s"})`))
  const notes = s.findings.filter((f) => f.topicId === topicId && f.source === "ai")
  if (notes.length) lines.push("Notes the analysis found most important:", ...notes.slice(0, 6).map((f) => `- ${f.important.text.slice(0, 160)}: ${f.summary.slice(0, 200)}`))
  const tasks = s.tasks.filter((t) => t.topicId === topicId && !t.done).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)).slice(0, 4)
  if (tasks.length) lines.push("Already planned:", ...tasks.map((t) => `- ${t.title} on ${t.date} at ${fmtTime12(t.time)}`))
  return lines.join("\n")
}

/** A plain rule-based tip. It does not use AI. */
function suggestion(s: AppState, topicId: string, today: string) {
  const st = topicStats(s, topicId)
  const ev = topicEval(s, topicId)
  const exam = nextExamForTopic(s, topicId, today)
  if (st.quizTotal === 0) return "Add some quiz questions for this topic to start tracking your preparation."
  const parts: string[] = []
  if (exam) {
    const d = daysBetween(today, exam.date)
    parts.push(d === 0 ? `${exam.name} is today.` : `${d} day${d === 1 ? "" : "s"} until ${exam.name}.`)
  }
  if (ev.wrong.length) parts.push(`Redo the questions you keep missing first (${ev.wrong.length} so far).`)
  else if (st.quizAvailable > 0) parts.push(`Try the ${st.quizAvailable} question${st.quizAvailable === 1 ? "" : "s"} you have not attempted yet.`)
  else parts.push("You have answered every question. Retry them a few days apart to lock them in.")
  if (ev.accuracy !== null && ev.accuracy < 50) parts.push("Your accuracy is under 50%, so re-read the lecture notes before the next quiz.")
  return parts.join(" ")
}

export default function EvaluationPage() {
  const { state, ready, act } = useStore()
  const [sort, setSort] = useState("name")
  const [selected, setSelected] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const [date, setDate] = useState("")
  const [step, setStep] = useState<string | null>(null)
  const [error, setError] = useState("")
  const today = todayISO()

  const rows: Row[] = useMemo(() => {
    const data = state.topics.map((t) => ({
      t, prep: topicStats(state, t.id).preparation, next: nextExamForTopic(state, t.id, today)?.date ?? "",
    }))
    data.sort((a, b) =>
      sort === "prep" ? a.prep - b.prep
      : sort === "date" ? (a.next || "9").localeCompare(b.next || "9")
      : a.t.name.localeCompare(b.t.name),
    )
    return data.map(({ t, prep, next }) => ({ id: t.id, label: t.name, cells: [prep, next ? fmtDMY(next) : "-"] }))
  }, [state, sort, today])

  if (!ready) return null
  const topicId = selected && state.topics.some((t) => t.id === selected) ? selected : state.topics[0]?.id ?? null
  const ev = topicId ? topicEval(state, topicId) : null
  const exam = topicId ? nextExamForTopic(state, topicId, today) : undefined

  const coach = resolveConnection(state, "coach")
  const topicName = state.topics.find((t) => t.id === topicId)?.name ?? ""
  const advice = state.advice.find((a) => a.topicId === topicId)

  async function ask() {
    if (!coach || !topicId) return
    setError("")
    setStep("Starting...")
    try {
      const r = await askCoach(coach, topicName, coachFacts(state, topicId, today), setStep)
      if (!r.ok) { act.recordAgentError("coach", `Advising on ${topicName}`, r.error); return setError(r.error) }
      act.setAdvice({ topicId, text: r.advice.text, plan: r.advice.plan, model: coach.model })
      act.recordAgentUse("coach", `Advised on ${topicName}`)
    } catch (e) {
      const msg = e instanceof Error ? e.message : "The advice could not be written."
      act.recordAgentError("coach", `Advising on ${topicName}`, msg)
      setError(msg)
    } finally {
      setStep(null)
    }
  }

  function saveDate() {
    if (!exam || !date) return
    act.saveExams(state.exams.map((e) => (e.id === exam.id ? { ...e, date } : e)))
    setEditing(false)
  }

  return (
    <>
      <PageTitle icon="evaluation" title="Evaluation" sub="See how prepared you are for each test." />
      <SplitLayout
        left={
          <div className="space-y-3">
            <ListTable
              headers={["Preparation (%)", "Next Test/Finals Date"]}
              rows={rows}
              selectedId={topicId}
              onSelect={(id) => { setSelected(id); setEditing(false) }}
              sort={sort}
              onSort={setSort}
              sortOptions={[{ value: "name", label: "Name" }, { value: "prep", label: "Preparation (lowest first)" }, { value: "date", label: "Next test date" }]}
              empty="No topics yet. Upload some material first."
            />
            <div className="space-y-2">
              <button type="button" className={btnPrimary} disabled={!coach || !topicId || step !== null} onClick={ask}>
                <Icon name="sparkle" className="size-4" /> {step ? "Thinking..." : "Ask AI for a study plan"}
              </button>
              <p className="text-xs font-semibold text-stem-700">
                {coach
                  ? <>Coach uses <strong>{coach.label}</strong>. It reads your quiz results for the selected topic and sends them to that provider.</>
                  : <>No model paired. <Link href="/ai" className="underline">Pair one</Link> to use this.</>}
              </p>
              {step && <p role="status" className="text-sm font-bold text-stem-700">{step}</p>}
              {error && <p role="status" className="rounded-xl bg-plum-100 px-3 py-2 text-sm font-semibold text-plum-500">{error}</p>}
            </div>
          </div>
        }
        right={
          topicId && ev ? (
            <div className="space-y-4" key={topicId}>
              <Section>
                <div className="flex flex-wrap justify-around gap-4 text-center">
                  <div>
                    <h2 className="font-extrabold underline decoration-tomato-300 decoration-4 underline-offset-4">Quiz accuracy</h2>
                    <p className="mt-2 text-4xl font-extrabold">{ev.accuracy === null ? "-" : `${ev.accuracy}%`}</p>
                  </div>
                  <div>
                    <h2 className="font-extrabold underline decoration-tomato-300 decoration-4 underline-offset-4">Revision frequency</h2>
                    <p className="mt-2 text-4xl font-extrabold">{ev.frequency === null ? "-" : `avg. ${ev.frequency} days`}</p>
                  </div>
                </div>
                {ev.attempts === 0 && <p className="mt-3 text-center text-xs font-semibold text-stem-500">Answer some quiz questions to fill these in.</p>}
              </Section>

              <Section title="Next Test/Finals Date">
                {exam ? (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    {editing ? (
                      <div className="flex items-center gap-2">
                        <input type="date" value={date} min={addDays(today, 0)} onChange={(e) => setDate(e.target.value)} aria-label="New test date" />
                        <button type="button" className={`${btnPrimary} ${btnSmall}`} onClick={saveDate}>Save</button>
                        <button type="button" className={`${btnGhost} ${btnSmall}`} onClick={() => setEditing(false)}>Cancel</button>
                      </div>
                    ) : (
                      <>
                        <p className="text-4xl font-extrabold">{fmtDMY(exam.date)}</p>
                        <button type="button" className={btnGhost} onClick={() => { setDate(exam.date); setEditing(true) }}><Icon name="edit" className="size-4" /> Edit the date</button>
                      </>
                    )}
                    <p className="basis-full text-sm font-semibold text-stem-700">{exam.name}</p>
                  </div>
                ) : (
                  <Empty>No upcoming test covers this topic. Add one on the To-Do page.</Empty>
                )}
              </Section>

              <Section title="Quiz questions that you often get wrong">
                {ev.wrong.length === 0 ? (
                  <Empty>No wrong answers yet.</Empty>
                ) : (
                  <ol className="space-y-2">
                    {ev.wrong.slice(0, 3).map(({ q, n }, i) => (
                      <li key={q.id} className="flex items-center justify-between gap-3 rounded-xl border-2 border-tomato-200 px-4 py-4 font-semibold">
                        <span><span className="mr-2 font-extrabold">Question {i + 1}:</span><MathText text={q.text} /></span>
                        <span className="shrink-0 rounded-lg bg-plum-100 px-2 py-0.5 text-sm font-bold text-plum-500">wrong {n}×</span>
                      </li>
                    ))}
                  </ol>
                )}
              </Section>

              <Section title="Smart suggestion">
                {advice ? (
                  <>
                    <p className="font-semibold text-stem-700"><MathText text={advice.text} /></p>
                    {advice.plan.length > 0 && (
                      <ol className="mt-3 space-y-2">
                        {advice.plan.map((p, i) => (
                          <li key={i} className="flex gap-3 rounded-xl border-2 border-tomato-200 px-3 py-2 font-semibold">
                            {p.when && <span className="w-20 shrink-0 font-extrabold">{p.when}</span>}
                            <span><MathText text={p.do} /></span>
                          </li>
                        ))}
                      </ol>
                    )}
                    <p className="mt-2 text-xs font-semibold text-stem-500">
                      Written by {advice.model} on {new Date(advice.madeAt).toLocaleDateString()}, from your results at that time. AI can be wrong. Press &ldquo;Ask AI for a study plan&rdquo; to refresh it.
                    </p>
                  </>
                ) : (
                  <>
                    <p className="font-semibold text-stem-700">{suggestion(state, topicId, today)}</p>
                    <p className="mt-2 text-xs font-semibold text-stem-500">A basic tip worked out from your quiz results. Press &ldquo;Ask AI for a study plan&rdquo; for advice written for you.</p>
                  </>
                )}
              </Section>
            </div>
          ) : null
        }
      />
    </>
  )
}
