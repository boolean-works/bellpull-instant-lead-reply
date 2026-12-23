import type { Booking, Slot } from "./availability"
import { BUSINESS } from "./business"
import { classifyKeyword, sendDecision } from "./compliance"
import { checkEmergency, type EmergencyKind } from "./emergency"
import type { Geocoder } from "./geo"
import { jobById, rangeLabel } from "./pricebook"
import { render, segments } from "./templates"
import { runTool } from "./tools"
import type { Assistant, Decision } from "./assistant"
import { rulesAssistant } from "./assistant"
import type { Channel, InboundEvent, Message, Thread, TraceEntry } from "./types"

/**
 * One inbound event in, the next reply out. The SMS webhook, the missed-call
 * webhook, the web form and the browser demo all call this same function.
 */
export interface Deps {
  /** Business clock: decides windows and quiet hours. The demo can move it. */
  now: Date
  geocode: Geocoder | null
  /** Bookings already in the diary from other threads. */
  bookings: Booking[]
  assistant?: Assistant
  /** Used if the main assistant fails or its decision doesn't match its tool results. */
  fallback?: Assistant
  newId?: () => string
  /** Monotonic clock for measuring, in ms. */
  perf?: () => number
}

export interface Outcome { thread: Thread; outbound: Message[]; alerts: string[]; newBooking?: Booking }

const EMERGENCY_TEMPLATE: Record<EmergencyKind, string> = {
  gas: "emergency_gas", "carbon-monoxide": "emergency_co", flooding: "emergency_water", sewage: "emergency_water", "no-cooling-at-risk": "emergency_heat",
}

const rid = () => Math.random().toString(36).slice(2, 10)

export const numberSlots = (slots: Slot[]) => slots.map((s, i) => `${i + 1}) ${s.label}`).join("\n")

export function newThread(event: InboundEvent, at: Date, id: string, assistant: Thread["assistant"]): Thread {
  const notes: Record<Channel, string> = {
    missed_call: "They called the business; replying to their call.",
    sms: "They texted the business first.",
    form: "They submitted the web form and ticked the consent box to be texted about this request.",
  }
  return {
    id, phone: event.from, channel: event.type, createdAt: at.toISOString(), lastInboundAt: at.toISOString(),
    status: "open", lead: {}, offered: [], offeredRound: 0, optedOut: false,
    consent: { source: event.type, at: at.toISOString(), note: notes[event.type] },
    messages: [], trace: [], assistant, awaiting: null,
  }
}

/** Turn a decision into the text of an approved template. Values come only from tool results. */
export function replyText(d: Decision, thread: Thread): string {
  switch (d.reply) {
    case "ask_job": return render("ask_job")
    case "ask_address": return render("ask_address")
    case "quote_slots": {
      const job = jobById(d.jobId)!
      return render("quote_slots", { job: job.label, range: rangeLabel(job), slots: numberSlots(d.slots) })
    }
    case "more_slots": return render("more_slots", { slots: numberSlots(d.slots) })
    case "slot_taken": return render("slot_taken", { slots: numberSlots(d.slots) })
    case "booked": return render("booked", { window: d.slot.label, address: thread.lead.area?.matchedAddress ?? thread.lead.address ?? "your address", tech: d.slot.techName })
    case "outside_area": return render("outside_area", { place: d.place })
    case "not_offered": return render("not_offered", { work: d.work })
    case "handoff": return render("handoff")
  }
}

/** Checks the decision against what the tools returned this turn, so a model can't claim a booking that didn't happen. */
export function validDecision(d: Decision, results: { name: string; output: unknown }[]): boolean {
  const last = (n: string) => [...results].reverse().find((r) => r.name === n)?.output as Record<string, unknown> | undefined
  switch (d.reply) {
    case "booked": return last("book_slot")?.ok === true
    case "quote_slots": case "more_slots": case "slot_taken": {
      const s = last("find_slots") as { slots?: Slot[] } | undefined
      return !!s?.slots?.length && d.slots.every((x) => s.slots!.some((y) => y.id === x.id))
    }
    case "outside_area": { const a = last("check_service_area"); return !!a && a.inside === false }
    case "not_offered": { const p = last("lookup_price"); return !!p && p.found === false && !!p.not_offered }
    default: return true
  }
}

export async function handleEvent(existing: Thread | null, event: InboundEvent, deps: Deps): Promise<Outcome> {
  const perf = deps.perf ?? (() => performance.now())
  const t0 = perf()
  const now = deps.now
  const assistant = deps.assistant ?? rulesAssistant
  const thread: Thread = existing ? structuredClone(existing) : newThread(event, now, deps.newId?.() ?? `t_${rid()}`, assistant.kind)
  const isFirst = !existing
  const outbound: Message[] = []
  const alerts: string[] = []
  let newBooking: Booking | undefined
  const trace = (e: Omit<TraceEntry, "at">) => thread.trace.push({ at: new Date().toISOString(), ...e })
  const msgId = () => `m_${rid()}`

  if (existing && existing.phone !== event.from) throw new Error("event is for a different number")

  // 1. Log what came in
  const inboundText = event.type === "sms" ? event.body : event.type === "form" ? event.message : `Missed call (${event.callStatus === "busy" ? "line busy" : "no answer"})`
  thread.messages.push({ id: msgId(), dir: "in", text: inboundText, at: now.toISOString() })
  thread.lastInboundAt = now.toISOString()
  trace({ step: "event", title: event.type === "missed_call" ? "Missed call" : event.type === "form" ? "Web form submitted" : "Text received", detail: event.type === "form" ? { name: event.name, address: event.address, consent: event.consent } : undefined })

  if (event.type === "form" && !event.consent) {
    trace({ step: "note", title: "No consent to text: not replying by SMS", detail: "The form's consent box wasn't ticked. The lead is saved for a person to call." })
    thread.status = "needs_review"
    thread.reason = "Form without SMS consent"
    return { thread, outbound, alerts }
  }

  const send = (text: string, template: string, opts: { force?: boolean } = {}) => {
    const decision = sendDecision(thread.phone, now, new Date(thread.lastInboundAt))
    const seg = segments(text)
    const m: Message = { id: msgId(), dir: "out", text, at: now.toISOString(), template, segments: { encoding: seg.encoding, parts: seg.parts }, decision: decision.reason }
    if (!decision.sendNow && !opts.force) m.queuedUntil = decision.queuedUntil
    thread.messages.push(m)
    outbound.push(m)
    trace({ step: "send", title: m.queuedUntil ? `Queued until ${m.queuedUntil}` : `Reply ready (${template})`, detail: { recipientTime: decision.localTime, rule: decision.reason, encoding: seg.encoding, segments: seg.parts } })
    if (!thread.firstReplyAt) {
      thread.firstReplyAt = new Date().toISOString()
      thread.firstReplyMs = Math.max(0, Math.round((perf() - t0) * 100) / 100)
    }
  }

  // 2. Opt-out and help words come before anything else
  if (event.type === "sms") {
    const kw = classifyKeyword(event.body)
    if (kw) trace({ step: "keyword", title: `Keyword: ${kw.kind}`, detail: kw })
    if (kw?.kind === "start") {
      thread.optedOut = false
      if (thread.status === "opted_out") { thread.status = "open"; thread.reason = undefined }
      send(render("start_confirm"), "start_confirm")
      return { thread, outbound, alerts }
    }
    if (thread.optedOut) {
      trace({ step: "note", title: "Opted out: no reply sent" })
      return { thread, outbound, alerts }
    }
    if (kw?.kind === "stop") {
      thread.optedOut = true
      thread.status = "opted_out"
      thread.reason = `Opted out ("${event.body.trim().slice(0, 30)}")`
      send(render("stop_confirm"), "stop_confirm", { force: true })
      return { thread, outbound, alerts }
    }
    if (kw?.kind === "help") {
      send(render("help"), "help")
      return { thread, outbound, alerts }
    }
    if (kw?.kind === "possible_stop" && !checkEmergency(event.body)) {
      thread.status = "needs_review"
      thread.reason = `Possible opt-out ("${kw.word}" in a longer message): automation paused for a person to check`
      trace({ step: "note", title: "Automation paused", detail: thread.reason })
      return { thread, outbound, alerts }
    }
  }

  // 3. Threads a person owns get no automatic replies
  if (!isFirst && (thread.status === "handed_off" || thread.status === "needs_review" || thread.status === "lost")) {
    trace({ step: "note", title: "A person has this thread: no automatic reply" })
    return { thread, outbound, alerts }
  }
  if (thread.status === "booked") {
    if (/\b(change|reschedule|move|different time)\b/i.test(inboundText)) {
      send(render("handoff"), "handoff")
      alerts.push(`Booked customer ${thread.phone} wants to change their booking`)
      trace({ step: "alert", title: "Office alerted: booking change request" })
    } else trace({ step: "note", title: "Already booked: message logged for the office" })
    return { thread, outbound, alerts }
  }

  // 4. Emergencies: rules, before any AI
  const text = event.type === "missed_call" ? "" : inboundText
  if (text) {
    const e = checkEmergency(text)
    trace({ step: "emergency", title: e ? `Emergency rule matched: ${e.label}` : "Emergency rules: no match", detail: e ?? undefined })
    if (e) {
      thread.status = "handed_off"
      thread.reason = `Emergency: ${e.label}`
      thread.lead.urgency = "emergency"
      send(render(EMERGENCY_TEMPLATE[e.kind]), EMERGENCY_TEMPLATE[e.kind], { force: true })
      const alert = `On-call ${BUSINESS.onCallNumber}: ${e.label} from ${thread.phone}: "${text.slice(0, 120)}"`
      alerts.push(alert)
      trace({ step: "alert", title: "On-call tech alerted", detail: alert })
      return { thread, outbound, alerts }
    }
  }

  // 5. A missed call has no words yet: send the first reply and wait
  if (event.type === "missed_call") {
    thread.awaiting = "job"
    send(render("first_missed_call"), "first_missed_call")
    return { thread, outbound, alerts }
  }

  // 6. The assistant qualifies the lead with tool calls
  const combined = event.type === "form" ? [event.message, event.address].filter(Boolean).join(". ") : text
  if (event.type === "form" && event.name) thread.lead.name = event.name
  const results: { name: string; output: unknown }[] = []
  const call = async (name: string, input: Record<string, unknown>) => {
    const s = perf()
    const output = await runTool(name, input, { now, geocode: deps.geocode, bookings: deps.bookings, threadId: thread.id, offered: thread.offered })
    results.push({ name, output })
    trace({ step: "tool", title: name, detail: { input, output }, ms: Math.round(perf() - s) })
    return output
  }
  let used = assistant
  let out: Awaited<ReturnType<Assistant["decide"]>>
  const s = perf()
  try {
    out = await assistant.decide(thread, combined, call)
    if (!validDecision(out.decision, results)) throw new Error(`decision "${out.decision.reply}" doesn't match the tool results`)
  } catch (err) {
    used = deps.fallback ?? rulesAssistant
    trace({ step: "note", title: `${assistant.kind === "claude" ? "Claude" : "Assistant"} unavailable, rule-based fallback used`, detail: err instanceof Error ? err.message : String(err) })
    results.length = 0
    out = await used.decide(thread, combined, call)
  }
  trace({ step: "assistant", title: `${used.kind === "claude" ? "Claude" : "Rule-based assistant"} decided: ${out.decision.reply}`, ms: Math.round(perf() - s) })

  // 7. Apply the decision
  const d = out.decision
  Object.assign(thread.lead, Object.fromEntries(Object.entries(out.lead).filter(([, v]) => v !== undefined)))
  if (d.reply === "quote_slots" || d.reply === "more_slots" || d.reply === "slot_taken") {
    thread.offered = d.slots
    thread.offeredRound = d.reply === "more_slots" ? thread.offeredRound + 1 : 1
    thread.awaiting = "slot"
    if (d.reply === "quote_slots") thread.lead.urgency = jobById(d.jobId)?.urgency
  } else if (d.reply === "booked") {
    thread.booking = d.booking
    newBooking = d.booking
    thread.status = "booked"
    thread.reason = `Booked ${d.slot.label} with ${d.slot.techName}`
    thread.awaiting = null
  } else if (d.reply === "outside_area") { thread.status = "lost"; thread.reason = "Outside the service area"; thread.awaiting = null }
  else if (d.reply === "not_offered") { thread.status = "lost"; thread.reason = `Work not offered (${d.work})`; thread.awaiting = null }
  else if (d.reply === "handoff") {
    thread.status = "handed_off"; thread.reason = d.reason; thread.awaiting = null
    alerts.push(`Office: call ${thread.phone} (${d.reason})`)
    trace({ step: "alert", title: "Office alerted to call back", detail: d.reason })
  } else if (d.reply === "ask_job") thread.awaiting = "job"
  else if (d.reply === "ask_address") thread.awaiting = "address"

  let body = replyText(d, thread)
  let template: string = d.reply
  if (isFirst && event.type === "sms") { body = render("first_sms", { next: body }); template = `first_sms+${d.reply}` }
  if (isFirst && event.type === "form") {
    const job = thread.lead.jobId ? jobById(thread.lead.jobId)!.label.toLowerCase() : "your request"
    body = render("first_form", { name: event.name.split(" ")[0] || "there", summary: job, next: body })
    template = `first_form+${d.reply}`
  }
  send(body, template)
  return { thread, outbound, alerts, newBooking }
}

/**
 * One nudge, two hours after our last unanswered question. It isn't a reply to
 * anything the customer just said, so quiet hours apply and it may be queued.
 */
export function followUp(existing: Thread, now: Date): Outcome {
  const thread: Thread = structuredClone(existing)
  const outbound: Message[] = []
  const lastOut = [...thread.messages].reverse().find((m) => m.dir === "out")
  const lastIn = [...thread.messages].reverse().find((m) => m.dir === "in")
  const due = thread.status === "open" && !thread.optedOut && thread.awaiting && lastOut && !thread.messages.some((m) => m.template === "follow_up")
    && (!lastIn || new Date(lastIn.at) <= new Date(lastOut.at)) && now.getTime() - new Date(lastOut.at).getTime() >= 2 * 3_600_000
  if (!due) return { thread, outbound, alerts: [] }
  const job = thread.lead.jobId ? jobById(thread.lead.jobId)!.label.toLowerCase() : "your plumbing or AC problem"
  const text = render("follow_up", { job })
  const decision = sendDecision(thread.phone, now, new Date(thread.lastInboundAt))
  const seg = segments(text)
  const m: Message = { id: `m_${rid()}`, dir: "out", text, at: now.toISOString(), template: "follow_up", segments: { encoding: seg.encoding, parts: seg.parts }, decision: decision.reason, ...(decision.sendNow ? {} : { queuedUntil: decision.queuedUntil }) }
  thread.messages.push(m)
  outbound.push(m)
  thread.trace.push({ at: new Date().toISOString(), step: "send", title: m.queuedUntil ? `Follow-up queued until ${m.queuedUntil}` : "Follow-up sent", detail: { recipientTime: decision.localTime, rule: decision.reason } })
  return { thread, outbound, alerts: [] }
}
