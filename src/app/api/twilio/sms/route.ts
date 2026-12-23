import { displayPhone, handleReal, twilioRequest } from "@/lib/twilio-flow"
import { twiml } from "@/lib/twilio"

/** Inbound text. Replies go back as TwiML, so a reply is always an answer to the customer's own message. Unverified: no Twilio account yet. */
export async function POST(req: Request) {
  const r = await twilioRequest(req)
  if ("error" in r) return r.error
  const from = displayPhone(r.params.From ?? "")
  const body = (r.params.Body ?? "").slice(0, 1600)
  const o = await handleReal({ type: "sms", from, body })
  const now = o.outbound.filter((m) => !m.queuedUntil).map((m) => m.text)
  return new Response(twiml(now), { headers: { "content-type": "text/xml" } })
}
