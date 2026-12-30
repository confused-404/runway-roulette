import assert from 'node:assert/strict'
import { browser, errors, open, start, until, url } from './lab.mjs'
try {
  const page = await open(url + '/?planner=hub&seed=19&shifts=4&graphics=low', { name: 'Ada' })
  await page.click('#open-room')
  await page.waitForSelector('#ready')
  await start(page)
  const id = page.game.planes[1].id
  await page.keyboard.press('ArrowRight')
  await page.waitForSelector('.tag.selected:has-text("' + id + '")')
  const invite = page.url()
  assert.ok(!invite.includes('resume'))
  await page.reload()
  await page.waitForSelector('.tag.selected:has-text("' + id + '"), .edge.selected:has-text("' + id + '")')
  await until(page, (s) => s.phase === 'live' && s.crew.length === 1)
  assert.equal(page.crew[0].name, 'Ada')
  assert.equal(await page.locator('#shift').innerText(), 'Shift 1/4')
  assert.equal(await page.locator('#count').innerText(), '1/5')
  await page.waitForSelector('#job:has-text("Tower")')
  assert.equal(invite, page.url())
  await page.click('#team')
  await page.waitForSelector('#roster:has-text("Ada (you)")')
  await page.click('#new')
  await page.waitForSelector('#create')
  await page.goto(invite)
  await page.reload()
  await page.waitForSelector('dialog:has-text("Room not found")')
  assert.deepEqual(errors, [])
  console.log('Reload restored name, job, flight and shift. Leaving closed the room.')
} finally {
  await browser.close()
}
