import { chromium } from 'playwright'
import { fresh, command, startNextShift } from '../../src/game/game.js'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
  const game = fresh(21),
    p = game.planes[0]
  let socket
  const update = () => socket.send(JSON.stringify({ game, crew: [{ id: 1, selected: p.id }] }))
  await page.routeWebSocket('**/play?*', (ws) => {
    socket = ws
    ws.onMessage((raw) => {
      const { action, id, to } = JSON.parse(raw)
      if (action === 'vote') startNextShift(game, [to])
      else if (['draw', 'taxi'].includes(action)) assert.equal(command(game, id, action, 1, to), undefined)
      else return
      update()
    })
    ws.send(JSON.stringify({ id: 1, code: 'METRO1' }))
    update()
  })
  await page.goto((process.env.URL || 'http://localhost:5173') + '/?graphics=low#METRO1')
  async function drag(x, y) {
    const b = await page.locator('.selected div').boundingBox()
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2)
    await page.mouse.down()
    if (y === 220) await page.mouse.move(420, 265, { steps: 4 })
    await page.mouse.move(x, y, { steps: 6 })
    if (y === 220) assert.match(await page.locator('#sketch .line').getAttribute('d'), / C/)
    await page.mouse.up()
  }
  await page.waitForSelector('.selected')
  await page.screenshot({ path: '/tmp/district.jpg', quality: 94 })
  await drag(220, 220)
  await page.waitForSelector('.route.chosen', { state: 'hidden', timeout: 6000 })
  assert.ok(p.path.length > 1)
  await page.screenshot({ path: '/tmp/drawn.jpg', quality: 94 })
  Object.assign(p, { state: 'At gate', gate: 'B', park: [-1, -3.6], step: 3 })
  update()
  await page.waitForSelector('.selected:has-text("Ready")')
  await page.waitForTimeout(1200)
  await drag(600, 396)
  await page.waitForSelector('#type:has-text("Inner")', { timeout: 6000 })
  assert.ok(p.short)
  Object.assign(game, { phase: 'vote', voteTime: 15, offers: ['north', 'crosswind', 'express'] })
  update()
  await page.waitForSelector('.plan')
  assert.equal(await page.locator('.plan').count(), 3)
  await page.screenshot({ path: '/tmp/board.jpg' })
  await page.click('#express')
  await page.waitForSelector('#shift:has-text("2/2")')
  assert.equal(game.deal, 'express')
  console.log('Route gestures and board passed')
} finally {
  await browser.close()
}
