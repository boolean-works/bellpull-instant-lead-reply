import { BUSINESS } from "./business"
import { toLocal } from "./time"

/**
 * Opt-out words from 47 CFR 64.1200(a)(10): "stop," "quit," "end," "revoke,"
 * "opt out," "cancel," or "unsubscribe" (plus carriers' STOPALL). Checked
 * 2026-12-24 against the eCFR text via law.cornell.edu.
 */
export const STOP_WORDS = ["stop", "stopall", "quit", "end", "revoke", "opt out", "optout", "cancel", "unsubscribe"]
export const HELP_WORDS = ["help", "info"]
export const START_WORDS = ["start", "unstop"]

const clean = (s: string) => s.toLowerCase().replace(/[^a-z\s]/g, " ").replace(/\s+/g, " ").trim()
const hasWord = (t: string, w: string) => new RegExp(`(^| )${w}( |$)`).test(t)

export type Keyword =
  | { kind: "stop"; word: string }
  | { kind: "possible_stop"; word: string }
  | { kind: "help" }
  | { kind: "start" }
  | null

/**
 * A short message (four words or fewer) with an opt-out word is an opt-out.
 * A longer one ("the water won't stop") isn't treated as one automatically,
 * but automation pauses on that thread and a person checks it.
 */
export function classifyKeyword(text: string): Keyword {
  const t = clean(text)
  if (!t) return null
  const words = t.split(" ")
  if (START_WORDS.includes(t)) return { kind: "start" }
  if (HELP_WORDS.includes(t)) return { kind: "help" }
  const stop = STOP_WORDS.find((w) => hasWord(t, w))
  if (!stop) return null
  if (words.length <= 4) return { kind: "stop", word: stop }
  return { kind: "possible_stop", word: stop }
}

/** US area code to time zone, for the recipient's quiet hours. Unknown codes use the business's own zone. */
const AREA_TZ: Record<string, string> = {}
const add = (tz: string, codes: string) => codes.split(" ").forEach((c) => (AREA_TZ[c] = tz))
add("America/Phoenix", "480 520 602 623 928")
add("America/Denver", "303 719 720 970 801 385 435 505 575 406 307 208 986")
add("America/Los_Angeles", "209 213 279 310 323 341 408 415 424 442 510 530 559 562 619 626 628 650 657 661 669 707 714 747 760 805 818 820 831 840 858 909 916 925 949 951 206 253 360 425 509 564 503 541 971 458 702 725 775")
add("America/Chicago", "210 214 254 281 325 346 361 409 430 432 469 512 682 713 726 737 806 817 830 832 903 915 936 940 945 956 972 979 312 773 872 630 708 847 224 331 779 815 618 217 309 612 651 763 952 314 636 816 913 316 402 405 918 501 504 225 601 615 629 205 251 256")
add("America/New_York", "212 332 347 646 718 917 929 516 631 914 201 551 732 848 856 908 973 215 267 445 412 484 610 202 301 410 443 240 703 571 757 804 305 786 954 561 407 321 813 727 904 404 470 678 770 617 857 781 508 978 704 980 919 984 216 330 440 614 313 248 586 734")

const tzOffsetMinutes = (tz: string, at: Date) => {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "longOffset" }).formatToParts(at)
  const off = parts.find((p) => p.type === "timeZoneName")?.value ?? "GMT"
  const m = off.match(/GMT([+-])(\d{2}):(\d{2})/)
  return m ? (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) : 0
}

export function areaCode(phone: string): string | null {
  const d = phone.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "")
  return d.length === 10 ? d.slice(0, 3) : null
}

export function recipientZone(phone: string): { tz: string; known: boolean } {
  const code = areaCode(phone)
  const tz = code ? AREA_TZ[code] : undefined
  return { tz: tz ?? BUSINESS.timeZone, known: !!tz }
}

export interface SendDecision { sendNow: boolean; reason: string; localTime: string; tz: string; queuedUntil?: string }

/**
 * Replies within the conversation window of the customer's own message go out
 * at once: they asked, they're awake. Anything else (a follow-up nudge) waits
 * until quiet hours end in the recipient's time zone.
 */
export function sendDecision(phone: string, now: Date, lastInboundAt: Date | null): SendDecision {
  const { tz, known } = recipientZone(phone)
  const offset = tzOffsetMinutes(tz, now)
  const l = toLocal(now, offset)
  const localTime = `${String(l.h).padStart(2, "0")}:${String(l.min).padStart(2, "0")} ${tz.split("/")[1].replace("_", " ")}${known ? "" : " (area code not in table; business zone used)"}`
  const { start, end } = BUSINESS.quietHours
  const quiet = l.h >= start || l.h < end
  const replying = !!lastInboundAt && now.getTime() - lastInboundAt.getTime() <= BUSINESS.conversationWindowMinutes * 60_000
  if (replying) return { sendNow: true, reason: quiet ? "Reply to the customer's own message, sent at once even in quiet hours" : "Reply to the customer's own message", localTime, tz }
  if (!quiet) return { sendNow: true, reason: "Outside quiet hours", localTime, tz }
  // Next 8:00 local
  const addDay = l.h >= start ? 1 : 0
  const nextLocalMidnightUtc = Date.UTC(l.y, l.m - 1, l.d + addDay, end, 0) - offset * 60_000
  return { sendNow: false, reason: `Quiet hours (${start}:00-${end}:00 recipient time): queued`, localTime, tz, queuedUntil: new Date(nextLocalMidnightUtc).toISOString() }
}
