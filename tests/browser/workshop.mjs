import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { blueprint } from '../../src/airport/blueprints.js'
const url = process.env.URL || 'http://localhost:5173'
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const errors = []
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const monitor = (p) => {
    p.on('pageerror', (e) => {
      console.error(e)
      errors.push(e.message)
    })
    p.on('console', (msg) => {
      if (msg.type() === 'error') console.error(msg.text())
    })
  }
  monitor(page)
  const click = (sel) => page.locator(sel).click()
  const shot = async (name) => {
    await page.waitForFunction(() => !!document.querySelector('.annotation'))
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
    )
    await page.screenshot({ path: '/tmp/' + name + '.jpg', quality: 95 })
    console.log(name)
  }
  await page.goto(url + '/?planner=hub&seed=21')
  await shot('hub')
  assert.equal(await page.locator('.stand-label').count(), 8)
  await click('[data-layer=land]')
  await shot('parcels')
  await click('[data-layer=air]')
  await shot('airspace')
  await click('[data-layer=field]')
  await page.setViewportSize({ width: 1366, height: 768 })
  await click('[data-work=cargo]')
  await shot('cargo')
  assert.ok(await page.locator('#open-room').isDisabled())
  await click('#apply-project')
  assert.match(await page.locator('#count-plan').textContent(), /9 gates/)
  await click('[data-work=south]')
  assert.match(await page.locator('#detail-plan').textContent(), /Also removes/)
  await click('#apply-project')
  assert.match(await page.locator('#count-plan').textContent(), /6 gates/)
  await click('#undo')
  assert.match(await page.locator('#count-plan').textContent(), /9 gates/)
  await page.selectOption('#preset', 'winter')
  await shot('winter')
  await page.selectOption('#preset', 'city')
  await click('[data-layer=air]')
  await shot('squeeze')
  await click('#generate')
  const generated = new URL(page.url()).searchParams
  assert.deepEqual(generated.get('build').split(','), blueprint(+generated.get('seed'), 'custom'))
  await click('#back-lobby')
  await click('#workshop-button')
  await page.selectOption('#preset', 'starter')
  await click('[data-work=north]')
  await click('#apply-project')
  await click('[data-tab=Runways]')
  await click('[data-work=parallel]')
  await click('#apply-project')
  await click('[data-shifts="4"]')
  await page.reload()
  await page.waitForSelector('.annotation')
  assert.match(await page.locator('#count-plan').textContent(), /5 gates/)
  await click('#open-room')
  await page.waitForSelector('#ready')
  assert.match(page.url(), /\/#\w{6}$/)
  assert.equal(await page.locator('#strips [data-rwy]').count(), 2)
  const guest = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  monitor(guest)
  await guest.goto(page.url())
  await guest.waitForSelector('#count:has-text("2/5")')
  assert.equal(await guest.locator('#strips [data-rwy]').count(), 2)
  await click('#ready')
  await guest.click('#ready')
  for (const p of [page, guest]) {
    await p.waitForSelector('dialog:not(.reveal) .offers', { timeout: 15000 })
    await p.click('[data-vote=site] button')
    await p.click('[data-vote=vote] button')
  }
  await page.waitForSelector('.cast')
  await page.waitForSelector('dialog:not([open])', { state: 'attached', timeout: 15000 })
  await page.waitForSelector('#shift:has-text("1/4")')
  await click('#inspect')
  await page.waitForSelector('#live-key')
  await click('#inspect')
  await shot('live-air')
  await click('#inspect')
  await page.waitForSelector('#live-key', { state: 'hidden' })
  assert.deepEqual(errors, [])
  console.log('Workshop layout, previews, undo, seed generation, sharing and start passed')
} finally {
  await browser.close()
}
