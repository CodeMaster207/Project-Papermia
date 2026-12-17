// A tiny arithmetic parser, used by the quiz calculator and graph. It never calls eval or Function.

type Tok = { t: "num"; v: number } | { t: "id"; v: string } | { t: "op"; v: string }

const FUNCS: Record<string, (n: number) => number> = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan,
  asin: Math.asin, acos: Math.acos, atan: Math.atan,
  exp: Math.exp, ln: Math.log, log: Math.log10, sqrt: Math.sqrt, abs: Math.abs,
}
const CONSTS: Record<string, number> = { pi: Math.PI, e: Math.E }

function tokenize(src: string): Tok[] {
  const out: Tok[] = []
  const re = /\s*(?:(\d+\.?\d*|\.\d+)|([a-zA-Z]+)|([-+*/^()×÷−]))/y
  let i = 0
  while (i < src.length) {
    re.lastIndex = i
    const m = re.exec(src)
    if (!m) {
      if (/^\s*$/.test(src.slice(i))) break
      throw new Error("Unexpected character")
    }
    i = re.lastIndex
    if (m[1] !== undefined) out.push({ t: "num", v: parseFloat(m[1]) })
    else if (m[2] !== undefined) out.push({ t: "id", v: m[2].toLowerCase() })
    else out.push({ t: "op", v: m[3] === "×" ? "*" : m[3] === "÷" ? "/" : m[3] === "−" ? "-" : m[3] })
  }
  return out
}

/** Compile an expression in x. Throws on anything it does not understand. */
export function compile(src: string): (x: number) => number {
  const toks = tokenize(src)
  let pos = 0
  const peek = () => toks[pos]
  const isOp = (v: string) => peek()?.t === "op" && (peek() as { v: string }).v === v

  type Node = (x: number) => number

  function expr(): Node {
    let left = term()
    while (isOp("+") || isOp("-")) {
      const plus = (toks[pos++] as { v: string }).v === "+"
      const l = left, r = term()
      left = plus ? (x) => l(x) + r(x) : (x) => l(x) - r(x)
    }
    return left
  }
  function term(): Node {
    let left = unary()
    for (;;) {
      if (isOp("*") || isOp("/")) {
        const mul = (toks[pos++] as { v: string }).v === "*"
        const l = left, r = unary()
        left = mul ? (x) => l(x) * r(x) : (x) => l(x) / r(x)
      } else if (peek() && (peek().t === "num" || peek().t === "id" || isOp("("))) {
        const l = left, r = unary() // implicit multiplication: 2x, 3(x+1)
        left = (x) => l(x) * r(x)
      } else return left
    }
  }
  function unary(): Node {
    if (isOp("-")) { pos++; const n = unary(); return (x) => -n(x) }
    if (isOp("+")) { pos++; return unary() }
    return power()
  }
  function power(): Node {
    const base = atom()
    if (isOp("^")) { pos++; const exp = unary(); return (x) => Math.pow(base(x), exp(x)) }
    return base
  }
  function atom(): Node {
    const tk = toks[pos++]
    if (!tk) throw new Error("Unexpected end")
    if (tk.t === "num") { const v = tk.v; return () => v }
    if (tk.t === "id") {
      if (tk.v === "x") return (x) => x
      if (tk.v in CONSTS) { const v = CONSTS[tk.v]; return () => v }
      if (tk.v in FUNCS) {
        if (!isOp("(")) throw new Error("Function needs brackets")
        pos++
        const inner = expr()
        if (!isOp(")")) throw new Error("Missing )")
        pos++
        const f = FUNCS[tk.v]
        return (x) => f(inner(x))
      }
      throw new Error(`Unknown name: ${tk.v}`)
    }
    if (tk.v === "(") {
      const inner = expr()
      if (!isOp(")")) throw new Error("Missing )")
      pos++
      return inner
    }
    throw new Error("Unexpected symbol")
  }

  const root = expr()
  if (pos < toks.length) throw new Error("Unexpected symbol")
  return root
}

export function calculate(src: string): number {
  const v = compile(src)(0)
  if (!Number.isFinite(v)) throw new Error("Not a number")
  return v
}
