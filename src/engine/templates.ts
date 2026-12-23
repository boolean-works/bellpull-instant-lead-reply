import { BUSINESS } from "./business"

/**
 * Every text a customer can receive. The owner approves these once; the
 * assistant (rules or Claude) only chooses which one to send and fills in
 * values that come from tools. It never writes free text to a customer.
 */
export interface Template { id: string; purpose: string; text: string; approvedBy: string; approvedAt: string }

const A = { approvedBy: "Owner (sample)", approvedAt: "2026-12-24" }
const STOP_LINE = "Reply STOP to opt out."

export const TEMPLATES: Template[] = [
  { id: "first_missed_call", purpose: "First reply after a missed call", ...A,
    text: `Hi, it's ${BUSINESS.name}. Sorry we missed your call! What's going on, and what's the address or ZIP? We'll get you booked. ${STOP_LINE}` },
  { id: "first_form", purpose: "First reply to a web form", ...A,
    text: `Hi {name}, it's ${BUSINESS.name}. Got your request about "{summary}". {next} ${STOP_LINE}` },
  { id: "first_sms", purpose: "First reply to a new text", ...A,
    text: `Hi, it's ${BUSINESS.name}, thanks for texting. {next} ${STOP_LINE}` },
  { id: "ask_job", purpose: "Ask what the problem is", ...A, text: "What's going on? A few words is fine, like \"water heater leaking\" or \"AC blowing warm\"." },
  { id: "ask_address", purpose: "Ask for the address", ...A, text: "What's the address or ZIP code for the job?" },
  { id: "ask_name", purpose: "Ask for a name", ...A, text: "And what name should we put the booking under?" },
  { id: "quote_slots", purpose: "Price range and three windows", ...A,
    text: "{job}: usually {range}. The tech confirms the price on site before starting. Next openings:\n{slots}\nReply 1, 2 or 3 to book." },
  { id: "more_slots", purpose: "More windows when none fit", ...A, text: "No problem. A few more:\n{slots}\nReply 1, 2 or 3, or CALL if you'd rather talk to us." },
  { id: "booked", purpose: "Booking confirmed", ...A,
    text: "Booked: {window} at {address}. {tech} will text when on the way. To change it, reply CHANGE or call ${office}." },
  { id: "slot_taken", purpose: "Window taken in the meantime", ...A, text: "Sorry, that window was just taken. Here's what's open now:\n{slots}\nReply 1, 2 or 3." },
  { id: "outside_area", purpose: "Address outside the service area", ...A,
    text: "Sorry, {place} is outside the area we cover (central Phoenix, Tempe and south Scottsdale), so we can't send a tech this time." },
  { id: "not_offered", purpose: "Work the business doesn't do", ...A, text: "Sorry, we don't do {work} work, so we're not the right people for this one." },
  { id: "emergency_gas", purpose: "Possible gas leak", ...A,
    text: "This could be a gas leak. Please leave the building now, don't switch anything on or off, and call 911 from outside. Our on-call tech is being alerted: {oncall}." },
  { id: "emergency_co", purpose: "Carbon monoxide alarm", ...A,
    text: "Get everyone outside into fresh air now and call 911. Don't go back in until they say it's safe. Our on-call tech is being alerted: {oncall}." },
  { id: "emergency_water", purpose: "Flooding, burst pipe or sewage", ...A,
    text: "If you can, turn off the main water valve (often near the front hose bib or water heater) and keep away from outlets near water. Our on-call tech is calling you now from {oncall}." },
  { id: "emergency_heat", purpose: "No cooling with someone at risk", ...A,
    text: "We're treating this as urgent. Keep everyone in the coolest room, drink water, and call 911 if anyone feels unwell. Our on-call tech is calling you now from {oncall}." },
  { id: "handoff", purpose: "A person takes over", ...A, text: "A person from our team will call you shortly from {office}." },
  { id: "help", purpose: "HELP keyword", ...A,
    text: `${BUSINESS.name}: replies about service requests. Call {office}. Msg and data rates may apply. ${STOP_LINE}` },
  { id: "stop_confirm", purpose: "Opt-out confirmation (sent once, within 5 minutes)", ...A,
    text: `You're unsubscribed from ${BUSINESS.name} texts and won't get any more. Reply START to resubscribe. To change a booking, call {office}.` },
  { id: "start_confirm", purpose: "Opt back in", ...A, text: `You're subscribed to ${BUSINESS.name} texts again. ${STOP_LINE}` },
  { id: "follow_up", purpose: "One nudge after 2 hours of silence (never in quiet hours)", ...A,
    text: "Just checking in: do you still need help with {job}? Reply with the address or ZIP and we'll get you booked." },
]

export const templateById = (id: string) => TEMPLATES.find((t) => t.id === id)

export function render(id: string, vars: Record<string, string> = {}): string {
  const t = templateById(id)
  if (!t) throw new Error(`unknown template ${id}`)
  const all: Record<string, string> = { office: BUSINESS.officeNumber, oncall: BUSINESS.onCallNumber, ...vars }
  return t.text.replace(/\$?\{(\w+)\}/g, (_, k: string) => all[k] ?? "")
}

/* SMS segments: GSM-7 fits 160 characters (153 per part when split); anything else is UCS-2 at 70 (67). */
const GSM = "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà"
const GSM_EXT = "^{}\\[~]|€"
export function segments(text: string): { encoding: "GSM-7" | "UCS-2"; units: number; parts: number } {
  let units = 0
  let gsm = true
  for (const ch of text) {
    if (GSM.includes(ch)) units += 1
    else if (GSM_EXT.includes(ch)) units += 2
    else { gsm = false; break }
  }
  if (!gsm) {
    const len = [...text].length
    return { encoding: "UCS-2", units: len, parts: len <= 70 ? 1 : Math.ceil(len / 67) }
  }
  return { encoding: "GSM-7", units, parts: units <= 160 ? 1 : Math.ceil(units / 153) }
}
