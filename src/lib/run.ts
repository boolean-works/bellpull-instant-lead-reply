import { rulesAssistant } from "@/engine/assistant"
import { assistantFromEnv } from "@/engine/claude"
import { handleEvent, type Outcome } from "@/engine/engine"
import { censusGeocoder } from "@/engine/geo"
import type { Booking } from "@/engine/availability"
import type { InboundEvent, Thread } from "@/engine/types"

/** Which assistant is running: Claude if ANTHROPIC_API_KEY is set, otherwise the rule-based one. */
export function assistantInfo() {
  const claude = !!process.env.ANTHROPIC_API_KEY
  return { kind: claude ? ("claude" as const) : ("rules" as const), model: claude ? process.env.BELLPULL_MODEL || "claude-opus-5-5" : null }
}

export async function run(thread: Thread | null, event: InboundEvent, now: Date, bookings: Booking[]): Promise<Outcome> {
  return handleEvent(thread, event, {
    now, bookings,
    geocode: process.env.BELLPULL_GEOCODER === "off" ? null : censusGeocoder,
    assistant: assistantFromEnv() ?? rulesAssistant,
    fallback: rulesAssistant,
  })
}
