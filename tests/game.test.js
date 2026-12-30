import test from 'node:test'
import assert from 'node:assert/strict'
import { fresh, tick, command, startNextShift, gates } from '../src/game/game.js'
import { curve, simplify, approach, district } from '../src/game/flight.js'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import WebSocket from 'ws'

test('a completed shift opens the board and changes the same airport', () => {
  for (const seed of [0, 1])
    for (const deal of ['casino', 'cargo', 'express']) {
      const s = fresh(seed),
        p = s.planes[0]
      assert.equal(command(s, p.id, 'route', 1, -district(seed)), undefined)
      assert.equal(s.phase, 'ready')
      assert.equal(command(s, p.id, 'clear', 1, 'C'), undefined)
      assert.equal(p.gate, 'C')
      s.time = 0.1
      tick(s, 0.1)
      assert.equal(s.phase, 'vote')
      s.offers = [deal]
      tick(s, 15)
      assert.equal(s.voteTime, 0)
      startNextShift(s, [deal])
      assert.equal(s.shift, 2)
      assert.equal(p.gate, 'C')
      assert.equal(gates(s).length, deal === 'cargo' ? 4 : 3)
      if (deal === 'casino') assert.match(command(s, s.planes[1].id, 'route', 1, district(seed)), /closed/)
      s.time = 0.1
      tick(s, 0.1)
      assert.equal(s.phase, 'over')
    }
})
test('three gates fill and departures release capacity', () => {
  const s = fresh()
  const run = (n) => {
    for (let i = 0; i < n * 10; i++) tick(s, 0.1)
  }
  run(5)
  assert.equal(s.time, 120)
  for (const p of s.planes.slice()) {
    assert.equal(command(s, p.id, 'clear', 1), undefined)
    run(17)
    assert.equal(p.state, 'At gate')
  }
  assert.equal(s.score, 300)
  assert.match(command(s, s.planes[3].id, 'clear', 1), /full/)
  assert.match(command(s, s.planes[0].id, 'clear', 1), /service/)
  for (let i = 0; i < 3; i++) {
    assert.equal(command(s, s.planes[0].id, 'service', 1), undefined)
    if (!i) assert.match(command(s, s.planes[1].id, 'service', 2), /busy/)
    run(3.1)
  }
  command(s, s.planes[0].id, 'clear', 1)
  run(9)
  assert.equal(s.score, 375)
  assert.equal(command(s, s.planes[2].id, 'clear', 1), undefined)
})
test('heavy wake blocks light traffic and fuel exhaustion costs a life', () => {
  const s = fresh()
  s.planes[0].kind = 4
  s.planes[2].fuel = 1
  command(s, s.planes[0].id, 'clear', 1)
  for (let i = 0; i < 135; i++) tick(s, 0.1)
  assert.equal(s.lives, 2)
  assert.equal(s.score, 200)
  assert.match(command(s, s.planes[1].id, 'clear', 1), /wake/)
  for (let i = 0; i < 60; i++) tick(s, 0.1)
  assert.equal(command(s, s.planes[1].id, 'clear', 1), undefined)
})
test(
  'five controllers share one runway and disconnected owners release flights',
  { timeout: 10000 },
  async (t) => {
    const proc = spawn(process.execPath, ['server/index.js', 'production'], {
      env: { ...process.env, PORT: '0' },
    })
    t.after(() => proc.kill())
    const port = (await once(proc.stdout, 'data'))[0].toString().trim().split(' ').at(-1)
    let code = 'new'
    const connect = () => new WebSocket('ws://127.0.0.1:' + port + '/play?' + code)
    const players = []
    const wait = (c, fn) =>
      new Promise((resolve) => {
        function receive(raw) {
          const data = JSON.parse(raw)
          if (fn(data)) {
            c.off('message', receive)
            resolve(data)
          }
        }
        c.on('message', receive)
      })
    const separate = connect()
    t.after(() => separate.terminate())
    const separateCode = (await wait(separate, (d) => d.code)).code
    for (let i = 1; i <= 5; i++) {
      const c = connect()
      players.push(c)
      t.after(() => c.terminate())
      const welcome = await wait(c, (d) => d.code)
      code = welcome.code
      assert.equal(welcome.id, i)
      assert.notEqual(code, separateCode)
    }
    assert.equal((await once(connect(), 'close'))[0], 4001)
    const [a, b, c, d, e] = players
    const action = (socket, id, action, to) => socket.send(JSON.stringify({ id, action, to }))
    action(a, 'SK101', 'pass', 5)
    await wait(e, (d) => d.focus === 'SK101')
    action(b, 'SK101', 'clear')
    await wait(b, (d) => d.error?.includes('controller'))
    e.close()
    await wait(a, (d) => d.crew?.length === 4 && !d.game.planes[0].owner)
    const denied = Promise.race([a, b].map((s) => wait(s, (d) => d.error === 'Runway occupied')))
    action(a, 'SK101', 'clear')
    action(b, 'FL118', 'clear')
    await denied
    action(c, null, 'pause')
    const paused = await wait(d, (data) => data.game?.phase === 'paused')
    assert.equal(paused.game.planes.filter((p) => p.state === 'Landing').length, 1)
    action(separate, 'SK101', 'hold')
    const isolated = await wait(separate, (d) => d.game?.phase === 'live')
    assert.equal(isolated.crew.length, 1)
    assert.equal(isolated.game.planes[0].state, 'Holding')
    code = 'BAD000'
    assert.equal((await once(connect(), 'close'))[0], 4004)
  },
)
test('solo can complete both shifts with either contract and no clock shortcuts', () => {
  for (const deal of ['casino', 'cargo']) {
    const s = fresh(32)
    for (let n = 0; n < 2500 && s.phase !== 'over'; n++) {
      if (s.phase === 'vote') {
        s.offers = [deal]
        startNextShift(s, [deal])
      }
      for (const p of s.planes) {
        if (p.state === 'At gate') command(s, p.id, p.step < 3 ? 'service' : 'clear', 1)
        if (p.state === 'Inbound') command(s, p.id, 'hold', 1)
      }
      const next = s.planes.filter((p) => p.state === 'Holding').sort((a, b) => a.fuel - b.fuel)[0]
      if (next) command(s, next.id, 'clear', 1)
      tick(s, 0.1)
    }
    assert.equal(s.time, 0)
    assert.equal(s.deal, deal)
    assert.ok(s.lives > 0)
    assert.ok(s.score >= 500)
  }
})
test('a drawn path survives clearance, and taxi selection uses the expanded junction', () => {
  const s = fresh(22),
    p = s.planes[0]
  assert.match(command(s, p.id, 'draw', 1, [[Infinity, 1]]), /Invalid/)
  const path = [
    [-26, -8],
    [-22, -6],
  ]
  command(s, p.id, 'draw', 1, path)
  command(s, p.id, 'clear', 1, 'B')
  assert.deepEqual(p.path, path)
  for (let i = 0; i < 300; i++) tick(s, 0.1)
  assert.equal(p.state, 'At gate')
  s.phase = 'vote'
  s.offers = ['express', 'cargo']
  startNextShift(s, ['express', 'express', 'cargo'])
  for (let i = 0; i < 3; i++) {
    command(s, p.id, 'service', 1)
    for (let j = 0; j < 31; j++) tick(s, 0.1)
  }
  command(s, p.id, 'taxi', 1, true)
  command(s, p.id, 'clear', 1)
  assert.equal(p.track.at(-1)[0], -2)
  assert.equal(p.duration, 5)
})
test('route simplification rejects small wiggles, retains turns and always joins final', () => {
  const stroke = Array.from({ length: 101 }, (_, i) => [i, Math.sin(i) * 0.2])
  assert.deepEqual(simplify(stroke), [stroke.at(-1)])
  assert.deepEqual(
    simplify([
      [0, 0],
      [5, 5],
      [10, 0],
    ]),
    [
      [5, 5],
      [10, 0],
    ],
  )
  for (let t = 0; t < 14; t += 0.5) {
    const s = fresh(12),
      p = s.planes[0]
    tick(s, t)
    if (t > 7)
      command(s, p.id, 'draw', 1, [
        [-29, -8],
        [-22, -6],
      ])
    const before = curve(p).getPoint(0.5)
    command(s, p.id, 'clear', 1)
    assert.ok(before.distanceTo(curve(p).getPoint(0.5)) < 1e-6)
    assert.deepEqual(approach(p, 1), [-8, 0.38, 0.65])
    const segments = curve(p).curves
    for (let i = 1; i < segments.length; i++) {
      assert.ok(segments[i - 1].getTangent(1).dot(segments[i].getTangent(0)) > 0.999)
    }
  }
})
