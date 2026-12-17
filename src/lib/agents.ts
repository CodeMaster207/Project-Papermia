import type { AgentId, AiConnection, AppState } from "./types"

export const AGENTS: { id: AgentId; name: string; role: string; works: { href: string; label: string }[] }[] = [
  {
    id: "analyst",
    name: "Analyst",
    role: "Reads your lecture notes and past papers, then finds the most important notes and where they appear in exams.",
    works: [{ href: "/analysis", label: "PYP/Tutorial analysis" }],
  },
  {
    id: "rule-writer",
    name: "Rule writer",
    role: "Turns your description of what matters into a custom rule the Analyst can follow.",
    works: [{ href: "/analysis", label: "Custom rules" }],
  },
  {
    id: "planner",
    name: "Planner",
    role: "Builds a day-by-day study schedule from your test dates and how prepared you are for each topic.",
    works: [{ href: "/todo", label: "To-Do" }],
  },
  {
    id: "question-writer",
    name: "Question writer",
    role: "Writes practice questions in the style of your past papers, with answers, hints and the source they came from.",
    works: [{ href: "/quiz", label: "Quiz" }],
  },
  {
    id: "critic",
    name: "Critic",
    role: "Checks each written question against your notes and rejects any that are wrong or unsupported.",
    works: [{ href: "/quiz", label: "Quiz" }],
  },
  {
    id: "coach",
    name: "Coach",
    role: "Looks at your quiz results and suggests what to do next before your test.",
    works: [{ href: "/evaluation", label: "Evaluation" }],
  },
]

export const AGENT_IDS = AGENTS.map((a) => a.id)

/** The model an agent will use: the one picked for it, otherwise the one marked "In use". */
export function resolveConnection(s: AppState, agentId: AgentId): AiConnection | undefined {
  const picked = s.agents[agentId]?.connectionId
  const id = picked && s.aiConnections.some((c) => c.id === picked) ? picked : s.activeAiId
  return s.aiConnections.find((c) => c.id === id)
}
