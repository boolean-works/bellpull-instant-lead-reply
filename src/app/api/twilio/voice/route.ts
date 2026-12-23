import { twilioRequest } from "@/lib/twilio-flow"
import { publicUrl } from "@/lib/twilio"

const esc = (s: string) => s.replace(/[<>&"]/g, "")

/** Incoming call to the Twilio number: ring the office for 20 seconds, then hand the result to call-status. Unverified. */
export async function POST(req: Request) {
  const r = await twilioRequest(req)
  if ("error" in r) return r.error
  const office = process.env.BELLPULL_FORWARD_TO
  const action = publicUrl(new Request(new URL("/api/twilio/call-status", req.url)))
  const xml = office
    ? `<?xml version="1.0" encoding="UTF-8"?><Response><Dial timeout="20" action="${esc(action)}" method="POST">${esc(office)}</Dial></Response>`
    : `<?xml version="1.0" encoding="UTF-8"?><Response><Redirect method="POST">${esc(action)}</Redirect></Response>`
  return new Response(xml, { headers: { "content-type": "text/xml" } })
}
