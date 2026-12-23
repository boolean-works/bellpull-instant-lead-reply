import { test } from "node:test"
import assert from "node:assert/strict"
import { findSlots, bookSlot } from "./availability"
import { classifyKeyword, sendDecision } from "./compliance"
import { checkEmergency } from "./emergency"
import { checkArea, extractZip, pointInPolygon } from "./geo"
import { jobById, matchJob, notOffered } from "./pricebook"
import { render, segments, TEMPLATES } from "./templates"
import { fromLocal, toLocal } from "./time"

test("service area: ray casting and ZIP fallback", async () => {
  assert.equal(pointInPolygon([-112.03, 33.48]), true, "Arcadia area is inside")
  assert.equal(pointInPolygon([-112.33, 33.45]), false, "Goodyear direction is outside")
  assert.equal(extractZip("I'm at 200 W Washington St Phoenix 85003"), "85003")
  const inside = await checkArea("85018", null)
  assert.equal(inside.inside, true); assert.equal(inside.source, "zip-centroid")
  const outside = await checkArea("85085", null)
  assert.equal(outside.inside, false); assert.equal(outside.source, "zip-centroid")
  const none = await checkArea("near the big mall", null)
  assert.equal(none.source, "none")
})

test("service area: geocoder point wins, and a failing geocoder falls back to the ZIP", async () => {
  const r = await checkArea("1 Main St, Phoenix AZ 85085", async () => ({ point: [-112.03, 33.48], matched: "1 MAIN ST, PHOENIX, AZ, 85018" }))
  assert.equal(r.source, "census-geocoder"); assert.equal(r.inside, true)
  const f = await checkArea("1 Main St, Phoenix AZ 85018", async () => { throw new Error("timeout") })
  assert.equal(f.source, "zip-centroid"); assert.equal(f.inside, true)
})

test("opt-out words from 47 CFR 64.1200(a)(10) all stop; long messages only pause", () => {
  for (const w of ["STOP", "quit", "End", "revoke", "opt out", "cancel", "unsubscribe", "Stop please", "please stop texting me"]) assert.equal(classifyKeyword(w)?.kind, "stop", w)
  assert.equal(classifyKeyword("START")?.kind, "start")
  assert.equal(classifyKeyword("help")?.kind, "help")
  assert.equal(classifyKeyword("the toilet won't stop running all night long")?.kind, "possible_stop")
  assert.equal(classifyKeyword("kitchen sink is clogged"), null)
})

test("quiet hours use the recipient's time zone; replies in the conversation window go at once", () => {
  // 23:30 in New York = 21:30 in Phoenix
  const late = new Date(Date.UTC(2027, 0, 12, 4, 30))
  const replying = sendDecision("(212) 555-0101", late, new Date(late.getTime() - 2 * 60_000))
  assert.equal(replying.sendNow, true)
  const nudge = sendDecision("(212) 555-0101", late, new Date(late.getTime() - 3 * 3_600_000))
  assert.equal(nudge.sendNow, false)
  assert.equal(nudge.queuedUntil, "2027-01-12T13:00:00.000Z", "8:00am Eastern")
  const phx = sendDecision("(602) 555-0101", late, null)
  assert.equal(phx.sendNow, false, "21:30 Phoenix is quiet hours too")
  const day = sendDecision("(602) 555-0101", fromLocal(2027, 1, 12, 14, 0), null)
  assert.equal(day.sendNow, true)
})

test("templates are GSM-7 and render with no braces left", () => {
  for (const t of TEMPLATES) assert.equal(segments(t.text).encoding, "GSM-7", t.id)
  assert.equal(segments("Today, 12pm–2pm").encoding, "UCS-2", "an en dash forces UCS-2")
  assert.equal(segments("x".repeat(160)).parts, 1)
  assert.equal(segments("x".repeat(161)).parts, 2)
  const r = render("quote_slots", { job: "Clogged drain", range: "$129-$289", slots: "1) Today, 12pm-2pm" })
  assert.ok(!/[{}]/.test(r), r)
})

test("price book: longest keyword wins, unsupported work is declined", () => {
  assert.equal(matchJob("I want to replace my water heater")?.job.id, "water-heater-replace")
  assert.equal(matchJob("water heater is leaking")?.job.id, "water-heater-repair")
  assert.equal(matchJob("Kitchen sink is backed up")?.job.id, "drain")
  assert.equal(notOffered("do you clean pools?"), "pool")
})

test("emergency rules", () => {
  assert.equal(checkEmergency("I smell gas in the kitchen")?.kind, "gas")
  assert.equal(checkEmergency("CO alarm is going off")?.kind, "carbon-monoxide")
  assert.equal(checkEmergency("pipe burst in the garage")?.kind, "flooding")
  assert.equal(checkEmergency("sewage coming up the shower drain")?.kind, "sewage")
  assert.equal(checkEmergency("AC stopped working and my grandmother lives with us")?.kind, "no-cooling-at-risk")
  assert.equal(checkEmergency("AC is not cooling"), null)
  assert.equal(checkEmergency("water heater is leaking"), null)
})

test("slots: right trade, lead time, at most two a day, and a taken slot can't be booked twice", () => {
  const now = fromLocal(2027, 1, 12, 9, 0) // Tuesday 9am
  const ac = jobById("ac-repair")!
  const slots = findSlots(ac, now)
  assert.equal(slots.length, 3)
  for (const s of slots) {
    assert.ok(["dana", "eli"].includes(s.techId), "only HVAC techs")
    assert.ok(new Date(s.start).getTime() >= now.getTime() + 60 * 60_000, "urgent lead time is one hour")
  }
  const perDay = new Map<string, number>()
  for (const s of findSlots(ac, now, [], 10, 7)) { const d = toLocal(new Date(s.start)); const k = `${d.m}-${d.d}`; perDay.set(k, (perDay.get(k) ?? 0) + 1) }
  for (const n of perDay.values()) assert.ok(n <= 2)
  const first = bookSlot(slots[0].id, ac, now, [], "a")
  assert.equal(first.ok, true)
  const again = bookSlot(slots[0].id, ac, now, first.ok ? [first.booking] : [], "b")
  assert.equal(again.ok, false)
  const later = findSlots(ac, now, [], 3, 7, new Date(slots[2].end))
  assert.ok(new Date(later[0].start) >= new Date(slots[2].end), "after= skips offered windows")
})
