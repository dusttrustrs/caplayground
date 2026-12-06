"use client"

import { useEffect, useState } from "react"
import { WallpapersGrid } from "./WallpapersGrid"

const WALLPAPERS_JSON_URL =
  "https://raw.githubusercontent.com/CAPlayground/wallpapers/refs/heads/main/wallpapers.json"

interface WallpaperItem {
  id: string | number
  name: string
  creator: string
  description: string
  file: string
  preview: string
  date: number
  from: string
}

interface WallpapersResponse {
  base_url: string
  wallpapers: WallpaperItem[]
}

export function WallpapersClient() {
  const [data, setData] = useState<WallpapersResponse | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false

    async function loadWallpapers() {
      try {
        const res = await fetch(WALLPAPERS_JSON_URL, {
          headers: { Accept: "application/json" },
        })
        if (!res.ok) {
          if (!cancelled) setData(null)
          return
        }
        const json = (await res.json()) as WallpapersResponse
        if (
          !json ||
          !Array.isArray(json.wallpapers) ||
          typeof json.base_url !== "string"
        ) {
          if (!cancelled) setData(null)
          return
        }
        if (!cancelled) setData(json)
      } catch {
        if (!cancelled) setData(null)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    loadWallpapers()
    return () => {
      cancelled = true
    }
  }, [])

  if (loading) {
    return <div className="text-center text-muted-foreground">Loading...</div>
  }

  if (!data) {
    return (
      <div className="max-w-xl mx-auto text-center text-sm text-muted-foreground">
        Unable to load wallpapers right now. Please try again later.
      </div>
    )
  }

  return <WallpapersGrid data={data} />
}
