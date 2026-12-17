"use client"

import Link from "next/link"
import { useEffect, useMemo, useState } from "react"
import { btnPrimary, card, Empty, PageTitle } from "@/components/ui"
import { AGENTS, resolveConnection } from "@/lib/agents"
import { PROVIDERS } from "@/lib/ai"
import { fmtDMY, timeAgo } from "@/lib/dates"
import { useStore } from "@/lib/store"
import type { AgentId, AgentState, AppState } from "@/lib/types"

const SORTS = [
  { value: "used", label: "Last used" },
  { value: "name", label: "Name" },
]

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl bg-tomato-50 px-3 py-2">
      <dt className="text-xs font-bold uppercase tracking-wide text-stem-500">{label}</dt>
      <dd className="mt-0.5 text-sm font-semibold">{children}</dd>
    </div>
  )
}

function AgentCard({ id, state, now }: { id: AgentId; state: AppState; now: Date | null }) {
  const { act } = useStore()
  const agent = AGENTS.find((a) => a.id === id)!
  const st: AgentState = state.agents[id]
  const conn = resolveConnection(state, id)
  const prov = conn && PROVIDERS.find((p) => p.id === conn.provider)
  const own = st.connectionId && state.aiConnections.some((c) => c.id === st.connectionId) ? st.connectionId : ""

  const status = !conn
    ? { text: "No model paired", cls: "text-plum-500" }
    : conn.ok
      ? { text: "Ready", cls: "text-vine-700" }
      : { text: "Model not working", cls: "text-plum-500" }

  return (
    <li className={`${card} flex flex-col gap-3 p-4`}>
      <div>
        <h2 className="text-lg font-extrabold">{agent.name}</h2>
        <p className="mt-1 text-sm font-semibold text-stem-700">{agent.role}</p>
        <p className="mt-1 text-xs font-semibold text-stem-500">
          Works on:{" "}
          {agent.works.map((w, i) => (
            <span key={w.label}>
              {i > 0 && ", "}
              <Link href={w.href} className="underline">{w.label}</Link>
            </span>
          ))}
        </p>
      </div>

      <label className="block text-sm font-bold">Model
        <select
          value={own}
          onChange={(e) => act.setAgentModel(id, e.target.value || null)}
          disabled={state.aiConnections.length === 0}
          className="mt-1 w-full font-semibold"
        >
          <option value="">
            {state.aiConnections.length === 0
              ? "No models paired yet"
              : `Use the "In use" model${state.activeAiId ? ` (${state.aiConnections.find((c) => c.id === state.activeAiId)?.label ?? ""})` : ""}`}
          </option>
          {state.aiConnections.map((c) => <option key={c.id} value={c.id}>{c.label} · {c.model}</option>)}
        </select>
      </label>
      {conn && <p className="-mt-2 text-xs font-semibold text-stem-500">{prov?.name ?? conn.provider} · {conn.model}</p>}

      <dl className="grid grid-cols-2 gap-2">
        <div className="col-span-2 rounded-xl border-2 border-tomato-300 bg-tomato-50 px-3 py-2">
          <dt className="text-xs font-bold uppercase tracking-wide text-stem-500">Last used</dt>
          <dd className="mt-0.5">
            {st.lastUsed ? (
              <>
                <span className="font-extrabold">{now ? timeAgo(st.lastUsed, now) : ""}</span>
                <span className="block text-xs font-semibold text-stem-500">
                  {fmtDMY(st.lastUsed.slice(0, 10))} {new Date(st.lastUsed).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
                </span>
                {st.lastTask && <span className="block text-xs font-semibold text-stem-500">{st.lastTask}</span>}
              </>
            ) : (
              <span className="text-stem-500">Never used yet</span>
            )}
          </dd>
        </div>
        <Stat label="Times used">{st.uses ?? 0}</Stat>
        <Stat label="Status"><span className={status.cls}>{status.text}</span></Stat>
      </dl>
    </li>
  )
}

const FLOW: { id: AgentId; gives: string }[] = [
  { id: "rule-writer", gives: "a rule for what matters" },
  { id: "analyst", gives: "important notes, with the page each is on" },
  { id: "question-writer", gives: "draft practice questions" },
  { id: "critic", gives: "only the questions that hold up" },
  { id: "coach", gives: "advice from your quiz results" },
  { id: "planner", gives: "dated study sessions on your To-Do" },
]

/** How the agents hand work to each other, in the order the app uses them. */
function Flow() {
  return (
    <section className={`${card} mt-6 p-4`} aria-label="How the agents work together">
      <h2 className="text-lg font-extrabold">How they work together</h2>
      <p className="mt-1 text-sm font-semibold text-stem-700">Each agent has one job and passes its result to the next. Your files stay in your browser; an agent only sends what its job needs.</p>
      <ol className="mt-3 grid gap-2 md:grid-cols-3 xl:grid-cols-6">
        {FLOW.map((f, i) => (
          <li key={f.id} className="relative rounded-xl border-2 border-tomato-200 bg-tomato-50 px-3 py-2">
            <span className="text-xs font-bold text-stem-500">Step {i + 1}</span>
            <span className="block font-extrabold">{AGENTS.find((a) => a.id === f.id)!.name}</span>
            <span className="block text-xs font-semibold text-stem-700">{f.gives}</span>
          </li>
        ))}
      </ol>
      <p className="mt-2 text-xs font-semibold text-stem-500">If a reply is unusable an agent asks once more; if that fails it says so and nothing is changed. The Planner can also make a basic plan with no AI.</p>
    </section>
  )
}

/** The latest things the agents did, including the ones that failed. */
function Trace({ state, now }: { state: AppState; now: Date | null }) {
  const runs = [...state.runs].reverse().slice(0, 15)
  return (
    <section className={`${card} mt-6 p-4`} aria-label="Recent activity">
      <h2 className="text-lg font-extrabold">Recent activity</h2>
      {runs.length === 0 ? (
        <p className="mt-1 text-sm font-semibold text-stem-500">Nothing yet. Each time an agent works, or fails to, it is listed here.</p>
      ) : (
        <ul className="mt-2 divide-y-2 divide-tomato-100">
          {runs.map((r) => (
            <li key={r.id} className="flex flex-wrap items-baseline gap-x-3 py-1.5 text-sm font-semibold">
              <span className={`w-14 shrink-0 text-xs font-extrabold uppercase ${r.ok ? "text-vine-700" : "text-plum-500"}`}>{r.ok ? "Done" : "Failed"}</span>
              <span className="font-extrabold">{AGENTS.find((a) => a.id === r.agent)?.name}</span>
              <span className="min-w-0 flex-1">{r.task}{!r.ok && r.error ? `: ${r.error}` : ""}</span>
              <span className="text-xs text-stem-500">{r.model && `${r.model} · `}{now ? timeAgo(r.at, now) : ""}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export default function AgentsPage() {
  const { state, ready } = useStore()
  const [sort, setSort] = useState("used")
  const [now, setNow] = useState<Date | null>(null)
  useEffect(() => {
    setNow(new Date())
    const id = setInterval(() => setNow(new Date()), 30_000)
    return () => clearInterval(id)
  }, [])

  const ids = useMemo(() => {
    const l = AGENTS.map((a) => a.id)
    l.sort((a, b) =>
      sort === "name"
        ? AGENTS.find((x) => x.id === a)!.name.localeCompare(AGENTS.find((x) => x.id === b)!.name)
        // most recently used first; agents that never ran go last, in their usual order
        : (state.agents[b].lastUsed ?? "").localeCompare(state.agents[a].lastUsed ?? ""),
    )
    return l
  }, [sort, state.agents])

  if (!ready) return null
  const everUsed = ids.some((id) => state.agents[id].lastUsed)

  return (
    <>
      <PageTitle icon="grid" title="AI Agents" sub="The agents that work for you, the model each one uses, and when it last ran." />

      {state.aiConnections.length === 0 && (
        <div className={`${card} mb-4 flex flex-wrap items-center justify-between gap-3 p-4`}>
          <Empty>No AI model is paired yet, so none of the agents can run.</Empty>
          <Link href="/ai" className={btnPrimary}>Pair a model</Link>
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-semibold text-stem-700">
          {AGENTS.length} agents{!everUsed && " · none has run yet"}
        </p>
        <div className="flex items-center gap-2">
          <label htmlFor="sort" className="font-bold">Sort:</label>
          <select id="sort" value={sort} onChange={(e) => setSort(e.target.value)} className="py-1 font-semibold">
            {SORTS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </div>
      </div>

      <ul className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
        {ids.map((id) => <AgentCard key={id} id={id} state={state} now={now} />)}
      </ul>
      <Flow />
      <Trace state={state} now={now} />
      <p className="mt-4 text-xs font-semibold text-stem-500">
        &ldquo;Last used&rdquo; changes each time an agent does some work. You can pick a different model for each agent, for example a stronger one for the Critic.
      </p>
    </>
  )
}
