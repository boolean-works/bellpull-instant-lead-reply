import type { Booking, Slot } from "./availability"
import type { AreaCheck } from "./geo"
import type { Urgency } from "./pricebook"

export type Channel = "missed_call" | "form" | "sms"
export type Status = "open" | "booked" | "handed_off" | "lost" | "opted_out" | "needs_review"

export interface Message {
  id: string
  dir: "in" | "out"
  text: string
  at: string
  template?: string
  segments?: { encoding: string; parts: number }
  via?: "sandbox" | "twilio"
  queuedUntil?: string
  decision?: string
}

export interface TraceEntry {
  at: string
  step: "event" | "keyword" | "emergency" | "assistant" | "tool" | "reply" | "send" | "alert" | "note"
  title: string
  detail?: unknown
  ms?: number
}

export interface Lead { name?: string; address?: string; area?: AreaCheck; jobId?: string; urgency?: Urgency; workNotOffered?: string }

export interface Thread {
  id: string
  phone: string
  channel: Channel
  createdAt: string
  lastInboundAt: string
  firstReplyAt?: string
  /** Measured: from receiving the first contact to the first reply being ready (and, with Twilio, accepted). */
  firstReplyMs?: number
  status: Status
  reason?: string
  lead: Lead
  offered: Slot[]
  offeredRound: number
  booking?: Booking
  optedOut: boolean
  /** Why we're allowed to text: they contacted us first. */
  consent: { source: Channel; at: string; note: string }
  messages: Message[]
  trace: TraceEntry[]
  assistant: "rules" | "claude"
  awaiting: "job" | "address" | "slot" | null
}

export type InboundEvent =
  | { type: "missed_call"; from: string; callStatus: "no-answer" | "busy" }
  | { type: "sms"; from: string; body: string }
  | { type: "form"; from: string; name: string; address?: string; message: string; consent: boolean }
