import { z } from "zod"
import { followUp } from "@/engine/engine"
import type { Booking } from "@/engine/availability"
import type { InboundEvent, Thread } from "@/engine/types"
import { clientIp, overLimit } from "@/lib/rate-limit"
import { run } from "@/lib/run"
import { SANDBOX_NUMBER } from "@/lib/site"

/**
 * Sandbox only. The browser keeps the thread and sends it back each turn;
 * nothing is stored and no text is ever sent. Customer numbers must be in the
 * reserved 555-01xx range, so a demo can't reach a real phone.
 */
const phone = z.string().regex(SANDBOX_NUMBER, "Sandbox numbers only: (xxx) 555-01xx")
const Event = z.discriminatedUnion("type", [
  z.object({ type: z.literal("missed_call"), from: phone, callStatus: z.enum(["no-answer", "busy"]) }),
  z.object({ type: z.literal("sms"), from: phone, body: z.string().trim().min(1).max(480) }),
  z.object({ type: z.literal("form"), from: phone, name: z.string().trim().min(1).max(60), address: z.string().trim().max(120).optional(), message: z.string().trim().min(1).max(480), consent: z.boolean() }),
])
const Body = z.object({
  action: z.enum(["event", "follow_up"]).default("event"),
  event: Event.optional(),
  thread: z.looseObject({ id: z.string().max(40), phone, messages: z.array(z.unknown()).max(80) }).nullable().default(null),
  bookings: z.array(z.object({ slotId: z.string().max(40), techId: z.string().max(20), start: z.string().max(30), end: z.string().max(30), threadId: z.string().max(40) })).max(50).default([]),
  /** Optional demo clock, so you can try quiet hours or a Sunday. Kept within 14 days of now. */
  now: z.iso.datetime().optional(),
})

export async function POST(req: Request) {
  if (overLimit(`demo:${clientIp(req)}`, 40)) return Response.json({ error: "Too many requests. Try again in a minute." }, { status: 429 })
  const raw = await req.text()
  if (raw.length > 120_000) return Response.json({ error: "Request too large" }, { status: 413 })
  let json: unknown
  try { json = JSON.parse(raw) } catch { return Response.json({ error: "Invalid JSON" }, { status: 400 }) }
  const parsed = Body.safeParse(json)
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 })
  const b = parsed.data
  const real = Date.now()
  const asked = b.now ? new Date(b.now).getTime() : real
  const now = new Date(Math.min(Math.max(asked, real - 14 * 86_400_000), real + 14 * 86_400_000))
  const thread = b.thread as unknown as Thread | null
  const t0 = performance.now()
  if (b.action === "follow_up") {
    if (!thread) return Response.json({ error: "No thread" }, { status: 400 })
    const o = followUp(thread, now)
    return Response.json({ ...o, sandbox: true, serverMs: Math.round((performance.now() - t0) * 10) / 10 })
  }
  if (!b.event) return Response.json({ error: "No event" }, { status: 400 })
  if (thread && thread.phone !== b.event.from) return Response.json({ error: "Thread and event numbers differ" }, { status: 400 })
  const o = await run(thread, b.event as InboundEvent, now, b.bookings as Booking[])
  o.thread.messages.forEach((m) => { if (m.dir === "out") m.via = "sandbox" })
  return Response.json({ ...o, sandbox: true, serverMs: Math.round((performance.now() - t0) * 10) / 10 })
}
