import type { Booking } from "./availability"
import { followUp, handleEvent } from "./engine"
import { addDays, fromLocal, toLocal } from "./time"
import type { InboundEvent, Thread } from "./types"

/**
 * Sample leads for the dashboard: scripted customer messages, run through the
 * real engine when the page loads. Every reply, decision and timing on the
 * dashboard comes from that run; nothing is typed in by hand.
 */
interface Step { at: [dayOffset: number, h: number, min: number]; event?: InboundEvent; followUp?: boolean }
interface Script { steps: Step[] }

const sms = (from: string, body: string): InboundEvent => ({ type: "sms", from, body })
const call = (from: string, callStatus: "no-answer" | "busy" = "no-answer"): InboundEvent => ({ type: "missed_call", from, callStatus })

export const SCRIPTS: Script[] = [
  { steps: [{ at: [-2, 7, 52], event: call("(602) 555-0101") }, { at: [-2, 7, 55], event: sms("(602) 555-0101", "Kitchen sink is backed up, we're in 85014") }, { at: [-2, 7, 57], event: sms("(602) 555-0101", "1") }] },
  { steps: [{ at: [-2, 21, 40], event: { type: "form", from: "(602) 555-0102", name: "Rosa Delgado", address: "85016", message: "Water heater making a popping noise and no hot water", consent: true } }, { at: [-2, 21, 44], event: sms("(602) 555-0102", "2 please") }] },
  { steps: [{ at: [-2, 13, 5], event: sms("(480) 555-0103", "I smell gas near the water heater") }] },
  { steps: [{ at: [-1, 9, 30], event: sms("(602) 555-0104", "Need an AC tune up, I'm in 85085") }] },
  { steps: [{ at: [-1, 10, 12], event: sms("(602) 555-0105", "Do you do solar panel cleaning?") }] },
  { steps: [{ at: [-1, 11, 3], event: sms("(602) 555-0106", "AC is blowing warm air. 85018") }, { at: [-1, 11, 6], event: sms("(602) 555-0106", "none of those work for me") }, { at: [-1, 11, 8], event: sms("(602) 555-0106", "3") }] },
  { steps: [{ at: [-1, 12, 40], event: call("(602) 555-0107", "busy") }, { at: [-1, 12, 41], event: sms("(602) 555-0107", "STOP") }] },
  { steps: [{ at: [-1, 14, 22], event: { type: "form", from: "(602) 555-0108", name: "Sam Whitlock", address: "85008", message: "Leak under the bathroom sink", consent: false } }] },
  { steps: [{ at: [-1, 15, 10], event: sms("(602) 555-0109", "Toilet keeps running. 85013") }, { at: [-1, 15, 13], event: sms("(602) 555-0109", "Can someone call me instead?") }] },
  { steps: [{ at: [-1, 17, 48], event: sms("(623) 555-0110", "Pipe burst in the garage, water everywhere") }] },
  { steps: [{ at: [-1, 22, 15], event: call("(602) 555-0111") }, { at: [0, 0, 20], followUp: true }] },
  { steps: [{ at: [0, -1, 0], event: call("(602) 555-0112") }, { at: [0, -1, 2], event: sms("(602) 555-0112", "garbage disposal stopped working, 85281") }] },
]

export async function seedLeads(now: Date, geocode = null): Promise<Thread[]> {
  const today = toLocal(now)
  const bookings: Booking[] = []
  const threads: Thread[] = []
  for (const [i, s] of SCRIPTS.entries()) {
    let thread: Thread | null = null
    for (const step of s.steps) {
      const [dd, h, min] = step.at
      const day = addDays(today, dd)
      // A negative hour means "this many hours before now", for a lead that is still in progress.
      const at = h < 0 ? new Date(now.getTime() + h * 3_600_000 + min * 60_000) : fromLocal(day.y, day.m, day.d, h, min)
      if (step.followUp && thread) { thread = followUp(thread, at).thread; continue }
      if (!step.event) continue
      const o = await handleEvent(thread, step.event, { now: at, geocode, bookings, newId: () => `sample-${i + 1}` })
      thread = o.thread
      if (o.newBooking) bookings.push(o.newBooking)
    }
    if (thread) threads.push(thread)
  }
  return threads
}
