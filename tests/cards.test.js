import test from 'node:test'
import assert from 'node:assert/strict'
import { fresh, tick, startNextShift } from '../src/game/game.js'
import { draft, answers, kindOf, tiers } from '../src/game/draft.js'
import {
  level,
  power,
  bonus,
  effect,
  growths,
  strength,
  maxLevel,
  possible,
  take,
  spend,
  worsen,
  strainPool,
  strainTotal,
} from '../src/game/effects.js'
import { perks } from '../src/game/cards/perks.js'
import { strains, strainLevels } from '../src/game/cards/strains.js'
import { blindTo, events } from '../src/game/cards/events.js'
import {
  refuel,
  delay,
  instant,
  earn,
  heal,
  mostInstant,
  mostDiversions,
  closedGates,
} from '../src/game/cards/tools.js'
import { drawTrouble, grades } from '../src/game/trouble.js'
import { projectIds, projects, available, history } from '../src/airport/projects.js'
import { balloonTiles } from '../src/game/oddities.js'
import { alone, holding, lineTo, live, ok, parked, run, until } from './helper.js'
import { holdReason, inBounds } from '../src/game/airspace.js'
import { exercise } from '../src/game/simulation.js'

function makeLate(s, p) {
  p.due = -31
  tick(s, 0.1)
}

function winOffer(s, id) {
  s.phase = 'vote'
  s.offers = [id]
  startNextShift(s, [id])
  return s
}

function close(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-12, `${actual} != ${expected}`)
}

test('every card is complete, uniquely named and uses only known tiers', () => {
  const names = new Set()
  const checkName = (id, card) => {
    assert.ok(typeof card.name === 'string' && card.name.length > 0, `${id} has no name`)
    assert.ok(typeof card.art === 'string' && card.art.length > 0, `${id} has no art`)
    assert.ok(!names.has(card.name), `two cards are called ${card.name}`)
    names.add(card.name)
    assert.ok(!projectIds.includes(id), `${id} is also a project`)
    if (card.tier) assert.ok(Object.hasOwn(tiers, card.tier), `${id} has unknown tier ${card.tier}`)
    if (card.helps)
      assert.ok(
        card.helps.every((help) => typeof help === 'string' && help.length > 0),
        `${id} has a bad help`,
      )
  }
  for (const [id, card] of Object.entries(perks)) {
    checkName(id, card)
    assert.ok(typeof card.text === 'function', `${id} has no text`)
  }
  for (const [id, card] of Object.entries(strains)) {
    checkName(id, card)
    assert.ok(typeof card.text === 'function', `${id} has no text`)
    assert.ok(card.times || card.plus, `${id} has no effect`)
    assert.ok(Array.isArray(card.helps) && card.helps.length > 0, `${id} has no helps`)
  }
  for (const [id, card] of Object.entries(events)) {
    checkName(id, card)
    assert.ok([1, 2, 3].includes(card.grade), `${id} has no grade`)
    assert.ok(Array.isArray(card.bad) && card.bad.length > 0, `${id} has no bad`)
    assert.ok(
      card.bad.every((bad) => typeof bad === 'string' && bad.length > 0),
      `${id} has a bad bad`,
    )
    if (card.good) assert.ok(card.good.every((good) => typeof good === 'string' && good.length > 0))
    assert.ok(Array.isArray(card.helps) && card.helps.length > 0, `${id} has no helps`)
  }
  assert.equal(Object.keys(projects).length, projectIds.length)
})

test('each growth type gives the values in the comment', () => {
  assert.deepEqual(
    [1, 2, 3, 4].map((n) => strength({ base: 10, grow: 'steady' }, n)),
    [10, 20, 30, 40],
  )
  assert.deepEqual(
    [1, 2, 3, 4].map((n) => strength({ base: 10, grow: 'fading' }, n)),
    [10, 16, 20, 22],
  )
  assert.deepEqual(
    [1, 2, 3, 4].map((n) => strength({ base: 10, grow: 'growing' }, n)),
    [10, 30, 60, 100],
  )
  assert.deepEqual(
    [1, 2, 3, 4].map((n) => strength(perks.robot, n)),
    [6, 5, 4, 3],
  )
  assert.deepEqual(
    [1, 2, 3].map((n) => strength(perks.pingpong, n)),
    [5, 4, 3],
  )
  assert.equal(strength(perks.coffee, 0), 0)
  assert.equal(growths.steady(4), 4)
  assert.ok(Math.abs(growths.fading(4) - 2.176) < 1e-12)
  assert.equal(growths.growing(4), 10)
})

test('bonuses from two different perks add, strains and event multiply on top', () => {
  const s = fresh(1)
  s.perks = { coffee: 1, longway: 1 }
  assert.equal(bonus(s, 'jobs', { long: true }), 15 + 30)
  assert.equal(bonus(s, 'jobs', {}), 15)
  s.strains = { crew: 1 }
  s.event = 'night'
  close(effect(s, 'jobs', { long: true }), (1.5 * 1.1) / 1.45)

  const fuel = fresh(1)
  fuel.perks = { reserve: 1, workhorse: 1 }
  assert.equal(bonus(fuel, 'fuel', { kind: 2 }), 12 + 25)
  fuel.strains = { tanks: 1 }
  fuel.event = 'shared'
  close(effect(fuel, 'fuel', { kind: 2 }), 0.92 * 1.1 * 1.37)
})

test('a rate bonus never reaches zero time, even with every perk at its highest level', () => {
  const s = fresh(1)
  for (const id of Object.keys(perks)) s.perks[id] = maxLevel(id)
  for (const id of Object.keys(strains)) s.strains[id] = strainLevels
  s.event = ''
  const p = { kind: 2, long: true, gate: 'A' }
  for (const key of ['jobs', 'burn', 'clocks']) {
    assert.ok(Number.isFinite(effect(s, key, p)), `${key} is not finite`)
    assert.ok(effect(s, key, p) > 0, `${key} reached zero`)
  }
  assert.ok(effect(s, 'speed', p) >= 0.5 && effect(s, 'speed', p) <= 2.4)
})

test('gifts stop at their ceilings', () => {
  const s = fresh(1)
  assert.equal(instant(s, 10), true)
  assert.equal(s.instant, mostInstant)
  assert.equal(instant(s, 1), false)
  assert.equal(s.instant, mostInstant)
  assert.equal(earn(s, 10), true)
  assert.equal(s.diversions, mostDiversions)
  assert.equal(earn(s, 1), false)
  assert.equal(s.diversions, mostDiversions)
  assert.equal(earn(s, -10), true)
  assert.equal(s.diversions, 0)

  const hurt = fresh(1)
  hurt.lives = 1
  assert.equal(heal(hurt, 10), true)
  assert.equal(hurt.lives, hurt.maxLives)
  assert.equal(heal(hurt, 1), false)
  hurt.sealed = true
  hurt.lives = 1
  assert.equal(heal(hurt, 1), false)
  assert.equal(hurt.lives, 1)

  const p = { kind: 0, tank: 44, fuel: 40 }
  assert.equal(refuel([p], 10), true)
  assert.equal(p.fuel, 44)
  assert.equal(refuel([p], 10), false)
  assert.equal(p.fuel, 44)

  const q = { clock: 60, due: 50 }
  assert.equal(delay([q], 10), true)
  assert.equal(q.due, 60)
  assert.equal(delay([q], 10), false)
  assert.equal(q.due, 60)
})

test('one lost life uses at most one saving perk, in the order voucher, blackbox, phoenix', () => {
  const s = alone(1)
  s.perks = { voucher: 1, blackbox: 1, phoenix: 1 }
  makeLate(s, parked(s, 'P1', 'A'))
  assert.equal(s.lives, 3)
  assert.equal(s.perks.blackbox, 1)
  assert.equal(s.perks.phoenix, 1)
  makeLate(s, parked(s, 'P2', 'B'))
  assert.equal(s.lives, 3)
  assert.equal(s.perks.blackbox, undefined)
  assert.equal(s.perks.phoenix, 1)
  makeLate(s, parked(s, 'P3', 'C'))
  assert.equal(s.lives, 2)
  assert.equal(s.perks.phoenix, 1)

  const last = alone(1)
  last.perks = { phoenix: 1 }
  last.lives = 1
  makeLate(last, parked(last, 'P1', 'A'))
  assert.equal(last.lives, 2)
  assert.deepEqual(last.perks, {})
})

test('a voucher saves up to its level, then costs, and resets next shift', () => {
  const s = alone(1)
  s.perks = { voucher: 2 }
  makeLate(s, parked(s, 'P1', 'A'))
  makeLate(s, parked(s, 'P2', 'B'))
  assert.equal(s.lives, 3)
  makeLate(s, parked(s, 'P3', 'C'))
  assert.equal(s.lives, 2)
  winOffer(s, 'coffee')
  assert.deepEqual(s.now, {})
})

test('gascan refuels once per shift', () => {
  const s = alone(1)
  s.perks = { gascan: 1 }
  const a = holding(s, 'P1', [5, 0], { fuel: 0.05 }),
    b = holding(s, 'P2', [3, 0], { fuel: 0.05 })
  tick(s, 0.1)
  assert.equal(a.fuel, 20)
  assert.ok(!s.planes.includes(b))
  assert.equal(s.lives, 2)
})

test('take raises a level and spend uses a card up, instant cards are not kept', () => {
  const s = fresh(1)
  take(s, 'coffee')
  assert.equal(level(s, 'coffee'), 1)
  assert.equal(power(s, 'coffee'), 15)
  take(s, 'coffee')
  assert.equal(level(s, 'coffee'), 2)
  assert.equal(power(s, 'coffee'), 30)

  const box = fresh(1)
  box.perks = { blackbox: 1 }
  spend(box, 'blackbox')
  assert.deepEqual(box.perks, {})

  const maxed = fresh(1)
  maxed.perks = { coffee: maxLevel('coffee') }
  assert.equal(possible(maxed, 'coffee'), false)

  assert.equal(possible(fresh(1), 'second'), false)
  const low = fresh(1)
  low.lives = 2
  assert.equal(possible(low, 'second'), true)
  winOffer(low, 'second')
  assert.equal(low.lives, 3)
  assert.deepEqual(low.perks, {})
})

test('bargains carry their price', () => {
  const devil = fresh(1)
  devil.shift = 4
  winOffer(devil, 'devil')
  assert.equal(devil.lives, 5)
  assert.equal(devil.maxLives, 5)
  assert.equal(devil.sealed, true)
  assert.equal(devil.perks.devil, 1)

  const blood = winOffer(fresh(1), 'blood')
  assert.equal(blood.lives, 2)
  assert.equal(blood.gained.length, 3)
  assert.equal(Object.keys(blood.perks).length, 3)

  const glass = winOffer(fresh(1), 'glass')
  assert.equal(glass.lives, 1)
  assert.equal(glass.sealed, true)
  assert.equal(glass.perks.glass, 1)
})

test('glass blocks milestone lives', () => {
  const s = fresh(1)
  s.phase = 'vote'
  s.shift = 5
  s.lives = 2
  s.sealed = true
  s.perks = { glass: 1 }
  s.offers = ['coffee']
  startNextShift(s, ['coffee'])
  assert.equal(s.lives, 2)
  assert.equal(s.diversions, 5)
  assert.equal(s.stats.milestones, 1)
})

test('strains stop at level 3, and events do not repeat back to back', () => {
  const s = fresh(1)
  s.strains = { traffic: 3 }
  assert.ok(!strainPool(s).includes('traffic'))
  for (const id of Object.keys(strains)) s.strains[id] = strainLevels
  assert.deepEqual(strainPool(s), [])
  const before = strainTotal(s)
  assert.equal(worsen(s), undefined)
  assert.equal(strainTotal(s), before)

  for (let seed = 0; seed < 20; seed++) {
    const drawn = fresh(seed)
    drawn.shift = 2
    drawn.drawn = { strain: 'traffic', event: '' }
    assert.notEqual(drawTrouble(drawn).strain, 'traffic')
    const past = fresh(seed)
    past.shift = 2
    past.past = ['night']
    assert.notEqual(drawTrouble(past).event, 'night')
  }
})

test('no event before shift 2, and events respect the grade allowed for the shift', () => {
  const first = drawTrouble(fresh(1))
  assert.equal(first.event, '')
  assert.notEqual(first.strain, '')
  for (let seed = 0; seed < 5; seed++) {
    for (let shift = 1; shift <= 12; shift++) {
      const s = fresh(seed)
      s.shift = shift
      const drawn = drawTrouble(s)
      if (drawn.event) assert.ok(grades(shift + 1).includes(events[drawn.event].grade))
    }
  }
})

test('draft has one answer to the drawn trouble, one building while any remain, no duplicates and nothing at its highest level', () => {
  for (let salt = 0; salt < 30; salt++) {
    const s = fresh(1, [], 0, salt)
    for (let shift = 1; shift <= 8; shift++) {
      s.shift = shift
      s.drawn = { strain: 'traffic', event: 'night' }
      const offers = draft(s)
      assert.equal(offers.length, 3, `salt ${salt} shift ${shift}: ${offers}`)
      assert.equal(new Set(offers).size, 3, `duplicate ballot ${offers}`)
      const legalAnswers = Object.keys(perks).filter(
        (id) => possible(s, id) && kindOf(id) === 'perk' && answers(id, s.drawn),
      )
      if (legalAnswers.length)
        assert.ok(
          offers.some((id) => answers(id, s.drawn)),
          `${offers} has no answer`,
        )
      const builds = projectIds.filter((id) => !projects[id].workshop && available(history(s), id))
      if (builds.length)
        assert.ok(
          offers.some((id) => kindOf(id) === 'build'),
          `${offers} has no building`,
        )
      for (const id of offers) {
        if (kindOf(id) === 'build') assert.ok(available(history(s), id), `${id} is not available`)
        else {
          assert.ok(possible(s, id), `${id} is not legal`)
          assert.ok(level(s, id) < maxLevel(id), `${id} is at its highest level`)
        }
      }
      const win = offers[0]
      if (kindOf(win) === 'build') s.projects.push(win)
      else s.perks[win] = (s.perks[win] ?? 0) + 1
      s.seen = { ...s.seen, ...Object.fromEntries(offers.map((id) => [id, shift])) }
    }
  }
})

test('draft is deterministic for a seed and salt, and usually changes with salt', () => {
  const first = draft(fresh(1, [], 0, 42))
  assert.deepEqual(draft(fresh(1, [], 0, 42)), first)
  let different = 0
  for (let salt = 0; salt < 20; salt++)
    if (JSON.stringify(draft(fresh(1, [], 0, salt))) !== JSON.stringify(first)) different++
  assert.ok(different >= 15, `only ${different}/20 salts changed the ballot`)
})

test('cattle send a landing around, and circling burns nothing meanwhile', () => {
  const s = alone(1)
  s.event = 'cattle'
  const p = holding(s, 'P1', [5, 0], { fuel: 200 }),
    q = holding(s, 'P2', [3, 0])
  ok(s, p, 'fly', lineTo(s, p))
  s.time = s.length - 15 - 4
  p.age = p.flight - 1
  const { fuel } = q
  run(s, 1)
  assert.equal(p.state, 'Going around')
  assert.match(s.notice, /Cows/)
  assert.equal(q.fuel, fuel)
})

test('flying into a balloon costs fuel once', () => {
  const s = alone(1)
  s.event = 'balloons'
  const p = holding(s, 'P1', balloonTiles(s)[0])
  tick(s, 0.1)
  assert.ok(p.fuel < 46 && p.fuel > 44)
  run(s, 1)
  assert.ok(p.fuel > 43)
})

test('the ufo takes a holding plane, refills it and puts it on a different legal hold', () => {
  const s = alone(1)
  s.event = 'ufo'
  const p = holding(s, 'P1', [0, 0], { fuel: 40, tank: 78 })
  let guard = 0
  while (JSON.stringify(p.orbit) === '[0,0]' && guard++ < 100) tick(s, 0.5)
  assert.notDeepEqual(p.orbit, [0, 0])
  assert.equal(p.state, 'Holding')
  assert.ok(p.fuel > 60, `fuel should be refilled, got ${p.fuel}`)
  assert.ok(inBounds(p.orbit))
  assert.equal(holdReason(s, p.orbit), '')
})

test('a meteor halves fuel in the marked tile only', () => {
  const s = alone(1)
  s.event = 'meteors'
  const a = holding(s, 'P1', [0, 0], { fuel: 40 }),
    b = holding(s, 'P2', [2, 0], { fuel: 40 })
  let guard = 0
  let before
  while (!s.notice.includes('meteor') && guard++ < 80) {
    before = [a.fuel, b.fuel]
    tick(s, 0.5)
  }
  assert.ok(guard < 80)
  const halved = [a, b].filter((p) => p.fuel < before[[a, b].indexOf(p)] * 0.6)
  const untouched = [a, b].filter((p) => p.fuel > before[[a, b].indexOf(p)] * 0.9)
  assert.equal(halved.length, 1)
  assert.equal(untouched.length, 1)
})

test('moon burns no fuel while holding', () => {
  for (const event of ['moon', '']) {
    const s = alone(1),
      p = holding(s, 'P1', [5, 0], { fuel: 40 })
    s.event = event
    run(s, 0.5)
    assert.equal(p.fuel === 40, event === 'moon')
  }
})

test('bouncy bounces a flight at most once', () => {
  let bounced = 0
  for (let i = 0; i < 12; i++) {
    const s = alone(1)
    s.event = 'bouncy'
    const p = holding(s, 'P' + i, [5, 0], { fuel: 40, tank: 200 })
    ok(s, p, 'fly', lineTo(s, p))
    until(s, () => p.state !== 'Landing')
    if (p.state === 'Taxiing') continue
    bounced++
    assert.ok(p.fuel > 40)
    until(s, () => p.state === 'Holding')
    ok(s, p, 'fly', lineTo(s, p))
    until(s, () => p.state !== 'Landing')
    assert.equal(p.state, 'Taxiing')
  }
  assert.ok(bounced > 0 && bounced < 12)
})

test('vip pays diversions once on landing and charges once when it expires', () => {
  const s = alone(1)
  s.event = 'vip'
  const p = holding(s, 'P1', [5, 0], { fuel: 200, vip: 60 })
  ok(s, p, 'fly', lineTo(s, p))
  until(s, () => p.state === 'Taxiing')
  assert.equal(p.vip, undefined)
  assert.equal(s.diversions, 4)
  assert.match(s.notice, /\+2 diversions/)
  const q = holding(s, 'P2', [3, 0], { vip: 0.05 })
  run(s, 0.2)
  assert.equal(s.lives, 2)
  assert.equal(q.vip, undefined)
})

test('swapping desks passes every job on', () => {
  const s = live(1, [], { roles: { 1: 'air', 2: 'ground' }, planes: [] })
  s.event = 'desks'
  run(s, 25.2)
  assert.deepEqual(s.roles, { 1: 'ground', 2: 'air' })
  assert.equal(s.instant, 2)
})

test('a 3-shift scripted game with cards in force completes with finite values and a small state', () => {
  const { state: s, peakPayload } = exercise(7, [], 1, 3, {
    prepare: (state) => {
      state.perks = { coffee: 2, reserve: 1, tailwind: 1 }
      state.strains = { traffic: 1, tanks: 1 }
      state.event = 'night'
    },
    vote: (state) => state.offers[0],
    salt: 3,
  })
  assert.equal(s.phase, 'over')
  assert.equal(s.shift, 3)
  assert.ok(s.perks.coffee > 0)
  assert.ok(s.strains.traffic >= 1)
  assert.ok(s.planes.every((p) => Number.isFinite(p.fuel) && Number.isFinite(p.age)))
  assert.ok(peakPayload < 20000)
  assert.ok(JSON.stringify(s).length < 20000)
})

test('every perk, strain and event can be active for a 60 second scripted shift without a throw, NaN or negative clock', () => {
  const run = (set) => {
    const s = live(1, [], { roles: { 1: 'air', 2: 'ground' } })
    set(s)
    for (let i = 0; i < 600; i++) tick(s, 0.1)
    assert.ok(Number.isFinite(s.clock) && s.clock >= 0)
    assert.ok(s.planes.every((p) => Number.isFinite(p.fuel) && Number.isFinite(p.age)))
    assert.ok(s.diversions >= 0 && s.diversions <= mostDiversions)
    assert.ok(s.lives >= 0 && s.lives <= s.maxLives)
  }
  for (const id of Object.keys(perks)) run((s) => (s.perks[id] = maxLevel(id)))
  for (const id of Object.keys(strains)) run((s) => (s.strains[id] = strainLevels))
  for (const id of Object.keys(events)) run((s) => (s.event = id))
})

test('nothing in the state after startNextShift contains a function, NaN or Infinity', () => {
  const walk = (value, path) => {
    if (typeof value === 'function') assert.fail(`function at ${path}`)
    if (typeof value === 'number') assert.ok(Number.isFinite(value), `non-finite number at ${path}: ${value}`)
    if (Array.isArray(value)) value.forEach((item, i) => walk(item, `${path}[${i}]`))
    else if (value && typeof value === 'object')
      for (const [key, item] of Object.entries(value)) walk(item, `${path}.${key}`)
  }
  for (const id of ['north', 'coffee', 'blackbox']) {
    const s = fresh(1)
    winOffer(s, id)
    assert.equal(s.phase, 'brief')
    walk(s, 'state')
    assert.doesNotThrow(() => JSON.parse(JSON.stringify(s)))
  }
  const second = fresh(1)
  second.lives = 2
  winOffer(second, 'second')
  walk(second, 'state')
  assert.equal(second.lives, 3)
})

test('cards that could not work are not dealt', () => {
  const s = fresh(3)
  for (const id of ['whale', 'wideload', 'carpet']) assert.equal(possible(s, id), false, id)
  s.projects = ['cargo']
  for (const id of ['whale', 'wideload', 'carpet']) assert.equal(possible(s, id), true, id)
  s.perks = { allfinal: 1 }
  for (const id of ['neighbors', 'quickturn', 'triage', 'openskies']) assert.equal(possible(s, id), false, id)
  s.perks = { devil: 1 }
  s.sealed = true
  assert.equal(possible(s, 'phoenix'), false)
})

test('events that split the crew need two players and end when one is left', () => {
  const s = fresh(3)
  s.controllers = 1
  for (const id of ['desks', 'halfblind']) assert.equal(events[id].when(s), false, id)
  s.event = 'halfblind'
  s.crew = [1, 2]
  assert.notEqual(blindTo(s, 1), blindTo(s, 2))
  s.crew = [2]
  assert.equal(blindTo(s, 2), '')
})

test('closures never shut the only gate for cargo or L planes', () => {
  for (let seed = 1; seed < 20; seed++) {
    const s = fresh(seed, ['cargo'])
    s.event = 'closures'
    s.length = 120
    for (const time of [120, 89, 59, 29]) {
      s.time = time
      assert.ok(!closedGates(s).some((id) => ['A', 'D'].includes(id)))
    }
  }
})

test('no two cards share a name in the code', () => {
  const all = [perks, strains, events, projects].flatMap(Object.keys)
  assert.deepEqual(
    all.filter((id, i) => all.indexOf(id) !== i),
    [],
  )
})
