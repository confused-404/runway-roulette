import assert from 'node:assert/strict'
import { browser, errors, scene } from './lab.mjs'
import { airfield, standBy } from '../../src/airport/airfield.js'
const game = scene(
  22,
  ['cargo', 'sorting', 'maintenance', 'deice', 'wide', 'long', 'east', 'parallel', 'south', 'north', 'link'],
  { 1: 'solo' },
)
const plan = airfield(game)
function parked(i, gate, step, freighter = false) {
  return {
    age: 0,
    fuel: 50,
    id: ['A103', 'FL118', 'BJ135', 'MC152', 'SK169'][i],
    slot: i,
    kind: freighter ? 4 : i === 1 ? 1 : i === 2 ? 2 : 0,
    freighter,
    state: 'At gate',
    gate,
    park: standBy(plan, gate).at,
    step,
    due: 60,
    clock: 60,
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
const url = process.env.URL || 'http://localhost:5173'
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
    assert.ok(parseInt(stats) <= 24)
  }
  await page.waitForSelector('output:has-text("draws")')
  await shot('ramp-overview')
  await page.mouse.move(750, 356)
  await page.mouse.wheel(0, -1290)
  await shot('ramp-zoom')
  const p = game.planes[0]
  delete p.remaining
  const pad = plan.facilities.find((f) => f.kind === 'deice').at
  Object.assign(p, { state: 'Taxiing', out: true, track: [pad, pad], travel: 1, age: 0.5, pause: 2 })
  update()
  await page.waitForSelector('#type:has-text("De-ice")')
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
