import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const base = process.env.URL || 'http://localhost:5173'
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const errors = []
try {
  const page = await browser.newPage({ viewport: { width: 1536, height: 864 } })
  page.on('pageerror', (e) => {
    console.error(e)
    errors.push(e.message)
  })
  const click = (selector) => page.locator(selector).click()
  const shot = async (name) => {
    await page.mouse.move(1492, 834)
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
    )
    await page.screenshot({ path: '/tmp/' + name + '.jpg', quality: 94 })
    console.log(name, await page.locator('output').innerText())
  }
  await page.goto(base + '/?planner=metropolis&seed=12&stats')
  await page.waitForSelector('.stand-label:has-text("K4")')
  await shot('gateway')
  await click('[data-work=district]')
  await shot('gateway-remove')
  await click('#cancel-project')
  const seed = page.locator('#seed')
  await seed.fill('13')
  await seed.press('Tab')
  await shot('gateway-north')
  await click('#open-room')
  await page.click('#ready')
  await page.waitForSelector('dialog:not(.reveal) .offers')
  await page.click('[data-vote=site] button')
  await page.click('[data-vote=vote] button')
  await page.waitForSelector('dialog:not([open])', { state: 'attached', timeout: 15000 })
  await page.waitForSelector('.stand:has-text("K1")')
  await shot('gateway-live')
  assert.deepEqual(errors, [])
  console.log('Metro gateway passed')
} finally {
  await browser.close()
}
