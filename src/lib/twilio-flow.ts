import type { InboundEvent, Message, Thread } from "@/engine/types"
import { run } from "./run"
import { getStore } from "./store"
import { e164, sendSms, validTwilioSignature, publicUrl, twilioConfig } from "./twilio"
import { clientIp, overLimit } from "./rate-limit"

export type TwilioParams = Record<string, string>

/** Parse and verify a Twilio webhook. Returns null (and the caller answers 403/404) if it isn't genuine. */
export async function twilioRequest(req: Request): Promise<{ params: TwilioParams } | { error: Response }> {
  const cfg = twilioConfig()
  if (!cfg) return { error: Response.json({ error: "Twilio adapter is off. Set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_FROM_NUMBER." }, { status: 404 }) }
  if (overLimit(`twilio:${clientIp(req)}`, 120)) return { error: new Response("Too many requests", { status: 429 }) }
  const form = await req.formData()
  const params: TwilioParams = {}
  for (const [k, v] of form) if (typeof v === "string") params[k] = v
  if (!validTwilioSignature(cfg.token, req.headers.get("x-twilio-signature"), publicUrl(req), params)) return { error: new Response("Invalid signature", { status: 403 }) }
  return { params }
}

/** Run one inbound event for a real number and persist the thread. */
export async function handleReal(event: InboundEvent): Promise<{ thread: Thread; outbound: Message[]; alerts: string[] }> {
  const store = getStore()
  const existing = await store.get(event.from)
  const o = await run(existing, event, new Date(), await store.bookings())
  o.thread.messages.forEach((m) => { if (m.dir === "out" && !m.via && !m.queuedUntil) m.via = "twilio" })
  await store.save(o.thread)
  const oncall = process.env.BELLPULL_ONCALL_NUMBER && e164(process.env.BELLPULL_ONCALL_NUMBER)
  if (oncall) for (const a of o.alerts) await sendSms(oncall, a)
  return o
}

/** Display format used by the engine, from Twilio's E.164. */
export function displayPhone(e: string): string {
  const d = e.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "")
  return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : e
}
