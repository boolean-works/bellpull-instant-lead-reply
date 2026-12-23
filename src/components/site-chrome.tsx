import Link from "next/link"
import { Wordmark } from "./brand"
import { REPO, STUDIO } from "@/lib/site"

const NAV = [
  { href: "/#demo", label: "Demo" },
  { href: "/dashboard", label: "Dashboard" },
  { href: "/setup", label: "Setup" },
]

export function SiteHeader() {
  return (
    <header className="border-b border-dune bg-sand/95">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2 sm:px-6">
        <Link href="/" className="flex min-h-11 items-center" aria-label="Bellpull home"><Wordmark /></Link>
        <nav aria-label="Main" className="flex items-center gap-0.5 text-[15px] font-semibold sm:gap-1">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className="flex min-h-11 items-center rounded-full px-2.5 text-ink-2 hover:bg-dune hover:text-ink sm:px-3">{n.label}</Link>
          ))}
          <a href={REPO} className="flex min-h-11 items-center rounded-full px-2.5 text-ink-2 hover:bg-dune hover:text-ink sm:px-3">Code</a>
        </nav>
      </div>
    </header>
  )
}

export function SiteFooter() {
  return (
    <footer className="mt-20 border-t border-dune">
      <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-8 text-sm text-ink-2 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p>
          Bellpull is a Boolean Works product · <a href={STUDIO} className="link">booleanworks.com</a>
        </p>
        <p>Business details shown are sample content. Dry Wash Plumbing &amp; Air is fictional.</p>
      </div>
    </footer>
  )
}
