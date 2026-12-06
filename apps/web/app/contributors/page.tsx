import type { Metadata } from "next"
import { Navigation } from "@/components/navigation"
import { Footer } from "@/components/footer"
import { ContributorsClient } from "./ContributorsClient"

export const metadata: Metadata = {
  title: "CAPlayground - Contributors",
}

export default function ContributorsPage() {
  return (
    <div className="min-h-screen flex flex-col">
      <Navigation />

      <main className="flex-1 py-16">
        <div className="container mx-auto px-4">
          <ContributorsClient />
        </div>
      </main>

      <Footer />
    </div>
  )
}
