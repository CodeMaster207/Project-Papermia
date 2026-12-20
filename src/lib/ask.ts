import { generate } from "./ai"
import type { Part } from "./ai-types"
import type { AiConnection } from "./types"

export type Asked<T> = { ok: true; value: T } | { ok: false; error: string }

// LaTeX commands that start with a letter JSON also uses for an escape (\f \t \b \r \n). A model that writes
// "$\frac{1}{2}$" with one backslash would otherwise have it read as a form feed followed by "rac".
const LATEX = /^(frac|dfrac|tfrac|forall|flat|times|theta|tau|tan|text|textbf|therefore|to|top|triangle|beta|bar|binom|boldsymbol|bmod|big|bigl|bigr|because|bot|bullet|bf|right|rho|rangle|rfloor|rceil|rightarrow|Rightarrow|rm|neq|ne|nu|nabla|notin|not|neg|nleq|ngeq|nmid|newline)(?![A-Za-z])/

/** Fixes the usual ways a model breaks JSON: unescaped backslashes (LaTeX), raw line breaks inside text. */
export function repairJson(s: string): string {
  let out = ""
  let inStr = false
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (!inStr) {
      if (c === '"') inStr = true
      out += c
      continue
    }
    if (c === '"') { inStr = false; out += c; continue }
    if (c === "\\") {
      const n = s[i + 1]
      if (n === "\\" || n === '"' || n === "/") { out += c + n; i++; continue }
      if (n === "u" && /^[0-9a-fA-F]{4}$/.test(s.slice(i + 2, i + 6))) { out += c; continue }
      if (n && "bfnrt".includes(n) && !LATEX.test(s.slice(i + 1))) { out += c; continue }
      out += "\\\\" // a lone backslash: keep it as a backslash
      continue
    }
    if (c === "\n") { out += "\\n"; continue }
    if (c === "\r") { out += "\\r"; continue }
    if (c === "\t") { out += "\\t"; continue }
    out += c
  }
  return out
}

const tryParse = (s: string): { v: unknown } | null => {
  // repaired first: a lone \f or \t that is really LaTeX parses fine as JSON but is silently wrong
  try { return { v: JSON.parse(repairJson(s)) } } catch { /* fall back to the text as it came */ }
  try { return { v: JSON.parse(s) } } catch { return null }
}

/** Closes whatever a reply that was cut off left open, dropping the half-written last item. */
function closeCutOff(text: string): unknown {
  const s = repairJson(text.slice(Math.min(...[text.indexOf("{"), text.indexOf("[")].filter((i) => i >= 0))))
  let end = s.length
  for (let tries = 0; tries < 30 && end > 0; tries++) {
    const cut = Math.max(s.lastIndexOf("}", end - 1), s.lastIndexOf("]", end - 1))
    if (cut < 0) return null
    end = cut
    const head = s.slice(0, cut + 1)
    const stack: string[] = []
    let inStr = false
    for (let i = 0; i < head.length; i++) {
      const c = head[i]
      if (inStr) { if (c === "\\") i++; else if (c === '"') inStr = false; continue }
      if (c === '"') inStr = true
      else if (c === "{") stack.push("}")
      else if (c === "[") stack.push("]")
      else if (c === "}" || c === "]") stack.pop()
    }
    const r = tryParse(head + stack.reverse().join(""))
    if (r && typeof r.v === "object" && r.v !== null) return r.v
  }
  return null
}

/**
 * Pulls the JSON out of a reply, even when the model wraps it in prose or a code fence, writes LaTeX with single
 * backslashes, returns a bare list instead of an object, or is cut off part-way. Throws, with a reason a person can read.
 */
export function extractJson(reply: string): unknown {
  const text = reply.trim()
  const a = text.indexOf("{"), b = text.lastIndexOf("}"), c = text.indexOf("["), d = text.lastIndexOf("]")
  if (a < 0 && c < 0) throw new Error("the reply had no JSON in it")
  const tries = [text.replace(/^```(?:json)?\s*|\s*```$/gi, "")]
  if (a >= 0 && b > a) tries.push(text.slice(a, b + 1))
  if (c >= 0 && d > c) tries.push(text.slice(c, d + 1))
  for (const x of tries) {
    const r = tryParse(x)
    if (r && typeof r.v === "object" && r.v !== null) return r.v
  }
  const cut = closeCutOff(text)
  if (cut) return cut
  throw new Error("the reply was not valid JSON (it may have been cut off)")
}

/** The list a reply holds: `root[key]`, or the reply itself when the model sent a bare list. */
export function listOf(root: unknown, key: string): unknown[] | null {
  if (Array.isArray(root)) return root
  const v = (root as Record<string, unknown> | null)?.[key]
  return Array.isArray(v) ? v : null
}

/** A trimmed, length-limited string; anything that is not text becomes "". */
export const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "")

/**
 * Asks a model for JSON and checks the reply with `parse` (which throws on anything unusable).
 * If the first reply cannot be used it asks once more, then gives a plain-language error.
 */
export async function askJson<T>(
  conn: AiConnection,
  system: string,
  parts: Part[],
  parse: (reply: string) => T,
  opts: { maxTokens?: number; progress?: (step: string) => void } = {},
): Promise<Asked<T>> {
  const maxTokens = opts.maxTokens ?? 4096
  let reply = await generate(conn, { system, parts, json: true, maxTokens })
  if (!reply.ok) return { ok: false, error: reply.error }
  let why = ""
  try {
    return { ok: true, value: parse(reply.value) }
  } catch (e) {
    why = e instanceof Error ? e.message : ""
    opts.progress?.("The reply was not in the expected form. Trying once more...")
    reply = await generate(conn, {
      system, json: true, maxTokens,
      parts: [...parts, { type: "text", text: "Your previous reply could not be used. Reply again with only the JSON object in the exact shape above." }],
    })
    if (!reply.ok) return { ok: false, error: reply.error }
    try {
      return { ok: true, value: parse(reply.value) }
    } catch (e) {
      why = (e instanceof Error ? e.message : "") || why
      return { ok: false, error: `${conn.label} didn't reply in a form Papermia could use${why ? ` (${why})` : ""}. Try again, or choose a stronger model for this agent.` }
    }
  }
}
