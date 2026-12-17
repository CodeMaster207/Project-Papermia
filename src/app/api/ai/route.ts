// Relays "list models" and "test" calls to the cloud providers so the browser does not hit CORS limits.
// It only ever calls the fixed hosts below, never a URL supplied by the client, and it does not log or store keys.

import { IMAGE_MIMES, type GenerateRequest, type Part } from "@/lib/ai-types"

// Long answers can take a while, so allow the host up to a minute; a provider that has not answered by then is cut off with a clear message.
export const maxDuration = 60
const timed = (url: string, init?: RequestInit) => fetch(url, { ...init, signal: AbortSignal.timeout(55_000) })

type Provider = "anthropic" | "openai" | "google"

const PROVIDERS: Provider[] = ["anthropic", "openai", "google"]
const SAFE_MODEL = /^(?!.*\.\.)[\w.:\-/]{1,120}$/

function bad(message: string, status = 400) {
  return Response.json({ ok: false, error: message }, { status })
}

/** Pulls a short message out of a provider error body (providers mask the key themselves). */
async function failure(res: Response) {
  let detail = ""
  try {
    const j = await res.json()
    detail = j?.error?.message ?? j?.message ?? ""
  } catch {
    /* not JSON */
  }
  const hint = res.status === 401 || res.status === 403 ? "The key was rejected." : res.status === 429 ? "Rate limit or quota reached." : ""
  return `${res.status}${hint ? ` · ${hint}` : ""}${detail ? ` ${String(detail).slice(0, 200)}` : ""}`
}

async function listModels(provider: Provider, key: string) {
  if (provider === "anthropic") {
    const res = await timed("https://api.anthropic.com/v1/models?limit=100", {
      headers: { "x-api-key": key, "anthropic-version": "2023-06-01" },
    })
    if (!res.ok) throw new Error(await failure(res))
    return ((await res.json()).data as { id: string }[]).map((m) => m.id)
  }
  if (provider === "openai") {
    const res = await timed("https://api.openai.com/v1/models", { headers: { Authorization: `Bearer ${key}` } })
    if (!res.ok) throw new Error(await failure(res))
    const skip = /embed|whisper|tts|dall-e|moderation|image|audio|realtime|transcribe|davinci|babbage/i
    return ((await res.json()).data as { id: string }[]).map((m) => m.id).filter((id) => !skip.test(id)).sort()
  }
  const res = await timed("https://generativelanguage.googleapis.com/v1beta/models?pageSize=200", {
    headers: { "x-goog-api-key": key },
  })
  if (!res.ok) throw new Error(await failure(res))
  return ((await res.json()).models as { name: string; supportedGenerationMethods?: string[] }[])
    .filter((m) => m.supportedGenerationMethods?.includes("generateContent"))
    .map((m) => m.name.replace(/^models\//, ""))
}

async function testModel(provider: Provider, key: string, model: string) {
  const prompt = "Reply with the single word OK."
  let res: Response
  if (provider === "anthropic") {
    res = await timed("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model, max_tokens: 16, messages: [{ role: "user", content: prompt }] }),
    })
  } else if (provider === "openai") {
    res = await timed("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({ model, max_completion_tokens: 32, messages: [{ role: "user", content: prompt }] }),
    })
  } else {
    res = await timed(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "x-goog-api-key": key, "content-type": "application/json" },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
    })
  }
  if (!res.ok) throw new Error(await failure(res))
}

const MAX_BODY_CHARS = 30_000_000
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/

/** Checks the neutral request shape so nothing odd is forwarded to a provider. */
function parseRequest(r: unknown): GenerateRequest | string {
  const q = r as Partial<GenerateRequest> | null
  if (!q || !Array.isArray(q.parts) || q.parts.length === 0) return "Nothing to send."
  if (q.parts.length > 200) return "Too many pieces in one request."
  const parts: Part[] = []
  let images = 0
  for (const p of q.parts as Part[]) {
    if (p?.type === "text" && typeof p.text === "string") parts.push({ type: "text", text: p.text.slice(0, 200_000) })
    else if (p?.type === "image" && IMAGE_MIMES.includes(p.mime) && typeof p.data === "string" && BASE64.test(p.data)) {
      if (++images > 40) return "Too many images in one request."
      parts.push(p)
    } else return "Invalid content."
  }
  return {
    system: typeof q.system === "string" ? q.system.slice(0, 20_000) : undefined,
    parts,
    json: q.json === true,
    maxTokens: Math.min(Math.max(Number(q.maxTokens) || 4096, 16), 16000),
  }
}

async function generate(provider: Provider, key: string, model: string, q: GenerateRequest): Promise<string> {
  const maxTokens = q.maxTokens ?? 4096
  let res: Response
  if (provider === "anthropic") {
    res = await timed("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({
        model, max_tokens: maxTokens, system: q.system,
        messages: [{
          role: "user",
          content: q.parts.map((p) => p.type === "text"
            ? { type: "text", text: p.text }
            : { type: "image", source: { type: "base64", media_type: p.mime, data: p.data } }),
        }],
      }),
    })
    if (!res.ok) throw new Error(await failure(res))
    const j = await res.json()
    return ((j.content ?? []) as { type: string; text?: string }[]).filter((b) => b.type === "text").map((b) => b.text).join("")
  }
  if (provider === "openai") {
    res = await timed("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({
        model, max_completion_tokens: maxTokens,
        ...(q.json ? { response_format: { type: "json_object" } } : {}),
        messages: [
          ...(q.system ? [{ role: "system", content: q.system }] : []),
          {
            role: "user",
            content: q.parts.map((p) => p.type === "text"
              ? { type: "text", text: p.text }
              : { type: "image_url", image_url: { url: `data:${p.mime};base64,${p.data}` } }),
          },
        ],
      }),
    })
    if (!res.ok) throw new Error(await failure(res))
    return (await res.json()).choices?.[0]?.message?.content ?? ""
  }
  res = await timed(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: "POST",
    headers: { "x-goog-api-key": key, "content-type": "application/json" },
    body: JSON.stringify({
      ...(q.system ? { systemInstruction: { parts: [{ text: q.system }] } } : {}),
      contents: [{
        role: "user",
        parts: q.parts.map((p) => (p.type === "text" ? { text: p.text } : { inlineData: { mimeType: p.mime, data: p.data } })),
      }],
      generationConfig: { maxOutputTokens: Math.max(maxTokens, 8192), ...(q.json ? { responseMimeType: "application/json" } : {}) },
    }),
  })
  if (!res.ok) throw new Error(await failure(res))
  const j = await res.json()
  return ((j.candidates?.[0]?.content?.parts ?? []) as { text?: string; thought?: boolean }[]).filter((p) => !p.thought).map((p) => p.text ?? "").join("")
}

export async function POST(request: Request) {
  let body: { action?: string; provider?: string; apiKey?: string; model?: string; request?: unknown }
  try {
    const raw = await request.text()
    if (raw.length > MAX_BODY_CHARS) return bad("That request is too large.", 413)
    body = JSON.parse(raw)
  } catch {
    return bad("Invalid request.")
  }
  const { action, provider, apiKey, model } = body
  if (!PROVIDERS.includes(provider as Provider)) return bad("Unknown provider.")
  if (typeof apiKey !== "string" || apiKey.length < 8 || apiKey.length > 400 || /\s/.test(apiKey)) return bad("Enter a valid API key.")

  try {
    if (action === "models") {
      return Response.json({ ok: true, models: await listModels(provider as Provider, apiKey) })
    }
    if (action === "test") {
      if (typeof model !== "string" || !SAFE_MODEL.test(model)) return bad("Choose a model first.")
      await testModel(provider as Provider, apiKey, model)
      return Response.json({ ok: true })
    }
    if (action === "generate") {
      if (typeof model !== "string" || !SAFE_MODEL.test(model)) return bad("Choose a model first.")
      const q = parseRequest(body.request)
      if (typeof q === "string") return bad(q)
      return Response.json({ ok: true, text: await generate(provider as Provider, apiKey, model, q) })
    }
    return bad("Unknown action.")
  } catch (e) {
    if (e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError")) return Response.json({ ok: false, error: "The provider took too long to answer. Try again, or use a faster model or fewer files." })
    return Response.json({ ok: false, error: e instanceof Error ? e.message : "The provider could not be reached." })
  }
}
