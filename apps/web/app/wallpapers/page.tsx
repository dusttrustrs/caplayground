import { Suspense } from "react"
import type { Metadata } from "next"
import { Navigation } from "@/components/navigation"
import { Footer } from "@/components/footer"
import { WallpapersClient } from "./WallpapersClient"

export const metadata: Metadata = {
  title: "CAPlayground - Wallpapers",
  description: "Browse wallpapers made by the CAPlayground community",
  openGraph: {
    title: "CAPlayground - Wallpapers",
    description: "Browse wallpapers made by the CAPlayground community",
    type: "website",
  },
}

export default function WallpapersPage() {
  return (
    <div className="min-h-screen flex flex-col">
      <div className="relative">
        <Navigation />

        <main className="relative">
          <section className="pt-16 md:pt-24 pb-8 md:pb-12">
            <div className="container mx-auto px-3 min-[600px]:px-4 lg:px-6">
              <div className="max-w-5xl mx-auto text-center mb-8 md:mb-10">
                <h1 className="font-heading text-5xl md:text-[50px] font-bold">Wallpaper Gallery</h1>
                <p className="text-muted-foreground mt-3">
                  Browse wallpapers made by the CAPlayground community.
                </p>
              </div>

              <Suspense fallback={<div className="text-center text-muted-foreground">Loading...</div>}>
                <WallpapersClient />
              </Suspense>
            </div>
          </section>
        </main>
      </div>

      <Footer />
    </div>
  )
}
