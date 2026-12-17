import type { AppState } from "./types"
import { addDays, todayISO } from "./dates"

export const DEFAULT_RULE_ID = "rule-default"

export const emptyState = (): AppState => ({
  topics: [],
  materials: [],
  rules: [defaultRule()],
  findings: [],
  advice: [],
  runs: [],
  questions: [],
  attempts: [],
  tasks: [],
  exams: [],
  settings: { reminderMinutes: 10, notify: false },
  aiConnections: [],
  activeAiId: null,
  agents: {
    analyst: { connectionId: null },
    "rule-writer": { connectionId: null },
    planner: { connectionId: null },
    "question-writer": { connectionId: null },
    critic: { connectionId: null },
    coach: { connectionId: null },
  },
})

function defaultRule() {
  return {
    id: DEFAULT_RULE_ID,
    name: "Default",
    description:
      "A note is treated as important when it is linked to many past-paper questions, and more so when those questions carry high marks.",
    by: "App" as const,
    builtIn: true,
    topicIds: [],
    createdAt: todayISO(),
  }
}

/** Sample content that matches the wireframes. Findings here are examples, not real analysis. */
export function makeSeed(): AppState {
  const now = new Date().toISOString()
  const today = todayISO()
  const at = (daysAgo: number) => {
    const d = new Date()
    d.setDate(d.getDate() - daysAgo)
    return d.toISOString()
  }
  return {
    ...emptyState(),
    topics: [
      { id: "t5", name: "Topic 5: Maclaurin Series", createdAt: now },
      { id: "t6", name: "Topic 6: Taylor Series", createdAt: now },
    ],
    findings: [
      {
        id: "f5a",
        topicId: "t5",
        important: {
          label: "Lecture 5, slide 3",
          text: "Maclaurin series of e^x: 1 + x + x²/2! + x³/3! + …",
        },
        appears: [
          { label: "2024 Final, Q3(a) · 8 marks", text: "Find the Maclaurin series of e^(2x) up to the x³ term." },
          { label: "Tutorial 5, Q2", text: "Write the first four terms of the Maclaurin series of e^x." },
        ],
        summary: "Appears in 2 of the sample papers, worth up to 8 marks. Learn the standard series first.",
      },
      {
        id: "f5b",
        topicId: "t5",
        important: { label: "Lecture 5, slide 7", text: "Radius of convergence uses the ratio test." },
        appears: [{ label: "2023 Final, Q4(b) · 5 marks", text: "Find the radius of convergence of the series." }],
        summary: "Short, repeated question type. Practise the ratio test on three series.",
      },
      {
        id: "f6a",
        topicId: "t6",
        important: { label: "Lecture 6, slide 4", text: "Taylor polynomial of degree n about x = a." },
        appears: [{ label: "2024 Final, Q5 · 10 marks", text: "Find the degree-3 Taylor polynomial of ln x about x = 1." }],
        summary: "A 10-mark question in the sample paper. Practise expanding about points other than 0.",
      },
    ],
    questions: [
      {
        id: "q1", topicId: "t5", text: "What is the derivative of $x^2$?",
        answers: ["$2x$", "$x$", "$\\frac{x^3}{3}$", "$2$"], correct: 0,
        hint: "Use the power rule: bring the power down and subtract one from it.",
        showCalculator: false, showGraph: true, graph: "x^2",
      },
      {
        id: "q2", topicId: "t5", text: "What is the coefficient of $x^2$ in the Maclaurin series of $e^x$?",
        answers: ["$1$", "$\\frac{1}{2}$", "$2$", "$\\frac{1}{6}$"], correct: 1,
        hint: "The coefficient of $x^n$ is $\\frac{1}{n!}$.",
        showCalculator: true, showGraph: false, graph: "",
      },
      {
        id: "q3", topicId: "t6", text: "What is the Taylor polynomial of degree 1 of $\\ln x$ about $x=1$?",
        answers: ["$x-1$", "$x$", "$1-x$", "$\\ln x$"], correct: 0,
        hint: "Evaluate $f(1)$ and $f'(1)$, then use $f(1)+f'(1)(x-1)$.",
        showCalculator: false, showGraph: true, graph: "ln(x)",
      },
    ],
    attempts: [
      { id: "a1", questionId: "q1", topicId: "t5", correct: true, at: at(3) },
      { id: "a2", questionId: "q1", topicId: "t5", correct: false, at: at(1) },
      { id: "a3", questionId: "q1", topicId: "t5", correct: true, at: at(0) },
      { id: "a4", questionId: "q3", topicId: "t6", correct: false, at: at(2) },
      { id: "a5", questionId: "q3", topicId: "t6", correct: false, at: at(0) },
    ],
    tasks: [
      { id: "k1", topicId: "t5", title: "Do quiz", kind: "quiz", date: today, time: "19:00", done: false },
      { id: "k2", topicId: "t6", title: "Do quiz", kind: "quiz", date: today, time: "20:00", done: false },
    ],
    exams: [{ id: "e1", name: "Data Structure and Algorithms", date: addDays(today, 16), topicIds: ["t5", "t6"] }],
  }
}
