import assert from 'node:assert/strict'
import { center } from '../../src/game/airspace.js'
import { lineTo } from '../helper.js'
import { browser, drag, errors, open, start, until, url } from './lab.mjs'

// A real room with runways that point west: draw a landing, break it off.
try {
  const page = await open(url + '/?planner=river&seed=19&graphics=low')
  await page.waitForSelector('.strip-label:has-text("27R")')
  await page.waitForSelector('.warning:has-text("Closed")')
  await page.screenshot({ path: '/tmp/river-plan.jpg', quality: 95 })
  await page.click('#open-room')
  await page.waitForSelector('#ready')
  await start(page)
  await until(page, (s) => s.planes[0].state === 'Holding')
  const { id } = page.game.planes[0],
    line = lineTo(page.game, page.game.planes[0])
  await drag(page, id, line.path.map(center))
  await until(page, (s) => s.planes.find((p) => p.id === id).state === 'Landing')
  await page.click('#hold:has-text("Go around")')
  await page.waitForSelector('#type:has-text("Going around")')
  await page.screenshot({ path: '/tmp/around.jpg', quality: 95 })
  await until(page, (s) => s.planes.find((p) => p.id === id).state === 'Holding')
  assert.deepEqual(errors, [])
  console.log('River approach and go-around passed')
} finally {
  await browser.close()
}
