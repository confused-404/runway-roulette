import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const url = process.env.URL || 'http://localhost:5182'
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const errors = []
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
  page.on('pageerror', (e) => {
    console.error(e)
    errors.push(e.message)
  })
  await page.goto(url + '/?planner=river&seed=19&graphics=low')
  await page.waitForSelector('.strip-label:has-text("27R")')
  await page.waitForSelector('.warning:has-text("Closed")')
  await page.screenshot({ path: '/tmp/river-plan.jpg', quality: 95 })
  await page.click('#open-room')
  await page.waitForSelector('#strips button.chosen:has-text("27R")')
  await page.waitForSelector('#clear:enabled')
  await page.keyboard.press('1')
  await page.waitForSelector('#hold:has-text("Go around")')
  await page.keyboard.press('2')
  await page.waitForSelector('#type:has-text("Going around")')
  await page.screenshot({ path: '/tmp/around.jpg', quality: 95 })
  await page.waitForSelector('#type:has-text("Holding")')
  await page.waitForSelector('.stand:has-text("Gate A")')
  await page.keyboard.press('r')
  await page.waitForSelector('#strips .chosen:has-text("27L")')
  await page.keyboard.press('1')
  await page.waitForSelector('#type:has-text("Landing")')
  assert.deepEqual(errors, [])
  console.log('River approach, go-around, rejoin and change of runway passed')
} finally {
  await browser.close()
}
