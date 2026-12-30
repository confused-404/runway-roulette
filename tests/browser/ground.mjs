import assert from 'node:assert/strict'
import { airfield, standBy } from '../../src/airport/airfield.js'
import { nodesOf } from '../../src/game/taxiing.js'
import { parked, standing } from '../helper.js'
import { browser, drag, errors, scene, stage } from './lab.mjs'

// Taxi routes: to a gate, a stop, a bump, and out to a runway for takeoff.
const low = { height: 0.3 }
try {
  const game = scene(15, ['north', 'link'], { 1: 'solo' })
  const plan = airfield(game),
    to = standBy(plan, 'N2').at
  nodesOf(plan.graph)
  const p = standing(game, 'FL1', [6, -1.6], { landed: 0 })
  const { page, run, update } = await stage(game)
  await page.waitForSelector('.tag.wanted:has-text("Needs a route")')
  // The long way around the terminal.
  await drag(page, 'FL1', [[0, -1.6], [-9.18, -1.6], [-9.18, -6.72], to], { ...low, release: false })
  await page.waitForSelector('#toast:has-text("Release for gate N2")')
  await page.screenshot({ path: '/tmp/taxi-in.jpg', quality: 95 })
  await page.mouse.up()
  await run(1)
  assert.equal(p.state, 'Taxiing')
  assert.ok(p.track.some(([x]) => x < -9))
  await page.keyboard.press('2')
  await page.waitForSelector('.tag:has-text("Stopped")')
  const at = p.age
  await run(0.5)
  assert.equal(p.age, at)
  await page.keyboard.press('2')
  await run(15, () => p.state === 'At gate')
  assert.equal(p.gate, 'N2')
  // Too small a gate is refused while drawing.
  const big = standing(game, 'HV2', [6, -1.6], { kind: 4 })
  update()
  await page.waitForSelector('.tag:has-text("HV2")')
  await drag(page, 'HV2', [standBy(plan, 'B').at], { ...low, release: false })
  await page.waitForSelector('#sketch.blocked', { state: 'attached' })
  await page.waitForSelector('#toast:has-text("too small"), #toast:has-text("too narrow")')
  await page.mouse.up()
  assert.equal(big.gate, undefined)
  // Out again, and off.
  game.planes = [p]
  p.step = 3
  delete p.remaining
  update()
  await drag(
    page,
    'FL1',
    [
      [9.43, -6.72],
      [9.43, -1.6],
      [-8.45, -1.6],
      [-8, 0.65],
    ],
    { ...low, release: false },
  )
  await page.waitForSelector('#toast:has-text("Release for runway 09")')
  await page.mouse.up()
  await run(20, () => p.entry && p.age >= p.travel)
  await page.waitForSelector('.tag.wanted:has-text("Ready for takeoff")')
  await page.keyboard.press('1')
  await run(0.3)
  assert.equal(p.state, 'Departing')
  // Two that touch are stuck, and nobody loses a life.
  game.planes = []
  standing(game, 'AA1', [0, -1.6])
  standing(game, 'BB2', [0.5, -1.6])
  parked(game, 'CC3', 'A')
  await run(0.5)
  await page.waitForSelector('.tag:has-text("Stuck")')
  assert.equal(game.lives, 3)
  assert.equal(game.stats.bumps, 1)
  await page.screenshot({ path: '/tmp/bump.jpg', quality: 95 })
  assert.deepEqual(errors, [])
  console.log('Taxi routes, stopping, refusals, takeoff and a bump passed')
} finally {
  await browser.close()
}
