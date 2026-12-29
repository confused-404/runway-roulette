import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const base = process.env.URL || 'http://localhost:5182'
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
  await page.waitForSelector('#shift:has-text("1/2")')
  await page.waitForSelector('.stand:has-text("Gate K1")')
  await shot('gateway-live')
  await click('.stand:has-text("Gate K1")')
  await page.waitForSelector('#type:has-text("Landing")')
  await page.waitForSelector('#type:has-text("Gate K1")', { timeout: 45000 })
  await shot('gateway-parked')
  assert.deepEqual(errors, [])
  console.log('Metro gateway passed')
} finally {
  await browser.close()
}
