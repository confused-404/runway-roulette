import assert from 'node:assert/strict'
import { center } from '../../src/game/airspace.js'
import { holding, lineTo } from '../helper.js'
import { browser, drag, errors, scene, stage } from './lab.mjs'

// Lines through the air: landing, circling, refusals, warnings and a crash.
try {
  const game = scene(21, [], { 1: 'solo' })
  const p = holding(game, 'FL1', [4, -1], { fuel: 300 })
  const { page, run, update } = await stage(game)
  await page.waitForSelector('.tag:has-text("FL1")')
  const line = lineTo(game, p)
  await drag(page, 'FL1', line.path.map(center), { release: false })
  await page.waitForSelector('#toast:has-text("Release to land on 09")')
  assert.equal(await page.locator('.tile.final.chosen').count(), 1)
  assert.ok((await page.locator('.tile.drawn').count()) > 2)
  await page.screenshot({ path: '/tmp/drawing.jpg', quality: 94 })
  await page.mouse.up()
  await page.waitForSelector('.tag:has-text("Landing")')
  assert.deepEqual(page.sent.at(-1).to, line)
  await page.waitForSelector('.tile', { state: 'detached' })
  await page.waitForSelector('#lines path', { state: 'attached' })
  // Break it off, then draw to an empty place.
  await run(0.5)
  await page.keyboard.press('2')
  await page.waitForSelector('.tag:has-text("Going around")')
  await run(12, () => p.state === 'Holding')
  await drag(page, 'FL1', [p.orbit, [p.orbit[0] + 1, p.orbit[1]]].map(center), { release: false })
  await page.waitForSelector('#toast:has-text("Release to circle here")')
  await page.mouse.up()
  await run(0.2)
  assert.equal(p.state, 'Flying')
  // Two lines that cross: allowed, then a warning, then a crash.
  game.planes = []
  const row = [-3, -2, -1, 0, 1, 2, 3].map((q) => [q, -2])
  holding(game, 'AA1', row[0], { fuel: 300 })
  holding(game, 'BB2', row.at(-1), { fuel: 300 })
  update()
  await page.waitForSelector('.tag:has-text("BB2")')
  await drag(page, 'AA1', row.map(center))
  await drag(page, 'BB2', row.toReversed().map(center))
  await run(0.2)
  assert.deepEqual(
    game.planes.map((q) => q.state),
    ['Flying', 'Flying'],
  )
  assert.equal(await page.locator('.mark.crash').count(), 0)
  for (let i = 0; i < 90 && !(await page.locator('.mark.crash').count()); i++) await run(0.1)
  await page.waitForSelector('.tag.danger')
  await page.screenshot({ path: '/tmp/warning.jpg', quality: 94 })
  await run(5, (s) => s.lives < 3)
  assert.equal(game.lives, 2)
  await run(0.4)
  await page.screenshot({ path: '/tmp/crash.jpg', quality: 94 })
  await page.waitForSelector('#toast:has-text("crashed")')
  assert.deepEqual(errors, [])
  console.log('Lines, warnings and a crash passed')
} finally {
  await browser.close()
}
