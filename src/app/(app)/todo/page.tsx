"use client"

import Link from "next/link"
import { useEffect, useMemo, useRef, useState } from "react"
import { Icon } from "@/components/Icon"
import { PlannerPanel } from "@/components/PlannerPanel"
import { btnDanger, btnGhost, btnPrimary, btnSmall, card, Cell, Empty, PageTitle, Section } from "@/components/ui"
import {
  addDays, fmtClock, fmtDMY, fmtLongDate, fmtTime12, isoOf, MONTH_NAMES, startOfExam, todayISO,
} from "@/lib/dates"
import { topicStats, useStore } from "@/lib/store"
import type { Exam, Task } from "@/lib/types"

function useNow(everyMs = 1000) {
  const [now, setNow] = useState<Date | null>(null)
  useEffect(() => {
    setNow(new Date())
    const id = setInterval(() => setNow(new Date()), everyMs)
    return () => clearInterval(id)
  }, [everyMs])
  return now
}

/** Pops a reminder while the app is open, shortly before a task is due. */
function useReminders(tasks: Task[], minutes: number, notify: boolean, onFire: (msg: string) => void) {
  const fired = useRef(new Set<string>())
  const now = useNow(15_000)
  useEffect(() => {
    if (!now) return
    for (const t of tasks) {
      if (t.done || fired.current.has(t.id)) continue
      const [y, m, d] = t.date.split("-").map(Number)
      const [hh, mm] = t.time.split(":").map(Number)
      const due = new Date(y, m - 1, d, hh, mm).getTime()
      const diff = due - now.getTime()
      if (diff <= minutes * 60_000 && diff > -5 * 60_000) {
        fired.current.add(t.id)
        const msg = `${t.title} at ${fmtTime12(t.time)}`
        onFire(msg)
        if (notify && typeof Notification !== "undefined" && Notification.permission === "granted") new Notification("Papermia", { body: msg })
      }
    }
  }, [now, tasks, minutes, notify, onFire])
}

function Calendar({ tasks, exams }: { tasks: Task[]; exams: Exam[] }) {
  const [month, setMonth] = useState<{ y: number; m: number } | null>(null)
  useEffect(() => { const d = new Date(); setMonth({ y: d.getFullYear(), m: d.getMonth() }) }, [])
  if (!month) return null
  const first = new Date(month.y, month.m, 1)
  const days = new Date(month.y, month.m + 1, 0).getDate()
  const cells: (number | null)[] = [...Array(first.getDay()).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)]
  const today = todayISO()
  const shift = (n: number) => setMonth((cur) => {
    const d = new Date((cur ?? month).y, (cur ?? month).m + n, 1)
    return { y: d.getFullYear(), m: d.getMonth() }
  })
  const nav = "grid size-8 place-items-center rounded-lg border-2 border-tomato-300 bg-white hover:bg-tomato-100"

  return (
    <section className={`${card} p-4`} aria-label="Calendar">
      <div className="mb-2 flex items-center justify-between">
        <button type="button" className={nav} aria-label="Previous month" onClick={() => shift(-1)}><Icon name="left" className="size-4" /></button>
        <h2 className="font-extrabold">{MONTH_NAMES[month.m]} {month.y}</h2>
        <button type="button" className={nav} aria-label="Next month" onClick={() => shift(1)}><Icon name="right" className="size-4" /></button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs font-bold text-stem-500">
        {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((d) => <span key={d}>{d}</span>)}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {cells.map((d, i) => {
          if (!d) return <span key={i} />
          const iso = isoOf(new Date(month.y, month.m, d))
          const nTasks = tasks.filter((t) => t.date === iso && !t.done).length
          const exam = exams.some((e) => e.date === iso)
          return (
            <div key={i} className={`grid h-11 place-items-center rounded-lg border-2 text-sm font-bold ${iso === today ? "border-stem-900 bg-tomato-300" : "border-tomato-100"} ${exam ? "ring-2 ring-plum-500" : ""}`}
              title={[nTasks ? `${nTasks} task(s)` : "", exam ? "Test / exam" : ""].filter(Boolean).join(", ") || undefined}>
              <span>{d}</span>
              <span className="-mt-2 flex h-1.5 gap-0.5" aria-hidden>
                {nTasks > 0 && <span className="size-1.5 rounded-full bg-tomato-500" />}
                {exam && <span className="size-1.5 rounded-full bg-plum-500" />}
              </span>
            </div>
          )
        })}
      </div>
      <p className="mt-2 text-xs font-semibold text-stem-500">
        <span className="mr-1 inline-block size-2 rounded-full bg-tomato-500" /> task
        <span className="ml-3 mr-1 inline-block size-2 rounded-full bg-plum-500" /> test / exam
      </p>
    </section>
  )
}

function TaskEditor({ task, onClose }: { task: Partial<Task> | null; onClose: () => void }) {
  const { state, act } = useStore()
  const [t, setT] = useState<Omit<Task, "id"> & { id?: string }>({
    topicId: state.topics[0]?.id ?? null, title: "Do quiz", date: todayISO(), time: "19:00", done: false, ...task,
  })
  return (
    <div className="space-y-3 rounded-2xl border-2 border-tomato-300 bg-tomato-50 p-4">
      <h3 className="font-extrabold">{t.id ? "Edit task" : "New task"}</h3>
      <label className="block text-sm font-bold">Task
        <input value={t.title} onChange={(e) => setT({ ...t, title: e.target.value })} className="mt-1 w-full" />
      </label>
      <label className="block text-sm font-bold">Topic
        <select value={t.topicId ?? ""} onChange={(e) => setT({ ...t, topicId: e.target.value || null })} className="mt-1 w-full">
          <option value="">No topic</option>
          {state.topics.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm font-bold">Date<input type="date" value={t.date} onChange={(e) => setT({ ...t, date: e.target.value })} className="mt-1 w-full" /></label>
        <label className="block text-sm font-bold">Time<input type="time" value={t.time} onChange={(e) => setT({ ...t, time: e.target.value })} className="mt-1 w-full" /></label>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={btnPrimary} disabled={!t.title.trim() || !t.date || !t.time} onClick={() => { act.saveTask({ ...t, title: t.title.trim() }); onClose() }}>Save</button>
        <button type="button" className={btnGhost} onClick={onClose}>Cancel</button>
        {t.id && <button type="button" className={btnDanger} onClick={() => { act.deleteTask(t.id!); onClose() }}><Icon name="trash" className="size-4" /> Delete</button>}
      </div>
    </div>
  )
}

function ReminderSettings() {
  const { state, act } = useStore()
  const { reminderMinutes, notify } = state.settings
  const [perm, setPerm] = useState<string>("")
  useEffect(() => { if (typeof Notification !== "undefined") setPerm(Notification.permission) }, [])
  async function enable() {
    if (typeof Notification === "undefined") return
    const p = await Notification.requestPermission()
    setPerm(p)
    act.setSettings({ notify: p === "granted" })
  }
  return (
    <div className="space-y-3 rounded-2xl border-2 border-tomato-300 bg-tomato-50 p-4">
      <h3 className="font-extrabold">Settings for reminder</h3>
      <label className="block text-sm font-bold">Remind me before a task is due
        <select value={reminderMinutes} onChange={(e) => act.setSettings({ reminderMinutes: Number(e.target.value) })} className="mt-1 w-full">
          {[5, 10, 15, 30, 60].map((m) => <option key={m} value={m}>{m} minutes before</option>)}
        </select>
      </label>
      <div className="text-sm font-semibold text-stem-700">
        {perm === "denied" ? (
          <p>Browser notifications are blocked for this site. Reminders will still show on this page.</p>
        ) : notify && perm === "granted" ? (
          <button type="button" className={`${btnGhost} ${btnSmall}`} onClick={() => act.setSettings({ notify: false })}>Turn browser notifications off</button>
        ) : (
          <button type="button" className={`${btnGhost} ${btnSmall}`} onClick={enable}>Turn browser notifications on</button>
        )}
        <p className="mt-1 text-xs">Reminders only fire while Papermia is open in a tab.</p>
      </div>
    </div>
  )
}

function ExamEditor({ onClose }: { onClose: () => void }) {
  const { state, act } = useStore()
  const [list, setList] = useState<Exam[]>(state.exams)
  const patch = (id: string, p: Partial<Exam>) => setList((l) => l.map((e) => (e.id === id ? { ...e, ...p } : e)))
  return (
    <div className="space-y-3 rounded-2xl border-2 border-tomato-300 bg-tomato-50 p-4">
      <h3 className="font-extrabold">Edit tests/finals</h3>
      {list.length === 0 && <p className="text-sm font-semibold text-stem-700">No tests yet.</p>}
      {list.map((e) => (
        <div key={e.id} className="space-y-2 rounded-xl border-2 border-tomato-200 bg-white p-3">
          <div className="flex flex-wrap gap-2">
            <input value={e.name} onChange={(ev) => patch(e.id, { name: ev.target.value })} className="w-0 min-w-32 grow" aria-label="Test name" placeholder="Course or test name" />
            <input type="date" value={e.date} onChange={(ev) => patch(e.id, { date: ev.target.value })} aria-label="Test date" />
            <button type="button" className={`${btnDanger} ${btnSmall}`} aria-label="Delete test" onClick={() => setList((l) => l.filter((x) => x.id !== e.id))}><Icon name="trash" className="size-4" /></button>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {state.topics.map((t) => (
              <label key={t.id} className="flex items-center gap-1.5 text-sm font-semibold">
                <input type="checkbox" className="size-4 accent-tomato-300" checked={e.topicIds.includes(t.id)}
                  onChange={(ev) => patch(e.id, { topicIds: ev.target.checked ? [...e.topicIds, t.id] : e.topicIds.filter((x) => x !== t.id) })} /> {t.name}
              </label>
            ))}
          </div>
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={btnGhost} onClick={() => setList((l) => [...l, { id: crypto.randomUUID(), name: "", date: addDays(todayISO(), 14), topicIds: [] }])}><Icon name="plus" className="size-4" /> Add test</button>
        <button type="button" className={btnPrimary} onClick={() => { act.saveExams(list.filter((e) => e.name.trim()).map((e) => ({ ...e, name: e.name.trim() }))); onClose() }}>Save</button>
        <button type="button" className={btnGhost} onClick={onClose}>Cancel</button>
      </div>
    </div>
  )
}

function Countdown({ exam }: { exam: Exam | undefined }) {
  const now = useNow(1000)
  if (!exam || !now) return <p className="text-sm font-semibold text-stem-500">No upcoming test to count down to.</p>
  let ms = startOfExam(exam.date).getTime() - now.getTime()
  if (ms < 0) ms = 0
  const s = Math.floor(ms / 1000)
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60
  const unit = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`
  return (
    <p className="text-2xl font-extrabold" aria-live="off">
      {unit(d, "day")} {unit(h, "hour")} {m} mins {sec} secs
      <span className="block text-sm font-semibold text-stem-700">until {exam.name}</span>
    </p>
  )
}

export default function TodoPage() {
  const { state, ready, act } = useStore()
  const now = useNow(1000)
  const [panel, setPanel] = useState<null | { type: "task"; task: Partial<Task> | null } | { type: "reminder" } | { type: "plan" }>(null)
  const [editExams, setEditExams] = useState(false)
  const [countdown, setCountdown] = useState(false)
  const [toast, setToast] = useState<string | null>(null)

  useReminders(state.tasks, state.settings.reminderMinutes, state.settings.notify, setToast)

  const today = todayISO()
  const grouped = useMemo(() => {
    const open = state.tasks.filter((t) => !t.done || t.date === today)
    const byTopic = new Map<string, Task[]>()
    for (const t of open.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))) {
      const k = t.topicId ?? ""
      byTopic.set(k, [...(byTopic.get(k) ?? []), t])
    }
    return [...byTopic.entries()]
  }, [state.tasks, today])

  const upcoming = useMemo(() => [...state.exams].sort((a, b) => a.date.localeCompare(b.date)), [state.exams])
  const nextExam = upcoming.find((e) => e.date >= today)
  const prep = (e: Exam) => {
    const ts = e.topicIds.filter((id) => state.topics.some((t) => t.id === id))
    return ts.length ? Math.round(ts.reduce((n, id) => n + topicStats(state, id).preparation, 0) / ts.length) : 0
  }

  if (!ready) return null
  return (
    <>
      <PageTitle icon="todo" title="To-Do" sub="Your quizzes, reminders and upcoming tests." />
      {toast && (
        <p role="alert" className="mb-4 flex items-center justify-between rounded-xl border-2 border-stem-900 bg-tomato-300 px-4 py-2 font-bold">
          Reminder: {toast}
          <button type="button" className="underline" onClick={() => setToast(null)}>Dismiss</button>
        </p>
      )}
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <div className="space-y-4">
          <Section>
            {grouped.length === 0 && <Empty>Nothing to do. Plan a quiz on the Quiz page and it will show up here.</Empty>}
            <div className="space-y-4">
              {grouped.map(([topicId, tasks]) => (
                <div key={topicId}>
                  <h3 className="mb-1 font-bold underline decoration-tomato-300 decoration-2 underline-offset-2">
                    {state.topics.find((t) => t.id === topicId)?.name ?? "Other"}
                  </h3>
                  <ul className="space-y-2">
                    {tasks.map((t) => (
                      <li key={t.id} className="flex items-center gap-3 rounded-xl border-2 border-tomato-200 px-3 py-2">
                        <input type="checkbox" checked={t.done} onChange={() => act.toggleTask(t.id)} className="size-5 accent-tomato-300" aria-label={`Mark "${t.title}" done`} />
                        <button type="button" className={`flex-1 text-left font-bold ${t.done ? "line-through opacity-60" : ""}`} onClick={() => setPanel({ type: "task", task: t })}>
                          {t.title} on {fmtTime12(t.time)}
                          {t.date !== today && <span className="ml-2 text-xs font-semibold text-stem-500">{fmtDMY(t.date)}</span>}
                          {t.source && <span className="ml-2 rounded bg-tomato-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-stem-700">{t.source === "ai" ? "AI plan" : "Plan"}</span>}
                          {t.note && <span className="block text-xs font-semibold text-stem-500">{t.note}</span>}
                        </button>
                        {t.kind === "quiz" && t.topicId && !t.done && (
                          <Link href={`/quiz?topic=${t.topicId}`} className={`${btnGhost} ${btnSmall}`}>Open quiz</Link>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            {panel?.type === "task" && (
              <div className="mt-4"><TaskEditor key={panel.task?.id ?? "new"} task={panel.task} onClose={() => setPanel(null)} /></div>
            )}
            {panel?.type === "reminder" && <div className="mt-4"><ReminderSettings /></div>}
            {panel?.type === "plan" && <div className="mt-4"><PlannerPanel onClose={() => setPanel(null)} /></div>}
            <div className="mt-4 flex flex-wrap gap-2">
              <Link href="/quiz" className={btnGhost}><Icon name="plus" className="size-4" /> Plan a quiz</Link>
              <button type="button" className={btnPrimary} onClick={() => setPanel(panel?.type === "plan" ? null : { type: "plan" })}><Icon name="sparkle" className="size-4" /> Plan my study</button>
              <button type="button" className={btnGhost} onClick={() => setPanel(panel?.type === "reminder" ? null : { type: "reminder" })}><Icon name="cog" className="size-4" /> Settings for reminder</button>
            </div>
          </Section>
        </div>

        <div className="space-y-4">
          <div className="text-center">
            <p className="text-3xl font-extrabold">{now ? fmtClock(now) : " "}</p>
            <p className="text-xl font-extrabold">{now ? fmtLongDate(now) : " "}</p>
          </div>
          <Calendar tasks={state.tasks} exams={state.exams} />
          <Section title="Upcoming Tests/Exams">
            {upcoming.length === 0 ? <Empty>No tests added yet.</Empty> : (
              <div className="space-y-3">
                <div className="grid grid-cols-[minmax(0,1.6fr)_1fr_1fr] gap-2 text-center text-sm font-bold">
                  <span /><span>Next Date</span><span>Preparation (%)</span>
                </div>
                {upcoming.map((e) => (
                  <div key={e.id}>
                    <div className="grid grid-cols-[minmax(0,1.6fr)_1fr_1fr] items-center gap-2">
                      <span className="font-bold underline decoration-tomato-300 decoration-2 underline-offset-2">{e.name}</span>
                      <Cell>{fmtDMY(e.date)}{e.date < today ? " (past)" : ""}</Cell>
                      <Cell>{prep(e)}</Cell>
                    </div>
                    <ul className="ml-6 mt-2 overflow-hidden rounded-xl border-2 border-tomato-200">
                      {e.topicIds.map((id) => state.topics.find((t) => t.id === id)).filter((t) => !!t).map((t) => (
                        <li key={t.id} className="border-b-2 border-tomato-100 px-3 py-2 text-sm font-semibold underline decoration-tomato-200 decoration-2 underline-offset-2 last:border-b-0">{t.name}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 font-extrabold underline decoration-tomato-300 decoration-2 underline-offset-2">
                <input type="checkbox" className="size-5 accent-tomato-300" checked={countdown} onChange={(e) => setCountdown(e.target.checked)} /> Show countdown
              </label>
              <button type="button" className={btnGhost} onClick={() => setEditExams((v) => !v)}><Icon name="edit" className="size-4" /> Edit tests/finals</button>
            </div>
            {countdown && <div className="mt-3 text-center"><Countdown exam={nextExam} /></div>}
            {editExams && <div className="mt-4"><ExamEditor onClose={() => setEditExams(false)} /></div>}
          </Section>
        </div>
      </div>
    </>
  )
}
