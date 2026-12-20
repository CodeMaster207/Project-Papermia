"use client"

import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react"
import type { Advice, AgentId, AiConnection, AppState, Attempt, Exam, Finding, Kind, Material, Question, Rule, Run, Settings, Task, Topic } from "./types"
import { DEFAULT_RULE_ID, emptyState, makeSeed } from "./seed"
import { clearBlobs, deleteBlob, putBlob, putUnits } from "./blobs"
import type { ReadResult } from "./readers"
import { resolveConnection } from "./agents"
import { todayISO as localToday } from "./dates"

const KEY = "papermia:v1"
const uid = () => crypto.randomUUID()

export type Staged = { id: string; file: File } & ReadResult

type Actions = {
  /** Saves staged files into a topic (creating it by name if needed). Returns the topic id. */
  saveUpload: (a: { topicId: string | null; topicName: string; notes: Staged[]; pyp: Staged[] }) => Promise<string>
  removeMaterial: (id: string) => void
  replaceMaterial: (id: string, file: File, read: ReadResult) => Promise<void>
  togglePage: (materialId: string, page: number) => void
  restorePages: (materialId: string) => void
  saveRule: (r: Omit<Rule, "id" | "createdAt" | "by"> & { id?: string }) => string
  deleteRule: (id: string) => void
  saveQuestion: (q: Omit<Question, "id"> & { id?: string }) => string
  deleteQuestion: (id: string) => void
  recordAttempt: (q: Question, correct: boolean) => void
  saveTask: (t: Omit<Task, "id"> & { id?: string }) => string
  deleteTask: (id: string) => void
  toggleTask: (id: string) => void
  saveExams: (exams: Exam[]) => void
  setSettings: (s: Partial<Settings>) => void
  saveAi: (c: Omit<AiConnection, "id"> & { id?: string }) => string
  deleteAi: (id: string) => void
  setAgentModel: (agent: AgentId, connectionId: string | null) => void
  /** Call whenever an agent does a piece of work. Also stamps the model it used. */
  recordAgentUse: (agent: AgentId, task: string) => void
  /** Call when an agent tried and failed, so the failure shows in the activity trace. */
  recordAgentError: (agent: AgentId, task: string, error: string) => void
  /** Adds tasks made by the Planner. With `replaceEarlier`, planned tasks that are not done and not yet past are removed first. */
  addTasks: (tasks: Omit<Task, "id" | "createdAt">[], replaceEarlier: boolean) => void
  setActiveAi: (id: string) => void
  /** Replaces a topic's findings with ones written by the Analyst. */
  setFindings: (topicId: string, findings: Omit<Finding, "id" | "topicId">[], model: string) => void
  /** Keeps the Coach's advice for a topic (one per topic). */
  setAdvice: (a: Omit<Advice, "madeAt">) => void
  loadSample: () => void
  clearAll: () => Promise<void>
}

type Ctx = { state: AppState; ready: boolean; act: Actions }
const StoreCtx = createContext<Ctx | null>(null)

/** Merges saved data over the defaults, ignoring anything that has the wrong shape. */
function restore(saved: unknown): AppState {
  const base = emptyState()
  if (!saved || typeof saved !== "object") return base
  const s = saved as Record<string, unknown>
  const out: Record<string, unknown> = { ...base }
  for (const k of Object.keys(base) as (keyof AppState)[]) {
    const v = s[k]
    if (Array.isArray(base[k])) {
      if (Array.isArray(v)) out[k] = v
    } else if (k === "settings") {
      if (v && typeof v === "object") out[k] = { ...base.settings, ...(v as object) }
    } else if (k === "agents") {
      if (v && typeof v === "object") {
        const merged = { ...base.agents }
        for (const id of Object.keys(base.agents) as AgentId[]) {
          const a = (v as Record<string, unknown>)[id]
          if (a && typeof a === "object") merged[id] = { ...base.agents[id], ...(a as object) }
        }
        out[k] = merged
      }
    } else if (k === "activeAiId") {
      if (typeof v === "string" || v === null) out[k] = v
    }
  }
  // the built-in Default rule must always exist
  if (!(out.rules as AppState["rules"]).some((r) => r?.builtIn)) out.rules = [...base.rules, ...(out.rules as AppState["rules"])]
  return out as AppState
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AppState>(emptyState)
  const [ready, setReady] = useState(false)
  const stateRef = useRef(state)
  stateRef.current = state

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY)
      setState(raw ? restore(JSON.parse(raw)) : makeSeed())
    } catch {
      setState(makeSeed())
    }
    setReady(true)
  }, [])

  useEffect(() => {
    if (!ready) return
    try {
      localStorage.setItem(KEY, JSON.stringify(state))
    } catch {
      /* storage full or blocked: keep working in memory */
    }
  }, [state, ready])

  const act = useMemo<Actions>(() => {
    const set = (fn: (s: AppState) => AppState) => setState(fn)
    return {
      async saveUpload({ topicId, topicName, notes, pyp }) {
        const s = stateRef.current
        const name = topicName.trim()
        let id = topicId
        let newTopic: Topic | null = null
        if (!id) {
          const same = s.topics.find((t) => t.name.toLowerCase() === name.toLowerCase())
          if (same) id = same.id
          else {
            newTopic = { id: uid(), name, createdAt: new Date().toISOString() }
            id = newTopic.id
          }
        }
        const topic = id
        const mats: Material[] = []
        for (const [kind, list] of [["notes", notes], ["pyp", pyp]] as [Kind, Staged[]][]) {
          for (const st of list) {
            const mid = uid()
            await putBlob(mid, st.file)
            await putUnits(mid, st.units)
            mats.push({
              id: mid, topicId: topic, kind, name: st.file.name, mime: st.file.type, format: st.format,
              pages: st.units.length, excluded: [], addedAt: new Date().toISOString(),
            })
          }
        }
        set((s2) => ({
          ...s2,
          topics: newTopic ? [...s2.topics, newTopic] : s2.topics,
          materials: [...s2.materials, ...mats],
        }))
        return topic
      },
      removeMaterial(id) {
        deleteBlob(id).catch(() => {})
        set((s) => ({ ...s, materials: s.materials.filter((m) => m.id !== id) }))
      },
      async replaceMaterial(id, file, read) {
        await putBlob(id, file)
        await putUnits(id, read.units)
        set((s) => ({
          ...s,
          materials: s.materials.map((m) =>
            m.id === id
              ? { ...m, name: file.name, mime: file.type, format: read.format, pages: read.units.length, excluded: [], addedAt: new Date().toISOString() }
              : m,
          ),
        }))
      },
      togglePage(materialId, page) {
        set((s) => ({
          ...s,
          materials: s.materials.map((m) =>
            m.id !== materialId
              ? m
              : { ...m, excluded: m.excluded.includes(page) ? m.excluded.filter((p) => p !== page) : [...m.excluded, page] },
          ),
        }))
      },
      restorePages(materialId) {
        set((s) => ({ ...s, materials: s.materials.map((m) => (m.id === materialId ? { ...m, excluded: [] } : m)) }))
      },
      saveRule(r) {
        const id = r.id ?? uid()
        set((s) => {
          const exists = s.rules.some((x) => x.id === id)
          const rule: Rule = { id, name: r.name, description: r.description, topicIds: r.topicIds, builtIn: r.builtIn, by: "You", createdAt: new Date().toISOString().slice(0, 10) }
          // a topic can use one rule only: take its topics away from the other custom rules
          const rules = s.rules.map((x) => (x.builtIn || x.id === id ? x : { ...x, topicIds: x.topicIds.filter((t) => !r.topicIds.includes(t)) }))
          return {
            ...s,
            rules: exists ? rules.map((x) => (x.id === id ? { ...x, name: r.name, description: r.description, topicIds: r.topicIds } : x)) : [...rules, rule],
          }
        })
        return id
      },
      deleteRule(id) {
        if (id === DEFAULT_RULE_ID) return
        set((s) => ({ ...s, rules: s.rules.filter((r) => r.id !== id) }))
      },
      saveQuestion(q) {
        const id = q.id ?? uid()
        set((s) => {
          const full = { ...q, id } as Question
          return s.questions.some((x) => x.id === id)
            ? { ...s, questions: s.questions.map((x) => (x.id === id ? full : x)) }
            : { ...s, questions: [...s.questions, full] }
        })
        return id
      },
      deleteQuestion(id) {
        set((s) => ({
          ...s,
          questions: s.questions.filter((q) => q.id !== id),
          attempts: s.attempts.filter((a) => a.questionId !== id),
        }))
      },
      recordAttempt(q, correct) {
        const a: Attempt = { id: uid(), questionId: q.id, topicId: q.topicId, correct, at: new Date().toISOString() }
        set((s) => {
          const attempts = [...s.attempts, a]
          // a quiz task is finished once every question of its topic has been answered since the task was made
          const questions = s.questions.filter((x) => x.topicId === q.topicId)
          const tasks = s.tasks.map((t) => {
            if (t.kind !== "quiz" || t.done || t.topicId !== q.topicId || !questions.length) return t
            // tasks saved without a creation time count from the start of their due date
            // a planned session counts answers from its own day on, so quizzing today does not tick next week's session
            const since = t.source || !t.createdAt ? new Date(`${t.date}T00:00:00`).toISOString() : t.createdAt
            const all = questions.every((x) => attempts.some((y) => y.questionId === x.id && y.at >= since))
            return all ? { ...t, done: true } : t
          })
          return { ...s, attempts, tasks }
        })
      },
      saveTask(t) {
        const id = t.id ?? uid()
        set((s) => {
          const full = { ...t, id, createdAt: t.createdAt ?? new Date().toISOString() } as Task
          return s.tasks.some((x) => x.id === id)
            ? { ...s, tasks: s.tasks.map((x) => (x.id === id ? full : x)) }
            : { ...s, tasks: [...s.tasks, full] }
        })
        return id
      },
      deleteTask(id) {
        set((s) => ({ ...s, tasks: s.tasks.filter((t) => t.id !== id) }))
      },
      toggleTask(id) {
        set((s) => ({ ...s, tasks: s.tasks.map((t) => (t.id === id ? { ...t, done: !t.done } : t)) }))
      },
      saveExams(exams) {
        set((s) => ({ ...s, exams }))
      },
      setSettings(p) {
        set((s) => ({ ...s, settings: { ...s.settings, ...p } }))
      },
      saveAi(c) {
        const id = c.id ?? uid()
        set((s) => {
          const exists = s.aiConnections.some((x) => x.id === id)
          const full = { ...c, id, pairedAt: c.pairedAt ?? new Date().toISOString() } as AiConnection
          return {
            ...s,
            aiConnections: exists ? s.aiConnections.map((x) => (x.id === id ? full : x)) : [...s.aiConnections, full],
            activeAiId: s.activeAiId ?? id,
          }
        })
        return id
      },
      setAgentModel(agent, connectionId) {
        set((s) => ({ ...s, agents: { ...s.agents, [agent]: { ...s.agents[agent], connectionId } } }))
      },
      recordAgentError(agent, task, error) {
        set((s) => {
          const conn = resolveConnection(s, agent)
          const run: Run = { id: uid(), agent, task, model: conn?.model ?? "", at: new Date().toISOString(), ok: false, error: error.slice(0, 200) }
          return { ...s, runs: [...s.runs, run].slice(-60) }
        })
      },
      addTasks(tasks, replaceEarlier) {
        const now = new Date().toISOString()
        set((s) => {
          const kept = replaceEarlier ? s.tasks.filter((t) => !(t.source && !t.done && t.date >= localToday())) : s.tasks
          return { ...s, tasks: [...kept, ...tasks.map((t) => ({ ...t, id: uid(), createdAt: now }))] }
        })
      },
      recordAgentUse(agent, task) {
        set((s) => {
          const now = new Date().toISOString()
          const conn = resolveConnection(s, agent)
          const run: Run = { id: uid(), agent, task, model: conn?.model ?? "", at: now, ok: true }
          return {
            ...s,
            runs: [...s.runs, run].slice(-60),
            agents: { ...s.agents, [agent]: { ...s.agents[agent], lastUsed: now, lastTask: task, uses: (s.agents[agent].uses ?? 0) + 1 } },
            aiConnections: conn
              ? s.aiConnections.map((x) => (x.id === conn.id ? { ...x, lastUsed: now, lastUsedFor: task, uses: (x.uses ?? 0) + 1 } : x))
              : s.aiConnections,
          }
        })
      },
      setFindings(topicId, findings, model) {
        const madeAt = new Date().toISOString()
        set((s) => ({
          ...s,
          findings: [
            ...s.findings.filter((f) => f.topicId !== topicId),
            ...findings.map((f) => ({ ...f, id: uid(), topicId, source: "ai" as const, model, madeAt })),
          ],
        }))
      },
      setAdvice(a) {
        set((s) => ({ ...s, advice: [...s.advice.filter((x) => x.topicId !== a.topicId), { ...a, madeAt: new Date().toISOString() }] }))
      },
      deleteAi(id) {
        set((s) => {
          const aiConnections = s.aiConnections.filter((x) => x.id !== id)
          const agents = Object.fromEntries(
            Object.entries(s.agents).map(([k, v]) => [k, v.connectionId === id ? { ...v, connectionId: null } : v]),
          ) as AppState["agents"]
          return { ...s, aiConnections, agents, activeAiId: s.activeAiId === id ? aiConnections[0]?.id ?? null : s.activeAiId }
        })
      },
      setActiveAi(id) {
        set((s) => ({ ...s, activeAiId: id }))
      },
      loadSample() {
        set((s) => ({ ...makeSeed(), aiConnections: s.aiConnections, activeAiId: s.activeAiId, agents: s.agents, runs: s.runs }))
      },
      async clearAll() {
        await clearBlobs().catch(() => {})
        set(() => emptyState())
      },
    }
  }, [])

  const value = useMemo(() => ({ state, ready, act }), [state, ready, act])
  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>
}

export function useStore() {
  const c = useContext(StoreCtx)
  if (!c) throw new Error("useStore must be used inside StoreProvider")
  return c
}

// ---- derived numbers shared by several pages -------------------------------------------------

export function topicStats(s: AppState, topicId: string) {
  const notes = s.materials.filter((m) => m.topicId === topicId && m.kind === "notes")
  const pyp = s.materials.filter((m) => m.topicId === topicId && m.kind === "pyp")
  const pages = (list: Material[]) => list.reduce((n, m) => n + Math.max(0, (m.pages ?? 1) - m.excluded.length), 0)
  const qs = s.questions.filter((q) => q.topicId === topicId)
  const attempted = qs.filter((q) => s.attempts.some((a) => a.questionId === q.id))
  const latestCorrect = qs.filter((q) => {
    const list = s.attempts.filter((a) => a.questionId === q.id).sort((a, b) => a.at.localeCompare(b.at))
    return list.length > 0 && list[list.length - 1].correct
  })
  return {
    notesCount: notes.length,
    notesPages: pages(notes),
    pypCount: pyp.length,
    pypPages: pages(pyp),
    quizTotal: qs.length,
    quizDone: attempted.length,
    quizAvailable: qs.length - attempted.length,
    /** share of questions whose most recent attempt was correct */
    preparation: qs.length ? Math.round((100 * latestCorrect.length) / qs.length) : 0,
  }
}

/** The rule a topic uses: the custom rule that claims it, otherwise Default. */
export function ruleForTopic(s: AppState, topicId: string): Rule {
  return (
    s.rules.find((r) => !r.builtIn && r.topicIds.includes(topicId)) ??
    s.rules.find((r) => r.builtIn) ??
    s.rules[0]
  )
}

export function topicsOfRule(s: AppState, rule: Rule) {
  return s.topics.filter((t) => ruleForTopic(s, t.id).id === rule.id)
}

/** The soonest exam covering a topic that has not passed yet. */
export function nextExamForTopic(s: AppState, topicId: string, today: string) {
  return s.exams
    .filter((e) => e.topicIds.includes(topicId) && e.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date))[0]
}
