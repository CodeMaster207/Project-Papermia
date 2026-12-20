import { askJson, extractJson, listOf, str } from "./ask"
import { addDays, daysBetween } from "./dates"
import { squash } from "./highlight"
import type { AiConnection, AppState, Task } from "./types"

/**
 * The Planner agent. It reads the student's tests, how prepared they are for each topic and what the other
 * agents found, and proposes revision sessions. Whatever the model says is then checked by plain code
 * (dates inside the study window, real topics, no clashes, a cap per day), so a careless reply cannot put
 * nonsense on the To-Do list. If the model is not available, `basicPlan` makes a plan with no AI at all.
 */

export type PlanOptions = {
  /** The tests to plan for */
  examIds: string[]
  /** At most this many sessions on one day */
  perDay: number
  /** The first session of the day, HH:MM */
  time: string
}

export type PlannedTask = Omit<Task, "id" | "createdAt">

export type PlanResult =
  | { ok: true; tasks: PlannedTask[]; summary: string; dropped: string[]; coversUntil: string }
  | { ok: false; error: string }

const MAX_TASKS = 40
const MAX_DAYS = 28
const LAST_TIME = "22:30"

const pad = (n: number) => String(n).padStart(2, "0")

export function addMinutes(hhmm: string, mins: number) {
  const [h, m] = hhmm.split(":").map(Number)
  const t = Math.min(23 * 60 + 59, Math.max(0, h * 60 + m + mins))
  return `${pad(Math.floor(t / 60))}:${pad(t % 60)}`
}

type PlanTopic = {
  id: string
  name: string
  /** The soonest selected test that covers it */
  deadline: string
  examName: string
  preparation: number
  questions: number
  untried: number
  wrong: number
  notePages: number
  important: string[]
}

type Window = { topics: PlanTopic[]; end: string; lastDay: Record<string, string> }

/** The topics a plan covers, the day each must be ready by, and the last day the plan can reach. */
export function planWindow(s: AppState, o: PlanOptions, today: string): Window {
  const exams = s.exams.filter((e) => o.examIds.includes(e.id) && e.date > today)
  const byTopic = new Map<string, { date: string; name: string }>()
  for (const e of exams) {
    for (const id of e.topicIds) {
      if (!s.topics.some((t) => t.id === id)) continue
      const cur = byTopic.get(id)
      if (!cur || e.date < cur.date) byTopic.set(id, { date: e.date, name: e.name })
    }
  }
  const topics: PlanTopic[] = []
  for (const [id, d] of byTopic) {
    const t = s.topics.find((x) => x.id === id)!
    const qs = s.questions.filter((q) => q.topicId === id)
    const tried = qs.filter((q) => s.attempts.some((a) => a.questionId === q.id))
    const latestRight = qs.filter((q) => {
      const l = s.attempts.filter((a) => a.questionId === q.id).sort((a, b) => a.at.localeCompare(b.at))
      return l.length > 0 && l[l.length - 1].correct
    })
    const wrong = qs.filter((q) => s.attempts.some((a) => a.questionId === q.id && !a.correct))
    const notePages = s.materials
      .filter((m) => m.topicId === id && m.kind === "notes")
      .reduce((n, m) => n + Math.max(0, (m.pages ?? 1) - m.excluded.length), 0)
    topics.push({
      id, name: t.name, deadline: d.date, examName: d.name,
      preparation: qs.length ? Math.round((100 * latestRight.length) / qs.length) : 0,
      questions: qs.length, untried: qs.length - tried.length, wrong: wrong.length, notePages,
      important: s.findings.filter((f) => f.topicId === id && f.source === "ai").slice(0, 3).map((f) => f.important.text.slice(0, 120)),
    })
  }
  topics.sort((a, b) => a.deadline.localeCompare(b.deadline) || a.name.localeCompare(b.name))
  // a topic can be studied up to the day before its test, and never further than MAX_DAYS ahead
  const horizon = addDays(today, MAX_DAYS - 1)
  const lastDay: Record<string, string> = {}
  let end = today
  for (const t of topics) {
    const last = addDays(t.deadline, -1)
    lastDay[t.id] = last < horizon ? last : horizon
    if (lastDay[t.id] > end) end = lastDay[t.id]
  }
  return { topics, end, lastDay }
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
const weekday = (iso: string) => WEEKDAYS[new Date(`${iso}T12:00:00`).getDay()]

/** Open tasks already on the To-Do list, as "date time" keys, so the plan can stay clear of them. */
function takenSlots(s: AppState, replaceEarlier: boolean, today: string) {
  return new Set(
    s.tasks
      .filter((t) => !t.done && !(replaceEarlier && t.source && t.date >= today))
      .map((t) => `${t.date} ${t.time}`),
  )
}

function planFacts(s: AppState, o: PlanOptions, w: Window, today: string, nowHHMM: string, replaceEarlier: boolean) {
  const lines = [`Today: ${today} (${weekday(today)}), the time now is ${nowHHMM}.`]
  lines.push(`The student can fit at most ${o.perDay} session${o.perDay === 1 ? "" : "s"} a day. Their usual study time is ${o.time}. Sessions run from 08:00 to ${LAST_TIME}.`)
  lines.push("", "Topics to plan (each must be studied before its test; the last day to study it is given):")
  for (const t of w.topics) {
    const bits = [
      `test: ${t.examName} on ${t.deadline} (${daysBetween(today, t.deadline)} day(s) away)`,
      `last study day: ${w.lastDay[t.id]}`,
      `preparation ${t.preparation}%`,
      t.questions ? `${t.questions} quiz question(s), ${t.untried} not tried yet, ${t.wrong} answered wrongly at least once` : "no quiz questions yet",
      `${t.notePages} page(s) of lecture notes`,
    ]
    lines.push(`- ${t.name} | ${bits.join(" | ")}`)
    if (t.important.length) lines.push(`  most important notes: ${t.important.join("; ")}`)
    const advice = s.advice.find((a) => a.topicId === t.id)
    if (advice) lines.push(`  the Coach advised: ${advice.text.slice(0, 220)}`)
  }
  const taken = [...takenSlots(s, replaceEarlier, today)].sort().slice(0, 30)
  if (taken.length) lines.push("", "These slots are already taken, so do not use them:", ...taken.map((k) => `- ${k}`))
  return lines.join("\n")
}

const SYSTEM =
  "You are the Planner in a study planner. You turn a student's test dates and how prepared they are into a realistic revision schedule. Put more sessions on topics with low preparation or an early test, and keep sessions short and specific. Use only the facts you are given: never invent topics, dates or test names. Reply with JSON only."

const SHAPE = `Reply with one JSON object, and nothing else, shaped like this:
{"summary":"<two sentences on how the plan is organised and why>","tasks":[{"date":"YYYY-MM-DD","time":"HH:MM","topic":"<a topic name copied exactly from the list>","type":"study or quiz","title":"<short action, at most 8 words, e.g. Revise the remainder term>","note":"<optional: one line on what to focus on>"}]}
Rules: every task must be on or after today and on or before that topic's last study day. Use at most ${MAX_TASKS} tasks and at most the sessions per day given. Use "quiz" only for topics that have quiz questions, and put a quiz after a revision session, not before it. Spend the day before a test on the topics that test covers. Do not use a taken slot.`

// ---------- checking what the model returned ----------

type Raw = Record<string, unknown>

/** Matches the topic name the model wrote to a real topic, forgiving of case, punctuation and a missing prefix. */
function findTopic(topics: PlanTopic[], name: string) {
  const q = squash(name)
  if (!q) return undefined
  const exact = topics.find((t) => squash(t.name) === q)
  if (exact) return exact
  // a shortened or extended name counts only when exactly one topic fits it
  const near = q.length >= 6 ? topics.filter((t) => squash(t.name).includes(q) || q.includes(squash(t.name))) : []
  return near.length === 1 ? near[0] : undefined
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const TIME_RE = /^([01]?\d|2[0-3]):([0-5]\d)$/

/** Throws when the reply is not a plan at all. Individual bad tasks are dropped, with a reason each. */
export function checkPlan(
  reply: string, w: Window, o: PlanOptions, today: string, nowHHMM: string, taken: Set<string>,
): { summary: string; tasks: PlannedTask[]; dropped: string[] } {
  const parsed = extractJson(reply)
  const rawTasks = listOf(parsed, "tasks")
  if (!rawTasks) throw new Error("the reply had no list of tasks")
  const root = (Array.isArray(parsed) ? {} : parsed) as { summary?: unknown }
  const dropped: string[] = []
  const seen = new Set<string>()
  const perDay = new Map<string, number>()
  const out: PlannedTask[] = []
  const raws = (rawTasks as Raw[]).filter((r) => r && typeof r === "object").map((r, i) => ({ r, i }))
  // earlier days first, so the per-day cap and the total cap cut the far future, not the near days
  raws.sort((a, b) => `${str(a.r.date, 10)} ${str(a.r.time, 5)}`.localeCompare(`${str(b.r.date, 10)} ${str(b.r.time, 5)}`) || a.i - b.i)
  for (const { r } of raws) {
    const title = str(r.title, 90)
    const label = title || "(no title)"
    const topic = findTopic(w.topics, str(r.topic, 120))
    if (!topic) { dropped.push(`“${label}”: the topic “${str(r.topic, 60)}” is not one of yours.`); continue }
    const date = str(r.date, 10)
    if (!DATE_RE.test(date) || Number.isNaN(Date.parse(`${date}T12:00:00`))) { dropped.push(`“${label}”: “${date}” is not a date.`); continue }
    if (date < today) { dropped.push(`“${label}”: ${date} has already passed.`); continue }
    if (date > w.lastDay[topic.id]) { dropped.push(`“${label}”: ${date} is after the last day to study ${topic.name}.`); continue }
    const tm = str(r.time, 5).match(TIME_RE)
    const time = tm ? `${pad(Number(tm[1]))}:${tm[2]}` : o.time
    if (time < "06:00" || time > LAST_TIME) { dropped.push(`“${label}”: ${time} is too early or too late.`); continue }
    if (date === today && time <= nowHHMM) { dropped.push(`“${label}”: ${time} has already passed today.`); continue }
    if (!title) { dropped.push("A session with no title."); continue }
    if (taken.has(`${date} ${time}`)) { dropped.push(`“${label}”: ${date} at ${time} is already taken.`); continue }
    const key = `${date} ${time}`
    if (seen.has(key)) { dropped.push(`“${label}”: two sessions at the same time.`); continue }
    if ((perDay.get(date) ?? 0) >= o.perDay) { dropped.push(`“${label}”: more than ${o.perDay} session(s) on ${date}.`); continue }
    if (out.length >= MAX_TASKS) { dropped.push(`“${label}”: the plan is limited to ${MAX_TASKS} sessions.`); continue }
    seen.add(key)
    perDay.set(date, (perDay.get(date) ?? 0) + 1)
    const quiz = String(r.type).toLowerCase() === "quiz" && topic.questions > 0
    out.push({ topicId: topic.id, title, kind: quiz ? "quiz" : "study", source: "ai", note: str(r.note, 160) || undefined, date, time, done: false })
  }
  if (out.length === 0) throw new Error("no usable tasks")
  return { summary: str(root.summary, 500), tasks: out, dropped }
}

// ---------- the AI planner ----------

export async function askPlanner(
  conn: AiConnection, s: AppState, o: PlanOptions, today: string, nowHHMM: string, replaceEarlier: boolean,
  progress: (step: string) => void,
): Promise<PlanResult> {
  const w = planWindow(s, o, today)
  if (w.topics.length === 0) return { ok: false, error: "None of the chosen tests has a topic that can still be planned. Check the test dates and topics on the To-Do page." }
  const taken = takenSlots(s, replaceEarlier, today)
  progress(`Asking ${conn.label}...`)
  const r = await askJson(
    conn, SYSTEM, [{ type: "text", text: `${planFacts(s, o, w, today, nowHHMM, replaceEarlier)}\n\n${SHAPE}` }],
    (reply) => checkPlan(reply, w, o, today, nowHHMM, taken),
    { maxTokens: 4096, progress },
  )
  if (!r.ok) return { ok: false, error: r.error.replace("this agent", "the Planner") }
  return { ok: true, tasks: r.value.tasks, summary: r.value.summary, dropped: r.value.dropped, coversUntil: w.end }
}

// ---------- the plan with no AI ----------

/**
 * A plain schedule from the same facts: each free slot goes to the topic that needs it most (low preparation,
 * early test), revision sessions alternate with quizzes, and the day before a test is a final review.
 * It needs no model, so it also works when no model is paired or the model is down.
 */
export function basicPlan(s: AppState, o: PlanOptions, today: string, nowHHMM: string, replaceEarlier: boolean): PlanResult {
  const w = planWindow(s, o, today)
  if (w.topics.length === 0) return { ok: false, error: "None of the chosen tests has a topic that can still be planned. Check the test dates and topics on the To-Do page." }
  const taken = takenSlots(s, replaceEarlier, today)
  const count = new Map<string, number>()
  const out: PlannedTask[] = []
  let lastDate = today
  for (let d = 0; d < MAX_DAYS && out.length < MAX_TASKS; d++) {
    const date = addDays(today, d)
    if (date > w.end) break
    const open = w.topics.filter((t) => date <= w.lastDay[t.id])
    if (open.length === 0) continue
    for (let k = 0; k < o.perDay && out.length < MAX_TASKS; k++) {
      const time = addMinutes(o.time, k * 90)
      if (time > LAST_TIME || (date === today && time <= nowHHMM) || taken.has(`${date} ${time}`)) continue
      const need = (t: PlanTopic) => {
        const left = daysBetween(date, t.deadline)
        return ((110 - t.preparation) * (1 + 4 / Math.max(1, left))) / (1 + (count.get(t.id) ?? 0))
      }
      const pick = [...open].sort((a, b) => need(b) - need(a))[0]
      const n = count.get(pick.id) ?? 0
      count.set(pick.id, n + 1)
      const finalDay = date === w.lastDay[pick.id] && daysBetween(date, pick.deadline) === 1
      const quiz = pick.questions > 0 && !finalDay && n % 2 === 1
      out.push({
        topicId: pick.id, date, time, done: false, source: "basic", kind: quiz ? "quiz" : "study",
        title: quiz ? "Do quiz" : finalDay ? "Final review of the notes" : "Revise the notes",
        note: quiz
          ? pick.wrong ? `Start with the ${pick.wrong} question${pick.wrong === 1 ? "" : "s"} you got wrong.` : undefined
          : pick.important[0] ? `Focus on: ${pick.important[0]}` : undefined,
      })
      lastDate = date
    }
  }
  if (out.length === 0) return { ok: false, error: "There is no free time left before those tests. Try a later start time or more sessions a day." }
  return {
    ok: true, tasks: out, coversUntil: lastDate, dropped: [],
    summary: "Made without AI: each free slot goes to the topic that needs it most, with revision and quizzes taking turns and a final review the day before each test.",
  }
}
