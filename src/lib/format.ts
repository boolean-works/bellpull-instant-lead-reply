import type { Status, Thread } from "@/engine/types"
import { BUSINESS } from "@/engine/business"
import { hour12, toLocal } from "@/engine/time"

export const STATUS: Record<Status, { label: string; severity: "success" | "info" | "warning" | "danger" | "contrast" | "secondary" }> = {
  open: { label: "In progress", severity: "info" },
  booked: { label: "Booked", severity: "success" },
  handed_off: { label: "With a person", severity: "warning" },
  lost: { label: "Lost", severity: "secondary" },
  opted_out: { label: "Opted out", severity: "secondary" },
  needs_review: { label: "Needs review", severity: "contrast" },
}

export const CHANNEL: Record<Thread["channel"], string> = { missed_call: "Missed call", sms: "Text", form: "Web form" }

/** Business-local (Phoenix) time, e.g. "Tue 9:41am". */
export function localTime(iso: string, withDay = true): string {
  const t = toLocal(new Date(iso), BUSINESS.utcOffsetMinutes)
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
  const mm = String(t.min).padStart(2, "0")
  const h = hour12(t.h)
  const time = mm === "00" ? h : h.replace(/(am|pm)$/, `:${mm}$1`)
  return withDay ? `${days[t.dow]} ${time}` : time
}
