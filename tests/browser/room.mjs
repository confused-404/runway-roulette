import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const errors = []
async function open(url, width, height, room) {
  const p = await browser.newPage({ viewport: { width, height } })
  p.setDefaultTimeout(30000)
  p.on('console', (msg) => {
    if (msg.type() === 'error' && msg.text().includes('Shader Error')) errors.push(msg.text())
  })
  p.on('pageerror', (e) => errors.push(e))
  await p.goto(url)
  if (room) {
    await p.fill('input[aria-label="Room code"]', room)
    await p.click('form button')
  } else if (!new URL(url).hash) await p.click('#create')
  await p.waitForSelector('.tag')
  return p
}
try {
  const url = new URL(process.env.URL || 'http://localhost:5173')
  if (!url.searchParams.has('graphics')) url.searchParams.set('graphics', 'low')
  url.searchParams.set('stats', '')
  const page = await open(url.href, 1366, 768)
  await page.waitForTimeout(600)
  const stats = await page.locator('output').textContent()
  console.log(stats)
  assert.ok(parseInt(stats) < 30)
  await page.screenshot({ path: '/tmp/view.jpg' })
  const friend = await open(url.href, 1920, 1080, new URL(page.url()).hash.slice(1))
  await friend.screenshot({ path: '/tmp/desktop.jpg' })
  const tagWidth = (p) => p.locator('.selected').evaluate((el) => el.offsetWidth)
  const before = await tagWidth(page),
    other = await tagWidth(friend)
  await page.mouse.move(680, 380)
  await page.mouse.wheel(0, -300)
  await page.waitForFunction((w) => document.querySelector('.selected').offsetWidth > w, before)
  assert.equal(await tagWidth(friend), other)
  // Point at Gate B while zoomed. Its projected location should match on the other screen.
  const gate = '.stand:has-text("Gate B")'
  await page.locator(gate).hover()
  const dest = await friend.locator(gate).boundingBox()
  await friend.waitForFunction(({ x, y, width, height }) => {
    const el = document.querySelector('.peer')
    if (!el) return false
    const mat = new DOMMatrix(getComputedStyle(el).transform)
    return Math.hypot(mat.e - x - width / 2, mat.f - y - height / 2) < 8
  }, dest)
  await page.mouse.dblclick(680, 380)
  await page.waitForFunction((w) => document.querySelector('.selected').offsetWidth === w, before)
  await friend.keyboard.press('ArrowRight')
  await friend.waitForSelector('.selected:has-text("FL118")')
  await friend.waitForSelector('.peer:has-text("P1")')
  await page.click('#team')
  await page.click('[data-pass="2"]')
  await friend.waitForSelector('.selected:has-text("P2")')
  await page.click('#clear')
  await friend.click('.route:has-text("North")')
  await friend.click('.stand:has-text("Gate B")')
  await page.waitForSelector('.tag:has-text("Landing")')
  // Flight tags move continuously, so Playwright cannot wait for a stable box.
  await page.locator('.tag:has-text("FL118") div').click({ force: true })
  await page.waitForSelector('.selected:has-text("FL118")')
  await page.keyboard.press('2')
  await friend.waitForSelector('.tag:has-text("Holding")')
  await friend.click('#pause')
  await page.waitForSelector('#resume')
  await page.click('#resume')
  await page.waitForSelector('.tag:has-text("Bags")')
  await page.screenshot({ path: '/tmp/gate.jpg' })
  await page.click('.tag:has-text("Bags") div')
  for (const [controller, next] of [
    [page, 'Fuel'],
    [friend, 'Tug'],
    [page, 'Ready'],
  ]) {
    await controller.click('#clear')
    await friend.waitForSelector('.selected:has-text("' + next + '")')
    await page.waitForSelector('.selected:has-text("' + next + '")')
  }
  await page.click('#clear')
  await friend.waitForSelector('.tag:has-text("Departing")')
  assert.deepEqual(errors, [])
  console.log('Browser co-op passed')
} finally {
  await browser.close()
}
