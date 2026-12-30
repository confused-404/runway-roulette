import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fresh, command, tick } from '../src/game/game.js'
import { communityImpact, communityLabel, settleImpact } from '../src/game/community.js'
import { masterPlan } from '../src/airport/planning.js'

test('a quiet jet approach pays the published bonus and has no reports', () => {
  const s = fresh(1, ['parallel', 'council']),
    p = s.planes[0]
  const impact = communityImpact(s, p.kind, p.runway, false)
  assert.equal(communityLabel(s, impact), '+20 quiet')
  assert.equal(command(s, p.id, 'clear', 1), undefined)
  for (let i = 0; i < 200; i++) tick(s, 0.1)
  assert.equal(s.stats.quiet, 1)
  assert.equal(s.stats.reports, 0)
  assert.equal(s.score, 120)
  assert.equal(communityImpact(s, 1, '09', false), null)
})
test('complaints refer to a real exposed block and the third fine supersedes an estate permit', () => {
  const s = fresh(5, ['parallel', 'council', 'estates'])
  const impact = communityImpact(s, 0, '09', false)
  assert.ok(masterPlan(s).exposedHomes.some((h) => h.blockId === impact.block))
  assert.ok(impact.permit)
  assert.equal(settleImpact(s, impact).points, -40)
  assert.equal(settleImpact(s, impact).points, -40)
  assert.equal(communityLabel(s, impact), '−60 next')
  assert.equal(settleImpact(s, impact).points, -60)
  assert.equal(s.stats.reports, 3)
  assert.equal(s.stats.fines, 140)
  assert.equal(s.letters[impact.block], 3)
  assert.equal(communityLabel(s, impact), '−40 noise')
})
test('an aborted landing creates no noise award or complaint', () => {
  const s = fresh(11, ['parallel', 'council', 'estates'])
  const p = s.planes[0]
  command(s, p.id, 'clear', 1)
  assert.ok(p.impact.block)
  command(s, p.id, 'wave', 1)
  tick(s, 15)
  assert.equal(s.stats.quiet, 0)
  assert.equal(s.stats.reports, 0)
  assert.equal(s.stats.fines, 0)
})
