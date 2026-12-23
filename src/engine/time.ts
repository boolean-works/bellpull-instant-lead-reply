import { BUSINESS } from "./business"

/** Phoenix is UTC-7 all year, so local time is a fixed offset with no DST edge cases. */
const OFFSET = BUSINESS.utcOffsetMinutes * 60_000

export interface Local { y: number; m: number; d: number; h: number; min: number; dow: number }

export function toLocal(date: Date, offsetMinutes = BUSINESS.utcOffsetMinutes): Local {
  const t = new Date(date.getTime() + offsetMinutes * 60_000)
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate(), h: t.getUTCHours(), min: t.getUTCMinutes(), dow: t.getUTCDay() }
}

export function fromLocal(y: number, m: number, d: number, h = 0, min = 0): Date {
  return new Date(Date.UTC(y, m - 1, d, h, min) - OFFSET)
}

export const dateKey = (l: Pick<Local, "y" | "m" | "d">) => `${l.y}-${String(l.m).padStart(2, "0")}-${String(l.d).padStart(2, "0")}`

export function addDays(l: Local, n: number): Local {
  return toLocal(new Date(fromLocal(l.y, l.m, l.d, 12).getTime() + n * 86_400_000))
}

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

export function hour12(h: number) {
  const s = h >= 12 ? "pm" : "am"
  const n = h % 12 === 0 ? 12 : h % 12
  return `${n}${s}`
}

/** "Tue Dec 29, 10am-12pm" (plain hyphen keeps SMS in the cheaper GSM-7 encoding). */
export function windowLabel(start: Date, end: Date, now?: Date) {
  const a = toLocal(start)
  const b = toLocal(end)
  let day = `${DAYS[a.dow]} ${MONTHS[a.m - 1]} ${a.d}`
  if (now) {
    const n = toLocal(now)
    if (dateKey(n) === dateKey(a)) day = "Today"
    else if (dateKey(addDays(n, 1)) === dateKey(a)) day = "Tomorrow"
  }
  return `${day}, ${hour12(a.h)}-${hour12(b.h)}`
}

export const clockLabel = (date: Date) => {
  const l = toLocal(date)
  return `${DAYS[l.dow]} ${hour12(l.h).replace(/(am|pm)$/, "")}:${String(l.min).padStart(2, "0")}${l.h >= 12 ? "pm" : "am"}`
}
