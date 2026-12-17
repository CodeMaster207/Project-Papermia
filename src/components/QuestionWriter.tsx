"use client"

import Link from "next/link"
import { useState } from "react"
import { guessVision } from "@/lib/ai"
import { resolveConnection } from "@/lib/agents"
import { useStore } from "@/lib/store"
import { writeQuestions, type NewQuestion, type Rejected } from "@/lib/writer"
import { Icon } from "./Icon"
import { btnPrimary } from "./ui"

/**
 * The AI button of the Quiz page. The Question writer drafts questions from the topic's notes and the Critic
 * checks each one against them; only the ones the Critic accepts are handed to `onWritten`.
 */
export function QuestionWriter({ topicId, count: fixed, onWritten }: {
  topicId: string
  /** Ask for exactly this many. Left out, the student chooses. */
  count?: number
  onWritten: (questions: NewQuestion[]) => void
}) {
  const { state, act } = useStore()
  const writer = resolveConnection(state, "question-writer")
  const critic = resolveConnection(state, "critic")
  const topic = state.topics.find((t) => t.id === topicId)
  const [focus, setFocus] = useState("")
  const [count, setCount] = useState(3)
  const [step, setStep] = useState<string | null>(null)
  const [done, setDone] = useState<{ ok: boolean; text: string; rejected: Rejected[]; notes: string[] } | null>(null)
  const hasNotes = state.materials.some((m) => m.topicId === topicId && m.kind === "notes")

  async function run() {
    if (!writer || !topic) return
    setDone(null)
    setStep("Starting...")
    try {
      const r = await writeQuestions({
        topic, materials: state.materials, existing: state.questions.filter((q) => q.topicId === topicId),
        count: fixed ?? count, focus, writer, critic,
        writerVision: writer.vision ?? guessVision(writer.provider, writer.model),
        criticVision: critic ? critic.vision ?? guessVision(critic.provider, critic.model) : false,
      }, setStep)
      if (!r.ok) { act.recordAgentError("question-writer", `Writing questions for ${topic.name}`, r.error); return setDone({ ok: false, text: r.error, rejected: [], notes: [] }) }
      act.recordAgentUse("question-writer", `Wrote ${r.accepted.length + r.rejected.length} question${r.accepted.length + r.rejected.length === 1 ? "" : "s"} for ${topic.name}`)
      if (!r.unchecked) act.recordAgentUse("critic", `Checked questions for ${topic.name}`)
      if (!r.accepted.length) {
        return setDone({ ok: false, text: "The Critic rejected every question it was shown, so none were added. Try again, or ask for something more specific.", rejected: r.rejected, notes: r.notes })
      }
      onWritten(r.accepted)
      const n = r.accepted.length
      setDone({
        ok: true,
        text: (fixed === 1 ? "Filled in the form. Check it, then press Done!" : `Added ${n} question${n === 1 ? "" : "s"}.`) +
          (r.unchecked ? " They were not checked by a Critic." : ` The Critic checked ${n === 1 ? "it" : "them"} against your notes${r.rejected.length ? ` and rejected ${r.rejected.length}` : ""}.`),
        rejected: r.rejected, notes: r.notes,
      })
    } catch (e) {
      const msg = e instanceof Error ? e.message : "The question could not be written."
      act.recordAgentError("question-writer", `Writing questions for ${topic.name}`, msg)
      setDone({ ok: false, text: msg, rejected: [], notes: [] })
    } finally {
      setStep(null)
    }
  }

  return (
    <div className="space-y-2 rounded-xl border-2 border-dashed border-tomato-300 bg-tomato-50 p-3">
      <label className="block text-sm font-bold">What should it cover? <span className="font-semibold text-stem-500">(optional)</span>
        <input value={focus} onChange={(e) => setFocus(e.target.value)} className="mt-1 w-full bg-white" placeholder="e.g. the ratio test, or harder questions" maxLength={300} />
      </label>
      <div className="flex flex-wrap items-end gap-3">
        {fixed === undefined && (
          <label className="text-sm font-bold">How many
            <select value={count} onChange={(e) => setCount(Number(e.target.value))} className="mt-1 block font-semibold">
              {[1, 3, 5].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
        )}
        <button type="button" className={btnPrimary} disabled={!writer || !hasNotes || step !== null} onClick={run}
          title={hasNotes ? undefined : "Upload lecture notes for this topic first"}>
          <Icon name="sparkle" className="size-4" /> {step ? "Writing..." : fixed === 1 ? "Write it with AI" : "Write questions with AI"}
        </button>
      </div>
      <p className="text-xs font-semibold text-stem-700">
        {!writer
          ? <>No model paired. <Link href="/ai" className="underline">Pair one</Link> to use this.</>
          : !hasNotes
            ? "Upload lecture notes for this topic first. The questions are written from them."
            : <>Question writer uses <strong>{writer.label}</strong>{critic ? <>; Critic uses <strong>{critic.label}</strong></> : "; no model for the Critic"}. Sends your notes to those providers.</>}
      </p>
      {step && <p role="status" className="text-sm font-bold text-stem-700">{step}</p>}
      {done && (
        <div role="status" className={`space-y-1 rounded-xl px-3 py-2 text-sm font-semibold ${done.ok ? "bg-vine-100 text-vine-700" : "bg-plum-100 text-plum-500"}`}>
          <p>{done.text}</p>
          {done.rejected.length > 0 && (
            <details className="text-xs">
              <summary className="cursor-pointer font-bold">Why the Critic rejected {done.rejected.length}</summary>
              <ul className="mt-1 list-disc space-y-1 pl-5">{done.rejected.map((r, i) => <li key={i}><strong>{r.text.slice(0, 90)}</strong> {r.reason}</li>)}</ul>
            </details>
          )}
          {done.notes.map((n) => <p key={n} className="text-xs">{n}</p>)}
        </div>
      )}
    </div>
  )
}
