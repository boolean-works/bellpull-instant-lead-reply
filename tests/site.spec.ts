import { expect, test } from "@playwright/test"
import { chip, lastReply, phone } from "./helpers"

test("home: outcome first, sandbox and assistant labelled", async ({ page }) => {
  await page.goto("/")
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Every missed call gets a text back")
  await expect(page.getByText("Sandbox: no real text is sent")).toBeVisible()
  await expect(page.getByText(/Assistant: (rule-based \(no AI key set\)|Claude)/)).toBeVisible()
  await expect(page.getByText("Bellpull is a Boolean Works product")).toBeVisible()
  expect(await page.evaluate(() => window.scrollY), "page must not jump on load").toBe(0)
})

test("demo: missed call to booked window", async ({ page }) => {
  await page.goto("/#demo")
  await page.getByRole("button", { name: "Miss a call" }).click()
  await expect(lastReply(page)).toContainText("Sorry we missed your call")
  await expect(phone(page)).toContainText("Missed call (no answer)")
  await chip(page, "Water heater is leaking")
  await expect(lastReply(page)).toContainText("address or ZIP")
  await chip(page, "200 W Washington St, Phoenix 85003")
  await expect(lastReply(page)).toContainText("Water heater repair: usually $180-$480")
  await expect(lastReply(page)).toContainText("Next openings")
  await chip(page, "1")
  await expect(lastReply(page)).toContainText("Booked:")
  await expect(page.getByText(/round trip from your browser/)).toBeVisible()
  await page.getByRole("radio", { name: "Lead" }).or(page.getByRole("button", { name: "Lead", exact: true })).first().click()
  await expect(page.getByText("Booked", { exact: true }).first()).toBeVisible()
  await expect(page.getByText(/Inside · /)).toBeVisible()
})

test("demo: gas goes to a person, with the rule shown in the trace", async ({ page }) => {
  await page.goto("/#demo")
  await chip(page, "I smell gas in the kitchen")
  await expect(lastReply(page)).toContainText("leave the building now")
  await expect(page.getByText("Emergency rule matched: Possible gas leak")).toBeVisible()
  await expect(page.getByText("On-call tech alerted")).toBeVisible()
})

test("demo: STOP opts out with one confirmation, then silence", async ({ page }) => {
  await page.goto("/#demo")
  await chip(page, "Kitchen sink is clogged")
  await page.getByRole("textbox", { name: "Text the business" }).fill("STOP")
  await page.getByRole("button", { name: "Send" }).click()
  await expect(lastReply(page)).toContainText("unsubscribed")
  const count = await page.locator(".bubble-out").count()
  await page.getByRole("textbox", { name: "Text the business" }).fill("hello?")
  await page.getByRole("button", { name: "Send" }).click()
  await expect(page.getByText("Opted out: no reply sent")).toBeVisible()
  await expect(page.locator(".bubble-out")).toHaveCount(count)
})

test("demo: a form without the consent box gets no text", async ({ page }) => {
  await page.goto("/#demo")
  await page.getByRole("button", { name: "Fill in the web form" }).click()
  await page.getByRole("checkbox").uncheck({ force: true })
  await page.getByRole("button", { name: "Send form" }).click()
  await expect(phone(page)).toContainText("Consent box not ticked")
  await expect(page.getByText("No consent to text: not replying by SMS")).toBeVisible()
  await expect(page.locator(".bubble-out")).toHaveCount(0)
})

test("demo: one follow-up after two quiet hours", async ({ page }) => {
  await page.goto("/#demo")
  await page.getByRole("button", { name: "Miss a call" }).click()
  await expect(lastReply(page)).toContainText("Sorry we missed your call")
  await page.getByRole("button", { name: "Skip 2 hours (follow-up)" }).click()
  await expect(lastReply(page)).toContainText("Just checking in")
  await expect(page.getByRole("button", { name: "Skip 2 hours (follow-up)" })).toHaveCount(0)
})

test("dashboard: twelve sample leads from a real engine run, plus your sandbox thread", async ({ page }) => {
  await page.goto("/#demo")
  await page.getByRole("button", { name: "Miss a call" }).click()
  await expect(lastReply(page)).toBeVisible()
  await page.goto("/dashboard")
  const rows = page.getByRole("table", { name: "Leads" }).locator("tbody tr")
  await expect(rows).toHaveCount(13)
  await expect(rows.first()).toContainText("You")
  await rows.filter({ hasText: "Rosa Delgado" }).click()
  await expect(page.getByRole("heading", { name: /Rosa Delgado/ })).toBeVisible()
  await expect(page.locator("#lead-detail")).toContainText("Booked")
  // The "What happened" column is hidden on narrow screens; the status shows instead.
  if (test.info().project.name === "desktop") await expect(page.getByText("Emergency: Possible gas leak")).toBeVisible()
  else await expect(rows.filter({ hasText: "(480) 555-0103" })).toContainText("With a person")
})

test("setup: rules with sources, map and env vars", async ({ page }) => {
  await page.goto("/setup")
  await expect(page.getByRole("heading", { name: "Texting rules" })).toBeVisible()
  await expect(page.getByRole("link", { name: "law.cornell.edu/cfr/text/47/64.1200" })).toHaveAttribute("href", "https://www.law.cornell.edu/cfr/text/47/64.1200")
  await expect(page.getByRole("img", { name: /Service area map/ })).toBeVisible()
  await expect(page.getByText("TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER")).toBeVisible()
})

test("api: health, sandbox-only numbers, Twilio off without keys", async ({ request }) => {
  const h = await (await request.get("/api/health")).json()
  expect(h.ok).toBe(true)
  expect(h.twilio).toContain("off")
  const bad = await request.post("/api/demo/event", { data: { event: { type: "sms", from: "(602) 555-1234", body: "hi" } } })
  expect(bad.status()).toBe(400)
  expect((await request.post("/api/twilio/sms", { form: { From: "+16025550150", Body: "hi" } })).status()).toBe(404)
  expect((await request.post("/api/lead-form", { data: {} })).status()).toBe(404)
  expect((await request.get("/api/cron/follow-ups")).status()).toBe(401)
  expect(await (await request.get("/robots.txt")).text()).toContain("Disallow: /api/")
})
