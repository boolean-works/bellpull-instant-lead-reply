import { displayPhone, handleReal, twilioRequest } from "@/lib/twilio-flow"
import { sendSms } from "@/lib/twilio"

/** After the office didn't pick up: text the caller straight back. Unverified. */
export async function POST(req: Request) {
  const r = await twilioRequest(req)
  if ("error" in r) return r.error
  const status = r.params.DialCallStatus ?? "no-answer"
  const xml = (say: string) => new Response(`<?xml version="1.0" encoding="UTF-8"?><Response>${say ? `<Say>${say}</Say>` : ""}<Hangup/></Response>`, { headers: { "content-type": "text/xml" } })
  if (status === "completed" || status === "answered") return xml("")
  const o = await handleReal({ type: "missed_call", from: displayPhone(r.params.From ?? ""), callStatus: status === "busy" ? "busy" : "no-answer" })
  for (const m of o.outbound) if (!m.queuedUntil) await sendSms(r.params.From, m.text)
  return xml("Sorry we missed your call. We've just sent you a text so we can get you booked.")
}
