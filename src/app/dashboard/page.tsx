import type { Metadata } from "next"
import { connection } from "next/server"
import { Suspense } from "react"
import { seedLeads } from "@/engine/seed"
import { DashboardView } from "./dashboard-view"

export const metadata: Metadata = {
  title: "Lead dashboard",
  description: "Every missed call, text and web-form lead for the sample business: how fast it was answered, what happened, and why leads were lost.",
}

async function Leads() {
  await connection()
  const now = new Date()
  const threads = await seedLeads(now)
  return <DashboardView seed={threads} loadedAt={now.toISOString()} />
}

export default function DashboardPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
      <p className="eyebrow">Dry Wash Plumbing &amp; Air · sample data</p>
      <h1 className="mt-2 font-display text-4xl font-extrabold tracking-tight sm:text-5xl">Lead dashboard</h1>
      <p className="mt-3 max-w-3xl text-ink-2">
        Twelve scripted customer conversations, run through the real engine when this page loaded. Every reply, booking, status and timing below comes from that run. Conversations you have in the <a href="/#demo" className="link">demo</a> are added at the top, marked &ldquo;You&rdquo;.
      </p>
      <Suspense fallback={<div className="mt-10 h-96 animate-pulse rounded-2xl bg-dune/60" aria-label="Loading leads" />}>
        <Leads />
      </Suspense>
    </div>
  )
}
