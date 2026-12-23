import { createHmac, timingSafeEqual } from "node:crypto"

/**
 * Twilio adapter. Off unless TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and
 * TWILIO_FROM_NUMBER are set. Unverified against a live Twilio account (we
 * don't have one); the webhook signature check is tested against Twilio's own
 * library.
 */
export function twilioConfig() {
  const sid = process.env.TWILIO_ACCOUNT_SID
  const token = process.env.TWILIO_AUTH_TOKEN
  const from = process.env.TWILIO_FROM_NUMBER
  return sid && token && from ? { sid, token, from } : null
}

/**
 * X-Twilio-Signature: HMAC-SHA1 over the full URL followed by each POST
 * parameter's name and value, sorted by name, keyed with the auth token, in
 * Base64. https://www.twilio.com/docs/usage/webhooks/webhooks-security
 */
export function twilioSignature(authToken: string, url: string, params: Record<string, string>): string {
  const data = Object.keys(params).sort().reduce((acc, k) => acc + k + params[k], url)
  return createHmac("sha1", authToken).update(Buffer.from(data, "utf8")).digest("base64")
}

export function validTwilioSignature(authToken: string, signature: string | null, url: string, params: Record<string, string>): boolean {
  if (!signature) return false
  const expected = Buffer.from(twilioSignature(authToken, url, params))
  const given = Buffer.from(signature)
  return expected.length === given.length && timingSafeEqual(expected, given)
}

/** The URL Twilio called, as Twilio saw it. Behind Vercel's proxy, set BELLPULL_PUBLIC_URL. */
export function publicUrl(req: Request): string {
  const u = new URL(req.url)
  const base = process.env.BELLPULL_PUBLIC_URL?.replace(/\/$/, "")
  return base ? `${base}${u.pathname}${u.search}` : u.toString()
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")

/** TwiML that replies to an inbound text, so no outbound API call is needed for replies. */
export function twiml(messages: string[]): string {
  return `<?xml version="1.0" encoding="UTF-8"?><Response>${messages.map((m) => `<Message>${esc(m)}</Message>`).join("")}</Response>`
}

/** E.164 for US numbers: "(602) 555-0123" -> "+16025550123". */
export function e164(phone: string): string | null {
  const d = phone.replace(/\D/g, "")
  if (d.length === 10) return `+1${d}`
  if (d.length === 11 && d.startsWith("1")) return `+${d}`
  return null
}

/** Send a text through Twilio's Messages API. Used only for messages that aren't a direct reply (missed-call text-back, follow-ups). */
export async function sendSms(to: string, body: string): Promise<{ ok: boolean; sid?: string; error?: string }> {
  const cfg = twilioConfig()
  if (!cfg) return { ok: false, error: "Twilio adapter is off" }
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${cfg.sid}/Messages.json`, {
    method: "POST",
    headers: { authorization: `Basic ${Buffer.from(`${cfg.sid}:${cfg.token}`).toString("base64")}`, "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ To: to, From: cfg.from, Body: body }),
    signal: AbortSignal.timeout(10_000),
  })
  const data = (await res.json().catch(() => ({}))) as { sid?: string; message?: string }
  return res.ok ? { ok: true, sid: data.sid } : { ok: false, error: data.message ?? `HTTP ${res.status}` }
}
