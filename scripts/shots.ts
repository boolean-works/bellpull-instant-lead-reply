/**
 * Screenshots and cover images, from a running site.
 *   pnpm build && pnpm start -p 3995 & BASE_URL=http://127.0.0.1:3995 pnpm shots
 *   pnpm shots compose     (re-compose covers from existing screenshots)
 */
import { chromium, type Browser, type BrowserContextOptions, type Page } from "@playwright/test"
import { copyFile, mkdir } from "node:fs/promises"
import path from "node:path"
import { pathToFileURL } from "node:url"

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3995"
const ROOT = process.cwd()
const OUT = path.join(ROOT, "screenshots")
const UPWORK = path.join(ROOT, "upwork")

async function go(page: Page, url: string) {
  await page.goto(BASE + url, { waitUntil: "domcontentloaded" })
  await page.getByRole("heading", { level: 1 }).first().waitFor()
  await page.waitForLoadState("networkidle").catch(() => {})
  await page.addStyleTag({ content: "nextjs-portal{display:none!important} *{caret-color:transparent!important}" })
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(300)
}
const shot = async (page: Page, name: string, full = false) => { await page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: full }); console.log("  ✓", name) }
async function scrollTo(page: Page, selector: string, offset = 24) {
  await page.locator(selector).first().evaluate((el, o) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - o), offset)
  await page.waitForTimeout(300)
}
async function chip(page: Page, text: string) {
  const n = await page.locator(".bubble-out").count()
  await page.getByRole("button", { name: text, exact: true }).click()
  await page.locator(".bubble-out").nth(n).waitFor()
  await page.waitForTimeout(250)
}
async function booked(page: Page) {
  await page.getByRole("button", { name: "Miss a call" }).click()
  await page.locator(".bubble-out").first().waitFor()
  await chip(page, "Water heater is leaking")
  await chip(page, "200 W Washington St, Phoenix 85003")
  await chip(page, "1")
  await page.mouse.move(0, 0)
}

async function desktop(browser: Browser) {
  console.log("desktop")
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, reducedMotion: "reduce" })
  const page = await ctx.newPage()
  await go(page, "/")
  await shot(page, "desktop-home")
  await booked(page)
  await scrollTo(page, "#demo h2", 40)
  await shot(page, "desktop-demo-booked")
  await page.getByRole("radio", { name: "Lead" }).or(page.getByText("Lead", { exact: true })).first().click()
  await page.waitForTimeout(200)
  await shot(page, "desktop-demo-lead")
  // A one-message lead keeps the trace short enough to show next to the phone.
  await go(page, "/")
  await page.getByRole("textbox", { name: "Text the business" }).fill("Kitchen sink is clogged at 200 W Washington St, Phoenix 85003")
  await page.getByRole("button", { name: "Send" }).click()
  await page.locator(".bubble-out").first().waitFor()
  const area = page.locator("li", { hasText: "check_service_area()" }).last()
  await area.locator("summary").click()
  await scrollTo(page, "#demo h2", -330)
  await page.mouse.move(0, 0)
  await shot(page, "desktop-demo-trace")
  await go(page, "/")
  await chip(page, "I smell gas in the kitchen")
  await scrollTo(page, "#demo h2", 40)
  await page.mouse.move(0, 0)
  await shot(page, "desktop-demo-gas")
  await ctx.close()
  // Fresh context: no sandbox threads from the demo above, just the twelve samples.
  const ctx2 = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, reducedMotion: "reduce" })
  const page2 = await ctx2.newPage()
  await dashAndSetup(page2)
  await ctx2.close()
}

async function dashAndSetup(page: Page) {
  await go(page, "/dashboard")
  await page.locator("tbody tr").first().waitFor()
  await shot(page, "desktop-dashboard")
  await page.locator("tbody tr", { hasText: "Rosa Delgado" }).click()
  await page.waitForTimeout(600)
  await scrollTo(page, "#lead-detail", 24)
  await shot(page, "desktop-dashboard-detail")
  await go(page, "/setup")
  await scrollTo(page, "#texting-rules", 24)
  await shot(page, "desktop-setup-rules")
  await scrollTo(page, "#service-area", 24)
  await shot(page, "desktop-setup-map")
}

const phoneCtx: BrowserContextOptions = {
  viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, reducedMotion: "reduce",
  userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
}

async function mobile(browser: Browser) {
  console.log("mobile")
  const ctx = await browser.newContext(phoneCtx)
  const page = await ctx.newPage()
  await go(page, "/")
  await shot(page, "mobile-home")
  await chip(page, "My AC is blowing warm air, 85018")
  await scrollTo(page, "[role=log]", 120)
  await shot(page, "mobile-demo")
  await go(page, "/dashboard")
  await page.locator("tbody tr").first().waitFor()
  await scrollTo(page, "dl", 16)
  await shot(page, "mobile-dashboard")
  await ctx.close()
}

async function compose(browser: Browser) {
  console.log("compose")
  const html = pathToFileURL(path.join(ROOT, "scripts", "cover.html")).href
  const frame = (shot: string, code: string, title: string, sub: string, out: string, url?: string) =>
    ({ mode: "frame", out: path.join(UPWORK, out), w: 1600, h: 1200, q: { shot, code, title, sub, ...(url ? { url } : {}) } })
  const jobs: { mode: string; out: string; w: number; h: number; q?: Record<string, string> }[] = [
    { mode: "cover", out: path.join(OUT, "cover.png"), w: 1600, h: 1200 },
    { mode: "fiverr", out: path.join(OUT, "fiverr.png"), w: 1280, h: 769 },
    { mode: "og", out: path.join(ROOT, "public", "og.png"), w: 1200, h: 630 },
    frame("desktop-demo-booked", "02", "A missed call becomes a booked window in four texts",
      "Price range from the price book, address checked against the service area, three free windows from techs who do that trade.", "02-demo.png"),
    frame("desktop-demo-gas", "03", "Gas, CO, flooding and sewage go straight to a person",
      "Plain rules run before any AI. A match sends a safety text and alerts the on-call tech. The assistant never handles an emergency.", "03-emergency.png"),
    frame("desktop-dashboard", "04", "Every lead, how fast it was answered, and why any were lost",
      "Twelve scripted conversations run through the real engine when the page loads. Nothing on it is typed in by hand.", "04-dashboard.png", "bellpull-instant-lead-reply.vercel.app/dashboard"),
    frame("desktop-demo-trace", "05", "Every step is traced, down to each tool call",
      "The Census geocoder's match, the windows it found and how long each step took. Claude, when it's on, calls the same tools.", "05-trace.png"),
    frame("desktop-setup-rules", "06", "STOP, quiet hours and consent, with the rules cited",
      "Opt-out words from 47 CFR 64.1200, follow-ups held until 8am in the customer's own time zone, A2P 10DLC steps for a real number.", "06-rules.png", "bellpull-instant-lead-reply.vercel.app/setup"),
    { mode: "phones", out: path.join(UPWORK, "07-mobile.png"), w: 1600, h: 1200,
      q: { shots: "mobile-home,mobile-demo,mobile-dashboard", code: "07", title: "Works on a phone",
        sub: "The site, demo and dashboard at 390px: no sideways scrolling, 44px tap targets." } },
  ]
  for (const job of jobs) {
    const ctx = await browser.newContext({ viewport: { width: job.w, height: job.h }, deviceScaleFactor: 1 })
    const page = await ctx.newPage()
    await page.goto(`${html}?${new URLSearchParams({ mode: job.mode, ...(job.q ?? {}) })}`)
    await page.evaluate(() => document.fonts.ready)
    await page.waitForFunction(() => [...document.images].every((i) => i.complete))
    await page.waitForTimeout(500)
    await page.screenshot({ path: job.out })
    await ctx.close()
    console.log("  ✓", path.relative(ROOT, job.out))
  }
  await copyFile(path.join(OUT, "cover.png"), path.join(UPWORK, "01-cover.png"))
}

async function main() {
  const only = process.argv[2]
  await mkdir(OUT, { recursive: true })
  await mkdir(UPWORK, { recursive: true })
  const browser = await chromium.launch()
  if (!only || only === "screens") { await desktop(browser); await mobile(browser) }
  if (!only || only === "compose") await compose(browser)
  await browser.close()
}

main().catch((e) => { console.error(e); process.exit(1) })
