import { chromium } from 'playwright'
import { fresh } from '../../src/game/game.js'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
  const errors = []
  page.on('pageerror', (e) => {
    console.error(e)
    errors.push(e)
  })
  let socket
  const send = (seed, deal = '') => {
    const game = fresh(seed)
    game.deal = deal
    socket.send(JSON.stringify({ game, crew: [{ id: 1, selected: 'SK101' }] }))
  }
  await page.routeWebSocket('**/play?*', (ws) => {
    socket = ws
    ws.send(JSON.stringify({ id: 1, code: 'METRO1' }))
    send(21)
  })
  await page.goto((process.env.URL || 'http://localhost:5173') + '/?stats#METRO1')
  await page.waitForSelector('.tag')
  for (const [seed, deal] of [
    [21, ''],
    [14, ''],
    [32, 'cargo'],
    [21, 'casino'],
  ]) {
    send(seed, deal)
    await page.waitForFunction(() => document.querySelector('output')?.textContent.includes('draws'), null, {
      timeout: 6000,
    })
    await page.waitForTimeout(600)
    await page.screenshot({ path: '/tmp/zone' + seed + deal + '.jpg', quality: 94 })
    console.log(seed, deal, await page.locator('output').textContent())
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
