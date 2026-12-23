import { test } from "node:test"
import assert from "node:assert/strict"

process.env.BELLPULL_GEOCODER = "off"
const { POST } = await import("./route")

const req = (body: unknown, ip = "10.0.0.1") => new Request("http://localhost/api/demo/event", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": ip }, body: JSON.stringify(body) })

test("demo refuses numbers outside the reserved 555-01xx range", async () => {
  const res = await POST(req({ event: { type: "sms", from: "(602) 555-1234", body: "hi" } }))
  assert.equal(res.status, 400)
  assert.match((await res.json()).error, /Sandbox numbers only/)
})

test("demo runs the engine, marks replies as sandbox and holds no state", async () => {
  const res = await POST(req({ event: { type: "missed_call", from: "(602) 555-0177", callStatus: "no-answer" } }))
  assert.equal(res.status, 200)
  const data = await res.json()
  assert.equal(data.sandbox, true)
  assert.equal(data.thread.messages.at(-1).via, "sandbox")
  const next = await POST(req({ thread: data.thread, event: { type: "sms", from: "(602) 555-0177", body: "toilet keeps running, 85013" } }))
  const d2 = await next.json()
  assert.equal(d2.thread.awaiting, "slot")
})

test("demo clock is clamped to 14 days either side of now", async () => {
  const res = await POST(req({ now: "2031-01-01T12:00:00.000Z", event: { type: "missed_call", from: "(602) 555-0178", callStatus: "no-answer" } }, "10.0.0.2"))
  const data = await res.json()
  assert.ok(new Date(data.thread.createdAt).getTime() <= Date.now() + 14 * 86_400_000 + 5000)
})

test("demo is rate limited per IP", async () => {
  let last = 200
  for (let i = 0; i < 45; i++) last = (await POST(req({ event: { type: "sms", from: "(602) 555-0179", body: "hi" } }, "10.0.0.9"))).status
  assert.equal(last, 429)
})
