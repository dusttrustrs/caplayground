import type { Metadata } from "next"
import { DocsRedirect } from "./DocsRedirect"

export const metadata: Metadata = {
  title: "CAPlayground - Documentation",
}

export default function DocsPage() {
  return <DocsRedirect />
}
