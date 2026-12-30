import assert from 'node:assert/strict'
import { browser, errors, open, play, roleIn, start, until, url } from './lab.mjs'

// Two players in a real room: names, ready, votes, jobs, pointers, zoom, pause
// and a plane that both of them handle.
try {
  const page = await open(url + '/?graphics=low&seed=21&stats', { name: 'Ada <b>' })
  await page.click('#create')
  await page.waitForSelector('.seat:has-text("Ada <b> (you)")')
  const friend = await open(page.url(), { width: 1920, height: 1080, name: 'Bo' })
  await page.waitForSelector('.seat:has-text("Bo")')
  await friend.fill('#my-name', 'Bobby')
  await page.waitForSelector('.seat:has-text("Bobby")')
  await page.click('#ready')
  await friend.waitForSelector('.seat.ready:has-text("Ada")')
  assert.equal(page.game.phase, 'lobby')
  await page.click('#ready')
  await start(page, friend)
  assert.deepEqual([roleIn(page).name, roleIn(friend).name].sort(), ['Air', 'Ground'])
  await page.waitForSelector('#job:has-text("' + roleIn(page).name + '")')
  const stats = await page.locator('output').textContent()
  console.log(stats)
  assert.ok(parseInt(stats) < 32)

  const width = (p) => p.locator('.tag.selected').evaluate((el) => el.offsetWidth)
  const before = await width(page),
    other = await width(friend)
  await page.mouse.move(680, 380)
  await page.mouse.wheel(0, -300)
  await page.waitForFunction((w) => document.querySelector('.tag.selected').offsetWidth > w, before)
  assert.equal(await width(friend), other)
  // A pointer over gate B shows over gate B on the other screen too.
  const middle = (p) =>
    p.evaluate(() => {
      const el = [...document.querySelectorAll('.stand')].find((e) => e.textContent.includes('Gate B'))
      const { x, y, width, height } = el.getBoundingClientRect()
      return [x + width / 2, y + height / 2]
    })
  await page.mouse.move(...(await middle(page)))
  await friend.waitForFunction(
    ([x, y]) => {
      const el = document.querySelector('.peer')
      if (!el) return false
      const mat = new DOMMatrix(getComputedStyle(el).transform)
      return Math.hypot(mat.e - x, mat.f - y) < 8
    },
    await middle(friend),
  )
  await friend.waitForSelector('.peer:has-text("Ada <b>")')
  await page.mouse.dblclick(1100, 600)
  await page.waitForFunction((w) => document.querySelector('.tag.selected').offsetWidth === w, before)

  await friend.click('#pause')
  await page.waitForSelector('#resume')
  await page.click('#resume')
  await until(page, (s) => s.phase === 'live')
  // Each player does only their own job, with the mouse.
  const [air, ground] = roleIn(page).name === 'Air' ? [page, friend] : [friend, page]
  const flying = ['fly', 'hold', 'launch', 'divert']
  for (const end = Date.now() + 45000; Date.now() < end && !page.game.planes.some((p) => p.gate);)
    await Promise.all([
      play(air, (action) => flying.includes(action)),
      play(ground, (action) => !flying.includes(action)),
      page.waitForTimeout(150),
    ])
  assert.ok(page.game.planes.some((p) => p.gate))
  // Trucks come by themselves with two players.
  await until(page, (s) => s.planes.some((p) => p.remaining))
  assert.deepEqual(errors, [])
  console.log('Browser co-op passed')
} finally {
  await browser.close()
}
