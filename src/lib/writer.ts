import { askJson, extractJson, listOf, str } from "./ask"
import { loadMaterial } from "./analyst"
import type { Part } from "./ai-types"
import { compile } from "./expr"
import type { Advice, AiConnection, Material, Question, Topic } from "./types"

// ---------- Question writer and Critic ----------

export type NewQuestion = Omit<Question, "id">
export type Rejected = { text: string; reason: string }
export type WriteResult =
  | { ok: true; accepted: NewQuestion[]; rejected: Rejected[]; /** the Critic could not check them */ unchecked: boolean; notes: string[] }
  | { ok: false; error: string }

const WRITER_SYSTEM =
  "You are the Question writer in a study planner. You write multiple-choice practice questions from a student's own lecture notes, in the style of their past papers. Use only the material you are given. Never invent facts that the notes do not support. Reply with JSON only."

const WRITER_SHAPE = `Reply with one JSON object, and nothing else, shaped like this:
{"questions":[{"text":"<the question>","answers":["<A>","<B>","<C>","<D>"],"correct":0,"hint":"<a nudge that does not give the answer away>","graph":"<an expression in x, or empty>","calculator":false,"source":"<label of the notes page it comes from, copied exactly>","evidence":"<the words from the notes that prove the answer, at most 200 characters>"}]}
Rules: every question has exactly 4 answers and exactly one is correct ("correct" is its position, 0 to 3, and should vary from question to question). The three wrong answers must be plausible but clearly wrong according to the notes. Never use "all of the above" or "none of the above". Write maths as $...$ LaTeX. "graph" is only for a question about a function of x: use only x, numbers, + - * / ^ ( ), pi, e and the functions sin cos tan asin acos atan exp ln log sqrt abs; otherwise leave it empty. Set "calculator" to true only when the working needs one.`

const CRITIC_SYSTEM =
  "You are the Critic in a study planner. You check practice questions against a student's lecture notes and reject any that are wrong, unsupported or unclear. Be strict: a student will learn from these. Reply with JSON only."

const CRITIC_SHAPE = `Reply with one JSON object, and nothing else, shaped like this:
{"verdicts":[{"n":1,"ok":true,"reason":"<one short sentence>"}]}
Give one verdict for every question, using its number. Say "ok":true only when ALL of these hold: the answer marked correct really is correct according to the material; each of the other three answers is clearly wrong; the question is clear and can be answered without a picture or diagram that is not shown; and it is not a trick question.`

const clean = (s: unknown, max: number) => str(s, max).replace(/\s+\n/g, "\n")

/** The marked answer as 0 to 3, from a number, "2", a letter such as "B" or "B.", or the answer's own text. */
function correctIndex(v: unknown, answers: string[]): number | null {
  if (typeof v === "number") return Number.isInteger(v) && v >= 0 && v <= 3 ? v : null
  if (typeof v !== "string") return null
  const s = v.trim()
  const letter = s.match(/^\(?([A-Da-d])(?:[.)]\s*.*)?$/)
  if (letter && (s.length <= 2 || /^\(?[A-Da-d][.)]/.test(s))) return "abcd".indexOf(letter[1].toLowerCase())
  if (/^[0-3]$/.test(s)) return Number(s)
  const i = answers.findIndex((a) => a.toLowerCase() === s.toLowerCase())
  return i >= 0 ? i : null
}

function validGraph(g: string): boolean {
  try {
    compile(g)(1)
    return true
  } catch {
    return false
  }
}

export function parseQuestions(reply: string, topicId: string, model: string): NewQuestion[] {
  const list = listOf(extractJson(reply), "questions")
  if (!list) throw new Error("the reply had no list of questions")
  const out: NewQuestion[] = []
  for (const q of list as Record<string, unknown>[]) {
    const text = clean(q?.text ?? q?.question, 500)
    const raw = Array.isArray(q?.answers) ? q.answers : Array.isArray(q?.options) ? q.options : Array.isArray(q?.choices) ? q.choices : []
    // answers may come as plain text, numbers, objects, or with a leading "A." label
    const answers = raw.slice(0, 4).map((a) => clean(typeof a === "number" ? String(a) : typeof a === "object" && a ? (a as Record<string, unknown>).text : a, 300).replace(/^\(?[A-Da-d][.)]\s+/, ""))
    if (!text || answers.length !== 4 || answers.some((a) => !a)) continue
    if (new Set(answers.map((a) => a.toLowerCase())).size !== 4) continue
    const correct = correctIndex(q?.correct ?? q?.correctIndex ?? q?.correct_answer ?? q?.correctAnswer ?? q?.answer, answers)
    if (correct === null) continue
    const g = clean(q?.graph, 120)
    const graph = g && validGraph(g) ? g : ""
    out.push({
      topicId, text, answers: answers as NewQuestion["answers"], correct: correct as 0 | 1 | 2 | 3,
      hint: clean(q?.hint, 300), showCalculator: q?.calculator === true, showGraph: !!graph, graph,
      source: "ai", model, from: clean(q?.source, 200) || undefined, checked: false,
    })
  }
  if (!list.length) throw new Error("it contained no questions")
  if (!out.length) throw new Error("none of its questions had four different answers and one marked correct")
  return out
}

function parseVerdicts(reply: string): Map<number, { ok: boolean; reason: string }> {
  const list = listOf(extractJson(reply), "verdicts")
  if (!list) throw new Error("the reply had no list of verdicts")
  const out = new Map<number, { ok: boolean; reason: string }>()
  for (const v of list as Record<string, unknown>[]) {
    const n = typeof v?.n === "string" ? Number(v.n) : v?.n
    const ok = typeof v?.ok === "string" ? /^(true|yes)$/i.test(v.ok) : v?.ok
    if (typeof n === "number" && Number.isFinite(n) && typeof ok === "boolean") out.set(n, { ok, reason: str(v.reason, 200) })
  }
  if (!out.size) throw new Error("no usable verdicts")
  return out
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "")

export type WriteArgs = {
  topic: Topic
  materials: Material[]
  /** Questions the topic already has, so the new ones do not repeat them */
  existing: Question[]
  count: number
  focus: string
  writer: AiConnection
  writerVision: boolean
  critic: AiConnection | undefined
  criticVision: boolean
}

/** The Question writer drafts questions from the notes; the Critic then checks each one against the same material. */
export async function writeQuestions(a: WriteArgs, progress: (step: string) => void): Promise<WriteResult> {
  const count = Math.max(1, Math.min(5, a.count))
  const loaded = await loadMaterial(a.topic, a.materials, a.writer, a.writerVision, progress, { use: ["notes", "pyp"], need: ["notes"] })
  if (!loaded.ok) return loaded
  const ask = count === 1 ? 2 : count + 1 // a spare one, because the Critic may reject some
  const seen = a.existing.slice(-40).map((q) => `- ${q.text.slice(0, 120)}`).join("\n")
  const intro =
    `Topic: ${a.topic.name}\nWrite ${ask} multiple-choice questions for this topic from the lecture notes below. The past papers show the style and difficulty to aim for; do not copy their questions.\n` +
    (a.focus.trim() ? `The student asked for: ${a.focus.trim().slice(0, 300)}\n` : "") +
    (seen ? `Questions the quiz already has (do not repeat them):\n${seen}\n` : "") +
    "\nBelow is the material. Each piece has a label in square brackets.\n"
  progress(`Question writer: asking ${a.writer.label}...`)
  const drafted = await askJson(
    a.writer, WRITER_SYSTEM, [{ type: "text", text: intro }, ...loaded.parts, { type: "text", text: `\n${WRITER_SHAPE}` }],
    (reply) => parseQuestions(reply, a.topic.id, a.writer.model), { maxTokens: 4096, progress },
  )
  if (!drafted.ok) return { ok: false, error: drafted.error.replace("this agent", "the Question writer") }

  const taken = new Set(a.existing.map((q) => norm(q.text)))
  const fresh = drafted.value.filter((q) => !taken.has(norm(q.text)))
  const notes = [...loaded.warnings]
  if (!fresh.length) return { ok: false, error: "The questions it wrote were already in your quiz. Try again, or ask for something different." }

  if (!a.critic) {
    notes.push("No model is set for the Critic, so these questions were not checked.")
    return { ok: true, accepted: fresh.slice(0, count), rejected: [], unchecked: true, notes }
  }
  progress(`Critic: checking against your notes with ${a.critic.label}...`)
  const material = a.critic.id === a.writer.id
    ? loaded
    : await loadMaterial(a.topic, a.materials, a.critic, a.criticVision, progress, { use: ["notes", "pyp"], need: ["notes"] })
  if (!material.ok) {
    notes.push(`The Critic could not read your files, so these questions were not checked. ${material.error}`)
    return { ok: true, accepted: fresh.slice(0, count), rejected: [], unchecked: true, notes }
  }
  const list = fresh
    .map((q, i) => `Question ${i + 1}: ${q.text}\n` + q.answers.map((t, j) => `  ${"ABCD"[j]}. ${t}${j === q.correct ? "   <- marked correct" : ""}`).join("\n") + (q.from ? `\n  (the writer says it comes from: ${q.from})` : ""))
    .join("\n\n")
  const intro2 = `Topic: ${a.topic.name}\nCheck the questions at the end against the material below. Each piece of material has a label in square brackets.\n`
  const parts: Part[] = [{ type: "text", text: intro2 }, ...material.parts, { type: "text", text: `\n=== QUESTIONS TO CHECK ===\n${list}\n\n${CRITIC_SHAPE}` }]
  const checked = await askJson(a.critic, CRITIC_SYSTEM, parts, parseVerdicts, { maxTokens: 2048, progress })
  if (!checked.ok) {
    notes.push(`The Critic could not check the questions (${checked.error}), so they were not checked.`)
    return { ok: true, accepted: fresh.slice(0, count), rejected: [], unchecked: true, notes }
  }
  const accepted: NewQuestion[] = []
  const rejected: Rejected[] = []
  fresh.forEach((q, i) => {
    const v = checked.value.get(i + 1)
    if (v?.ok) accepted.push({ ...q, checked: true })
    else rejected.push({ text: q.text, reason: v?.reason || "The Critic did not approve it." })
  })
  return { ok: true, accepted: accepted.slice(0, count), rejected, unchecked: false, notes }
}

// ---------- Coach ----------

export type CoachResult = { ok: true; advice: Pick<Advice, "text" | "plan"> } | { ok: false; error: string }

const COACH_SYSTEM =
  "You are the Coach in a study planner. You look at a student's quiz results and tell them what to do next before their test. Use only the facts you are given: never invent scores, dates, topics or questions. Be specific, honest and encouraging. Reply with JSON only."

const COACH_SHAPE = `Reply with one JSON object, and nothing else, shaped like this:
{"suggestion":"<two or three sentences answering: how can the student still prepare for the next test?>","plan":[{"when":"<Today, Tomorrow, or a day such as Day 3>","do":"<one concrete action>"}]}
Rules: give 3 to 6 plan steps, in order, all before the test date when there is one. Refer to the student's own wrong questions and important notes where that helps. Write maths as $...$ LaTeX.`

export function parseAdvice(reply: string): Pick<Advice, "text" | "plan"> {
  const root = extractJson(reply) as { suggestion?: unknown; plan?: unknown }
  const text = str(root?.suggestion, 900)
  const plan = (Array.isArray(root?.plan) ? (root.plan as Record<string, unknown>[]) : [])
    .slice(0, 6)
    .map((s) => ({ when: str(s?.when, 40), do: str(s?.do, 300) }))
    .filter((s) => s.do)
  if (!text) throw new Error("no suggestion")
  return { text, plan }
}

/** `facts` is a plain-text summary of the topic built from the student's own data. */
export async function askCoach(conn: AiConnection, topicName: string, facts: string, progress: (step: string) => void): Promise<CoachResult> {
  progress(`Asking ${conn.label}...`)
  const r = await askJson(conn, COACH_SYSTEM, [{ type: "text", text: `Topic: ${topicName}\n\n${facts}\n\n${COACH_SHAPE}` }], parseAdvice, { maxTokens: 2048, progress })
  return r.ok ? { ok: true, advice: r.value } : { ok: false, error: r.error.replace("this agent", "the Coach") }
}

// ---------- Rule writer ----------

export type RuleResult = { ok: true; name: string; description: string } | { ok: false; error: string }

const RULE_SYSTEM =
  "You are the Rule writer in a study planner. A student describes, in their own words, what should count as an important point to study. You turn that into a rule that another agent, the Analyst, follows when it picks the most important lecture notes by reading past exam papers. Reply with JSON only."

const RULE_SHAPE = `Reply with one JSON object, and nothing else, shaped like this:
{"name":"<a short name, at most 50 characters>","description":"<one to three sentences, written as an instruction to the Analyst, saying how to decide which notes matter most>"}
The rule must stay true to what the student asked for. Do not add goals they did not mention.`

export async function writeRule(conn: AiConnection, wish: string, progress: (step: string) => void): Promise<RuleResult> {
  progress(`Asking ${conn.label}...`)
  const r = await askJson(
    conn, RULE_SYSTEM, [{ type: "text", text: `The student says:\n"""\n${wish.trim().slice(0, 800)}\n"""\n\n${RULE_SHAPE}` }],
    (reply) => {
      const o = extractJson(reply) as { name?: unknown; description?: unknown }
      const name = str(o?.name, 60)
      const description = str(o?.description, 600)
      if (!name || !description) throw new Error("incomplete rule")
      return { name, description }
    },
    { maxTokens: 512, progress },
  )
  return r.ok ? { ok: true, ...r.value } : { ok: false, error: r.error.replace("this agent", "the Rule writer") }
}
