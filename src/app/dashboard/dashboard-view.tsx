"use client"

import { Column } from "primereact/column"
import { DataTable } from "primereact/datatable"
import { Tag } from "primereact/tag"
import { useEffect, useMemo, useState } from "react"
import { jobById } from "@/engine/pricebook"
import { msLabel, stats } from "@/engine/stats"
import type { Thread } from "@/engine/types"
import { LeadCard, PhoneTranscript, TraceList } from "@/components/thread-view"
import { CHANNEL, localTime, STATUS } from "@/lib/format"

type Row = Thread & { mine: boolean }

export function DashboardView({ seed, loadedAt }: { seed: Thread[]; loadedAt: string }) {
  const [mine, setMine] = useState<Thread[]>([])
  const [selected, setSelected] = useState<Row | null>(null)
  useEffect(() => {
    try { const s = JSON.parse(sessionStorage.getItem("bellpull:sandbox") ?? "null"); if (Array.isArray(s?.threads)) setMine(s.threads) } catch {}
  }, [])
  const rows: Row[] = useMemo(() => [
    ...mine.map((t) => ({ ...t, mine: true })),
    ...[...seed].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((t) => ({ ...t, mine: false })),
  ], [mine, seed])
  const s = useMemo(() => stats(rows), [rows])
  const pct = (n: number) => (s.total ? `${Math.round((n / s.total) * 100)}%` : "0%")
  const active = selected ?? rows[0] ?? null

  return (
    <div className="mt-8">
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Kpi label="Leads" value={String(s.total)} note={`${s.open} still in progress`} />
        <Kpi label="Booked by text" value={String(s.booked)} note={`${pct(s.booked)} of leads`} tone="text-sage" />
        <Kpi label="Handed to a person" value={String(s.handedOff + s.needsReview)} note={`${s.handedOff} emergency or asked, ${s.needsReview} to review`} tone="text-ochre" />
        <Kpi label="Lost" value={String(s.lost + s.optedOut)} note={s.lostReasons.map((r) => `${r.reason.toLowerCase()} ${r.count}`).join(", ") || "none"} />
        <Kpi label="First reply ready in" value={msLabel(s.medianFirstReplyMs)} note={`median engine time on the server; slowest ${msLabel(s.maxFirstReplyMs)}`} className="col-span-2 lg:col-span-1" />
      </dl>
      <p className="mt-2 text-xs text-ink-2">Run at {localTime(loadedAt)} Phoenix time. Times are how long the engine took to produce the first reply, measured on the server. Text delivery adds carrier time.</p>

      <div className="card mt-6 p-2 sm:p-3">
        <DataTable
          value={rows}
          dataKey="id"
          selectionMode="single"
          selection={active}
          onSelectionChange={(e) => { setSelected(e.value as Row); document.getElementById("lead-detail")?.scrollIntoView({ behavior: "smooth", block: "start" }) }}
          metaKeySelection={false}
          pt={{ table: { className: "w-full border-collapse text-left text-[15px]", "aria-label": "Leads" } as never }}
        >
          <Column header="When" body={(r: Row) => <span className="whitespace-nowrap font-mono text-sm">{localTime(r.createdAt)}</span>} />
          <Column header="Came in as" body={(r: Row) => CHANNEL[r.channel]} headerClassName="max-md:hidden" bodyClassName="max-md:hidden" />
          <Column header="Customer" body={(r: Row) => <span className="whitespace-nowrap">{r.mine && <span className="mr-1.5 rounded-full bg-sky-soft px-2 py-0.5 text-xs font-bold text-sky">You</span>}{r.lead.name ?? r.phone}</span>} />
          <Column header="Job" body={(r: Row) => (r.lead.jobId ? jobById(r.lead.jobId)?.label : r.lead.workNotOffered ? `${r.lead.workNotOffered} (not offered)` : "—")} headerClassName="max-sm:hidden" bodyClassName="max-sm:hidden" />
          <Column header="Status" body={(r: Row) => <Tag value={STATUS[r.status].label} severity={STATUS[r.status].severity} />} />
          <Column header="What happened" body={(r: Row) => <span className="text-sm text-ink-2">{r.reason ?? (r.awaiting ? `Waiting for ${r.awaiting === "slot" ? "a window choice" : `the ${r.awaiting}`}` : "—")}</span>} headerClassName="max-lg:hidden" bodyClassName="max-lg:hidden" />
          <Column header="First reply" body={(r: Row) => <span className="whitespace-nowrap font-mono text-sm">{r.firstReplyMs == null ? "none" : msLabel(r.firstReplyMs)}</span>} headerClassName="max-md:hidden" bodyClassName="max-md:hidden" />
        </DataTable>
      </div>

      {active && (
        <section id="lead-detail" className="mt-8 scroll-mt-4" aria-labelledby="detail-h">
          <h2 id="detail-h" className="font-display text-2xl font-bold tracking-tight">{active.lead.name ?? active.phone} <span className="font-normal text-ink-2">· {CHANNEL[active.channel]}, {localTime(active.createdAt)}</span></h2>
          <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)_minmax(0,1fr)]">
            <PhoneTranscript thread={active} height="h-[26rem]" />
            <div className="card p-4"><h3 className="mb-2 font-display text-lg font-bold">Lead</h3><LeadCard thread={active} /></div>
            <div className="card p-4"><h3 className="mb-3 font-display text-lg font-bold">What happened</h3><div className="max-h-[32rem] overflow-y-auto pr-1"><TraceList trace={active.trace} fromIndex={active.trace.length} /></div></div>
          </div>
        </section>
      )}
    </div>
  )
}

function Kpi({ label, value, note, tone = "text-ink", className = "" }: { label: string; value: string; note: string; tone?: string; className?: string }) {
  return (
    <div className={`card p-4 ${className}`}>
      <dt className="text-sm text-ink-2">{label}</dt>
      <dd className={`mt-1 font-display text-3xl font-extrabold ${tone}`}>{value}</dd>
      <p className="mt-1 text-xs leading-snug text-ink-2">{note}</p>
    </div>
  )
}
