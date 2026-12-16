import type { Metadata } from "next"
import { Nunito } from "next/font/google"
import "./styles.css"

const nunito = Nunito({ subsets: ["latin"], variable: "--font-nunito" })

export const metadata: Metadata = {
  title: "Papermia - AI study planner",
  description:
    "A multi-agent AI study planner that learns from past exam papers, then builds a study schedule and practice questions around them.",
  icons: { icon: "/logo.png" },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={`${nunito.variable} min-h-screen font-sans antialiased`}>{children}</body>
    </html>
  )
}
