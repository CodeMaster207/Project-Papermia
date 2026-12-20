"use client"

import { useEffect, useRef, useState } from "react"
import type { Unit } from "./readers"

// Uploaded files live in IndexedDB (localStorage is too small for PDFs).
const DB = "papermia"
const STORE = "blobs"

function open() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>) {
  const db = await open()
  return new Promise<T>((resolve, reject) => {
    const req = fn(db.transaction(STORE, mode).objectStore(STORE))
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

// Files are kept as raw bytes plus their type, not as Blob objects: some browsers (Safari, and private windows)
// refuse to store a Blob in IndexedDB, but every browser can store bytes.
type StoredFile = { type: string; bytes: ArrayBuffer }
export const putBlob = async (id: string, blob: Blob) => {
  const file: StoredFile = { type: blob.type, bytes: await blob.arrayBuffer() }
  await run("readwrite", (s) => s.put(file, id))
}
export const getBlob = async (id: string): Promise<Blob | undefined> => {
  const v = await run<unknown>("readonly", (s) => s.get(id))
  if (!v) return undefined
  if (v instanceof Blob) return v // saved by an earlier version
  const f = v as StoredFile
  return f.bytes ? new Blob([f.bytes], { type: f.type }) : undefined
}
export const deleteBlob = async (id: string) => {
  await run("readwrite", (s) => s.delete(id))
  await run("readwrite", (s) => s.delete(`text:${id}`))
}

// The text read out of each file (one entry per page, slide, sheet or section) is kept next to the file.
export const putUnits = (id: string, units: Unit[]) => run("readwrite", (s) => s.put(units, `text:${id}`)).then(() => undefined)
export const getUnits = (id: string) => run<Unit[] | undefined>("readonly", (s) => s.get(`text:${id}`))

/** A stored file and a version stamp that changes when it is replaced, so cached copies are reloaded. */
export type Stored = { id: string; v?: string }
const keyOf = (items: Stored[]) => items.map((m) => `${m.id}@${m.v ?? ""}`).join(",")
/** Removes the entries whose file was replaced (same id, new version), so nothing stale is shown meanwhile. */
function dropChanged<T>(map: Record<string, T>, prevKey: string, key: string): Record<string, T> {
  const now = new Set(key.split(","))
  const out: Record<string, T> = {}
  for (const k of prevKey.split(",")) if (now.has(k) && k.split("@")[0] in map) out[k.split("@")[0]] = map[k.split("@")[0]]
  return out
}
const idsOf = (key: string) => (key ? key.split(",").map((k) => k.split("@")[0]) : [])

/** The extracted text of stored materials, keyed by material id. */
export function useMaterialUnits(items: Stored[]) {
  const [units, setUnits] = useState<Record<string, Unit[]>>({})
  const key = keyOf(items)
  const last = useRef("")
  useEffect(() => {
    setUnits((cur) => dropChanged(cur, last.current, key))
    last.current = key
    let dead = false
    ;(async () => {
      const out: Record<string, Unit[]> = {}
      for (const id of idsOf(key)) {
        try {
          const u = await getUnits(id)
          if (u) out[id] = u
        } catch {
          /* no text stored for this one */
        }
      }
      if (!dead) setUnits(out)
    })()
    return () => { dead = true }
  }, [key])
  return units
}
export const clearBlobs = () => run("readwrite", (s) => s.clear()).then(() => undefined)

/** Object URLs for stored materials, keyed by material id. */
export function useMaterialUrls(items: Stored[]) {
  const [urls, setUrls] = useState<Record<string, string>>({})
  const key = keyOf(items)
  useEffect(() => {
    // every address from the previous run is revoked on cleanup, so none may be used any more
    setUrls({})
    let dead = false
    const made: string[] = []
    ;(async () => {
      const out: Record<string, string> = {}
      for (const id of idsOf(key)) {
        try {
          const blob = await getBlob(id)
          if (blob) {
            const url = URL.createObjectURL(blob)
            made.push(url)
            out[id] = url
          }
        } catch {
          /* a missing blob just means no preview */
        }
      }
      if (dead) made.forEach((u) => URL.revokeObjectURL(u))
      else setUrls(out)
    })()
    return () => {
      dead = true
      made.forEach((u) => URL.revokeObjectURL(u))
    }
  }, [key])
  return urls
}
