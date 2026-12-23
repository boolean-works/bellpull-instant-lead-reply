/**
 * Price ranges, never exact quotes: the final price is set by the tech on site.
 * Fictional sample ranges for a Phoenix plumbing and HVAC company.
 */
export type Trade = "plumbing" | "hvac"
export type Urgency = "emergency" | "urgent" | "standard"

export interface JobType {
  id: string
  label: string
  trade: Trade
  low: number
  high: number
  minutes: number
  urgency: Urgency
  keywords: string[]
}

export const PRICE_BOOK: JobType[] = [
  { id: "drain", label: "Clogged drain", trade: "plumbing", low: 129, high: 289, minutes: 60, urgency: "standard",
    keywords: ["clog", "clogged", "drain", "slow drain", "backed up", "backed-up", "stopped up", "backed up sink", "sink backed up", "shower drain", "tub drain", "won't drain", "wont drain"] },
  { id: "toilet", label: "Toilet repair", trade: "plumbing", low: 119, high: 329, minutes: 60, urgency: "standard",
    keywords: ["toilet", "running toilet", "toilet keeps running", "toilet won't flush", "flush"] },
  { id: "leak", label: "Leak repair", trade: "plumbing", low: 150, high: 650, minutes: 90, urgency: "urgent",
    keywords: ["leak", "leaking", "drip", "dripping", "pipe leak", "under the sink", "water on the floor"] },
  { id: "water-heater-repair", label: "Water heater repair", trade: "plumbing", low: 180, high: 480, minutes: 90, urgency: "urgent",
    keywords: ["water heater", "no hot water", "hot water", "pilot light", "heater leaking", "tank"] },
  { id: "water-heater-replace", label: "Water heater replacement", trade: "plumbing", low: 1450, high: 3400, minutes: 240, urgency: "standard",
    keywords: ["new water heater", "replace water heater", "replace my water heater", "water heater replacement", "tankless"] },
  { id: "disposal", label: "Garbage disposal", trade: "plumbing", low: 180, high: 460, minutes: 60, urgency: "standard",
    keywords: ["disposal", "garbage disposal", "disposer"] },
  { id: "faucet", label: "Faucet or fixture", trade: "plumbing", low: 140, high: 390, minutes: 60, urgency: "standard",
    keywords: ["faucet", "tap", "fixture", "shower head", "showerhead", "spigot", "hose bib"] },
  { id: "ac-repair", label: "AC not cooling", trade: "hvac", low: 99, high: 950, minutes: 90, urgency: "urgent",
    keywords: ["ac", "a/c", "air conditioner", "air conditioning", "not cooling", "blowing warm", "blowing hot", "ac stopped", "ac broke", "ac isn't working", "ac not working", "no cold air", "compressor", "thermostat"] },
  { id: "ac-tuneup", label: "AC tune-up", trade: "hvac", low: 99, high: 159, minutes: 60, urgency: "standard",
    keywords: ["tune up", "tune-up", "tuneup", "maintenance", "service my ac", "check my ac", "inspection"] },
  { id: "heating", label: "Heating repair", trade: "hvac", low: 99, high: 750, minutes: 90, urgency: "standard",
    keywords: ["heat", "heater", "furnace", "heat pump", "no heat", "heating"] },
]

/** Work this business doesn't do, so the lead is closed politely instead of booked. */
export const NOT_OFFERED = ["roof", "roofing", "solar", "pool", "electrical panel", "electrician", "landscaping", "septic pumping", "appliance repair", "fridge", "washing machine", "dishwasher repair"]

export const jobById = (id: string) => PRICE_BOOK.find((j) => j.id === id)

const norm = (s: string) => ` ${s.toLowerCase().replace(/[^a-z0-9/'\s-]/g, " ").replace(/\s+/g, " ")} `
/** Whole-word match, allowing a plural ("pools", "faucets"). */
const hasPhrase = (t: string, k: string) => t.includes(norm(k)) || t.includes(norm(`${k}s`)) || t.includes(norm(`${k}es`))

/** Best price-book match for a customer's own words; longer keyword matches win. */
export function matchJob(text: string): { job: JobType; matched: string } | null {
  const t = norm(text)
  let best: { job: JobType; matched: string; score: number } | null = null
  for (const job of PRICE_BOOK) {
    for (const k of job.keywords) {
      if (hasPhrase(t, k)) {
        const score = k.length + (job.id === "water-heater-replace" ? 3 : 0)
        if (!best || score > best.score) best = { job, matched: k, score }
      }
    }
  }
  return best ? { job: best.job, matched: best.matched } : null
}

export function notOffered(text: string): string | null {
  const t = norm(text)
  return NOT_OFFERED.find((k) => hasPhrase(t, k)) ?? null
}

export const money = (n: number) => `$${n.toLocaleString("en-US")}`
export const rangeLabel = (j: JobType) => `${money(j.low)}-${money(j.high)}`
