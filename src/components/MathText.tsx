"use client"

import katex from "katex"
import "katex/dist/katex.min.css"

/** Renders text where $...$ marks inline maths. */
export function MathText({ text, className = "" }: { text: string; className?: string }) {
  const parts = text.split(/(\$[^$]+\$)/g)
  return (
    <span className={className}>
      {parts.map((p, i) => {
        if (p.length > 2 && p.startsWith("$") && p.endsWith("$")) {
          const html = katex.renderToString(p.slice(1, -1), { throwOnError: false, output: "html" })
          return <span key={i} dangerouslySetInnerHTML={{ __html: html }} />
        }
        return <span key={i}>{p}</span>
      })}
    </span>
  )
}
