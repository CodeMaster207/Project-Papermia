import type { AiProvider } from "./types"

export const PROVIDERS: { id: AiProvider; name: string; keyHint: string; keyUrl: string }[] = [
  { id: "anthropic", name: "Anthropic (Claude)", keyHint: "sk-ant-...", keyUrl: "https://console.anthropic.com/settings/keys" },
  { id: "openai", name: "OpenAI (GPT)", keyHint: "sk-...", keyUrl: "https://platform.openai.com/api-keys" },
  { id: "google", name: "Google (Gemini)", keyHint: "AIza...", keyUrl: "https://aistudio.google.com/apikey" },
  { id: "ollama", name: "Ollama (runs on your computer)", keyHint: "", keyUrl: "https://ollama.com/download" },
]

export const OLLAMA_DEFAULT = "http://localhost:11434"

type Result<T> = { ok: true; value: T } | { ok: false; error: string }

async function relay<T>(body: object, pick: (j: { models?: string[] }) => T): Promise<Result<T>> {
  try {
    const res = await fetch("/api/ai", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })
    const j = await res.json()
    if (!res.ok || !j.ok) return { ok: false, error: j.error ?? `Request failed (${res.status})` }
    return { ok: true, value: pick(j) }
  } catch {
    return { ok: false, error: "Could not reach the Papermia server." }
  }
}

function cleanBase(url: string) {
  return (url.trim() || OLLAMA_DEFAULT).replace(/\/+$/, "")
}

const OLLAMA_HELP =
  "Could not reach Ollama. Check it is running, and that it allows this site: start it with OLLAMA_ORIGINS set to this page's address."

export async function listModels(provider: AiProvider, apiKey: string, baseUrl?: string): Promise<Result<string[]>> {
  if (provider === "ollama") {
    try {
      const res = await fetch(`${cleanBase(baseUrl ?? "")}/api/tags`)
      if (!res.ok) return { ok: false, error: `Ollama answered ${res.status}.` }
      const j = (await res.json()) as { models?: { name: string }[] }
      return { ok: true, value: (j.models ?? []).map((m) => m.name) }
    } catch {
      return { ok: false, error: OLLAMA_HELP }
    }
  }
  return relay({ action: "models", provider, apiKey }, (j) => j.models ?? [])
}

export async function testConnection(provider: AiProvider, apiKey: string, model: string, baseUrl?: string): Promise<Result<true>> {
  if (provider === "ollama") {
    try {
      const res = await fetch(`${cleanBase(baseUrl ?? "")}/api/chat`, {
        method: "POST",
        body: JSON.stringify({ model, stream: false, messages: [{ role: "user", content: "Reply with the single word OK." }] }),
      })
      if (!res.ok) return { ok: false, error: `Ollama answered ${res.status}. Is the model "${model}" pulled?` }
      return { ok: true, value: true }
    } catch {
      return { ok: false, error: OLLAMA_HELP }
    }
  }
  return relay({ action: "test", provider, apiKey, model }, () => true as const)
}

export const maskKey = (k: string) => (k ? `••••${k.slice(-4)}` : "no key needed")

// ---------- Generating text (any provider) ----------

import type { AiConnection } from "./types"
import type { GenerateRequest, Part } from "./ai-types"

type Target = Pick<AiConnection, "provider" | "apiKey" | "model" | "baseUrl">

/** Joins neighbouring text pieces into one, so a topic with hundreds of pages is a handful of parts, not hundreds. */
export function mergeText(parts: Part[]): Part[] {
  const out: Part[] = []
  for (const p of parts) {
    const last = out[out.length - 1]
    if (p.type === "text" && last?.type === "text") out[out.length - 1] = { type: "text", text: `${last.text}\n${p.text}` }
    else out.push(p)
  }
  return out
}

/** One call to any paired model. Cloud providers go through the server; Ollama is called straight from the browser. */
export async function generate(c: Target, req: GenerateRequest): Promise<Result<string>> {
  if (c.provider === "ollama") {
    try {
      const text = req.parts.filter((p) => p.type === "text").map((p) => (p as { text: string }).text).join("\n\n")
      const images = req.parts.filter((p) => p.type === "image").map((p) => (p as { data: string }).data)
      const res = await fetch(`${cleanBase(c.baseUrl ?? "")}/api/chat`, {
        method: "POST",
        body: JSON.stringify({
          model: c.model, stream: false, ...(req.json ? { format: "json" } : {}),
          options: { num_predict: req.maxTokens ?? 4096, num_ctx: 32768 },
          messages: [
            ...(req.system ? [{ role: "system", content: req.system }] : []),
            { role: "user", content: text, ...(images.length ? { images } : {}) },
          ],
        }),
      })
      if (!res.ok) return { ok: false, error: `Ollama answered ${res.status}. Is the model "${c.model}" pulled?` }
      return { ok: true, value: ((await res.json()) as { message?: { content?: string } }).message?.content ?? "" }
    } catch {
      return { ok: false, error: OLLAMA_HELP }
    }
  }
  try {
    const res = await fetch("/api/ai", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "generate", provider: c.provider, apiKey: c.apiKey, model: c.model, request: { ...req, parts: mergeText(req.parts) } }),
    })
    // a host that rejects the request (for example one that is too large) answers with a page, not JSON
    const j = await res.json().catch(() => null)
    if (!j) return { ok: false, error: res.status === 413 ? "The request was too big for the server. Try fewer or smaller files." : `The Papermia server answered ${res.status}. Try again in a moment.` }
    if (!res.ok || !j.ok) return { ok: false, error: j.error ?? `Request failed (${res.status})` }
    return { ok: true, value: String(j.text ?? "") }
  } catch {
    return { ok: false, error: "Could not reach the Papermia server." }
  }
}

// ---------- Can the model read images? ----------

/** A first guess from the model's name. The real answer comes from checkVision. */
export function guessVision(provider: AiProvider, model: string): boolean {
  const m = model.toLowerCase()
  if (provider === "anthropic") return !/claude-(2|instant)/.test(m)
  if (provider === "google") return /gemini/.test(m) && !/embed/.test(m)
  if (provider === "openai") return /gpt-4o|gpt-4\.1|gpt-4-turbo|gpt-[5-9]|\bo[134]\b|vision|omni/.test(m) && !/instruct|audio|realtime/.test(m)
  return /llava|vision|bakllava|minicpm-v|moondream|gemma3|qwen.*vl|pixtral|mistral-small3|granite3.2-vision/.test(m)
}

function wordImage(word: string): string {
  const canvas = document.createElement("canvas")
  canvas.width = 360
  canvas.height = 120
  const g = canvas.getContext("2d")!
  g.fillStyle = "#fff"
  g.fillRect(0, 0, 360, 120)
  g.fillStyle = "#000"
  g.font = "bold 64px sans-serif"
  g.textAlign = "center"
  g.textBaseline = "middle"
  g.fillText(word, 180, 62)
  return canvas.toDataURL("image/png").split(",")[1]
}

/** Shows the model a picture of a word and checks it reads it. null means the check could not be completed. */
export async function checkVision(c: Target): Promise<boolean | null> {
  const r = await generate(c, {
    maxTokens: 32,
    parts: [
      { type: "image", mime: "image/png", data: wordImage("TOMATO") },
      { type: "text", text: "What single word is written in this image? Reply with only that word." },
    ],
  })
  if (!r.ok) return /\b(429|5\d\d)\b|reach|quota|rate/i.test(r.error) ? null : false
  return /tomato/i.test(r.value)
}
