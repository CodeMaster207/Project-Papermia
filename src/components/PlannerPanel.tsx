"use client"

import Link from "next/link"
import { useMemo, useState } from "react"
import { Icon } from "@/components/Icon"
import { btnGhost, btnPrimary, btnSmall } from "@/components/ui"
import { resolveConnection } from "@/lib/agents"
import { fmtDMY, fmtTime12, todayISO } from "@/lib/dates"
import { askPlanner, basicPlan, type PlanOptions, type PlanResult } from "@/lib/planner"
import { useStore } from "@/lib/store"

type Made = Extract<PlanResult, { ok: true }> & { by: "ai" | "basic"; model: string }

const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`

/** The Planner agent on the To-Do page: choose the tests, get a proposed schedule, then keep what you want. */
export function PlannerPanel({ onClose }: { onClose: () => void }) {
  const { state, act } = useStore()
  const today = todayISO()
  const upcoming = useMemo(() => state.exams.filter((e) => e.date > today).sort((a, b) => a.date.localeCompare(b.date)), [state.exams, today])
  // tests the student has switched off; a test added later is on by default
  const [off, setOff] = useState<string[]>([])
  const examIds = upcoming.filter((e) => !off.includes(e.id)).map((e) => e.id)
  const [perDay, setPerDay] = useState(1)
  const [time, setTime] = useState("19:00")
  const [replace, setReplace] = useState(true)
  const [step, setStep] = useState<string | null>(null)
  const [error, setError] = useState("")
  const [made, setMade] = useState<Made | null>(null)
  const [picked, setPicked] = useState<boolean[]>([])
  const [added, setAdded] = useState("")

  const conn = resolveConnection(state, "planner")
  const opts: PlanOptions = { examIds, perDay, time: time || "19:00" }
  const busy = step !== null
  const topicName = (id: string | null) => state.topics.find((t) => t.id === id)?.name ?? ""

  function show(r: PlanResult, by: "ai" | "basic", model: string) {
    if (!r.ok) return setError(r.error)
    setMade({ ...r, by, model })
    setPicked(r.tasks.map(() => true))
  }

  async function runAi() {
    if (!conn) return
    setError(""); setAdded(""); setMade(null); setStep("Starting...")
    const task = "Planning study sessions"
    try {
      const r = await askPlanner(conn, state, opts, today, hhmm(new Date()), replace, setStep)
      if (!r.ok) {
        act.recordAgentError("planner", task, r.error)
        return setError(r.error)
      }
      act.recordAgentUse("planner", `Planned ${r.tasks.length} study session${r.tasks.length === 1 ? "" : "s"}`)
      show(r, "ai", conn.model)
    } catch (e) {
      const msg = e instanceof Error ? e.message : "The plan could not be made."
      act.recordAgentError("planner", task, msg)
      setError(msg)
    } finally {
      setStep(null)
    }
  }

  function runBasic() {
    setError(""); setAdded(""); setMade(null)
    show(basicPlan(state, opts, today, hhmm(new Date()), replace), "basic", "")
  }

  function add() {
    if (!made) return
    const chosen = made.tasks.filter((_, i) => picked[i])
    if (chosen.length === 0) return
    act.addTasks(chosen, replace)
    setAdded(`Added ${chosen.length} session${chosen.length === 1 ? "" : "s"} to your To-Do list.`)
    setMade(null)
  }

  const days = made ? [...new Set(made.tasks.map((t) => t.date))] : []
  const nPicked = picked.filter(Boolean).length

  return (
    <div className="space-y-3 rounded-2xl border-2 border-tomato-300 bg-tomato-50 p-4">
      <h3 className="font-extrabold">Plan my study</h3>

      {upcoming.length === 0 ? (
        <p className="text-sm font-semibold text-stem-700">Add a test first. Use &ldquo;Edit tests/finals&rdquo; on the right, then come back.</p>
      ) : (
        <>
          <fieldset>
            <legend className="text-sm font-bold">Plan for these tests</legend>
            <div className="mt-1 space-y-1">
              {upcoming.map((e) => (
                <label key={e.id} className="flex items-center gap-2 text-sm font-semibold">
                  <input type="checkbox" className="size-4 accent-tomato-300" checked={examIds.includes(e.id)}
                    onChange={(ev) => setOff(ev.target.checked ? off.filter((x) => x !== e.id) : [...off, e.id])} />
                  {e.name} <span className="text-stem-500">{fmtDMY(e.date)}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm font-bold">Sessions a day
              <select value={perDay} onChange={(e) => setPerDay(Number(e.target.value))} className="mt-1 w-full">
                {[1, 2, 3].map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
            <label className="block text-sm font-bold">Usual start time
              <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className="mt-1 w-full" />
            </label>
          </div>
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input type="checkbox" className="size-4 accent-tomato-300" checked={replace} onChange={(e) => setReplace(e.target.checked)} />
            Replace my earlier planned sessions that are not done yet
          </label>

          <div className="flex flex-wrap gap-2">
            <button type="button" className={btnPrimary} disabled={!conn || busy || opts.examIds.length === 0} onClick={runAi}>
              <Icon name="sparkle" className="size-4" /> {step ? "Planning..." : "Make the plan with AI"}
            </button>
            <button type="button" className={btnGhost} disabled={busy || opts.examIds.length === 0} onClick={runBasic}>Make a basic plan (no AI)</button>
            <button type="button" className={btnGhost} onClick={onClose}>Close</button>
          </div>
          <p className="text-xs font-semibold text-stem-700">
            {conn
              ? <>Planner uses <strong>{conn.label}</strong>. It sends your test dates, topic names, preparation and important notes to that provider, not your files.</>
              : <>No model paired, so only the basic plan is available. <Link href="/ai" className="underline">Pair a model</Link> for AI plans.</>}
          </p>
        </>
      )}

      {step && <p role="status" className="text-sm font-bold text-stem-700">{step}</p>}
      {error && (
        <p role="status" className="rounded-xl bg-plum-100 px-3 py-2 text-sm font-semibold text-plum-500">
          {error}{conn && upcoming.length > 0 && !error.startsWith("None of") && " You can still make a basic plan."}
        </p>
      )}
      {added && <p role="status" className="rounded-xl bg-vine-100 px-3 py-2 text-sm font-bold text-vine-700">{added}</p>}

      {made && (
        <div className="space-y-3 rounded-xl border-2 border-tomato-200 bg-white p-3" data-testid="plan-preview">
          <p className="text-sm font-semibold text-stem-700">{made.summary}</p>
          <div className="max-h-96 space-y-3 overflow-y-auto pr-1">
            {days.map((d) => (
              <div key={d}>
                <h4 className="text-sm font-extrabold">{fmtDMY(d)}</h4>
                <ul className="mt-1 space-y-1">
                  {made.tasks.map((t, i) => t.date !== d ? null : (
                    <li key={i}>
                      <label className="flex items-start gap-2 rounded-lg border-2 border-tomato-100 px-2 py-1.5 text-sm font-semibold">
                        <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-tomato-300" checked={picked[i] ?? false}
                          onChange={(e) => setPicked(picked.map((p, j) => (j === i ? e.target.checked : p)))} />
                        <span>
                          <span className="font-extrabold">{fmtTime12(t.time)}</span> {t.title}
                          <span className="block text-xs text-stem-500">{topicName(t.topicId)}{t.kind === "quiz" ? " · quiz" : ""}</span>
                          {t.note && <span className="block text-xs text-stem-700">{t.note}</span>}
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          {made.dropped.length > 0 && (
            <details className="text-xs font-semibold text-stem-700">
              <summary className="cursor-pointer font-bold">{made.dropped.length} suggestion{made.dropped.length === 1 ? " was" : "s were"} left out because they did not fit</summary>
              <ul className="mt-1 list-disc space-y-0.5 pl-5">{made.dropped.map((d, i) => <li key={i}>{d}</li>)}</ul>
            </details>
          )}
          <p className="text-xs font-semibold text-stem-500">
            {made.by === "ai" ? `Written by ${made.model}. AI can be wrong, so untick anything that does not suit you. ` : ""}
            Covers up to {fmtDMY(made.coversUntil)}. Make a new plan later to go further.
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={btnPrimary} disabled={nPicked === 0} onClick={add}>Add {nPicked} to my To-Do</button>
            <button type="button" className={`${btnGhost} ${btnSmall}`} onClick={() => setMade(null)}>Discard</button>
          </div>
        </div>
      )}
    </div>
  )
}
