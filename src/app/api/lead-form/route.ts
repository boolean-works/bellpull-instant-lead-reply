import { z } from "zod"
import { clientIp, overLimit } from "@/lib/rate-limit"
import { handleReal } from "@/lib/twilio-flow"
import { e164, sendSms, twilioConfig } from "@/lib/twilio"

/**
 * The business's real web form posts here. Off unless Twilio is on AND
 * BELLPULL_FORM_SMS=1, because a public form that texts any number it's given
 * can be abused (SMS pumping). Only US numbers, consent box required.
 */
const Form = z.object({ name: z.string().trim().min(1).max(60), phone: z.string().max(20), address: z.string().trim().max(120).optional(), message: z.string().trim().min(1).max(480), consent: z.literal(true) })

export async function POST(req: Request) {
  if (!twilioConfig() || process.env.BELLPULL_FORM_SMS !== "1") return Response.json({ error: "Form texting is off. The live demo uses /api/demo/event instead." }, { status: 404 })
  if (overLimit(`form:${clientIp(req)}`, 3, 10 * 60_000)) return Response.json({ error: "Too many requests" }, { status: 429 })
  const p = Form.safeParse(await req.json().catch(() => null))
  if (!p.success) return Response.json({ error: "Check the form fields and the consent box" }, { status: 400 })
  const to = e164(p.data.phone)
  if (!to) return Response.json({ error: "US mobile numbers only" }, { status: 400 })
  const from = `(${to.slice(2, 5)}) ${to.slice(5, 8)}-${to.slice(8)}`
  const o = await handleReal({ type: "form", from, name: p.data.name, address: p.data.address, message: p.data.message, consent: true })
  for (const m of o.outbound) if (!m.queuedUntil) await sendSms(to, m.text)
  return Response.json({ ok: true, status: o.thread.status })
}
