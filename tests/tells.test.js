import test from 'node:test'
import assert from 'node:assert/strict'
import { airfield } from '../src/airport/airfield.js'
import { demand } from '../src/game/arrivals.js'
import { fire } from '../src/game/effects.js'
import { beyond, position } from '../src/game/flight.js'
import { fresh, tick } from '../src/game/game.js'
import { launch } from '../src/game/steer.js'

function live(projects = []) {
  const s = fresh(5, projects)
  Object.assign(s, { phase: 'live', crew: [1], roles: { 1: 'solo' }, shift: 1, next: 999, length: 75 })
  return s
}
test('a departure flies off the map without a jump and takes up no room', () => {
  for (const projects of [[], ['express'], ['crosswind']]) {
    const s = live(projects)
    for (const r of airfield(s).runways) {
      const p = { id: 'FL1', kind: 1, slot: 0, state: 'Taxiing', out: true, age: 1, travel: 1, step: 3 }
      p.track = [r.entries[0], r.entries[0]]
      p.entry = { runway: r.id, at: r.entries[0] }
      s.planes = [p]
      launch(s, p)
      const before = s.stats.launched
      let last = position(p),
        time = 0,
        seen = false
      while (s.planes.length && time < 30) {
        tick(s, 0.1)
        time += 0.1
        const at = position(p),
          step = Math.hypot(at[0] - last[0], at[2] - last[2])
        assert.ok(step < 2.2, r.id + ' jumps ' + step)
        if (p.state === 'Leaving' && !seen) {
          seen = true
          assert.equal(s.stats.launched, before + 1)
          assert.equal(demand({ ...s, planes: Array(30).fill(p) }).blocked, '')
        }
        last = at
      }
      assert.ok(seen && beyond(last), r.id + ' ends at ' + last)
      assert.ok(time < 16, r.id + ' takes ' + time)
    }
  }
})
test('a card that acts says what it did and to whom, for a moment', () => {
  const s = live()
  s.perks = { siphon: 1 }
  const hold = { id: 'SK1', kind: 0, state: 'Holding', orbit: [0, 0], age: 0, fuel: 20, tank: 60 }
  const p = { id: 'SK2', kind: 0, state: 'Taxiing' }
  s.planes = [hold]
  fire(s, 'land', p, {})
  assert.equal(s.tells.length, 1)
  assert.deepEqual(s.tells[0].to, [['SK1', '+2s fuel']])
  assert.equal(s.tells[0].card, 'siphon')
  hold.fuel = 60
  fire(s, 'land', p, {})
  assert.equal(s.tells.length, 1, 'nothing happened, nothing to show')
  for (let i = 0; i < 20; i++) tick(s, 0.1)
  assert.equal(s.tells.length, 0)
})
