import type { Thread } from "./types"

export interface Stats {
  total: number
  replied: number
  medianFirstReplyMs: number | null
  maxFirstReplyMs: number | null
  booked: number
  handedOff: number
  lost: number
  optedOut: number
  needsReview: number
  open: number
  lostReasons: { reason: string; count: number }[]
}

export function median(xs: number[]): number | null {
  if (!xs.length) return null
  const s = [...xs].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

export function stats(threads: Thread[]): Stats {
  const times = threads.map((t) => t.firstReplyMs).filter((x): x is number => typeof x === "number")
  const count = (st: Thread["status"]) => threads.filter((t) => t.status === st).length
  const reasons = new Map<string, number>()
  for (const t of threads) if (t.status === "lost" || t.status === "opted_out") {
    const r = t.status === "opted_out" ? "Opted out" : (t.reason ?? "Unknown").replace(/ \(.*\)$/, "")
    reasons.set(r, (reasons.get(r) ?? 0) + 1)
  }
  return {
    total: threads.length, replied: times.length,
    medianFirstReplyMs: median(times), maxFirstReplyMs: times.length ? Math.max(...times) : null,
    booked: count("booked"), handedOff: count("handed_off"), lost: count("lost"), optedOut: count("opted_out"),
    needsReview: count("needs_review"), open: count("open"),
    lostReasons: [...reasons].map(([reason, n]) => ({ reason, count: n })).sort((a, b) => b.count - a.count),
  }
}

export const msLabel = (ms: number | null | undefined) => (ms == null ? "n/a" : ms < 1 ? "under 1 ms" : ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`)
