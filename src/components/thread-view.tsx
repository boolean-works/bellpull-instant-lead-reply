"use client"

import { Tag } from "primereact/tag"
import { useEffect, useRef } from "react"
import { BUSINESS } from "@/engine/business"
import { jobById } from "@/engine/pricebook"
import type { Thread, TraceEntry } from "@/engine/types"
import { localTime, STATUS } from "@/lib/format"

/** The customer's phone, as they'd see the conversation. */
export function PhoneTranscript({ thread, height = "h-[30rem]", empty }: { thread: Thread | null; height?: string; empty?: React.ReactNode }) {
  const log = useRef<HTMLDivElement>(null)
  const count = thread?.messages.length ?? 0
  // Scroll the conversation itself, never the page.
  useEffect(() => { if (log.current) log.current.scrollTop = log.current.scrollHeight }, [count])
  const formTrace = thread?.trace.find((t) => t.step === "event" && t.title === "Web form submitted")?.detail as { name?: string; address?: string; consent?: boolean } | undefined
  return (
    <div className="rounded-[2.2rem] bg-night p-2.5 shadow-xl">
      <div className="overflow-hidden rounded-[1.8rem] bg-[#efe7da]">
        <div className="flex items-center gap-3 border-b border-black/10 bg-paper/90 px-4 py-3">
          <span aria-hidden="true" className="flex h-9 w-9 items-center justify-center rounded-full bg-copper font-display text-sm font-bold text-white">DW</span>
          <div className="min-w-0">
            <p className="truncate text-[15px] font-bold leading-tight">{BUSINESS.name}</p>
            <p className="font-mono text-xs text-ink-2">{BUSINESS.smsNumber}</p>
          </div>
        </div>
        <div ref={log} className={`${height} overflow-y-auto px-3 py-4`} role="log" aria-live="polite" aria-label="Conversation on the customer's phone" tabIndex={0}>
          {!thread || !thread.messages.length ? (
            <div className="flex h-full items-center justify-center px-6 text-center text-sm text-ink-2">{empty ?? "No messages yet."}</div>
          ) : (
            <ol className="flex flex-col gap-2.5">
              {thread.messages.map((m, i) => {
                if (m.dir === "in" && i === 0 && thread.channel === "missed_call") {
                  return <li key={m.id} className="self-center rounded-full bg-black/5 px-3 py-1.5 text-xs font-semibold text-ink-2"><i className="pi pi-phone mr-1.5 text-[0.7rem]" aria-hidden="true" />{m.text} · {localTime(m.at)}</li>
                }
                if (m.dir === "in" && i === 0 && thread.channel === "form") {
                  return (
                    <li key={m.id} className="self-start w-[85%] rounded-2xl border border-black/10 bg-white p-3 text-sm">
                      <p className="mb-1 font-mono text-[11px] uppercase tracking-wider text-ink-2">Web form · {localTime(m.at)}</p>
                      <p><span className="font-semibold">{formTrace?.name ?? "Customer"}</span>{formTrace?.address ? `, ${formTrace.address}` : ""}</p>
                      <p className="mt-1 text-ink-2">&ldquo;{m.text}&rdquo;</p>
                      <p className="mt-1.5 text-xs font-semibold">{formTrace?.consent ? <span className="text-sage">✓ Ticked: OK to text me about this request</span> : <span className="text-plum">✗ Consent box not ticked</span>}</p>
                    </li>
                  )
                }
                return (
                  <li key={m.id} className={m.dir === "in" ? "flex max-w-[85%] flex-col self-start" : "flex max-w-[85%] flex-col items-end self-end"}>
                    <p className={`${m.dir === "in" ? "bubble-in" : "bubble-out"} whitespace-pre-line break-words`}>{m.text}</p>
                    <p className="mt-1 px-1 font-mono text-[11px] text-ink-2">
                      {localTime(m.at, false)}
                      {m.dir === "out" && m.segments ? ` · ${m.segments.encoding} · ${m.segments.parts} ${m.segments.parts === 1 ? "segment" : "segments"}` : ""}
                      {m.queuedUntil ? ` · queued until ${localTime(m.queuedUntil)} (quiet hours)` : ""}
                    </p>
                  </li>
                )
              })}
            </ol>
          )}
        </div>
      </div>
    </div>
  )
}

const STEP: Record<TraceEntry["step"], { icon: string; tone: string }> = {
  event: { icon: "pi-inbox", tone: "bg-sky-soft text-sky" },
  keyword: { icon: "pi-ban", tone: "bg-plum-soft text-plum" },
  emergency: { icon: "pi-exclamation-triangle", tone: "bg-ochre-soft text-ochre" },
  assistant: { icon: "pi-sitemap", tone: "bg-dune text-ink" },
  tool: { icon: "pi-wrench", tone: "bg-dune text-ink-2" },
  reply: { icon: "pi-comment", tone: "bg-copper-soft text-copper-dark" },
  send: { icon: "pi-send", tone: "bg-copper-soft text-copper-dark" },
  alert: { icon: "pi-bell", tone: "bg-ochre-soft text-ochre" },
  note: { icon: "pi-info-circle", tone: "bg-plum-soft text-plum" },
}

/** Every step the engine took, with the tool inputs and outputs. */
export function TraceList({ trace, fromIndex = 0 }: { trace: TraceEntry[]; fromIndex?: number }) {
  if (!trace.length) return <p className="text-sm text-ink-2">Nothing has happened yet. Start a conversation and each step shows up here.</p>
  return (
    <ol className="space-y-2">
      {trace.map((t, i) => {
        const s = STEP[t.step]
        const isNew = i >= fromIndex
        return (
          <li key={i} className={`rounded-xl border p-2.5 ${isNew ? "border-copper/40 bg-paper" : "border-dune bg-paper/60"}`}>
            <div className="flex items-start gap-2.5">
              <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${s.tone}`} aria-hidden="true"><i className={`pi ${s.icon} text-xs`} /></span>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-semibold leading-snug">
                  {t.step === "tool" ? <span className="font-mono text-sm">{t.title}()</span> : t.title}
                  {typeof t.ms === "number" ? <span className="ml-2 font-mono text-xs font-normal text-ink-2">{t.ms} ms</span> : null}
                </p>
                {t.detail !== undefined && (
                  <details className="mt-1">
                    <summary className="cursor-pointer py-1 text-xs font-semibold text-ink-2">Details</summary>
                    <pre className="mt-1 max-h-56 overflow-auto rounded-lg bg-night p-2.5 font-mono text-[11px] leading-relaxed text-sand">{JSON.stringify(t.detail, null, 2)}</pre>
                  </details>
                )}
              </div>
            </div>
          </li>
        )
      })}
    </ol>
  )
}

/** What the business knows about the lead so far. */
export function LeadCard({ thread }: { thread: Thread | null }) {
  if (!thread) return <p className="text-sm text-ink-2">No lead yet.</p>
  const s = STATUS[thread.status]
  const job = thread.lead.jobId ? jobById(thread.lead.jobId) : undefined
  const rows: [string, React.ReactNode][] = [
    ["Status", <Tag key="s" value={s.label} severity={s.severity} />],
    ["Why", thread.reason ?? (thread.awaiting ? `Waiting for the customer's ${thread.awaiting === "slot" ? "choice of window" : thread.awaiting}` : "—")],
    ["Customer", `${thread.lead.name ? `${thread.lead.name}, ` : ""}${thread.phone}`],
    ["Job", job ? `${job.label} (${job.urgency})` : thread.lead.workNotOffered ? `${thread.lead.workNotOffered} (not offered)` : "—"],
    ["Address", thread.lead.address ?? "—"],
    ["Service area", thread.lead.area ? `${thread.lead.area.inside ? "Inside" : "Outside"} · ${thread.lead.area.note}` : "—"],
    ["Booking", thread.booking ? `${thread.reason?.replace(/^Booked /, "") ?? thread.booking.start}` : "—"],
    ["Allowed to text because", thread.consent.note],
    ["Assistant", thread.assistant === "claude" ? "Claude (picks approved templates only)" : "Rule-based"],
  ]
  return (
    <dl className="divide-y divide-dune">
      {rows.map(([k, v]) => (
        <div key={k} className="grid grid-cols-[8.5rem_1fr] gap-3 py-2.5 text-[15px]">
          <dt className="text-ink-2">{k}</dt>
          <dd className="min-w-0 break-words">{v}</dd>
        </div>
      ))}
    </dl>
  )
}
