import test from 'node:test'
import assert from 'node:assert/strict'
import { blueprints, blueprint } from '../src/airport/blueprints.js'
import { masterPlan } from '../src/airport/planning.js'
import { validateProjects } from '../src/airport/projects.js'

test('each workshop layout has a valid opening position on contrasting city seeds', () => {
  for (const seed of [0, 21, 999999])
    for (const mode of Object.keys(blueprints)) {
      const ids = blueprint(seed, mode)
      assert.deepEqual(validateProjects(ids), ids)
      const { plan, footprint } = masterPlan({ seed, projects: ids })
      assert.ok(plan.stands.every((g) => footprint.owns(g.at)))
    }
})
test('generated plans are replayable, varied and include a new runway and terminal', () => {
  const layouts = new Set()
  for (const seed of [1, 2, 3, 8, 40, 318, 8748, 812379]) {
    const ids = blueprint(seed, 'custom')
    assert.deepEqual(blueprint(seed, 'custom'), ids)
    const { plan } = masterPlan({ seed, projects: ids })
    assert.ok(plan.terminals.length > 1)
    assert.ok(plan.runways.length > 1)
    layouts.add(ids.slice().sort().join())
  }
  assert.ok(layouts.size > 5)
})
