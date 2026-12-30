import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fresh } from '../src/game/game.js'
import { communityImpact, communityLabel, settleImpact } from '../src/game/community.js'
import { alone, holding, lineTo, ok, until } from './helper.js'
import { masterPlan } from '../src/airport/planning.js'

test('a quiet jet approach counts as quiet and has no reports', () => {
  const s = alone(1, ['parallel', 'council']),
    p = holding(s, 'SK1', [5, 0], { kind: 0, fuel: 200 })
  assert.equal(communityLabel(s, communityImpact(s, 0, '09', false)), 'Quiet')
  ok(s, p, 'fly', lineTo(s, p))
  until(s, () => p.state === 'Taxiing')
  assert.equal(s.stats.quiet, 1)
  assert.equal(s.stats.reports, 0)
  assert.equal(s.diversions, 2)
  assert.equal(communityImpact(s, 1, '09', false), null)
})
test('complaints refer to a real exposed block and the third fine supersedes an estate permit', () => {
  const s = fresh(5, ['parallel', 'council', 'estates'])
  const impact = communityImpact(s, 0, '09', false)
  assert.ok(masterPlan(s).exposedHomes.some((h) => h.blockId === impact.block))
  assert.ok(impact.permit)
  assert.equal(settleImpact(s, impact), ' · noise report 1/3')
  assert.equal(settleImpact(s, impact), ' · noise report 2/3')
  assert.equal(communityLabel(s, impact), '−1 diversion')
  assert.equal(settleImpact(s, impact), ' · noise complaint: −1 diversion')
  assert.equal(s.stats.reports, 3)
  assert.equal(s.stats.fines, 1)
  assert.equal(s.diversions, 1)
  assert.equal(s.letters[impact.block], 3)
  assert.equal(communityLabel(s, impact), '0/3 reports')
})
test('an aborted landing creates no noise award or complaint', () => {
  const s = alone(11, ['parallel', 'council', 'estates']),
    p = holding(s, 'SK1', [5, 0], { kind: 0, fuel: 200 })
  ok(s, p, 'fly', lineTo(s, p))
  assert.ok(p.impact.block)
  ok(s, p, 'hold')
  until(s, () => p.state === 'Holding')
  assert.equal(s.stats.quiet, 0)
  assert.equal(s.stats.reports, 0)
  assert.equal(s.stats.fines, 0)
})
