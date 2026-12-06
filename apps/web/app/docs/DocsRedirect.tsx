"use client"

import { useEffect } from "react"

const DOCS_URL = "https://docs.enkei64.xyz"

export function DocsRedirect() {
  useEffect(() => {
    window.location.replace(DOCS_URL)
  }, [])

  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4 px-4 text-center">
      <p className="text-muted-foreground">Redirecting to documentation...</p>
      <a
        href={DOCS_URL}
        className="text-accent underline font-medium hover:opacity-80"
      >
        Open CAPlayground Documentation
      </a>
    </div>
  )
}
