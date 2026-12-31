import test from 'node:test'
import assert from 'node:assert/strict'
import { fresh, tick } from '../src/game/game.js'
import { startNextShift } from '../src/game/game.js'
import {
  arrivalPace,
  extraFlights,
  fuelShare,
  turnaround,
  airPace,
  taxiPace,
  jobPace,
  clockPace,
  patience,
  spacing,
  wakeOf,
  maydayOdds,
  heavyOdds,
  shiftDiversions,
  promptFor,
  milestoneEvery,
} from '../src/game/pressure.js'
import { perks } from '../src/game/cards/perks.js'
import { strength } from '../src/game/effects.js'
import { alone, nodes, ok, parked, run, standing, until } from './helper.js'
import { position } from '../src/game/flight.js'

test('traffic grows with shift, but turnaround depends on the airport, not the shift', () => {
  for (let shift = 1; shift < 30; shift++) {
    assert.ok(arrivalPace({ shift }) >= arrivalPace({ shift: shift + 1 }))
    assert.ok(extraFlights({ shift }) <= extraFlights({ shift: shift + 1 }))
  }
  assert.equal(arrivalPace({ shift: 1 }), 1)
  assert.equal(arrivalPace({ shift: 30 }), 0.91 ** 29)
  assert.equal(extraFlights({ shift: 1 }), 0)
  assert.equal(extraFlights({ shift: 4 }), 1)
  assert.equal(extraFlights({ shift: 7 }), 2)
  assert.equal(extraFlights({ shift: 10 }), 3)
  assert.equal(turnaround({ shift: 1 }), 90)
  assert.equal(turnaround({ shift: 30 }), 90)
  assert.equal(turnaround({ shift: 1 }, { kind: 4 }), 102)
  const boulevard = fresh(1, ['boulevard'])
  assert.equal(turnaround(boulevard, {}), 105)
  const deice = fresh(1, ['deice'])
  assert.equal(turnaround(deice, { kind: 0 }), 110)
  assert.equal(turnaround(deice, { kind: 1 }), 90)
  assert.equal(turnaround(deice, { kind: 2 }), 110)
  assert.equal(turnaround(deice, { kind: 4 }), 122)
})

test('strains and events multiply fuel share, perks add to it', () => {
  assert.equal(fuelShare({ shift: 1 }), 1)
  assert.equal(fuelShare({ strains: { tanks: 3 }, event: '' }), 0.92 ** 3)
  assert.ok(Math.abs(fuelShare({ strains: { tanks: 2 }, event: 'shared' }) - 0.92 ** 2 * 1.1) < 1e-12)
  const s = fresh(1)
  s.perks = { reserve: 1 }
  assert.equal(fuelShare(s), 1 + strength(perks.reserve, 1) / 100)
  assert.ok(fuelShare({ strains: { tanks: 3 }, event: '' }) >= 0.5)
})

test('patience, spacing, wakes and paces follow cards and projects', () => {
  assert.equal(patience({ perks: {}, strains: {} }), 30)
  assert.equal(patience({ perks: { grace: 1 }, strains: {} }), 30 + strength(perks.grace, 1))
  assert.equal(patience({ perks: {}, strains: { temper: 2 } }), 20)
  assert.equal(spacing({ strains: { spacing: 2 } }), 2)
  assert.equal(wakeOf({ event: '' }, { kind: 4 }), 6)
  assert.equal(wakeOf({ event: 'inverted' }, { kind: 1 }), 8)
  assert.equal(wakeOf({ event: 'inverted' }, { kind: 4 }), 0)
  const plain = fresh(1)
  assert.equal(airPace(plain), 1)
  assert.equal(taxiPace(plain), 1)
  assert.equal(jobPace(plain), 1)
  assert.equal(clockPace(plain), 1)
  const repave = fresh(1, ['bypass', 'repave'])
  assert.equal(taxiPace(repave), 1.25)
  const fast = fresh(1)
  fast.perks = { coffee: 1 }
  assert.equal(jobPace(fast), 1 / 1.15)
  assert.equal(promptFor, 8)
  assert.equal(milestoneEvery, 5)
  assert.equal(maydayOdds({ strains: { engines: 2 }, event: '' }), 0.12)
  assert.equal(maydayOdds({ strains: {}, event: 'mayday' }), 0.4)
  assert.equal(heavyOdds({ strains: { heavy: 1 }, event: '' }), 0.07)
  assert.equal(shiftDiversions({ perks: {} }), 1)
  assert.equal(shiftDiversions({ perks: { neighbors: 1 } }), 2)
})

test('a late departure costs exactly one life, at the gate or on the way out', () => {
  const s = alone(1),
    p = parked(s, 'FL1', 'B', { due: -30 }),
    q = standing(s, 'FL2', [6, -1.6], { out: true, due: -20 })
  tick(s, 0.1)
  assert.equal(s.lives, 2)
  assert.equal(s.stats.late, 1)
  assert.equal(p.revolt, true)
  tick(s, 0.1)
  assert.equal(s.lives, 2)
  until(s, () => q.revolt)
  assert.equal(s.lives, 1)
  run(s, 5)
  assert.equal(s.stats.late, 2)
})
test('a gate is free once its plane has rolled clear', () => {
  const s = alone(1),
    p = parked(s, 'FL1', 'B', { step: 3 })
  ok(s, p, 'taxi', nodes(s, p.park, [p.park[0], -1.6]))
  assert.equal(p.gate, 'B')
  until(s, () => !p.gate)
  assert.equal(p.state, 'Taxiing')
  const [x, , z] = position(p)
  assert.ok(Math.hypot(x - p.park[0], z - p.park[1]) > 1.2)
})
test('surviving shift 5 heals a hurt crew and pays two diversions when already full', () => {
  const hurt = fresh(1)
  hurt.phase = 'vote'
  hurt.shift = 5
  hurt.lives = 2
  hurt.offers = ['coffee']
  startNextShift(hurt, [])
  assert.equal(hurt.shift, 6)
  assert.equal(hurt.lives, 3)
  assert.equal(hurt.diversions, 3)
  assert.equal(hurt.stats.milestones, 1)

  const full = fresh(1)
  full.phase = 'vote'
  full.shift = 5
  full.lives = 3
  full.offers = ['coffee']
  startNextShift(full, [])
  assert.equal(full.shift, 6)
  assert.equal(full.lives, 3)
  assert.equal(full.diversions, 5)
  assert.equal(full.stats.milestones, 1)

  const early = fresh(1)
  early.phase = 'vote'
  early.shift = 4
  early.lives = 2
  early.offers = ['coffee']
  startNextShift(early, [])
  assert.equal(early.shift, 5)
  assert.equal(early.lives, 2)
  assert.equal(early.stats.milestones, 0)
  assert.equal(early.diversions, 3)
})
