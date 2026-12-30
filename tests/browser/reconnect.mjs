import assert from 'node:assert/strict'
import { chromium } from 'playwright'
const url = process.env.URL || 'http://localhost:5173'
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(url + '/?planner=hub&seed=19&shifts=4&graphics=low')
  await page.click('#open-room')
  await page.waitForSelector('.selected:has-text("SK101")')
  await page.keyboard.press('ArrowRight')
  await page.waitForSelector('.selected:has-text("FL118")')
  await page.click('[data-rwy="20"]')
  await page.waitForSelector('[data-rwy="20"].chosen')
  await page.keyboard.press('2')
  await page.waitForSelector('.selected:has-text("Holding")')
  const invite = page.url()
  assert.ok(!invite.includes('resume'))
  await page.reload()
  await page.waitForSelector('.selected:has-text("FL118"):has-text("Holding")')
  await page.waitForSelector('[data-rwy="20"].chosen')
  assert.equal(await page.locator('#shift').innerText(), 'Shift 1/4')
  assert.equal(await page.locator('#count').innerText(), '1/5')
  assert.equal(invite, page.url())
  await page.click('#team')
  await page.waitForSelector('#roster:has-text("P1 (you)")')
  await page.click('#new')
  await page.waitForSelector('#create')
  await page.goto(invite)
  await page.reload()
  await page.waitForSelector('dialog:has-text("Room not found")')
  assert.deepEqual(errors, [])
  console.log(
    'Reload restored controller, flight, runway, holding state and shift configuration. Deliberate last exit closed room.',
  )
} finally {
  await browser.close()
}
