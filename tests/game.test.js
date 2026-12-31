import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import WebSocket from 'ws'
import { airfield } from '../src/airport/airfield.js'
import { fresh, gates, startNextShift, startRun, tick } from '../src/game/game.js'
import { finalTile, tiles, walled } from '../src/game/airspace.js'
import { approach, curve } from '../src/game/flight.js'
import { exercise } from '../src/game/simulation.js'
import { alone, holding, lineTo, live, no, ok, parked, run, until } from './helper.js'

test('a run goes from the lobby through a vote and a briefing to a live shift', () => {
  const s = fresh(1)
  s.crew = [1, 2]
  s.controllers = 2
  assert.equal(s.phase, 'lobby')
  tick(s, 30)
  assert.equal(s.phase, 'lobby')
  startRun(s)
  assert.equal(s.phase, 'vote')
  assert.equal(s.shift, 0)
  assert.ok(s.drawn.strain)
  assert.equal(s.drawn.event, '')
  const [building, perk] = [s.sites[1], s.offers[2]]
  startNextShift(s, [perk, building])
  assert.deepEqual([s.projects, s.deal, s.choice], [[building], building, perk])
  assert.equal(s.perks[perk], 1)
  assert.equal(s.phase, 'brief')
  assert.equal(s.shift, 1)
  assert.deepEqual(Object.values(s.roles).sort(), ['air', 'ground'])
  assert.equal(s.time, 105)
  run(s, 7.1)
  assert.equal(s.phase, 'live')
  assert.ok(s.time > 104)
  s.time = 0.1
  tick(s, 0.1)
  assert.equal(s.phase, 'vote')
  assert.ok(s.drawn.event)
})
test('a finished shift changes the same airport and keeps its planes', () => {
  for (const deal of ['casino', 'cargo', 'express']) {
    const s = live(1, [], { shifts: 2, planes: [] }),
      p = parked(s, 'FL1', 'C')
    s.time = 0.1
    tick(s, 0.1)
    s.sites = [deal]
    startNextShift(s, [deal])
    assert.equal(s.shift, 2)
    assert.ok(s.planes.includes(p))
    assert.equal(gates(s).length, deal === 'cargo' ? 4 : 3)
    if (deal === 'casino') {
      const blocked = tiles.find((tile) => walled(s, tile))
      assert.ok(blocked)
      s.phase = 'live'
      no(s, holding(s, 'FL2', [5, 0]), 'fly', { path: [blocked] }, /Invalid path/)
    }
    s.phase = 'live'
    s.time = 0.1
    tick(s, 0.1)
    assert.equal(s.phase, 'over')
  }
})
test('a drawn line lands a plane, and it waits by the runway for a route', () => {
  const s = alone(1),
    p = holding(s, 'FL1', [5, 0])
  ok(s, p, 'fly', lineTo(s, p))
  assert.equal(p.state, 'Landing')
  assert.deepEqual(approach(p, 1), [-8, 0.38, 0.65])
  assert.deepEqual(p.tiles.at(-1), finalTile(p.field))
  const segments = curve(p).curves
  for (let i = 1; i < segments.length; i++)
    assert.ok(segments[i - 1].getTangent(1).dot(segments[i].getTangent(0)) > 0.999)
  until(s, () => p.state === 'Taxiing')
  assert.equal(s.stats.landed, 1)
  run(s, 20)
  assert.equal(p.state, 'Taxiing')
})
test('a line that ends elsewhere ends in a loop there, and the plane never lands by itself', () => {
  const s = alone(1),
    p = holding(s, 'FL1', [5, 0], { fuel: 200 })
  const path = [
    [5, 0],
    [4, 0],
    [3, 0],
  ]
  ok(s, p, 'fly', { path })
  assert.equal(p.state, 'Flying')
  until(s, () => p.state === 'Holding')
  assert.deepEqual(p.orbit, [3, 0])
  run(s, 40)
  assert.equal(p.state, 'Holding')
})
test('fuel runs out in a loop and costs a life', () => {
  const s = alone(1)
  holding(s, 'FL1', [5, 0], { fuel: 1 })
  run(s, 3)
  assert.equal(s.lives, 2)
  assert.equal(s.stats.lost, 1)
  assert.equal(s.planes.length, 0)
})
test('light planes go around when they reach a runway with a heavy wake', () => {
  const s = alone(1),
    p = holding(s, 'FL1', [5, 0], { fuel: 200 })
  ok(s, p, 'fly', lineTo(s, p))
  s.wakes['09'] = p.flight + 5
  until(s, () => p.state === 'Going around')
  assert.match(s.notice, /Wake on the runway · 6s · FL1 goes around/)
  until(s, () => p.state === 'Holding')
})
test('scripted crews of every size get through a short run', () => {
  for (const crew of [1, 2, 3, 4, 5]) {
    const { state: s, peakPayload } = exercise(21, [], crew, 2)
    assert.equal(s.phase, 'over', crew + ' players')
    assert.ok(s.lives > 0, crew + ' players lost')
    assert.ok(s.stats.launched >= 4, crew + ' players launched ' + s.stats.launched)
    assert.ok(peakPayload < 20000)
  }
})
test('every runway end can be landed on', () => {
  const s = alone(5, ['parallel', 'stretch', 'crosswind', 'westbound', 'express', 'long'])
  for (const r of airfield(s).runways) {
    const p = holding(s, 'FL' + r.id, [5, 0], { fuel: 200 })
    ok(s, p, 'fly', lineTo(s, p, r.id))
    until(s, () => p.state === 'Taxiing')
    s.planes = []
  }
})
test(
  'five players share a room, get jobs, and cannot do the jobs of others',
  { timeout: 40000 },
  async (t) => {
    const proc = spawn(process.execPath, ['server/index.js', 'production'], {
      env: { ...process.env, PORT: '0' },
    })
    t.after(() => proc.kill())
    const port = (await once(proc.stdout, 'data'))[0].toString().trim().split(' ').at(-1)
    let code = 'new&seed=1'
    const connect = (name = '') =>
      new WebSocket('ws://127.0.0.1:' + port + '/play?' + code + '&name=' + encodeURIComponent(name))
    const wait = (c, fn) =>
      new Promise((resolve) => {
        function receive(raw) {
          const data = JSON.parse(raw)
          if (!fn(data)) return
          c.off('message', receive)
          resolve(data)
        }
        c.on('message', receive)
      })
    const act = (c, action, id, to) => c.send(JSON.stringify({ id, action, to }))
    const separate = connect()
    t.after(() => separate.terminate())
    const separateCode = (await wait(separate, (d) => d.code)).code
    const players = []
    for (let i = 1; i <= 5; i++) {
      const c = connect('Name ' + i)
      players.push(c)
      t.after(() => c.terminate())
      const welcome = await wait(c, (d) => d.code)
      code = welcome.code
      assert.equal(welcome.id, i)
      assert.notEqual(code, separateCode)
    }
    assert.equal((await once(connect(), 'close'))[0], 4001)
    for (const c of players.slice(0, 4)) act(c, 'ready')
    const waiting = await wait(players[0], (d) => d.crew?.filter((c) => c.ready).length === 4)
    assert.equal(waiting.game.phase, 'lobby')
    assert.equal(waiting.crew[4].name, 'Name 5')
    act(players[4], 'ready')
    const vote = await wait(players[0], (d) => d.game?.phase === 'vote')
    for (const c of players)
      for (const id of [vote.game.sites[0], vote.game.offers[0]]) act(c, 'vote', null, id)
    const { game } = await wait(players[0], (d) => d.game?.phase === 'live')
    assert.equal(new Set(Object.values(game.roles)).size, 5)
    const pilot = Object.values(game.roles).indexOf('arrivals'),
      other = Object.values(game.roles).indexOf('ground')
    const denied = wait(players[other], (d) => d.error)
    act(players[other], 'hold', game.planes[0].id)
    assert.equal((await denied).error, 'Arrivals does that')
    const orbit = game.planes[0].orbit
    act(players[pilot], 'fly', game.planes[0].id, { path: [orbit] })
    await wait(players[0], (d) => d.game?.planes[0].state === 'Flying')
    // Without its player, a job is open to everybody.
    players[pilot].close()
    await wait(players[other], (d) => d.crew?.length === 4)
    act(players[other], 'hold', game.planes[0].id)
    await wait(players[other], (d) => d.game && !d.game.planes[0].fresh)
    code = 'BAD000'
    assert.equal((await once(connect(), 'close'))[0], 4004)
  },
)
