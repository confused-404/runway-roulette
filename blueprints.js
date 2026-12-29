import { available, projectIds } from './projects.js'
import { airfield } from './airfield.js'
import { masterPlan, proposal } from './planning.js'

export const blueprints = {
  starter: { title: 'Regional field', ids: [] },
  twin: { title: 'Twin runways', ids: ['parallel', 'south', 'transfer', 'bypass'] },
  hub: {
    title: 'Interchange hub',
    ids: ['north', 'link', 'south', 'pier', 'transfer', 'crosswind', 'parallel', 'stretch', 'express'],
  },
  winter: {
    title: 'Winter freight',
    ids: ['deice', 'remote', 'maintenance', 'long', 'cargo', 'wide', 'sorting'],
  },
  city: { title: 'City squeeze', ids: ['estates', 'casino', 'north', 'east', 'long', 'parallel'] },
  river: {
    title: 'River approach',
    ids: ['parallel', 'south', 'long', 'bypass', 'repave', 'westbound', 'estates', 'crosswind', 'council'],
  },
  metropolis: {
    title: 'Metro gateway',
    ids: [
      'district',
      'ring',
      'gallery',
      'north',
      'south',
      'pier',
      'link',
      'parallel',
      'stretch',
      'long',
      'crosswind',
      'cargo',
      'deice',
      'express',
    ],
  },
  custom: { title: 'Generated airport' },
}

// Produce a playable airport with a runway project, a new terminal and a
// mix of constraints. Score alternatives against the actual surrounding city.
// Each step is reversible in the workshop and replayable by ID.
export function generateBlueprint(seed) {
  let value = seed + 919
  const rand = () => (value = (Math.imul(value, 1664525) + 1013904223) >>> 0) / 4294967296
  const ids = []
  function prefer(options, impactWeight) {
    const valid = options.filter((id) => available(ids, id))
    if (!valid.length) return
    const candidates = valid.map((id) => {
      const { change } = proposal({ seed, projects: ids }, id)
      const impact = change.sensitive.length * 2 + change.parcels.length + 0.6 * change.tunnels
      return { id, score: rand() * 10 - impactWeight * impact }
    })
    ids.push(candidates.sort((a, b) => b.score - a.score)[0].id)
  }
  const weight = 0.2 + rand() * 0.92
  prefer(['parallel', 'crosswind'], weight)
  prefer(['north', 'south', 'remote', 'cargo', 'district'], weight)
  prefer(['wide', 'express', 'bypass', 'link'], weight)
  prefer(['deice', 'estates', 'maintenance', 'casino'], weight)
  const target = 5 + (seed % 4)
  while (ids.length < target) {
    const compatible = projectIds.filter((id) => available(ids, id))
    if (!compatible.length) break
    ids.push(compatible[Math.floor(rand() * compatible.length)])
  }
  masterPlan({ seed, projects: ids })
  return ids
}
export function blueprint(seed, mode) {
  const ids = mode === 'custom' ? generateBlueprint(seed) : [...blueprints[mode].ids]
  airfield({ seed, projects: ids })
  return ids
}
