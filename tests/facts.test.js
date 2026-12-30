import test from 'node:test'
import assert from 'node:assert/strict'
import { facts } from '../src/airport/facts.js'
import { projectIds, projects } from '../src/airport/projects.js'

function chain(id) {
  const out = []
  const visit = (current) => {
    if (out.includes(current)) return
    for (const dep of projects[current].needs ?? []) visit(dep)
    out.push(current)
  }
  visit(id)
  return out.slice(0, -1)
}

function hasFact(result, text, good) {
  return result.some((fact) => fact.text === text && fact.good === good)
}

test('every project returns 1-5 short facts with at least one gain', () => {
  for (const seed of [1, 12, 21])
    for (const id of projectIds) {
      const result = facts({ seed, projects: chain(id) }, id)
      assert.ok(result.length >= 1 && result.length <= 5, `${id} seed ${seed}: ${JSON.stringify(result)}`)
      assert.ok(
        result.some((fact) => fact.good),
        `${id} seed ${seed}: no gain in ${JSON.stringify(result)}`,
      )
      assert.equal(
        new Set(result.map((fact) => fact.text)).size,
        result.length,
        `${id} seed ${seed}: duplicates`,
      )
      for (const fact of result)
        assert.ok(fact.text.length <= 52, `${id} seed ${seed}: ${fact.text} is ${fact.text.length} chars`)
    }
})

test('facts does not mutate state', () => {
  const state = { seed: 12, projects: ['parallel'] }
  const snapshot = structuredClone(state)
  facts(state, 'stretch')
  assert.deepEqual(state, snapshot)
})

test('north adds two gates, longer taxiing and demolished homes', () => {
  const result = facts({ seed: 12, projects: [] }, 'north')
  assert.ok(hasFact(result, '+2 gates (1 S, 1 M)', true))
  assert.ok(result.some((fact) => /homes demolished/.test(fact.text) && !fact.good))
  assert.ok(result.some((fact) => /^Taxiing \d+% longer$/.test(fact.text) && !fact.good))
})

test('south adds gates across the runway', () => {
  const result = facts({ seed: 12, projects: [] }, 'south')
  assert.ok(hasFact(result, '+2 gates (1 S, 1 M)', true))
  assert.ok(hasFact(result, 'New gates must cross a runway', false))
})

test('crosswind adds a small runway that crosses the main runway', () => {
  const result = facts({ seed: 12, projects: [] }, 'crosswind')
  assert.ok(hasFact(result, '+1 runway, fits S', true))
  assert.ok(hasFact(result, 'Crosses the main runway', false))
})

test('parallel adds a medium runway', () => {
  const result = facts({ seed: 12, projects: [] }, 'parallel')
  assert.ok(hasFact(result, '+1 runway, fits M', true))
})

test('westbound reverses direction', () => {
  const result = facts({ seed: 12, projects: [] }, 'westbound')
  assert.ok(hasFact(result, 'Runways reverse direction', false))
})

test('deice lengthens M and L clocks and stops jets for 3s', () => {
  const result = facts({ seed: 12, projects: [] }, 'deice')
  assert.ok(hasFact(result, 'M and L clocks 20s longer', true))
  assert.ok(hasFact(result, 'Jets stop 3s before takeoff', false))
})

test('convention rush pays a diversion every second launch and brings heavy traffic', () => {
  const result = facts({ seed: 12, projects: [] }, 'convention')
  assert.ok(hasFact(result, 'Every 2nd launch in a rush: +1 diversion', true))
  assert.ok(hasFact(result, '25s rush each shift, arrivals almost twice as fast', false))
})

test('cargo adds a large cargo gate', () => {
  const result = facts({ seed: 12, projects: [] }, 'cargo')
  assert.ok(hasFact(result, '+1 cargo gate (L)', true))
})
