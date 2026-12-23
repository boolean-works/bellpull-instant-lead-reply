import { expect, test } from "@playwright/test"
import { chip, lastReply, noSidewaysScroll, tapTargets } from "./helpers"

for (const width of [360, 390]) {
  for (const path of ["/", "/dashboard", "/setup"]) {
    test(`${path} at ${width}px: no sideways scroll, 44px targets`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 })
      await page.goto(path)
      await page.waitForLoadState("networkidle")
      await noSidewaysScroll(page)
      await tapTargets(page)
    })
  }
}

test("demo works on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto("/#demo")
  await chip(page, "My AC is blowing warm air, 85018")
  await expect(lastReply(page)).toContainText("AC not cooling: usually $99-$950")
  await noSidewaysScroll(page)
  await tapTargets(page)
})
