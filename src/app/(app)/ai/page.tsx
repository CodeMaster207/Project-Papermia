"use client"

import { useState } from "react"
import { Icon } from "@/components/Icon"
import { btnDanger, btnGhost, btnPrimary, btnSmall, card, Empty, PageTitle, Section } from "@/components/ui"
import { checkVision, guessVision, listModels, maskKey, OLLAMA_DEFAULT, PROVIDERS, testConnection } from "@/lib/ai"
import { useStore } from "@/lib/store"
import type { AiConnection, AiProvider } from "@/lib/types"

type Note = { ok: boolean; text: string } | null

function PairForm() {
  const { act } = useStore()
  const [provider, setProvider] = useState<AiProvider>("anthropic")
  const [apiKey, setApiKey] = useState("")
  const [showKey, setShowKey] = useState(false)
  const [baseUrl, setBaseUrl] = useState(OLLAMA_DEFAULT)
  const [models, setModels] = useState<string[]>([])
  const [model, setModel] = useState("")
  const [label, setLabel] = useState("")
  const [busy, setBusy] = useState<"models" | "pair" | null>(null)
  const [note, setNote] = useState<Note>(null)

  const info = PROVIDERS.find((p) => p.id === provider)!
  const local = provider === "ollama"
  const needsKey = !local

  function reset(p: AiProvider) {
    setProvider(p); setModels([]); setModel(""); setNote(null)
  }

  async function fetchModels() {
    setBusy("models"); setNote(null)
    const r = await listModels(provider, apiKey.trim(), baseUrl)
    setBusy(null)
    if (!r.ok) return setNote({ ok: false, text: r.error })
    setModels(r.value)
    setModel(r.value[0] ?? "")
    setNote(r.value.length ? { ok: true, text: `Found ${r.value.length} model${r.value.length === 1 ? "" : "s"}.` } : { ok: false, text: "No models found. Pull one first, or type a model name." })
  }

  async function pair() {
    setBusy("pair"); setNote(null)
    const r = await testConnection(provider, apiKey.trim(), model.trim(), baseUrl)
    if (!r.ok) { setBusy(null); return setNote({ ok: false, text: `Not paired. ${r.error}` }) }
    const target = { provider, model: model.trim(), apiKey: local ? "" : apiKey.trim(), baseUrl: local ? baseUrl.trim() || OLLAMA_DEFAULT : undefined }
    const seen = await checkVision(target)
    const vision = seen ?? guessVision(provider, target.model)
    act.saveAi({
      ...target, vision,
      label: label.trim() || `${info.name.split(" (")[0]} · ${model.trim()}`, lastTested: new Date().toISOString(), ok: true,
    })
    setNote({ ok: true, text: `Paired! The model answered the test message. ${vision ? "It can read images, so it can read scanned pages." : "It can't read images, so scanned pages need a different model."}` })
    setApiKey(""); setModels([]); setModel(""); setLabel("")
  }

  const canFetch = busy === null && (local || apiKey.trim().length >= 8)
  const canPair = busy === null && !!model.trim() && (local || apiKey.trim().length >= 8)

  return (
    <Section title="Pair a new model">
      <div className="space-y-4">
        <fieldset>
          <legend className="mb-2 text-sm font-bold">Provider</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {PROVIDERS.map((p) => (
              <label key={p.id} className={`flex cursor-pointer items-center gap-2 rounded-xl border-2 px-3 py-2 font-bold ${provider === p.id ? "border-stem-900 bg-tomato-100" : "border-tomato-200 hover:bg-tomato-50"}`}>
                <input type="radio" name="provider" checked={provider === p.id} onChange={() => reset(p.id)} className="size-4 accent-tomato-300" /> {p.name}
              </label>
            ))}
          </div>
        </fieldset>

        {needsKey && (
          <label className="block text-sm font-bold">API key
            <div className="mt-1 flex gap-2">
              <input
                type={showKey ? "text" : "password"} value={apiKey} onChange={(e) => setApiKey(e.target.value)}
                placeholder={info.keyHint} autoComplete="off" spellCheck={false} className="min-w-0 flex-1"
              />
              <button type="button" className={`${btnGhost} ${btnSmall}`} onClick={() => setShowKey((v) => !v)}>{showKey ? "Hide" : "Show"}</button>
            </div>
            <span className="mt-1 block text-xs font-semibold text-stem-500">
              Don&apos;t have one? <a href={info.keyUrl} target="_blank" rel="noreferrer" className="underline">Create a key</a>.
            </span>
          </label>
        )}
        {local && (
          <label className="block text-sm font-bold">Ollama address
            <input value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} className="mt-1 w-full" />
            <span className="mt-1 block text-xs font-semibold text-stem-500">
              Ollama must be running, with this site allowed through <code>OLLAMA_ORIGINS</code>.
            </span>
          </label>
        )}

        <div className="flex flex-wrap items-end gap-3">
          <button type="button" className={btnGhost} disabled={!canFetch} onClick={fetchModels}>
            <Icon name="swap" className="size-4" /> {busy === "models" ? "Looking..." : "Find available models"}
          </button>
        </div>

        <label className="block text-sm font-bold">Model
          {models.length > 0 ? (
            <select value={model} onChange={(e) => setModel(e.target.value)} className="mt-1 w-full">
              {models.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          ) : (
            <input value={model} onChange={(e) => setModel(e.target.value)} className="mt-1 w-full" placeholder="Find models above, or type a model name" />
          )}
        </label>
        <label className="block text-sm font-bold">Nickname (optional)
          <input value={label} onChange={(e) => setLabel(e.target.value)} className="mt-1 w-full" placeholder="e.g. My study helper" />
        </label>

        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className={btnPrimary} disabled={!canPair} onClick={pair}>
            {busy === "pair" ? "Testing..." : "Test and pair"}
          </button>
          <span className="text-xs font-semibold text-stem-500">Sends one short test message to check the model answers.</span>
        </div>
        {note && (
          <p role="status" className={`rounded-xl px-3 py-2 text-sm font-semibold ${note.ok ? "bg-vine-100 text-vine-700" : "bg-plum-100 text-plum-500"}`}>{note.text}</p>
        )}
      </div>
    </Section>
  )
}

function Connection({ c, active }: { c: AiConnection; active: boolean }) {
  const { act } = useStore()
  const [busy, setBusy] = useState(false)
  const prov = PROVIDERS.find((p) => p.id === c.provider)!

  async function retest() {
    setBusy(true)
    const r = await testConnection(c.provider, c.apiKey, c.model, c.baseUrl)
    const seen = r.ok ? await checkVision(c) : null
    setBusy(false)
    act.saveAi({ ...c, vision: seen ?? c.vision, lastTested: new Date().toISOString(), ok: r.ok, error: r.ok ? undefined : r.error })
  }

  return (
    <li className={`rounded-2xl border-2 p-4 ${active ? "border-stem-900 bg-tomato-50" : "border-tomato-200 bg-white"}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 font-extrabold">
            {c.label}
            {active && <span className="rounded-lg bg-tomato-300 px-2 py-0.5 text-xs font-bold">In use</span>}
          </p>
          <p className="text-sm font-semibold text-stem-700">{prov.name} · {c.model}</p>
          <p className="text-xs font-semibold text-stem-500">Key: {maskKey(c.apiKey)}</p>
          <label className="mt-1 flex items-center gap-2 text-xs font-bold text-stem-700">
            <input
              type="checkbox" className="size-4 accent-tomato-300" checked={c.vision ?? guessVision(c.provider, c.model)}
              onChange={(e) => act.saveAi({ ...c, vision: e.target.checked })}
            />
            Can read images (scanned pages)
          </label>
          <p className="text-xs font-semibold text-stem-500">Last used by an agent: {c.lastUsed ? new Date(c.lastUsed).toLocaleString() : "never"}</p>
          <p className={`mt-1 text-sm font-bold ${c.ok ? "text-vine-700" : "text-plum-500"}`}>
            {c.ok ? "Working" : `Not working${c.error ? `: ${c.error}` : ""}`}
            {c.lastTested && <span className="ml-2 text-xs font-semibold text-stem-500">tested {new Date(c.lastTested).toLocaleString()}</span>}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {!active && <button type="button" className={`${btnPrimary} ${btnSmall}`} onClick={() => act.setActiveAi(c.id)}>Use this one</button>}
          <button type="button" className={`${btnGhost} ${btnSmall}`} disabled={busy} onClick={retest}>{busy ? "Testing..." : "Test again"}</button>
          <button type="button" className={`${btnDanger} ${btnSmall}`} onClick={() => { if (confirm(`Remove "${c.label}" and forget its key?`)) act.deleteAi(c.id) }}>
            <Icon name="trash" className="size-4" /> Remove
          </button>
        </div>
      </div>
    </li>
  )
}

export default function AiPage() {
  const { state, ready } = useStore()
  if (!ready) return null
  return (
    <>
      <PageTitle icon="sparkle" title="AI Integration" sub="Pair Papermia with an AI model to power analysis, quizzes and suggestions." />
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 xl:grid-cols-[minmax(0,34rem)_minmax(0,1fr)]">
        <PairForm />
        <div className="space-y-4">
          <Section title="Paired models">
            {state.aiConnections.length === 0 ? (
              <Empty>No model paired yet. Add one on the left.</Empty>
            ) : (
              <ul className="space-y-3">
                {state.aiConnections.map((c) => <Connection key={c.id} c={c} active={c.id === state.activeAiId} />)}
              </ul>
            )}
          </Section>
          <section className={`${card} space-y-2 p-4 text-sm font-semibold text-stem-700`}>
            <h2 className="font-extrabold text-stem-900">Good to know</h2>
            <p>Your keys are kept in this browser only, unencrypted. Don&apos;t pair a key on a shared or public computer, and use a key with a spending limit.</p>
            <p>When you test or list models, your key passes through this app&apos;s server to reach the provider. It isn&apos;t logged or stored there.</p>
            <p>Each agent on the AI Agents page uses the model marked &ldquo;In use&rdquo; unless you pick another one for it. The Analyst needs a model that can read images if your past papers are scans.</p>
            <p>When an agent runs, the text of your files (and page images for scans) is sent to that model&apos;s provider. Free tiers may use it to improve their products.</p>
          </section>
        </div>
      </div>
    </>
  )
}
