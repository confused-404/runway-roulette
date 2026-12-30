import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { fresh } from '../../src/game/game.js'
import { airfield, standBy } from '../../src/airport/airfield.js'
import { dispatchPlan, taxiSnapshot } from '../../src/game/movement.js'
const game = fresh(22, [
  'cargo',
  'sorting',
  'maintenance',
  'deice',
  'wide',
  'long',
  'east',
  'parallel',
  'south',
  'north',
  'link',
])
const plan = airfield(game)
function parked(i, gate, step, freighter = false) {
  return {
    ...game.planes[0],
    id: ['A103', 'FL118', 'BJ135', 'MC152', 'SK169'][i],
    slot: i,
    kind: freighter ? 4 : i === 1 ? 1 : i === 2 ? 2 : 0,
    freighter,
    state: 'At gate',
    gate,
    park: standBy(plan, gate).at,
    step,
    remaining: 1.5,
    duration: 3,
  }
}
game.planes = [
  parked(0, 'A', 0),
  parked(1, 'B', 1),
  parked(2, 'C', 2),
  parked(3, 'D', 0, true),
  parked(4, 'E', 1),
]
game.phase = 'live'
const url = process.env.URL || 'http://localhost:5173'
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const errors = []
try {
  const page = await browser.newPage({ viewport: { width: 1536, height: 864 } })
  let socket
  const update = () => socket.send(JSON.stringify({ game, crew: [{ id: 1, selected: game.planes[0].id }] }))
  page.on('pageerror', (e) => {
    console.error(e)
    errors.push(e.message)
  })
  await page.routeWebSocket('**/play?*', (ws) => {
    socket = ws
    ws.send(JSON.stringify({ id: 1, code: 'RAMP01' }))
    update()
  })
  await page.goto(url + '/?stats#RAMP01')
  await page.waitForSelector('.tag.selected')
  async function shot(name) {
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
    )
    await page.screenshot({ path: '/tmp/' + name + '.jpg', quality: 95 })
    const stats = await page.locator('output').innerText()
    console.log(name, stats)
    assert.ok(parseInt(stats) <= 20)
  }
  await page.waitForSelector('output:has-text("draws")')
  await shot('ramp-overview')
  await page.mouse.move(750, 356)
  await page.mouse.wheel(0, -1290)
  await shot('ramp-zoom')
  const p = game.planes[0]
  const travel = dispatchPlan(game, p, false, p.gate)
  delete p.remaining
  Object.assign(p, taxiSnapshot(travel), {
    state: 'Departing',
    duration: travel.taxiTime + travel.dwell + 4,
    age: 0,
  })
  const { treating } = await import('../../src/game/movement.js')
  while (p.age < p.duration && treating(p) < 1) p.age += 0.05
  assert.ok(treating(p) > 0)
  p.age += 1
  update()
  await page.waitForSelector('#type:has-text("De-icing")')
  await page.mouse.move(450, 400)
  await page.mouse.down()
  await page.mouse.move(1410, 400, { steps: 3 })
  await page.mouse.up()
  await page.waitForTimeout(700)
  await shot('ramp-spray')
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
