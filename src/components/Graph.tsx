"use client"

import { useMemo } from "react"
import { compile } from "@/lib/expr"

const W = 320
const H = 200

/** Plots y = f(x) for an expression in x. */
export function Graph({ expr }: { expr: string }) {
  const plot = useMemo(() => {
    try {
      const f = compile(expr)
      const xmin = -6, xmax = 6
      const pts: [number, number][] = []
      for (let i = 0; i <= 240; i++) {
        const x = xmin + ((xmax - xmin) * i) / 240
        const y = f(x)
        if (Number.isFinite(y) && Math.abs(y) < 1e6) pts.push([x, y])
      }
      if (pts.length < 2) return { error: "Nothing to plot for this expression." }
      const ys = pts.map((p) => p[1]).sort((a, b) => a - b)
      // ignore wild outliers so curves like tan(x) stay readable
      let ymin = ys[Math.floor(ys.length * 0.03)]
      let ymax = ys[Math.ceil(ys.length * 0.97) - 1]
      if (ymin === ymax) { ymin -= 1; ymax += 1 }
      ymin = Math.min(ymin, 0); ymax = Math.max(ymax, 0)
      const pad = (ymax - ymin) * 0.08
      ymin -= pad; ymax += pad
      const sx = (x: number) => ((x - xmin) / (xmax - xmin)) * W
      const sy = (y: number) => H - ((y - ymin) / (ymax - ymin)) * H
      let d = ""
      let pen = false
      for (const [x, y] of pts) {
        if (y < ymin || y > ymax) { pen = false; continue }
        d += `${pen ? "L" : "M"}${sx(x).toFixed(1)},${sy(y).toFixed(1)} `
        pen = true
      }
      return { d, x0: sx(0), y0: sy(0), xmin, xmax, ymin, ymax }
    } catch (e) {
      return { error: e instanceof Error ? e.message : "Could not read the expression." }
    }
  }, [expr])

  if ("error" in plot) return <p className="rounded-xl bg-plum-100 px-3 py-2 text-sm font-semibold text-plum-500">{plot.error}</p>
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full rounded-xl border-2 border-tomato-200 bg-white" role="img" aria-label={`Graph of y = ${expr}`}>
        <line x1={0} x2={W} y1={plot.y0} y2={plot.y0} stroke="#c9a99f" strokeWidth={1} />
        <line x1={plot.x0} x2={plot.x0} y1={0} y2={H} stroke="#c9a99f" strokeWidth={1} />
        <path d={plot.d} fill="none" stroke="#e8472f" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <figcaption className="mt-1 text-center text-xs font-semibold text-stem-700">y = {expr}</figcaption>
    </figure>
  )
}
