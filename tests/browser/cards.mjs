import assert from 'node:assert/strict'
import { airfield } from '../../src/airport/airfield.js'
import { center, finalTile } from '../../src/game/airspace.js'
import { events } from '../../src/game/cards/events.js'
import { perks } from '../../src/game/cards/perks.js'
import { strains } from '../../src/game/cards/strains.js'
import { maxLevel } from '../../src/game/effects.js'
import { spawn } from '../../src/game/arrivals.js'
import { browser, drag, errors, scene, stage } from './lab.mjs'
// Every card in the game reaches the page once, and the page keeps up with the
// room: the vote opens, stays, closes, and planes can be steered afterwards.
try {
  const game = scene(7, ['long', 'east', 'south'], { 1: 'solo' })
  const room = await stage(game),
    { page } = room
  const open = () => page.evaluate(() => document.querySelector('dialog').open)
  // A page that arrives after a crash has no earlier state to compare with.
  game.fx = [1, 'crash', [0, 0]]
  await page.reload()
  await page.waitForSelector('#strips [data-rwy]')

  for (const id of Object.keys(perks)) game.perks[id] = maxLevel(id)
  const [ids, twists] = [strains, events].map(Object.keys)
  for (let i = 0; i < Math.max(ids.length, twists.length); i++) {
    game.phase = 'vote'
    game.voteTime = 10
    game.sites = ['wide', 'cargo']
    game.offers = Object.keys(perks).slice(i % 20, (i % 20) + 3)
    game.drawn = { strain: ids[i % ids.length], event: twists[i % twists.length] }
    room.update()
    await page.waitForSelector('dialog[open] .trouble')
    if (!i) {
      for (let n = 0; n < 4; n++) await page.keyboard.press('Escape')
      await page.waitForTimeout(100)
      assert.ok(await open(), 'Escape must not close the vote')
    }
    game.strains[ids[i % ids.length]] = 1 + (i % 3)
    game.event = twists[i % twists.length]
    game.phase = 'live'
    room.update()
    await page.waitForFunction(() => !document.querySelector('dialog').open)
    assert.deepEqual(errors, [], 'after ' + ids[i % ids.length] + ' and ' + game.event)
  }

  // Steer a plane with all of that in force.
  game.event = ''
  game.time = 60
  assert.ok(spawn(game, 1))
  await room.run(1)
  const [p] = game.planes,
    strip = airfield(game).runways[0]
  await drag(page, p.id, [center(finalTile(strip))])
  await page.waitForTimeout(200)
  assert.ok(
    page.sent.some((o) => o.action === 'fly' && !o.error),
    'The drawn line must reach the room',
  )
  assert.deepEqual(errors, [])
  console.log('All strains and events shown. The vote opened and closed each time, and steering worked.')
} finally {
  await browser.close()
}
