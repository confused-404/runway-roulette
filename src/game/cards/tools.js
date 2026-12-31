import { airfield } from '../../airport/airfield.js'
import { has } from '../../airport/projects.js'
import { luck, roll, shuffled } from '../chance.js'

// Small questions that many cards ask about the room.
export const sizeOf = (p) => [2, 1, 2, 1, 3][p.kind]
// Seconds of fuel in a full tank, by kind.
export const tanks = [62, 78, 44, 84, 75]
export const circling = (s) => s.planes.filter((p) => p.state === 'Holding' && !p.out)
export const parked = (s) => s.planes.filter((p) => p.state === 'At gate')
export const elapsed = (s) => (s.length ?? 105) - s.time
// A repeatable dice roll for this shift.
export const dice = (s, ...parts) => roll(luck(s), s.shift, ...parts)
export const choose = (s, list, ...parts) => list[Math.floor(dice(s, ...parts) * list.length)]
export const bigGates = (s) => airfield(s).stands.filter((g) => g.size === 3 && g.role !== 'cargo').length
// Whether L planes turn up at all.
export const heaviesFly = (s) =>
  has(s, 'cargo') || has(s, 'wide') || s.strains?.heavy > 0 || s.perks?.convoy > 0
// The gate a card favors this shift, and the kind of plane.
export const luckyGate = (s) => choose(s, airfield(s).stands, 'gate').id
export const kindNames = ['Jets', 'Commuters', 'Budget planes', 'Student planes', 'Heavies']
export const wantedKind = (s) => choose(s, [0, 1, 2, 3], 'wanted')
// Gates that take no arrivals during closures, a new set every 30 seconds.
export function closedGates(s) {
  if (s.event !== 'closures') return []
  const { stands } = airfield(s)
  // Never the last gate of its kind, or nobody could take an L plane.
  const kind = (g) => (g.role === 'cargo' ? 'cargo' : g.size)
  const big = stands.filter((g) => stands.filter((h) => kind(h) === kind(g)).length === 1)
  return shuffled(
    stands.filter((g) => g.size < 3 || !big.includes(g)).map((g) => g.id),
    luck(s),
    s.shift,
    'closed',
    Math.floor(elapsed(s) / 30),
  ).slice(0, stands.length > 4 ? 2 : 1)
}
// Counters: `now` starts over each shift and `tally` lasts the whole run.
export const count = (s, key, n = 1) => (s.now[key] = (s.now[key] ?? 0) + n)
export const total = (s, key, n = 1) => (s.tally[key] = (s.tally[key] ?? 0) + n)
export const seconds = (n) => Math.ceil(n) + 's'

// What a card can give. Every gift has a ceiling, so that several cards that
// give the same thing add up without breaking the game. Each returns whether
// it did anything, which decides whether the card is named in the message.
export function refuel(planes, amount) {
  let used = false
  for (const p of planes) {
    // Never more than a full tank.
    const fuel = Math.min(p.tank ?? tanks[p.kind], p.fuel + amount)
    if (fuel <= p.fuel) continue
    p.fuel = fuel
    used = true
  }
  return used
}
export function delay(planes, amount) {
  let used = false
  for (const p of planes) {
    // Never more than the clock it started with.
    const due = Math.min(p.clock ?? 60, p.due + amount)
    if (!(due > p.due)) continue
    p.due = due
    used = true
  }
  return used
}
export const mostInstant = 3
export function instant(s, n = 1) {
  const before = s.instant ?? 0
  s.instant = Math.min(mostInstant, before + n)
  return s.instant > before
}
export const mostDiversions = 6
export function earn(s, n = 1) {
  const before = s.diversions
  if (n > 0 && s.perks?.allfinal) return false
  s.diversions = Math.max(0, Math.min(mostDiversions, before + n))
  return s.diversions !== before
}
export const canHeal = (s) => !s.sealed && s.lives < s.maxLives
export function heal(s, n = 1) {
  if (!canHeal(s)) return false
  s.lives = Math.min(s.maxLives, s.lives + n)
  return true
}
