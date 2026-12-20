/** Finding a quoted passage inside page text, ignoring spacing, case and punctuation. */

const KEEP = /[^\p{L}\p{N}]+/gu

/** Lower-case letters and digits only, so line breaks, hyphens and odd spacing do not stop a match. */
export const squash = (s: string) => s.toLowerCase().replace(KEEP, "")

export type Squashed = {
  /** All the chunks joined, squashed */
  flat: string
  /** For each character of `flat`: the chunk it came from, and its position inside that chunk */
  owner: number[]
  offset: number[]
}

export function squashChunks(chunks: string[]): Squashed {
  let flat = ""
  const owner: number[] = []
  const offset: number[] = []
  chunks.forEach((chunk, ci) => {
    for (let i = 0; i < chunk.length; i++) {
      const piece = squash(chunk[i])
      for (const c of piece) {
        flat += c
        owner.push(ci)
        offset.push(i)
      }
    }
  })
  return { flat, owner, offset }
}

/**
 * Where a quote sits in `flat`: [start, end). The whole quote is tried first; when the page text differs a little
 * (a reflowed line, a symbol read differently) the start of the quote, then its end, is used instead.
 */
export function findQuote(flat: string, quote: string): [number, number] | null {
  const q = squash(quote)
  if (q.length < 4) return null
  const whole = flat.indexOf(q)
  if (whole >= 0) return [whole, whole + q.length]
  if (q.length >= 24) {
    const n = Math.min(60, Math.floor(q.length / 2))
    const head = flat.indexOf(q.slice(0, n))
    if (head >= 0) return [head, head + n]
    const tail = flat.indexOf(q.slice(-n))
    if (tail >= 0) return [tail, tail + n]
  }
  return null
}

/**
 * Marks a quote inside a rendered element with the browser's highlight feature, without changing the page.
 * Browsers without that feature (older Firefox and Safari) get the whole line of text marked instead, with an
 * attribute the caller styles. Returns the element holding the spot.
 */
export function highlightDom(root: HTMLElement, quote: string, name: string): HTMLElement | null {
  const api = typeof CSS !== "undefined" && "highlights" in CSS && typeof Highlight !== "undefined"
  root.querySelectorAll(`[data-pm-spot="${name}"]`).forEach((e) => e.removeAttribute("data-pm-spot"))
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (n.parentElement?.closest("style,script,noscript") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  })
  const nodes: Text[] = []
  for (let n = walker.nextNode(); n; n = walker.nextNode()) nodes.push(n as Text)
  const { flat, owner, offset } = squashChunks(nodes.map((n) => n.data))
  const hit = findQuote(flat, quote)
  if (!hit) {
    if (api) CSS.highlights.delete(name)
    return null
  }
  if (!api) {
    const el = nodes[owner[hit[0]]].parentElement
    el?.setAttribute("data-pm-spot", name)
    return el
  }
  const range = new Range()
  range.setStart(nodes[owner[hit[0]]], offset[hit[0]])
  range.setEnd(nodes[owner[hit[1] - 1]], offset[hit[1] - 1] + 1)
  CSS.highlights.set(name, new Highlight(range))
  return nodes[owner[hit[0]]].parentElement
}
