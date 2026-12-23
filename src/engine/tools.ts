import { bookSlot, findSlots, type Booking, type Slot } from "./availability"
import { checkArea, type AreaCheck, type Geocoder } from "./geo"
import { jobById, matchJob, notOffered, rangeLabel, type JobType } from "./pricebook"

/**
 * The tools the assistant can call. Both the rule-based assistant and Claude
 * use exactly these functions, so the answers (prices, area, windows) are
 * always computed, never written by a model.
 */
export interface ToolContext {
  now: Date
  geocode: Geocoder | null
  bookings: Booking[]
  threadId: string
  offered: Slot[]
}

export const TOOL_SCHEMAS = [
  {
    name: "lookup_price",
    description: "Match the customer's description of the problem to the price book. Returns the job type, its usual price range and urgency, or says the work isn't offered. Never quote a price that didn't come from this tool.",
    input_schema: { type: "object", properties: { description: { type: "string", description: "The customer's words about the problem" } }, required: ["description"], additionalProperties: false },
  },
  {
    name: "check_service_area",
    description: "Check whether an address or ZIP code is inside the area the business serves. Uses the US Census geocoder for street addresses and ZIP centroids otherwise.",
    input_schema: { type: "object", properties: { address: { type: "string" } }, required: ["address"], additionalProperties: false },
  },
  {
    name: "find_slots",
    description: "Find the next free two-hour arrival windows for a job type from the price book. Returns up to three, numbered 1 to 3.",
    input_schema: { type: "object", properties: { job_id: { type: "string" }, after: { type: "string", description: "ISO time; only windows starting after this (to offer later ones)" } }, required: ["job_id"], additionalProperties: false },
  },
  {
    name: "book_slot",
    description: "Book one of the windows last offered, by its number (1-3). Re-checks that it is still free.",
    input_schema: { type: "object", properties: { choice: { type: "integer", minimum: 1, maximum: 3 }, job_id: { type: "string" } }, required: ["choice", "job_id"], additionalProperties: false },
  },
] as const

export type ToolName = (typeof TOOL_SCHEMAS)[number]["name"]

export type PriceResult = { found: true; job_id: string; label: string; range: string; urgency: string } | { found: false; not_offered: string | null }

export async function runTool(name: ToolName | string, input: Record<string, unknown>, ctx: ToolContext): Promise<unknown> {
  switch (name) {
    case "lookup_price": {
      const text = String(input.description ?? "")
      const no = notOffered(text)
      const m = matchJob(text)
      if (m) return { found: true, job_id: m.job.id, label: m.job.label, range: rangeLabel(m.job), urgency: m.job.urgency } satisfies PriceResult
      return { found: false, not_offered: no } satisfies PriceResult
    }
    case "check_service_area": {
      const r: AreaCheck = await checkArea(String(input.address ?? ""), ctx.geocode)
      return r
    }
    case "find_slots": {
      const job = jobById(String(input.job_id ?? ""))
      if (!job) return { error: "unknown job_id" }
      const after = input.after ? new Date(String(input.after)) : undefined
      const valid = after && !Number.isNaN(after.getTime()) ? after : undefined
      const slots = findSlots(job, ctx.now, ctx.bookings, 3, 7, valid).map((s, i) => ({ ...s, number: i + 1 }))
      return { slots }
    }
    case "book_slot": {
      const job = jobById(String(input.job_id ?? ""))
      const n = Number(input.choice)
      const slot = ctx.offered[n - 1]
      if (!job) return { ok: false, reason: "unknown job_id" }
      if (!slot) return { ok: false, reason: "no window with that number was offered" }
      return bookSlot(slot.id, job, ctx.now, ctx.bookings, ctx.threadId)
    }
    default:
      return { error: `unknown tool ${name}` }
  }
}

export const jobOf = (id?: string): JobType | undefined => (id ? jobById(id) : undefined)
