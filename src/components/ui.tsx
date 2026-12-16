import { Icon, type IconName } from "./Icon"

export const card = "rounded-2xl border-2 border-tomato-200 bg-white shadow-[0_4px_0_0_var(--color-tomato-200)]"
export const btnPrimary =
  "inline-flex items-center justify-center gap-2 rounded-xl border-2 border-stem-900 bg-tomato-300 px-4 py-2 font-bold text-stem-900 shadow-[0_3px_0_0_var(--color-stem-900)] transition active:translate-y-0.5 active:shadow-none hover:bg-tomato-400"
export const btnGhost =
  "inline-flex items-center justify-center gap-2 rounded-xl border-2 border-tomato-300 bg-white px-4 py-2 font-bold text-stem-700 transition hover:bg-tomato-100"
export const btnDanger =
  "inline-flex items-center justify-center gap-2 rounded-xl border-2 border-plum-500 bg-plum-100 px-4 py-2 font-bold text-plum-500 transition hover:bg-plum-500 hover:text-white"

export function PageTitle({ icon, title, sub }: { icon: IconName; title: string; sub?: string }) {
  return (
    <header className="mb-6 flex items-center gap-3">
      <span className="grid size-11 place-items-center rounded-2xl bg-tomato-300 text-stem-900">
        <Icon name={icon} className="size-6" />
      </span>
      <div>
        <h1 className="text-2xl font-extrabold leading-tight">{title}</h1>
        {sub && <p className="text-sm text-stem-700">{sub}</p>}
      </div>
    </header>
  )
}

export function ComingSoon({ children }: { children: React.ReactNode }) {
  return <section className={`${card} p-6 text-stem-700`}>{children}</section>
}
