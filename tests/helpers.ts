import { expect, type Page } from "@playwright/test"

export const phone = (page: Page) => page.getByRole("log", { name: "Conversation on the customer's phone" })
export const lastReply = (page: Page) => phone(page).locator(".bubble-out").last()

export async function chip(page: Page, text: string) {
  const before = await page.locator(".bubble-out").count()
  await page.getByRole("button", { name: text, exact: true }).click()
  await expect(page.locator(".bubble-out")).toHaveCount(before + 1, { timeout: 15_000 })
}

export async function noSidewaysScroll(page: Page) {
  const [sw, cw] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth])
  expect(sw, "page scrolls sideways").toBeLessThanOrEqual(cw)
}

/** Buttons, form controls and stand-alone links must be at least 44px tall; links inside sentences are exempt. */
export async function tapTargets(page: Page) {
  const small = await page.locator("body").evaluate((root) => {
    const out: string[] = []
    for (const el of root.querySelectorAll<HTMLElement>("button, a, input:not([type=hidden]):not([type=checkbox]), select, textarea, [role=combobox], [role=button]")) {
      const r = el.getBoundingClientRect()
      if (!r.width || !r.height) continue
      if (getComputedStyle(el).visibility === "hidden" || el.closest(".p-hidden-accessible, [aria-hidden=true]")) continue
      if (el.tagName === "A" && el.closest("p, li, td, dd, figcaption")) continue
      if (el.tagName === "SUMMARY") continue
      if (el.classList.contains("sr-only")) continue
      if (r.height < 44 - 0.5) out.push(`${el.tagName.toLowerCase()} "${(el.innerText || el.getAttribute("aria-label") || el.id).slice(0, 40)}" ${Math.round(r.width)}x${Math.round(r.height)}`)
    }
    return out
  })
  expect(small, "tap targets under 44px").toEqual([])
}
