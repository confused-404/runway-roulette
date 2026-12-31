import { events } from './cards/events.js'
import { perks } from './cards/perks.js'
import { strains, strainLevels } from './cards/strains.js'
import { luck, roll } from './chance.js'
import { glance, tellChange } from './tells.js'

// The rules engine for cards. Three groups act on the same numbers:
//   perks    good, permanent, chosen by vote. Repeats raise their level
//   strains  bad, permanent, drawn. Levels 1 to 3
//   event    strange, drawn, one at a time, gone after its shift
//
// How they combine:
//   1. All perk bonuses to one number ADD UP: +15% and +30% make +45%.
//   2. A bonus is always a rate. "50% faster" divides a time by 1.5, so a time
//      can shrink forever and never reach zero.
//   3. Strains and the event MULTIPLY what is left, so 10% worse is always 10%
//      worse, whatever the crew owns.
//      Buildings that change speed do the same: they are the airport itself.
//   4. A repeat follows the card's growth (`strength` below).
//   5. Triggers run in the order the cards were taken and never set each other
//      off. What they hand out has ceilings, in tools.js.
//   6. One lost life uses up at most one card that saves lives.
//
// The numbers:
//   jobs (speed of gate jobs)  clocks (how slowly departure clocks run)
//   fuel (starting fuel)       burn (how long fuel lasts while circling)
//   speed (flying)             taxi (speed on the ground)
//   gap (time between arrivals)
// and the ones that simply add:
//   due, patience (seconds)    crews, diversions (count)
//   mayday, heavies (percent of arrivals)
//   spacing, wakes, cleaning, warning (seconds)
//   slim, towing (percent)
export const level = (s, id) => s.perks?.[id] ?? 0
export const strain = (s, id) => s.strains?.[id] ?? 0
export const hasEvent = (s, id) => s.event === id
export const cards = { ...perks, ...strains, ...events }

// What n copies of a perk are worth.
//   steady   each copy adds the same            10, 20, 30, 40
//   fading   each copy adds 60% of the last     10, 16, 20, 22
//   growing  each copy adds more than the last  10, 30, 60, 100
//   table    the card lists its own values
export const growths = {
  steady: (n) => n,
  fading: (n) => (1 - 0.6 ** n) / 0.4,
  growing: (n) => (n * (n + 1)) / 2,
}
export function strength(card, n) {
  if (!n) return 0
  if (card.table) return card.table[Math.min(n, card.table.length) - 1]
  return Math.round((card.base ?? 1) * growths[card.grow ?? 'steady'](n))
}
export const maxLevel = (id) => perks[id].table?.length ?? perks[id].max ?? 1
export const power = (s, id) => strength(perks[id], level(s, id))

export const owned = (s) => Object.keys(s.perks ?? {}).filter((id) => s.perks[id] > 0)
function sum(s, key, p) {
  let n = 0
  for (const id of owned(s)) n += perks[id].stats?.(power(s, id), s, p)[key] ?? 0
  return n
}
export function factor(s, key, p) {
  const twist = events[s.event]?.times?.[key] ?? 1
  let n = typeof twist === 'function' ? twist(s, p) : twist
  for (const id in s.strains) n *= (strains[id].times?.[key] ?? 1) ** s.strains[id]
  return n
}
// Numbers where the bonus makes something take less, rather than more.
const costs = ['jobs', 'burn', 'clocks']
// Flying outside this range breaks the picture, not the balance.
const limits = { speed: [0.5, 2.4] }
export function effect(s, key, p) {
  // A drawback can never eat more than 80% of the normal rate.
  const rate = Math.max(0.2, 1 + sum(s, key, p) / 100)
  const n = costs.includes(key) ? factor(s, key, p) / rate : factor(s, key, p) * rate
  return limits[key] ? Math.max(limits[key][0], Math.min(limits[key][1], n)) : n
}
export function extra(s, key, p) {
  let n = sum(s, key, p) + (events[s.event]?.plus?.[key] ?? 0)
  for (const id in s.strains) n += (strains[id].plus?.[key] ?? 0) * s.strains[id]
  return n
}
// The bonus from perks alone, for showing how a new card adds to the others.
export const bonus = sum

// Tell every card about something that just happened. A hook returns whether
// it did something, and the label names those that did.
export function fire(s, happening, p, e = {}) {
  const did = []
  const run = (id, card, n) => {
    const act = card?.on?.[happening]
    if (!act) return
    const before = glance(s)
    if (!act(s, p, e, n)) return
    did.push(card.art)
    tellChange(s, card.art, before, { card: id, by: p?.id })
  }
  for (const id of owned(s)) run(id, perks[id], power(s, id))
  run(s.event, events[s.event])
  return did.length ? ' ' + did.join('') : ''
}

// Whether the board may deal a perk, and adding one.
export const possible = (s, id) =>
  level(s, id) < maxLevel(id) &&
  !perks[id].excludes?.some((other) => level(s, other)) &&
  (perks[id].when?.(s) ?? true)
// Instant cards act and are gone. The others stay and gain a level.
export function take(s, id) {
  const card = perks[id]
  if (!card.instant) s.perks[id] = level(s, id) + 1
  card.now?.(s, strength(card, card.instant ? 1 : level(s, id)), {
    random: (n, tiers) => randomPerks(s, n, tiers),
    strain: () => worsen(s),
    luck: roll(luck(s), 'take', s.shift, id),
  })
}
// A card that is used up loses a level.
export function spend(s, id) {
  if (--s.perks[id] <= 0) delete s.perks[id]
}
function randomPerks(s, n, tiers) {
  for (let i = 0; i < n; i++) {
    const pool = Object.keys(perks).filter(
      (id) =>
        !perks[id].instant &&
        !perks[id].bad &&
        (!tiers || tiers.includes(perks[id].tier ?? 'common')) &&
        possible(s, id),
    )
    if (!pool.length) return
    const id = pool[Math.floor(roll(luck(s), 'gift', s.shift, i, s.gained.length) * pool.length)]
    take(s, id)
    s.gained.push(id)
  }
}
export function strainPool(s) {
  return Object.keys(strains).filter((id) => strain(s, id) < strainLevels && (strains[id].when?.(s) ?? true))
}
export function worsen(s, id) {
  if (!id) {
    const pool = strainPool(s)
    id = pool[Math.floor(roll(luck(s), 'worsen', s.shift, Object.values(s.strains).join()) * pool.length)]
  }
  if (id) s.strains[id] = strain(s, id) + 1
  return id
}
export const strainTotal = (s) => Object.values(s.strains ?? {}).reduce((n, v) => n + v, 0)
export const usualShift = 105
export const shiftLength = (s) => events[s.event]?.time ?? usualShift
