import test from 'node:test'
import assert from 'node:assert/strict'
import { tick, demand } from '../src/game/game.js'
import { alone, ok, standing, until } from './helper.js'
import { rushWindow, rush, paceFactor } from '../src/game/civic.js'

const state = (projects, time, seed = 1, shift = 1, phase = 'live') => ({
  seed,
  shift,
  phase,
  time,
  projects,
})

test('rush window is bounded, integral, spans 25s and varies by shift', () => {
  assert.equal(rushWindow(state([], 120)), null)
  assert.equal(rushWindow(state(['boulevard'], 120)), null)
  for (let seed = 0; seed <= 50; seed++) {
    const starts = []
    for (let shift = 1; shift <= 4; shift++) {
      const window = rushWindow(state(['convention'], 120, seed, shift))
      assert.notEqual(window, null)
      assert.equal(window.start - window.end, 25)
      assert.ok(Number.isInteger(window.start))
      assert.ok(window.start >= 38 && window.start <= 55)
      assert.ok(window.end >= 13 && window.end <= 30)
      starts.push(window.start)
    }
    assert.ok(new Set(starts).size > 1)
  }
})

test('rush boundaries cover soon, on and off', () => {
  const window = rushWindow(state(['convention'], 120))
  assert.ok(window)
  const at = (time, phase = 'live') => rush(state(['convention'], time, 1, 1, phase))
  assert.equal(at(window.start + 12.1), null)
  assert.deepEqual(at(window.start + 12), { state: 'soon', seconds: 12 })
  assert.deepEqual(at(window.start + 11.1), { state: 'soon', seconds: 12 })
  assert.deepEqual(at(window.start + 11), { state: 'soon', seconds: 11 })
  assert.deepEqual(at(window.start + 0.1), { state: 'soon', seconds: 1 })
  assert.deepEqual(at(window.start), { state: 'on', seconds: 25 })
  assert.deepEqual(at(window.end + 24.1), { state: 'on', seconds: 25 })
  assert.deepEqual(at(window.end + 24), { state: 'on', seconds: 24 })
  assert.deepEqual(at(window.end + 0.1), { state: 'on', seconds: 1 })
  assert.equal(at(window.end), null)
  assert.equal(at(window.end - 1), null)
  assert.equal(at(120), null)
  assert.equal(at(window.start, 'ready'), null)
  assert.equal(at(window.start + 5, 'vote'), null)
  assert.equal(rush(state([], window.start)), null)
})

test('paceFactor combines boulevard and the rush', () => {
  const window = rushWindow(state(['convention'], 120))
  assert.equal(paceFactor(state([], 120)), 1)
  assert.equal(paceFactor(state(['boulevard'], 120)), 0.88)
  assert.equal(paceFactor(state(['convention'], 120)), 1)
  assert.equal(paceFactor(state(['convention'], window.start + 5)), 1)
  assert.equal(paceFactor(state(['convention'], window.start)), 0.55)
  assert.equal(paceFactor(state(['boulevard', 'convention'], window.start + 5)), 0.88)
  assert.equal(paceFactor(state(['boulevard', 'convention'], window.start)), 0.88 * 0.55)
  assert.equal(paceFactor(state(['boulevard', 'convention'], window.start, 1, 1, 'ready')), 0.88)
})

test('demand delay keeps its floor under the combined pace', () => {
  const s = alone(1, ['parallel', 'south', 'boulevard', 'convention'])
  s.controllers = 4
  s.shift = 9
  s.strains = {}
  s.count = 0
  s.time = rushWindow(s).start
  assert.equal(paceFactor(s), 0.88 * 0.55)
  assert.ok(demand(s).delay >= 5 - 2 * 0.5)
})

test('tick announces soon and the rush once each and shortens s.next', () => {
  const s = alone(1, ['convention'])
  const window = rushWindow(s)
  s.time = window.start + 13
  let soonCount = 0
  let onCount = 0
  let prevNotice = ''
  while (s.time > window.end) {
    const beforeNext = s.next
    tick(s, 0.1)
    if (s.notice === 'Rush hour in 12s · Free up gates' && prevNotice !== s.notice) {
      soonCount++
      assert.equal(s.ttl, 4)
    }
    if (s.notice === 'Rush hour · 25s of extra flights' && prevNotice !== s.notice) {
      onCount++
      assert.equal(s.ttl, 4)
      assert.ok(s.next < beforeNext)
      assert.ok(s.next <= demand(s).delay)
    }
    prevNotice = s.notice
  }
  assert.equal(soonCount, 1)
  assert.equal(onCount, 1)
})

test('the second launch in a rush earns a diversion', () => {
  const s = alone(1, ['convention']),
    before = s.diversions
  s.time = rushWindow(s).start
  for (const id of ['FL1', 'FL2']) {
    const p = standing(s, id, [-8, -0.6], { out: true, due: 50, entry: { runway: '09', at: [-8, 0.65] } })
    ok(s, p, 'launch')
    until(s, () => !s.planes.includes(p))
  }
  assert.equal(s.diversions - before, 1)
  assert.match(s.notice, / · rush: \+1 diversion/)
  assert.equal(s.stats.rush, 2)
})
