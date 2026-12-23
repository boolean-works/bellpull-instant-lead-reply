import type { Slot, Booking } from "./availability"
import type { AreaCheck } from "./geo"
import { extractZip, looksLikeAddress } from "./geo"
import { jobById, matchJob, notOffered } from "./pricebook"
import type { PriceResult } from "./tools"
import type { Thread } from "./types"

/** What the assistant decided after its tool calls. The engine checks it against the tool results before sending. */
export type Decision =
  | { reply: "ask_job" }
  | { reply: "ask_address" }
  | { reply: "quote_slots"; jobId: string; slots: Slot[] }
  | { reply: "more_slots"; slots: Slot[] }
  | { reply: "booked"; booking: Booking; slot: Slot }
  | { reply: "slot_taken"; slots: Slot[] }
  | { reply: "outside_area"; place: string }
  | { reply: "not_offered"; work: string }
  | { reply: "handoff"; reason: string }

export interface LeadUpdate { jobId?: string; address?: string; area?: AreaCheck; name?: string; workNotOffered?: string }

export interface ToolCaller { (name: string, input: Record<string, unknown>): Promise<unknown> }

export interface Assistant {
  kind: "rules" | "claude"
  decide(thread: Thread, text: string, call: ToolCaller): Promise<{ decision: Decision; lead: LeadUpdate }>
}

const WANTS_PERSON = /\b(call me|call back|talk to (a |someone|somebody|a person|a human)|speak to|real person|human|operator)\b|^\s*call\s*$/i
const NONE_FIT = /\b(none|neither|no good|don'?t work|doesn'?t work|can'?t do|other times?|later|different (time|day)|anything else|something else)\b/i
const CHOICE = /^\s*(?:#|option\s*)?([123])\b|\b(first|second|third|1st|2nd|3rd)\b/i
const ORD: Record<string, number> = { first: 1, "1st": 1, second: 2, "2nd": 2, third: 3, "3rd": 3 }

export function pickChoice(text: string): number | null {
  const m = text.match(CHOICE)
  if (!m) return null
  return m[1] ? Number(m[1]) : ORD[m[2].toLowerCase()] ?? null
}

export function extractName(text: string): string | null {
  const m = text.match(/\b(?:my name is|this is|i'?m|it'?s)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)\b/)
  if (!m) return null
  const n = m[1]
  return /^(Dry|Wash|Having|Looking|Calling|Not|In|At|The|Leaking|Broken)\b/.test(n) ? null : n
}

/**
 * The assistant used when no Claude key is set. It reads the customer's words
 * with plain rules (price-book keywords, ZIP and street patterns, numbered
 * choices) and calls the same tools Claude would.
 */
export const rulesAssistant: Assistant = {
  kind: "rules",
  async decide(thread, text, call) {
    const lead: LeadUpdate = {}
    const name = extractName(text)
    if (name && !thread.lead.name) lead.name = name

    if (WANTS_PERSON.test(text)) return { decision: { reply: "handoff", reason: "Customer asked for a person" }, lead }

    // Choosing from offered windows
    if (thread.awaiting === "slot" && thread.offered.length && thread.lead.jobId) {
      const choice = pickChoice(text)
      if (choice) {
        const r = (await call("book_slot", { choice, job_id: thread.lead.jobId })) as { ok: boolean; booking?: Booking; slot?: Slot; reason?: string }
        if (r.ok && r.booking && r.slot) return { decision: { reply: "booked", booking: r.booking, slot: r.slot }, lead }
        const again = (await call("find_slots", { job_id: thread.lead.jobId })) as { slots: Slot[] }
        return { decision: { reply: "slot_taken", slots: again.slots }, lead }
      }
      if (NONE_FIT.test(text)) {
        if (thread.offeredRound >= 2) return { decision: { reply: "handoff", reason: "None of the offered windows worked" }, lead }
        const last = thread.offered[thread.offered.length - 1]
        const more = (await call("find_slots", { job_id: thread.lead.jobId, after: last.end })) as { slots: Slot[] }
        if (!more.slots.length) return { decision: { reply: "handoff", reason: "No more windows this week" }, lead }
        return { decision: { reply: "more_slots", slots: more.slots }, lead }
      }
    }

    // What's the job?
    let jobId = thread.lead.jobId
    if (!jobId || matchJob(text)) {
      if (matchJob(text) || notOffered(text)) {
        const price = (await call("lookup_price", { description: text })) as PriceResult
        if (price.found) { jobId = price.job_id; lead.jobId = jobId }
        else if (price.not_offered && !jobId) return { decision: { reply: "not_offered", work: price.not_offered }, lead: { ...lead, workNotOffered: price.not_offered } }
      }
    }

    // Where is it?
    let area = thread.lead.area
    const street = looksLikeAddress(text)
    const zip = extractZip(text)
    const addr = street ? (zip && !street.includes(zip) ? `${street} ${zip}` : street) : zip
    if (addr) {
      lead.address = addr
      area = (await call("check_service_area", { address: addr })) as AreaCheck
      lead.area = area
      if (!area.inside && area.source !== "none") return { decision: { reply: "outside_area", place: area.zip ? `ZIP ${area.zip}` : addr }, lead }
    }

    if (!jobId) return { decision: { reply: "ask_job" }, lead }
    if (!area || !area.inside) return { decision: { reply: "ask_address" }, lead }

    const job = jobById(jobId)!
    const found = (await call("find_slots", { job_id: job.id })) as { slots: Slot[] }
    if (!found.slots.length) return { decision: { reply: "handoff", reason: "No free windows in the next week" }, lead }
    return { decision: { reply: "quote_slots", jobId: job.id, slots: found.slots }, lead }
  },
}
