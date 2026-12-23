import { followUp } from "@/engine/engine"
import { getStore } from "@/lib/store"
import { e164, sendSms, twilioConfig } from "@/lib/twilio"

/**
 * Call every 15 minutes from any scheduler with "Authorization: Bearer $CRON_SECRET".
 * Sends the one follow-up per thread and any message that was queued for quiet hours. Unverified.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Unauthorized", { status: 401 })
  if (!twilioConfig()) return Response.json({ error: "Twilio adapter is off" }, { status: 404 })
  const store = getStore()
  const now = new Date()
  let sent = 0
  for (const t of await store.list()) {
    const o = followUp(t, now)
    const due = o.thread.messages.filter((m) => m.dir === "out" && m.queuedUntil && new Date(m.queuedUntil) <= now && !m.via)
    const to = e164(t.phone)
    if (!to || t.optedOut) continue
    for (const m of [...o.outbound.filter((x) => !x.queuedUntil), ...due]) {
      const r = await sendSms(to, m.text)
      if (r.ok) { m.via = "twilio"; sent++ }
    }
    await store.save(o.thread)
  }
  return Response.json({ ok: true, sent })
}
