export type Kind = "notes" | "pyp"

export type Topic = { id: string; name: string; createdAt: string }

export type DocFormat = "pdf" | "docx" | "pptx" | "xlsx" | "doc" | "ppt" | "xls" | "csv" | "md" | "ipynb" | "image"

export type Material = {
  id: string
  topicId: string
  kind: Kind
  name: string
  mime: string
  /** Older saved files have no format; it is worked out from the mime type and name. */
  format?: DocFormat
  /** Pages, slides, sheets or sections. null when it could not be read */
  pages: number | null
  /** 1-based pages the user removed from the topic (the file itself is unchanged) */
  excluded: number[]
  addedAt: string
}

export type Rule = {
  id: string
  name: string
  description: string
  by: "App" | "You"
  builtIn?: boolean
  /** topics that use this rule; the built-in Default rule applies to every topic not claimed by another rule */
  topicIds: string[]
  createdAt: string
}

/** Where a finding points in a stored file, so the real page can be opened with the spot highlighted. */
export type Ref = {
  materialId: string
  /** 1-based page, slide, sheet or section */
  page: number
  /** Words copied from the page, used to find the spot on a page that has text */
  quote?: string
  /** A scanned page has no text to search, so the model may mark the spot: [left, top, right, bottom] as fractions of the page */
  box?: [number, number, number, number]
}

/** A finding. Sample findings have no source; real ones come from the Analyst agent. */
export type Finding = {
  id: string
  topicId: string
  important: { label: string; text: string; ref?: Ref }
  appears: { label: string; text: string; ref?: Ref }[]
  summary: string
  source?: "ai"
  /** The model that wrote it */
  model?: string
  madeAt?: string
}

export type Question = {
  id: string
  topicId: string
  text: string
  answers: [string, string, string, string]
  correct: 0 | 1 | 2 | 3
  hint: string
  showCalculator: boolean
  showGraph: boolean
  /** an expression in x, such as "x^2 - 3x" */
  graph: string
  /** Set on questions the Question writer made */
  source?: "ai"
  model?: string
  /** The part of the notes it came from */
  from?: string
  /** Whether the Critic agreed with it. false means it was not checked. */
  checked?: boolean
}

/** Advice written by the Coach for one topic. */
export type Advice = {
  topicId: string
  text: string
  plan: { when: string; do: string }[]
  model: string
  madeAt: string
}

export type Attempt = { id: string; questionId: string; topicId: string; correct: boolean; at: string }

export type Task = {
  id: string
  topicId: string | null
  title: string
  /** "quiz" tasks are set on the Quiz page and tick themselves off when the topic's quiz is finished. "study" tasks are revision sessions. */
  kind?: "quiz" | "study"
  /** Set on tasks the Planner made: "ai" from a model, "basic" from the built-in rules (no AI) */
  source?: "ai" | "basic"
  /** A line of detail, e.g. what to revise in a study session */
  note?: string
  /** When the task was made. Quiz tasks finish when every question has been answered after this. */
  createdAt?: string
  /** YYYY-MM-DD */
  date: string
  /** HH:MM, 24-hour */
  time: string
  done: boolean
}

export type Exam = { id: string; name: string; date: string; topicIds: string[] }

export type Settings = { reminderMinutes: number; notify: boolean }

export type AiProvider = "anthropic" | "openai" | "google" | "ollama"

export type AiConnection = {
  id: string
  provider: AiProvider
  label: string
  model: string
  /** Stored in this browser only. Empty for Ollama. */
  apiKey: string
  /** Ollama only */
  baseUrl?: string
  /** Whether the model can read images (scanned pages). Checked when paired; the user can override it. */
  vision?: boolean
  pairedAt?: string
  lastTested?: string
  ok?: boolean
  error?: string
  /** When an AI feature last called this model (a connection test does not count) */
  lastUsed?: string
  /** What it was last used for, e.g. "Analysis" */
  lastUsedFor?: string
  uses?: number
}

/** One entry in the activity trace: something an agent did, or tried and failed to do. */
export type Run = { id: string; agent: AgentId; task: string; model: string; at: string; ok: boolean; error?: string }

export type AgentId = "analyst" | "rule-writer" | "planner" | "question-writer" | "critic" | "coach"

export type AgentState = {
  /** The paired model picked for this agent. null means "use the model marked In use". */
  connectionId: string | null
  lastUsed?: string
  /** What it last did, e.g. "Analysed Topic 5" */
  lastTask?: string
  uses?: number
}

export type AppState = {
  topics: Topic[]
  materials: Material[]
  rules: Rule[]
  findings: Finding[]
  advice: Advice[]
  questions: Question[]
  attempts: Attempt[]
  tasks: Task[]
  exams: Exam[]
  settings: Settings
  aiConnections: AiConnection[]
  activeAiId: string | null
  agents: Record<AgentId, AgentState>
  /** The latest agent activity, newest last, kept to the last 60 entries */
  runs: Run[]
}
