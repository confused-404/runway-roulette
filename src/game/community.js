import { masterPlan } from '../airport/planning.js'
import { aircraftSize } from '../airport/airfield.js'
import { has } from '../airport/projects.js'

// A movement can produce at most one letter, from the block with the
// most exposed dwellings. Keep the parcel ID, rather than copying a city
// snapshot into every connected player's flight list.
export function communityImpact(s, kind, runway, outbound) {
  if (aircraftSize(kind) === 1 || (!has(s, 'council') && !has(s, 'estates'))) return null
  const master = masterPlan(s)
  const zone = master.zones.find((z) => z.runway === runway && z.outbound === outbound)
  if (!zone) return null
  const permit = (outbound ? master.departureNoise : master.arrivalNoise).includes(runway)
  if (!has(s, 'council')) return permit ? { permit } : null
  const counts = new Map()
  for (const lot of zone.neighbors) counts.set(lot.blockId, (counts.get(lot.blockId) ?? 0) + 1)
  const [block] = [...counts].sort((a, b) => b[1] - a[1])[0] ?? []
  return { permit, block, quiet: !block && !permit }
}
export function communityLabel(s, impact) {
  if (!impact) return ''
  if (impact.quiet) return '+20 quiet'
  const n = impact.block ? (s.letters[impact.block] ?? 0) % 3 : 0
  if (n === 2) return '−60 next'
  if (impact.permit) return '−40 noise'
  return n + '/3 reports'
}
export function settleImpact(s, impact) {
  if (!impact) return { points: 0, label: '' }
  if (impact.quiet) {
    s.stats.quiet++
    return { points: 20, label: ' · +20 quiet' }
  }
  let fine = impact.permit ? 40 : 0,
    label = ''
  if (impact.block) {
    s.stats.reports++
    const n = (s.letters[impact.block] ?? 0) + 1
    s.letters[impact.block] = n
    if (n % 3 === 0) fine = 60
    label = ' · ' + (((n - 1) % 3) + 1) + '/3 reports'
  }
  // One movement never pays two fines for the same noise.
  s.stats.fines += fine
  if (fine) label += ' · −' + fine + ' noise'
  return { points: -fine, label }
}
