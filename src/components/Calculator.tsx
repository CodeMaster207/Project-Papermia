"use client"

import { useState } from "react"
import { calculate } from "@/lib/expr"

const KEYS = ["7", "8", "9", "÷", "4", "5", "6", "×", "1", "2", "3", "−", "0", ".", "^", "+", "(", ")", "C", "⌫"]

export function Calculator() {
  const [expr, setExpr] = useState("")
  const [result, setResult] = useState<string | null>(null)

  const press = (k: string) => {
    setResult(null)
    if (k === "C") setExpr("")
    else if (k === "⌫") setExpr((e) => e.slice(0, -1))
    else setExpr((e) => e + k)
  }
  const equals = () => {
    try {
      const v = calculate(expr)
      setResult(String(Math.round(v * 1e10) / 1e10))
    } catch {
      setResult("Error")
    }
  }

  return (
    <div className="rounded-2xl border-2 border-tomato-200 bg-tomato-50 p-3">
      <div className="mb-2 min-h-14 rounded-xl border-2 border-tomato-200 bg-white px-3 py-1 text-right">
        <p className="min-h-6 break-all text-sm text-stem-700">{expr || "0"}</p>
        <p className="text-xl font-extrabold">{result ?? " "}</p>
      </div>
      <div className="grid grid-cols-4 gap-1.5">
        {KEYS.map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => press(k)}
            className="rounded-lg border-2 border-tomato-200 bg-white py-1.5 font-bold hover:bg-tomato-100"
          >
            {k}
          </button>
        ))}
        <button
          type="button"
          onClick={equals}
          className="col-span-4 rounded-lg border-2 border-stem-900 bg-tomato-300 py-1.5 font-extrabold shadow-[0_3px_0_0_var(--color-stem-900)] hover:bg-tomato-500 hover:text-white active:translate-y-0.5 active:shadow-none"
        >
          =
        </button>
      </div>
    </div>
  )
}
