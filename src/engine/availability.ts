import { BUSINESS, TECHS, type Tech } from "./business"
import type { JobType } from "./pricebook"
import { addDays, dateKey, fromLocal, toLocal, windowLabel } from "./time"

/**
 * Two-hour arrival windows on each tech's shift, minus jobs already in the
 * diary. The existing diary is generated from a hash of the tech and date, so
 * every visitor sees the same busy schedule on the same day.
 */
export interface Booking { slotId: string; techId: string; start: string; end: string; threadId: string }
export interface Slot { id: string; techId: string; techName: string; start: string; end: string; label: string }

const WINDOW_HOURS = [8, 10, 12, 14, 16]

function hash(s: string) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) }
  return h >>> 0
}

/** Whether the sample diary already has a job for this tech in this window. About 55% of windows are taken. */
export function preBooked(techId: string, day: string, hour: number) {
  return hash(`${techId}|${day}|${hour}`) % 100 < 55
}

function businessOpen(dow: number, startHour: number, endHour: number) {
  const h = BUSINESS.hours.find((x) => x.days.includes(dow))
  return !!h && startHour >= h.open && endHour <= h.close
}

export const slotId = (techId: string, start: Date) => `${techId}@${start.toISOString().slice(0, 16)}`

export function parseSlotId(id: string): { techId: string; start: Date } | null {
  const m = id.match(/^([a-z]+)@(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})$/)
  if (!m) return null
  const start = new Date(`${m[2]}:00.000Z`)
  return Number.isNaN(start.getTime()) ? null : { techId: m[1], start }
}

function free(tech: Tech, start: Date, end: Date, bookings: Booking[]) {
  const l = toLocal(start)
  if (preBooked(tech.id, dateKey(l), l.h)) return false
  return !bookings.some((b) => b.techId === tech.id && new Date(b.start) < end && new Date(b.end) > start)
}

/**
 * The next free windows for a job. Emergencies never come here (they go to the on-call number).
 * Urgent jobs can start one hour from now; standard jobs need two hours' notice.
 */
export function findSlots(job: JobType, now: Date, bookings: Booking[] = [], count = 3, days = 7, after?: Date): Slot[] {
  const lead = (job.urgency === "urgent" ? 60 : 120) * 60_000
  const earliest = Math.max(now.getTime() + lead, after?.getTime() ?? 0)
  const out: Slot[] = []
  const today = toLocal(now)
  const span = after ? Math.ceil((after.getTime() - now.getTime()) / 86_400_000) + days : days
  for (let i = 0; i < span && out.length < count; i++) {
    const day = addDays(today, i)
    for (const h of WINDOW_HOURS) {
      const start = fromLocal(day.y, day.m, day.d, h)
      const end = fromLocal(day.y, day.m, day.d, h + 2)
      if (start.getTime() < earliest) continue
      if (!businessOpen(day.dow, h, h + 2)) continue
      const tech = TECHS.find((t) => t.skills.includes(job.trade) && t.days.includes(day.dow) && h >= t.start && h + 2 <= t.end && free(t, start, end, bookings))
      if (!tech) continue
      // Offer a spread: at most two windows on the same day.
      if (out.filter((s) => dateKey(toLocal(new Date(s.start))) === dateKey(day)).length >= 2) continue
      out.push({ id: slotId(tech.id, start), techId: tech.id, techName: tech.name, start: start.toISOString(), end: end.toISOString(), label: windowLabel(start, end, now) })
      if (out.length >= count) break
    }
  }
  return out
}

/** Re-checks the window before booking, so two customers can't take the same one. */
export function bookSlot(id: string, job: JobType, now: Date, bookings: Booking[], threadId: string): { ok: true; booking: Booking; slot: Slot } | { ok: false; reason: string } {
  const p = parseSlotId(id)
  if (!p) return { ok: false, reason: "unknown slot" }
  const tech = TECHS.find((t) => t.id === p.techId)
  if (!tech || !tech.skills.includes(job.trade)) return { ok: false, reason: "that tech doesn't do this job" }
  const end = new Date(p.start.getTime() + 2 * 3_600_000)
  if (p.start.getTime() < now.getTime()) return { ok: false, reason: "that window has passed" }
  if (!free(tech, p.start, end, bookings)) return { ok: false, reason: "that window was just taken" }
  const booking: Booking = { slotId: id, techId: tech.id, start: p.start.toISOString(), end: end.toISOString(), threadId }
  return { ok: true, booking, slot: { id, techId: tech.id, techName: tech.name, start: booking.start, end: booking.end, label: windowLabel(p.start, end, now) } }
}
