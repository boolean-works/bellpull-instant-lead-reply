import { test } from "node:test"
import assert from "node:assert/strict"
import type { Booking } from "./availability"
import { claudeAssistant } from "./claude"
import { followUp, handleEvent, type Deps } from "./engine"
import { seedLeads } from "./seed"
import { fromLocal } from "./time"
import type { InboundEvent, Thread } from "./types"

const TUE_10AM = fromLocal(2027, 1, 12, 10, 0)
const P = "(602) 555-0150"

async function convo(events: (InboundEvent | string)[], deps: Partial<Deps> = {}) {
  let thread: Thread | null = null
  const bookings: Booking[] = []
  let alerts: string[] = []
  let t = TUE_10AM.getTime()
  for (const e of events) {
    const event: InboundEvent = typeof e === "string" ? { type: "sms", from: P, body: e } : e
    const o = await handleEvent(thread, event, { now: new Date(t), geocode: null, bookings, ...deps })
    thread = o.thread; alerts = alerts.concat(o.alerts)
    if (o.newBooking) bookings.push(o.newBooking)
    t += 60_000
  }
  return { thread: thread!, alerts, bookings, outs: thread!.messages.filter((m) => m.dir === "out") }
}

test("missed call, then job and ZIP, then a window: booked", async () => {
  const { thread, outs, bookings } = await convo([{ type: "missed_call", from: P, callStatus: "no-answer" }, "kitchen sink is clogged", "85018", "2"])
  assert.equal(thread.status, "booked")
  assert.equal(bookings.length, 1)
  assert.match(outs[2].text, /\$129-\$289/)
  assert.match(outs.at(-1)!.text, /^Booked:/)
  assert.equal(typeof thread.firstReplyMs, "number")
})

test("street address plus ZIP in one message is checked, not asked again", async () => {
  const { thread, outs } = await convo(["can someone come out today", "kitchen sink is clogged", "200 W Washington St Phoenix 85003"])
  assert.equal(thread.awaiting, "slot")
  assert.match(outs.at(-1)!.text, /Next openings/)
})

test("none of the windows work twice: handed to a person", async () => {
  const { thread } = await convo(["My AC is blowing warm air, 85018", "none of those work", "none of those work either"])
  assert.equal(thread.status, "handed_off")
})

test("gas goes to the on-call person and the assistant never runs", async () => {
  const { thread, alerts, outs } = await convo(["I smell gas near the water heater", "hello?"])
  assert.equal(thread.status, "handed_off")
  assert.equal(outs.length, 1, "the follow-up message is logged, not answered")
  assert.ok(alerts.some((a) => /gas/i.test(a)))
  assert.ok(!thread.trace.some((t) => t.step === "assistant"))
})

test("STOP opts out with one confirmation; nothing else until START", async () => {
  const { thread, outs } = await convo(["Toilet keeps running, 85013", "STOP", "hello", "START"])
  assert.equal(thread.optedOut, false)
  assert.deepEqual(outs.map((m) => m.template), ["first_sms+quote_slots", "stop_confirm", "start_confirm"])
})

test("a long message containing a stop word pauses automation", async () => {
  const { thread, outs } = await convo(["Toilet keeps running, 85013", "ok but please cancel the appointment and stop texting me now"])
  assert.equal(thread.status, "needs_review")
  assert.equal(outs.length, 1)
})

test("form without consent gets no text", async () => {
  const { thread, outs } = await convo([{ type: "form", from: P, name: "Sam", message: "Leak under the sink", consent: false }])
  assert.equal(thread.status, "needs_review"); assert.equal(outs.length, 0)
})

test("outside the area and work not offered are closed politely", async () => {
  assert.equal((await convo(["Need an AC tune up, I'm in 85085"])).thread.reason, "Outside the service area")
  assert.match((await convo(["Do you do solar panel cleaning?"])).thread.reason ?? "", /not offered/)
})

test("one follow-up after two hours, queued during quiet hours, never a second", async () => {
  const at = fromLocal(2027, 1, 12, 19, 30)
  const o = await handleEvent(null, { type: "missed_call", from: P, callStatus: "no-answer" }, { now: at, geocode: null, bookings: [] })
  assert.equal(followUp(o.thread, new Date(at.getTime() + 60 * 60_000)).outbound.length, 0, "too early")
  const f = followUp(o.thread, new Date(at.getTime() + 2 * 3_600_000 + 15 * 60_000))
  assert.equal(f.outbound.length, 1)
  assert.ok(f.outbound[0].queuedUntil, "21:45 is quiet hours")
  assert.equal(followUp(f.thread, new Date(at.getTime() + 14 * 3_600_000)).outbound.length, 0)
})

// Claude adapter with a scripted client: no network, no key.
function scripted(turns: { name: string; input: Record<string, unknown> }[][]) {
  let i = 0
  const calls: Record<string, unknown>[] = []
  return {
    calls,
    client: { beta: { messages: { create: async (params: Record<string, unknown>) => {
      calls.push(params)
      const uses = turns[i++] ?? []
      return { stop_reason: "tool_use", content: uses.map((u, k) => ({ type: "tool_use", id: `tu_${i}_${k}`, name: u.name, input: u.input })) }
    } } } },
  }
}

test("Claude path: tool calls, then an approved template; request uses fallbacks and low effort", async () => {
  const s = scripted([
    [{ name: "lookup_price", input: { description: "AC blowing warm air" } }, { name: "check_service_area", input: { address: "85018" } }],
    [{ name: "find_slots", input: { job_id: "ac-repair" } }],
    [{ name: "send_reply", input: { reply: "quote_slots", job_id: "ac-repair", address: "85018" } }],
  ])
  const { thread, outs } = await convo(["My AC is blowing warm air, 85018"], { assistant: claudeAssistant({ client: s.client, model: "test-model" }) })
  assert.equal(thread.awaiting, "slot")
  assert.match(outs[0].text, /\$99-\$950/)
  assert.ok(thread.trace.some((t) => t.title === "Claude decided: quote_slots"))
  const p = s.calls[0] as { model: string; fallbacks: string; betas: string[]; output_config: { effort: string }; tool_choice: { type: string } }
  assert.equal(p.model, "test-model"); assert.equal(p.fallbacks, "default"); assert.deepEqual(p.betas, ["server-side-fallback-2026-07-01"])
  assert.equal(p.output_config.effort, "low"); assert.equal(p.tool_choice.type, "any")
})

test("Claude path: a decision its tools don't support is thrown out and the rules answer", async () => {
  const s = scripted([[{ name: "send_reply", input: { reply: "outside_area" } }]])
  const { thread } = await convo(["My AC is blowing warm air, 85018"], { assistant: claudeAssistant({ client: s.client }) })
  assert.equal(thread.awaiting, "slot", "rules quoted instead of closing the lead")
  assert.ok(thread.trace.some((t) => /rule-based fallback used/.test(t.title)))
})

test("Claude path: an API error falls back to the rules", async () => {
  const client = { beta: { messages: { create: async () => { throw new Error("529 overloaded") } } } }
  const { thread } = await convo(["Toilet keeps running, 85013"], { assistant: claudeAssistant({ client }) })
  assert.equal(thread.awaiting, "slot")
  assert.ok(thread.trace.some((t) => /rule-based fallback used/.test(t.title)))
})

test("dashboard sample leads: every scripted conversation ends where it should", async () => {
  const threads = await seedLeads(fromLocal(2027, 1, 14, 11, 0))
  const by = Object.fromEntries(threads.map((t) => [t.id, t]))
  assert.equal(threads.length, 12)
  assert.equal(by["sample-1"].status, "booked")
  assert.equal(by["sample-2"].status, "booked")
  assert.equal(by["sample-3"].reason, "Emergency: Possible gas leak")
  assert.equal(by["sample-4"].reason, "Outside the service area")
  assert.equal(by["sample-5"].status, "lost")
  assert.equal(by["sample-6"].status, "booked")
  assert.equal(by["sample-7"].status, "opted_out")
  assert.equal(by["sample-8"].status, "needs_review")
  assert.equal(by["sample-9"].status, "handed_off")
  assert.equal(by["sample-10"].reason, "Emergency: Flooding or burst pipe")
  assert.ok(by["sample-11"].messages.some((m) => m.template === "follow_up" && m.queuedUntil))
  assert.equal(by["sample-12"].awaiting, "slot")
})
