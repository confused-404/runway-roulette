import assert from 'node:assert/strict'
import { airfield, standBy } from '../../src/airport/airfield.js'
import { center, wayOut } from '../../src/game/airspace.js'
import { facing, position } from '../../src/game/flight.js'
import { network } from '../../src/game/trucks.js'
import { holding, parked, standing } from '../helper.js'
import { browser, drag, errors, scene, stage } from './lab.mjs'

// The three jobs that only exist with more players, each on its own screen.
const five = { 1: 'arrivals', 2: 'departures', 3: 'ground', 4: 'ramp', 5: 'vehicles' },
  crew = [1, 2, 3, 4, 5],
  build = ['parallel', 'south', 'north'],
  low = { height: 0.3 }
async function ramp() {
  const game = scene(21, build, five),
    p = standing(game, 'FL1', [6, -1.6])
  const { page, run, update } = await stage(game, { me: 4, crew })
  await page.waitForSelector('.tag.wanted:has-text("Needs a gate")')
  await drag(page, 'FL1', [standBy(airfield(game), 'B').at], low)
  await run(0.2)
  assert.equal(p.goal, 'B')
  // A click on the gate does the same.
  await page.click('.stand:has-text("Gate C")')
  await run(0.1)
  assert.equal(p.goal, 'C')
  game.planes = []
  const q = parked(game, 'FL2', 'B')
  update()
  await page.waitForSelector('.tag.wanted:has-text("FL2")')
  await page.click('.tag:has-text("FL2") div', { force: true })
  await page.click('#clear:has-text("Order bags")')
  assert.equal(q.called, true)
  Object.assign(q, { step: 3, called: undefined })
  update()
  await page.click('#clear:has-text("Push back")')
  await run(0.2)
  assert.equal(q.state, 'Taxiing')
  await page.close()
}
async function vehicles() {
  const game = scene(21, build, five),
    p = parked(game, 'FL1', 'C', { called: true, due: 300 })
  const { page, run } = await stage(game, { me: 5, crew })
  await page.waitForSelector('.truck[data-id="bags1"].wanted')
  assert.equal(await page.locator('.truck').count(), game.trucks.length)
  const net = network(airfield(game))
  await drag(page, 'bags1', [net.bays.get('C')], { ...low, release: false })
  await page.waitForSelector('#toast:has-text("Release for gate C")')
  await page.mouse.up()
  await run(1)
  await page.screenshot({ path: '/tmp/vehicles.jpg', quality: 95 })
  await run(15, () => p.remaining)
  assert.ok(p.remaining)
  await page.waitForSelector('.truck:has-text("busy")')
  await page.close()
}
async function departures() {
  const game = scene(21, build, five),
    p = holding(game, 'FL1', [3, 0], { out: true, side: 'south' })
  const { page, run } = await stage(game, { me: 2, crew })
  await page.waitForSelector('.tag.wanted:has-text("Out: south")')
  const [x, , z] = position(p),
    path = wayOut(game, [x, z], 'south', facing(p))
  await drag(page, 'FL1', path.map(center), { release: false })
  await page.waitForSelector('#toast:has-text("leave by the south")')
  await page.mouse.up()
  await run(0.2)
  assert.equal(p.leave, 'south')
  await page.close()
}
try {
  await Promise.all([ramp(), vehicles(), departures()])
  assert.deepEqual(errors, [])
  console.log('Ramp, vehicles and departures passed')
} finally {
  await browser.close()
}
