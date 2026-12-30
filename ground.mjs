import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const url = process.env.URL || 'http://localhost:5173'
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const errors = []
// Screen positions of the two taxi links between the terminals on this seed.
const west = 505
const east = 860
const crosses = (path, link) =>
  [...path.matchAll(/[ML]([\d.]+) ([\d.]+)/g)].some(
    ([, x, y]) => Math.abs(x - link) < 15 && y > 260 && y < 345,
  )
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
  page.on('pageerror', (e) => {
    console.error(e)
    errors.push(e.message)
  })
  await page.goto(url + '/?graphics=low&planner=edited&seed=15&build=north,link')
  await page.click('#open-room')
  const n2 = page.locator('.stand:has-text("Gate N2")')
  await n2.waitFor()
  await n2.hover()
  await page.waitForSelector('#taxi-eta')
  const line = page.locator('#ground-trace .line')
  const automatic = await line.getAttribute('d')
  assert(crosses(automatic, east) && !crosses(automatic, west))
  await page.mouse.down()
  for (const [x, y] of [
    [west, 262],
    [west, 354],
    [775, 350],
    [762, 390],
  ])
    await page.mouse.move(x, y, { steps: 3 })
  const sketch = await line.getAttribute('d')
  assert.notEqual(automatic, sketch)
  assert(crosses(sketch, west) && !crosses(sketch, east))
  await page.mouse.up()
  await page.waitForSelector('#clear:has-text("Land · N2")')
  assert.equal(await line.getAttribute('d'), sketch)
  await page.screenshot({ path: '/tmp/taxi-in.jpg', quality: 95 })
  assert.equal(await page.locator('#time').textContent(), '02:00')
  const guest = await browser.newPage({ viewport: { width: 1366, height: 768 } })
  guest.on('pageerror', (e) => {
    console.error(e)
    errors.push(e.message)
  })
  await guest.goto(page.url())
  await guest.waitForSelector('#clear:has-text("Land · N2")')
  assert.equal(await guest.locator('#ground-trace .line').getAttribute('d'), sketch)
  await guest.keyboard.press('1')
  await page.waitForSelector('#type:has-text("Landing")')
  assert.equal(await line.getAttribute('d'), sketch)
  await guest.close()
  await page.waitForSelector('#type:has-text("Gate N2")', { timeout: 37000 })
  await page.locator('.selected div').hover()
  await page.mouse.down()
  for (const [x, y] of [
    [east, 258],
    [east, 346],
    [521, 358],
    [527, 394],
  ])
    await page.mouse.move(x, y, { steps: 2 })
  await page.mouse.up()
  await page.waitForSelector('#reset-taxi')
  await page.screenshot({ path: '/tmp/taxi-out.jpg', quality: 95 })
  assert(crosses(await line.getAttribute('d'), east))
  await page.keyboard.press('x')
  await page.waitForSelector('#reset-taxi', { state: 'hidden' })
  assert(!crosses(await line.getAttribute('d'), east))
  assert.deepEqual(errors, [])
  console.log('Shared traced arrivals, matching turn geometry, traced departures and automatic reset passed')
} finally {
  await browser.close()
}
