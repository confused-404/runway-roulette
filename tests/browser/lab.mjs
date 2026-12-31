import { chromium } from 'playwright'
import { airfield } from '../../src/airport/airfield.js'
import { center } from '../../src/game/airspace.js'
import { loop, position } from '../../src/game/flight.js'
import { command, tick } from '../../src/game/game.js'
import { beginShift, fresh } from '../../src/game/shifts.js'
import { dispatch } from '../../src/game/simulation.js'
import { nodesOf } from '../../src/game/taxiing.js'
import { fleet, network } from '../../src/game/trucks.js'
import { roles } from '../../src/game/roles.js'

// Shared by the browser scripts: pages in a real room, and a mouse that draws
// on the map. It works out where a place on the map is on the screen from the
// matrix of the airspace grid.
export const url = process.env.URL || 'http://localhost:5173'
export const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
export const errors = []
export async function open(address = url + '/?graphics=low', { width = 1366, height = 768, name } = {}) {
  const context = await browser.newContext({ viewport: { width, height } })
  const page = await context.newPage()
  page.setDefaultTimeout(20000)
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('websocket', (ws) =>
    ws.on('framesent', ({ payload }) => (page.sentLog ??= []).push(JSON.parse(payload))),
  )
  page.on('websocket', (ws) =>
    ws.on('framereceived', ({ payload }) => {
      const data = JSON.parse(payload)
      if (data.id) page.me = data.id
      if (data.game) Object.assign(page, { game: data.game, crew: data.crew, got: performance.now() })
      if (data.error) (page.refused ??= []).push(data.error)
    }),
  )
  if (name) await page.addInitScript((n) => localStorage.setItem('runway-name', n), name)
  await page.goto(address)
  return page
}
export async function until(page, check, timeout = 20000) {
  for (const end = performance.now() + timeout; performance.now() < end;) {
    if (page.game && check(page.game)) return
    await page.waitForTimeout(40)
  }
  throw Error('Waited too long for ' + check)
}
// Take the first building and the first perk.
export async function vote(page) {
  await page.waitForSelector('dialog:not(.reveal) .offers')
  await page.click('[data-vote=site] button')
  await page.click('[data-vote=vote] button')
}
// Ready up, vote, and wait for the shift to begin.
export async function start(...pages) {
  for (const page of pages) await page.click('#ready')
  for (const page of pages) await until(page, (s) => s.phase === 'vote')
  for (const page of pages) await vote(page)
  await until(pages[0], (s) => s.phase === 'live', 25000)
  // Keys do nothing until the page itself has put the job card away.
  for (const page of pages) await page.waitForFunction(() => !document.querySelector('dialog').open)
}
export const roleIn = (page) => roles[page.game.roles[page.me]]
export async function mapper(page) {
  const m = await page.evaluate(() => {
    const world = document.querySelector('#sky .world').getAttribute('transform')
    return world.match(/-?[\d.e-]+/g).map(Number)
  })
  // Height moves a point straight up the screen: the camera is tilted, not turned.
  const tilt = Math.hypot(m[2], m[3]),
    up = tilt * 0.3
  return ([x, z], height = loop.height) => [
    m[0] * x + m[2] * z + m[4],
    m[1] * x + m[3] * z + m[5] - (height - loop.height) * up,
  ]
}
// Press on a plane or truck, follow the points, and let go.
export async function drag(page, id, points, { release = true, height } = {}) {
  const at = await mapper(page)
  const box = await page.evaluate((id) => {
    // A plane outside the screen has an arrow on the border instead.
    const spots = [...document.querySelectorAll('.tag, .truck, .edge')]
      .filter((el) => el.dataset.id === id || (!el.dataset.id && el.textContent.includes(id)))
      .map((el) => (el.querySelector('div, span') ?? el).getBoundingClientRect())
      .map(({ x, y, width, height }) => [x + width / 2, y + height / 2])
    return spots.find(([x, y]) => x > 0 && y > 0 && x < innerWidth && y < innerHeight)
  }, id)
  await page.mouse.move(...box)
  await page.mouse.down()
  for (const q of points) await page.mouse.move(...at(q, height), { steps: 3 })
  await page.waitForTimeout(130)
  if (release) await page.mouse.up()
}
// The scripted dispatcher decides, and this player's mouse and keys carry it
// out. Returns the order, if there was one.
export async function play(page, allowed = () => true) {
  const s = structuredClone(page.game),
    plan = airfield(s),
    did = []
  if (s.phase !== 'live') return null
  dispatch(s, 1, (_, id, action, __, to) => {
    if (
      !allowed(
        action,
        s.planes.find((p) => p.id === id),
      )
    )
      return 'Not mine'
    did.push({ id, action, to })
  })
  const [order] = did
  if (!order) return null
  const { id, action, to } = order
  if (action === 'fly') await drag(page, id, to.path.map(center))
  else if (action === 'taxi')
    await drag(
      page,
      id,
      to.nodes.map((i) => nodesOf(plan.graph)[i].at),
      { height: 0.3 },
    )
  else if (action === 'drive')
    await drag(
      page,
      id,
      to.nodes.map((i) => network(plan).nodes[i].at),
      { height: 0.3 },
    )
  else if (action === 'gate') await drag(page, id, [plan.stands.find((g) => g.id === to).at], { height: 0.3 })
  else {
    for (let i = 0; i < 30; i++) {
      if (await page.locator('.selected').getByText(id).count()) break
      await page.keyboard.press('ArrowRight')
      await page.waitForTimeout(60)
    }
    await page.keyboard.press(
      { launch: '1', service: '1', push: '1', hold: '2', stop: '2', divert: '3' }[action],
    )
  }
  return order
}
export { position }
// A page whose room runs in this process, so that a script can arrange a scene.
// Returns the running room.
export async function stage(game, { me = 1, crew = [1], ...view } = {}) {
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 }, ...view })
  const page = await context.newPage()
  page.setDefaultTimeout(15000)
  page.on('pageerror', (e) => errors.push(e.message))
  page.game = game
  page.me = me
  page.sent = []
  game.crew = [...crew]
  game.controllers = crew.length
  let socket
  const room = {
    page,
    update: () =>
      socket?.send(
        JSON.stringify({
          game,
          crew: crew.map((id) => ({ id, name: 'Player ' + id, ready: false, selected: '' })),
        }),
      ),
    // Let the clock run for a while, at normal speed.
    async run(seconds, done = () => false) {
      for (let i = 0; i < seconds * 10 && !done(game); i++) {
        tick(game, 0.1)
        room.update()
        await page.waitForTimeout(95)
      }
    },
  }
  await page.routeWebSocket('**/play?*', (ws) => {
    socket = ws
    ws.onMessage((raw) => {
      const { action, id, to } = JSON.parse(raw)
      if (action === 'cursor' || action === 'select') return
      const error = command(game, id, action, me, to)
      page.sent.push({ action, id, to, error })
      if (error) ws.send(JSON.stringify({ error }))
      room.update()
    })
    ws.send(JSON.stringify({ id: me, code: 'METRO1' }))
    room.update()
  })
  await page.goto(url + '/?graphics=low#METRO1')
  await page.waitForSelector('#strips [data-rwy]')
  return room
}
// A game that is already running, with these planes and nothing else to come.
export function scene(seed, projects, roles, planes = []) {
  const s = fresh(seed, projects)
  s.crew = Object.keys(roles).map(Number)
  s.controllers = s.crew.length
  beginShift(s)
  Object.assign(s, { phase: 'live', brief: 0, roles, planes, next: 999, storm: null })
  fleet(s)
  return s
}
