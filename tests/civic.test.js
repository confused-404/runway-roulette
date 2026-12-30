import test from 'node:test'
import assert from 'node:assert/strict'
import { fresh, tick, command, demand } from '../src/game/game.js'
import { rushWindow, rush, paceFactor, launchBonus } from '../src/game/civic.js'

const state = (projects, time, seed = 1, shift = 1, phase = 'live') => ({
  seed,
  shift,
  phase,
  time,
  projects,
})

const run = (s, t) => {
  for (let i = 0; i < Math.round(t * 10); i++) tick(s, 0.1)
}

test('rush window is bounded, integral, spans 30s and varies by shift', () => {
  assert.equal(rushWindow(state([], 120)), null)
  assert.equal(rushWindow(state(['boulevard'], 120)), null)
  for (let seed = 0; seed <= 50; seed++) {
    const starts = []
    for (let shift = 1; shift <= 4; shift++) {
      const window = rushWindow(state(['convention'], 120, seed, shift))
      assert.notEqual(window, null)
      assert.equal(window.start - window.end, 30)
      assert.ok(Number.isInteger(window.start))
      assert.ok(window.start >= 70 && window.start <= 95)
      assert.ok(window.end >= 40 && window.end <= 65)
      starts.push(window.start)
    }
    assert.ok(new Set(starts).size > 1)
  }
})

test('rush boundaries cover soon, on and off', () => {
  const window = rushWindow(state(['convention'], 120))
  assert.ok(window)
  const at = (time, phase = 'live') => rush(state(['convention'], time, 1, 1, phase))
  assert.equal(at(window.start + 15.1), null)
  assert.deepEqual(at(window.start + 15), { state: 'soon', seconds: 15 })
  assert.deepEqual(at(window.start + 14.1), { state: 'soon', seconds: 15 })
  assert.deepEqual(at(window.start + 14), { state: 'soon', seconds: 14 })
  assert.deepEqual(at(window.start + 0.1), { state: 'soon', seconds: 1 })
  assert.deepEqual(at(window.start), { state: 'on', seconds: 30 })
  assert.deepEqual(at(window.end + 29.1), { state: 'on', seconds: 30 })
  assert.deepEqual(at(window.end + 29), { state: 'on', seconds: 29 })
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

test('launchBonus adds boulevard and rush points with the rush label', () => {
  const window = rushWindow(state(['convention'], 120))
  assert.deepEqual(launchBonus(state([], 120)), { points: 0, label: '' })
  assert.deepEqual(launchBonus(state(['boulevard'], 120)), { points: 15, label: '' })
  assert.deepEqual(launchBonus(state(['convention'], window.start + 5)), { points: 0, label: '' })
  assert.deepEqual(launchBonus(state(['convention'], window.start)), {
    points: 40,
    label: ' · rush bonus',
  })
  assert.deepEqual(launchBonus(state(['boulevard', 'convention'], window.start)), {
    points: 55,
    label: ' · rush bonus',
  })
  assert.deepEqual(launchBonus(state(['convention'], window.start, 1, 1, 'ready')), {
    points: 0,
    label: '',
  })
})

test('demand delay never falls below 5 under the combined pace', () => {
  const s = fresh(1, ['parallel', 'south', 'boulevard', 'convention'])
  s.phase = 'live'
  s.controllers = 4
  s.count = 0
  s.time = rushWindow(s).start
  assert.equal(paceFactor(s), 0.88 * 0.55)
  assert.equal(demand(s).delay, 5)
  assert.ok(demand(s).delay >= 5)
})

test('tick announces soon and the rush once each and shortens s.next', () => {
  const s = fresh(1, ['convention'])
  s.phase = 'live'
  s.planes = []
  s.next = 999
  const window = rushWindow(s)
  s.time = window.start + 16
  let soonCount = 0
  let onCount = 0
  let prevNotice = ''
  while (s.time > window.end) {
    const beforeNext = s.next
    tick(s, 0.1)
    if (s.notice === 'Convention opens in 15s · Free up stands' && prevNotice !== s.notice) {
      soonCount++
      assert.equal(s.ttl, 4)
    }
    if (s.notice === 'Convention rush · 30s of extra flights' && prevNotice !== s.notice) {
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

function launchScore(projects, duringRush) {
  const s = fresh(1, projects)
  const p = s.planes[0]
  assert.equal(command(s, p.id, 'clear', 1), undefined)
  let guard = 0
  while (p.state !== 'At gate' && guard++ < 500) tick(s, 0.1)
  assert.equal(p.state, 'At gate')
  for (let i = 0; i < 3; i++) {
    assert.equal(command(s, p.id, 'service', 1), undefined)
    run(s, p.duration + 0.2)
  }
  s.time = duringRush ? rushWindow(s).start : 120
  const before = s.score
  assert.equal(command(s, p.id, 'clear', 1), undefined)
  guard = 0
  while (s.planes.includes(p) && s.phase === 'live' && guard++ < 500) tick(s, 0.1)
  return { score: s.score - before, notice: s.notice, rush: s.stats.rush }
}

test('a launch during the rush scores 40 more than the same launch without it', () => {
  const plain = launchScore([], false)
  const rushLaunch = launchScore(['convention'], true)
  assert.equal(plain.score, 75)
  assert.equal(rushLaunch.score, 115)
  assert.equal(rushLaunch.score - plain.score, 40)
  assert.match(rushLaunch.notice, / · rush bonus/)
  assert.equal(rushLaunch.rush, 1)
  assert.equal(plain.rush, 0)
})
