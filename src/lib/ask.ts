import { generate } from "./ai"
import type { Part } from "./ai-types"
import type { AiConnection } from "./types"

export type Asked<T> = { ok: true; value: T } | { ok: false; error: string }

/** Pulls the first JSON object out of a reply, even when the model wraps it in prose or a code fence. */
export function extractJson(reply: string): unknown {
  const a = reply.indexOf("{")
  const b = reply.lastIndexOf("}")
  if (a < 0 || b <= a) throw new Error("no JSON")
  return JSON.parse(reply.slice(a, b + 1))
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
  try {
    return { ok: true, value: parse(reply.value) }
  } catch {
    opts.progress?.("The reply was not in the expected form. Trying once more...")
    reply = await generate(conn, {
      system, json: true, maxTokens,
      parts: [...parts, { type: "text", text: "Your previous reply could not be used. Reply again with only the JSON object in the exact shape above." }],
    })
    if (!reply.ok) return { ok: false, error: reply.error }
    try {
      return { ok: true, value: parse(reply.value) }
    } catch {
      return { ok: false, error: `${conn.label} didn't reply in a form Papermia could use. Try again, or choose a stronger model for this agent.` }
    }
  }
}
