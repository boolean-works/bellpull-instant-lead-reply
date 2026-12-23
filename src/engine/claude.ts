import Anthropic from "@anthropic-ai/sdk"
import type { Assistant, Decision, LeadUpdate } from "./assistant"
import type { Booking, Slot } from "./availability"
import { BUSINESS } from "./business"
import type { AreaCheck } from "./geo"
import { PRICE_BOOK, NOT_OFFERED } from "./pricebook"
import { TOOL_SCHEMAS } from "./tools"
import type { Thread } from "./types"

/**
 * Claude as the qualifying assistant. It calls the same tools as the rule-based
 * assistant and must finish each turn with send_reply, which only picks one of
 * the owner-approved templates. It never writes text that goes to a customer.
 * Turned on by ANTHROPIC_API_KEY; the model comes from BELLPULL_MODEL.
 */
export const DEFAULT_MODEL = "claude-opus-5-5"

const REPLIES = ["ask_job", "ask_address", "quote_slots", "more_slots", "booked", "slot_taken", "outside_area", "not_offered", "handoff"] as const

export const SEND_REPLY = {
  name: "send_reply",
  description: "Finish this turn by choosing which owner-approved reply to send. You can't write the text yourself. quote_slots, more_slots and slot_taken use the windows from your latest find_slots call; booked needs a successful book_slot; outside_area needs check_service_area to say inside=false; not_offered needs lookup_price to say not_offered.",
  input_schema: {
    type: "object",
    properties: {
      reply: { type: "string", enum: [...REPLIES] },
      job_id: { type: "string", description: "Price-book job id, if known" },
      address: { type: "string", description: "The address or ZIP the customer gave, if any" },
      name: { type: "string", description: "The customer's name, only if they said it" },
      handoff_reason: { type: "string", description: "Short reason, for handoff only" },
    },
    required: ["reply"],
    additionalProperties: false,
  },
} as const

function system() {
  return [
    `You qualify service requests for ${BUSINESS.name}, a plumbing and HVAC company in ${BUSINESS.city}, over SMS.`,
    "Emergencies (gas, carbon monoxide, flooding, sewage, no cooling with someone at risk) are caught by rules before you, so you only see ordinary requests.",
    "Your job each turn: understand the customer's latest message, call tools to get facts, then call send_reply exactly once.",
    "- Never state or guess a price, area or time. Prices come only from lookup_price, coverage only from check_service_area, windows only from find_slots and book_slot.",
    "- If the job isn't known, reply ask_job. If the address or ZIP isn't known or hasn't been checked, reply ask_address.",
    "- When the job is known and the address is inside the area, call find_slots and reply quote_slots.",
    "- If the customer picks a window (a number 1-3, 'the first one', etc.), call book_slot with that number and reply booked, or slot_taken with fresh find_slots results if it failed.",
    "- If none of the windows suit them, call find_slots with after = the end of the last offered window and reply more_slots. After a second refusal, reply handoff.",
    "- If they ask for a person, reply handoff.",
    `- Work the business doesn't do includes: ${NOT_OFFERED.join(", ")}.`,
    `Price-book job ids: ${PRICE_BOOK.map((j) => `${j.id} (${j.label})`).join(", ")}.`,
  ].join("\n")
}

function state(thread: Thread, text: string) {
  const convo = thread.messages.map((m) => `${m.dir === "in" ? "Customer" : "Us"}: ${m.text}`).join("\n")
  return [
    "Conversation so far:", convo || "(none)", "",
    "What we know:",
    `- job_id: ${thread.lead.jobId ?? "unknown"}`,
    `- address: ${thread.lead.address ?? "unknown"}${thread.lead.area ? ` (inside service area: ${thread.lead.area.inside})` : ""}`,
    `- windows offered last: ${thread.offered.length ? thread.offered.map((s, i) => `${i + 1}) ${s.label} [ends ${s.end}]`).join("; ") : "none"}`,
    `- times we've offered windows: ${thread.offeredRound}`,
    "", `Customer's latest message: ${text}`,
  ].join("\n")
}

interface MessagesClient {
  beta: { messages: { create(params: Record<string, unknown>): Promise<{ content: { type: string; id?: string; name?: string; input?: unknown; text?: string }[]; stop_reason: string | null }> } }
}

export function claudeAssistant(opts: { apiKey?: string; model?: string; client?: MessagesClient; maxSteps?: number } = {}): Assistant {
  const client: MessagesClient = opts.client ?? (new Anthropic({ apiKey: opts.apiKey, timeout: 20_000, maxRetries: 1 }) as unknown as MessagesClient)
  const model = opts.model || DEFAULT_MODEL
  return {
    kind: "claude",
    async decide(thread, text, call) {
      const messages: { role: "user" | "assistant"; content: unknown }[] = [{ role: "user", content: state(thread, text) }]
      let lastSlots: Slot[] = []
      let lastBooking: { booking: Booking; slot: Slot } | null = null
      let lastArea: AreaCheck | undefined
      let lastNotOffered: string | null = null
      for (let step = 0; step < (opts.maxSteps ?? 6); step++) {
        const res = await client.beta.messages.create({
          model, max_tokens: 1024, system: system(), messages,
          tools: [...TOOL_SCHEMAS, SEND_REPLY], tool_choice: { type: "any" },
          output_config: { effort: "low" },
          // On a policy decline the API re-runs the request on a fallback model in the same call (as in Lectern).
          betas: ["server-side-fallback-2026-07-01"], fallbacks: "default",
        })
        if (res.stop_reason === "refusal") throw new Error("Claude declined")
        const uses = res.content.filter((b) => b.type === "tool_use")
        if (!uses.length) throw new Error("Claude didn't call a tool")
        messages.push({ role: "assistant", content: res.content })
        const results: unknown[] = []
        for (const u of uses) {
          const input = (u.input ?? {}) as Record<string, unknown>
          if (u.name === "send_reply") {
            const reply = String(input.reply) as (typeof REPLIES)[number]
            if (!REPLIES.includes(reply)) throw new Error(`unknown reply ${reply}`)
            const lead: LeadUpdate = {
              jobId: typeof input.job_id === "string" && input.job_id ? input.job_id : undefined,
              address: typeof input.address === "string" && input.address ? input.address : undefined,
              name: typeof input.name === "string" && input.name ? input.name : undefined,
              area: lastArea,
            }
            let decision: Decision
            switch (reply) {
              case "quote_slots": decision = { reply, jobId: lead.jobId ?? thread.lead.jobId ?? "", slots: lastSlots }; break
              case "more_slots": case "slot_taken": decision = { reply, slots: lastSlots }; break
              case "booked": if (!lastBooking) throw new Error("booked without a booking"); decision = { reply, ...lastBooking }; break
              case "outside_area": decision = { reply, place: lastArea?.zip ? `ZIP ${lastArea.zip}` : lead.address ?? "That address" }; break
              case "not_offered": decision = { reply, work: lastNotOffered ?? "that" }; break
              case "handoff": decision = { reply, reason: String(input.handoff_reason || "Claude handed over to a person").slice(0, 120) }; break
              default: decision = { reply }
            }
            if (lastNotOffered && reply === "not_offered") lead.workNotOffered = lastNotOffered
            return { decision, lead }
          }
          const output = await call(String(u.name), input)
          if (u.name === "find_slots") lastSlots = ((output as { slots?: Slot[] }).slots ?? [])
          if (u.name === "book_slot" && (output as { ok?: boolean }).ok) lastBooking = output as { booking: Booking; slot: Slot }
          if (u.name === "check_service_area") lastArea = output as AreaCheck
          if (u.name === "lookup_price") lastNotOffered = (output as { not_offered?: string | null }).not_offered ?? null
          results.push({ type: "tool_result", tool_use_id: u.id, content: JSON.stringify(output) })
        }
        messages.push({ role: "user", content: results })
      }
      throw new Error("Claude didn't finish within the step limit")
    },
  }
}

/** Claude when a key is set, otherwise null (the engine then uses the rule-based assistant). */
export function assistantFromEnv(): Assistant | null {
  const key = process.env.ANTHROPIC_API_KEY
  return key ? claudeAssistant({ apiKey: key, model: process.env.BELLPULL_MODEL }) : null
}
