import { Sidebar } from "@/components/Sidebar"
import { StoreProvider } from "@/lib/store"

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <StoreProvider>
      <div className="flex min-h-screen">
        <Sidebar />
        <main className="min-w-0 flex-1 p-4 sm:p-8">{children}</main>
      </div>
    </StoreProvider>
  )
}
