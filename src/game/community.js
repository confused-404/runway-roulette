import { masterPlan } from '../airport/planning.js'
import { aircraftSize } from '../airport/airfield.js'
import { has } from '../airport/projects.js'
import { earn } from './cards/tools.js'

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
// How many reports or quiet movements it takes for the city to react.
export const reportsFor = 3
export const quietFor = 5
export function communityLabel(s, impact) {
  if (!impact) return ''
  if (impact.quiet) return 'Quiet'
  const n = reports(s, impact) % reportsFor
  return n === reportsFor - 1 ? '−1 diversion' : n + '/' + reportsFor + ' reports'
}
const reports = (s, impact) => s.letters[impact.block ?? 'permit'] ?? 0
export function settleImpact(s, impact) {
  if (!impact) return ''
  if (impact.quiet) {
    if (++s.stats.quiet % quietFor) return ''
    return earn(s) ? ' · quiet skies: +1 diversion' : ''
  }
  s.stats.reports++
  const n = (s.letters[impact.block ?? 'permit'] = reports(s, impact) + 1)
  if (n % reportsFor) return ' · noise report ' + (n % reportsFor) + '/' + reportsFor
  s.stats.fines++
  earn(s, -1)
  return ' · noise complaint: −1 diversion'
}
