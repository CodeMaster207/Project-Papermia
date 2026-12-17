"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import { usePathname } from "next/navigation"
import { Icon, type IconName } from "./Icon"
import { useStore } from "@/lib/store"

const nav: { href: string; label: string; icon: IconName }[] = [
  { href: "/todo", label: "To-Do", icon: "todo" },
  { href: "/upload", label: "Upload", icon: "upload" },
  { href: "/analysis", label: "PYP/Tutorial analysis", icon: "analysis" },
  { href: "/quiz", label: "Quiz", icon: "quiz" },
  { href: "/evaluation", label: "Evaluation", icon: "evaluation" },
  { href: "/files", label: "Files", icon: "files" },
  { href: "/ai", label: "AI Integration", icon: "sparkle" },
  { href: "/agents", label: "AI Agents", icon: "grid" },
]

export function Sidebar() {
  const path = usePathname()
  const { act } = useStore()
  const [collapsed, setCollapsed] = useState(false)
  useEffect(() => {
    const saved = localStorage.getItem("sidebar-collapsed")
    // phones have no room for the wide menu, unless the user opened it themselves
    if (saved === "1" || (saved === null && window.innerWidth < 640)) setCollapsed(true)
  }, [])
  const toggle = () =>
    setCollapsed((c) => {
      localStorage.setItem("sidebar-collapsed", c ? "0" : "1")
      return !c
    })

  return (
    <aside
      className={`autohide-scroll sticky top-0 flex h-screen shrink-0 flex-col overflow-y-auto border-r-2 border-tomato-300 bg-tomato-100 p-4 transition-[width] duration-200 ${collapsed ? "w-20" : "w-64"}`}
    >
      <div className={`mb-8 flex items-center pt-2 ${collapsed ? "flex-col gap-3" : "justify-between gap-2 px-2"}`}>
        <div className="flex items-center gap-2 border-b-4 border-tomato-400 pb-1.5">
          <span className="shrink-0 rounded-xl bg-white p-0.5">
            <img
              src="/logo.png"
              alt="Papermia logo"
              width={32}
              height={32}
              className="block size-8 rounded-lg"
              style={{ imageRendering: "pixelated" }}
            />
          </span>
          {!collapsed && <span className="text-xl font-extrabold">Papermia</span>}
        </div>
        <button
          type="button"
          onClick={toggle}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-expanded={!collapsed}
          className="grid size-8 place-items-center rounded-lg text-stem-700 hover:bg-tomato-200"
        >
          <Icon name={collapsed ? "right" : "left"} />
        </button>
      </div>

      <nav className="flex flex-col gap-1 pb-10">
        {nav.map((n) => {
          const active = path.startsWith(n.href)
          return (
            <Link
              key={n.href}
              href={n.href}
              title={collapsed ? n.label : undefined}
              aria-label={n.label}
              aria-current={active ? "page" : undefined}
              className={`flex items-center rounded-xl py-2.5 font-bold transition ${collapsed ? "justify-center px-0" : "gap-3 px-3"} ${active ? "bg-tomato-300 text-stem-900 shadow-[0_3px_0_0_var(--color-stem-900)]" : "text-stem-700 hover:bg-tomato-200"}`}
            >
              <Icon name={n.icon} className="size-5 shrink-0" />
              {!collapsed && n.label}
            </Link>
          )
        })}
      </nav>

      <div className={`mt-auto shrink-0 rounded-xl bg-white text-sm ${collapsed ? "p-2 text-center" : "p-3"}`}>
        {collapsed ? (
          <span className="font-bold" title="Account details">Acc</span>
        ) : (
          <>
            <p className="font-semibold">Account details</p>
            <p className="text-xs text-stem-700">Stored in this browser only.</p>
            <div className="mt-2 flex flex-col items-start gap-1 text-xs font-bold text-stem-700">
              <button type="button" className="hover:text-stem-900" onClick={() => act.loadSample()}>
                Load sample data
              </button>
              <button
                type="button"
                className="hover:text-plum-500"
                onClick={() => {
                  if (confirm("Delete all topics, files, quizzes, tasks and paired AI models (with their keys) from this browser?")) act.clearAll()
                }}
              >
                Clear all data
              </button>
            </div>
          </>
        )}
      </div>
    </aside>
  )
}
