"use client"

import { Button } from "primereact/button"
import { Checkbox } from "primereact/checkbox"
import { Dropdown } from "primereact/dropdown"
import { InputText } from "primereact/inputtext"
import { InputTextarea } from "primereact/inputtextarea"
import { SelectButton } from "primereact/selectbutton"
import { useCallback, useEffect, useMemo, useState } from "react"
import type { Booking } from "@/engine/availability"
import { addDays, fromLocal, toLocal } from "@/engine/time"
import type { InboundEvent, Thread } from "@/engine/types"
import { LeadCard, PhoneTranscript, TraceList } from "@/components/thread-view"

type Clock = "real" | "evening" | "saturday"
type Area = "602" | "212"

const CLOCKS: { label: string; value: Clock }[] = [
  { label: "Real time (Phoenix)", value: "real" },
  { label: "A weekday at 8:30pm", value: "evening" },
  { label: "Saturday at 3pm (closed)", value: "saturday" },
]
const AREAS: { label: string; value: Area }[] = [
  { label: "Phoenix (602)", value: "602" },
  { label: "New York (212)", value: "212" },
]

const SUGGEST: Record<"start" | "job" | "address" | "slot" | "done", string[]> = {
  start: ["My AC is blowing warm air, 85018", "Kitchen sink is clogged", "I smell gas in the kitchen", "Do you clean pools?"],
  job: ["Water heater is leaking", "Toilet keeps running", "AC stopped working and my grandmother lives with us"],
  address: ["200 W Washington St, Phoenix 85003", "85281", "85085"],
  slot: ["1", "the second one", "none of those work", "Can someone call me?"],
  done: ["Can I change the time?", "STOP", "HELP"],
}

/** The demo clock: a fixed moment in Phoenix time, or real time. */
function clockNow(c: Clock, offsetMs: number): string | undefined {
  if (c === "real") return offsetMs ? new Date(Date.now() + offsetMs).toISOString() : undefined
  const today = toLocal(new Date())
  let d = today
  if (c === "evening") { while (d.dow === 0 || d.dow === 6) d = addDays(d, 1); return new Date(fromLocal(d.y, d.m, d.d, 20, 30).getTime() + offsetMs).toISOString() }
  while (d.dow !== 6) d = addDays(d, 1)
  return new Date(fromLocal(d.y, d.m, d.d, 15, 0).getTime() + offsetMs).toISOString()
}

const STORE = "bellpull:sandbox"

export function Demo({ assistantLabel }: { assistantLabel: string }) {
  const [area, setArea] = useState<Area>("602")
  const [suffix, setSuffix] = useState("37")
  const [clock, setClock] = useState<Clock>("real")
  const [skipMs, setSkipMs] = useState(0)
  const [thread, setThread] = useState<Thread | null>(null)
  const [bookings, setBookings] = useState<Booking[]>([])
  const [text, setText] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [timing, setTiming] = useState<{ roundTripMs: number; serverMs: number } | null>(null)
  const [traceFrom, setTraceFrom] = useState(0)
  const [tab, setTab] = useState<"trace" | "lead">("trace")
  const [form, setForm] = useState<{ open: boolean; name: string; address: string; message: string; consent: boolean }>({ open: false, name: "Rosa", address: "85016", message: "Water heater is leaking in the garage", consent: true })

  const phone = `(${area}) 555-01${suffix}`

  useEffect(() => {
    // A different reserved number per visit, so sandbox threads don't collide.
    setSuffix(String(10 + Math.floor(Math.random() * 90)))
    try { const s = JSON.parse(sessionStorage.getItem(STORE) ?? "null"); if (s?.bookings) setBookings(s.bookings) } catch {}
  }, [])

  const save = useCallback((t: Thread, b: Booking[]) => {
    try {
      const s = JSON.parse(sessionStorage.getItem(STORE) ?? "null") ?? { threads: [], bookings: [] }
      const threads = [t, ...(s.threads as Thread[]).filter((x) => x.id !== t.id)].slice(0, 20)
      sessionStorage.setItem(STORE, JSON.stringify({ threads, bookings: b }))
    } catch {}
  }, [])

  async function post(body: Record<string, unknown>) {
    setBusy(true); setError(null)
    const t0 = performance.now()
    try {
      const res = await fetch("/api/demo/event", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ thread, bookings, now: clockNow(clock, skipMs), ...body }) })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? `Error ${res.status}`)
      const rt = performance.now() - t0
      setTraceFrom(thread?.trace.length ?? 0)
      setThread(data.thread)
      const nb = data.newBooking ? [...bookings, data.newBooking] : bookings
      setBookings(nb)
      save(data.thread, nb)
      if (data.outbound.length) setTiming({ roundTripMs: Math.round(rt), serverMs: data.serverMs })
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong")
    } finally { setBusy(false) }
  }

  const sendEvent = (event: InboundEvent) => post({ action: "event", event })
  const sendText = (body: string) => { if (body.trim()) { sendEvent({ type: "sms", from: phone, body: body.trim() }); setText("") } }

  function reset() {
    setThread(null); setTiming(null); setError(null); setSkipMs(0); setTraceFrom(0)
    setSuffix(String(10 + Math.floor(Math.random() * 90)))
  }

  async function skipTwoHours() {
    const next = skipMs + 2 * 3_600_000 + 60_000
    setSkipMs(next)
    setBusy(true); setError(null)
    try {
      const res = await fetch("/api/demo/event", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "follow_up", thread, now: clockNow(clock, next) }) })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? `Error ${res.status}`)
      setTraceFrom(thread?.trace.length ?? 0)
      setThread(data.thread); save(data.thread, bookings)
      if (!data.outbound.length) setError("No follow-up due: Bellpull sends one nudge, two hours after an unanswered question, and only while the lead is open.")
    } catch (e) { setError(e instanceof Error ? e.message : "Something went wrong") } finally { setBusy(false) }
  }

  const stage: keyof typeof SUGGEST = !thread ? "start" : thread.status !== "open" ? "done" : thread.awaiting ?? "start"
  const canFollowUp = thread?.status === "open" && !!thread.awaiting && !thread.messages.some((m) => m.template === "follow_up")
  const lastOut = useMemo(() => [...(thread?.messages ?? [])].reverse().find((m) => m.dir === "out"), [thread])

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,23rem)_minmax(0,1fr)] lg:gap-10">
      <div>
        <p className="mb-3 flex flex-wrap items-center gap-2 text-sm">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-ochre-soft px-3 py-1.5 font-bold text-ochre"><i className="pi pi-shield text-xs" aria-hidden="true" />Sandbox: no real text is sent</span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-dune px-3 py-1.5 font-semibold text-ink-2">Assistant: {assistantLabel}</span>
        </p>
        <PhoneTranscript thread={thread} empty={<span>Start with a <strong>missed call</strong>, a <strong>text</strong> or the <strong>web form</strong> below. You&apos;re the customer; Bellpull answers for {"Dry Wash Plumbing & Air"}.</span>} />
        <p className="mt-2 min-h-5 text-center font-mono text-xs text-ink-2" aria-live="polite">
          {timing && lastOut ? `Last reply: ${(timing.roundTripMs / 1000).toFixed(2)} s round trip from your browser (server ${timing.serverMs} ms)` : ""}
        </p>
      </div>

      <div className="min-w-0 space-y-5">
        <div className="card p-4 sm:p-5">
          <h3 className="font-display text-lg font-bold">You&apos;re the customer</h3>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="block text-sm font-semibold">Your number
              <Dropdown className="mt-1" value={area} options={AREAS} onChange={(e) => { setArea(e.value); reset() }} disabled={!!thread} aria-label="Customer's area code" />
              <span className="mt-1 block font-mono text-xs font-normal text-ink-2">{phone} (reserved test range)</span>
            </label>
            <label className="block text-sm font-semibold">Demo clock
              <Dropdown className="mt-1" value={clock} options={CLOCKS} onChange={(e) => { setClock(e.value); reset() }} disabled={!!thread} aria-label="Demo clock" />
              <span className="mt-1 block text-xs font-normal text-ink-2">Changes what &ldquo;now&rdquo; means for slots and quiet hours.</span>
            </label>
          </div>

          {!thread && (
            <div className="mt-4 flex flex-wrap gap-2">
              <Button label="Miss a call" icon="pi pi-phone" onClick={() => sendEvent({ type: "missed_call", from: phone, callStatus: "no-answer" })} disabled={busy} />
              <Button label="Fill in the web form" icon="pi pi-file-edit" severity="secondary" onClick={() => setForm((f) => ({ ...f, open: !f.open }))} disabled={busy} aria-expanded={form.open} />
            </div>
          )}

          {!thread && form.open && (
            <form className="mt-4 grid gap-3 rounded-xl border border-dune bg-sand p-3.5" onSubmit={(e) => { e.preventDefault(); sendEvent({ type: "form", from: phone, name: form.name, address: form.address || undefined, message: form.message, consent: form.consent }) }}>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-sm font-semibold">Name<InputText className="mt-1" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required maxLength={60} /></label>
                <label className="block text-sm font-semibold">Address or ZIP<InputText className="mt-1" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} maxLength={120} /></label>
              </div>
              <label className="block text-sm font-semibold">What do you need?<InputTextarea className="mt-1" rows={2} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} required maxLength={480} autoResize /></label>
              <div className="flex items-start gap-2.5 text-sm">
                <Checkbox inputId="consent" checked={form.consent} onChange={(e) => setForm({ ...form, consent: !!e.checked })} />
                <label htmlFor="consent" className="leading-snug">Text me about this request at {phone}. Msg &amp; data rates may apply. Reply STOP to opt out.</label>
              </div>
              <div><Button type="submit" label="Send form" icon="pi pi-send" disabled={busy} /></div>
            </form>
          )}

          <form className="mt-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); sendText(text) }}>
            <label htmlFor="sms" className="sr-only">Text the business</label>
            <InputText id="sms" value={text} onChange={(e) => setText(e.target.value)} placeholder={thread ? "Reply as the customer" : "Or text the business"} maxLength={480} autoComplete="off" disabled={busy} />
            <Button type="submit" label="Send" icon="pi pi-arrow-up" disabled={busy || !text.trim()} />
          </form>
          <div className="mt-3">
            <p className="mb-1.5 text-xs font-semibold text-ink-2">Try:</p>
            <div className="flex flex-wrap gap-1.5">
              {SUGGEST[stage].map((s) => (
                <button key={s} type="button" onClick={() => sendText(s)} disabled={busy} className="min-h-11 rounded-full border border-ink/20 bg-paper px-3.5 text-sm text-ink transition-colors hover:border-copper hover:text-copper disabled:opacity-50">{s}</button>
              ))}
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2 border-t border-dune pt-4">
            {canFollowUp && <Button size="small" severity="secondary" icon="pi pi-clock" label="Skip 2 hours (follow-up)" onClick={skipTwoHours} disabled={busy} />}
            {thread && <Button size="small" severity="secondary" icon="pi pi-refresh" label="New customer" onClick={reset} disabled={busy} />}
          </div>
          {error && <p role="alert" className="mt-3 rounded-xl bg-copper-soft px-3.5 py-2.5 text-sm text-copper-dark">{error}</p>}
        </div>

        <div className="card p-4 sm:p-5">
          {/* PrimeReact's TabView scrolls the page to itself on mount, so a SelectButton switches the panel instead. */}
          <SelectButton value={tab} onChange={(e) => e.value && setTab(e.value)} options={[{ label: "What happened", value: "trace" }, { label: "Lead", value: "lead" }]} allowEmpty={false} aria-label="Show" />
          <div className="mt-4" aria-live="polite">
            {tab === "trace" ? <TraceList trace={thread?.trace ?? []} fromIndex={traceFrom} /> : <LeadCard thread={thread} />}
          </div>
        </div>
      </div>
    </div>
  )
}
