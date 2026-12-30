import { available, history, projectIds, projects } from '../airport/projects.js'
import { luck, roll, shuffled } from './chance.js'
import { cards, level, possible } from './effects.js'
import { events } from './cards/events.js'
import { perks } from './cards/perks.js'
import { strains } from './cards/strains.js'

// Which three good cards the board brings: a building and two perks, of which
// one is of some use against the trouble that was just drawn.
export const tiers = {
  common: { name: 'Common', odds: 42 },
  uncommon: { name: 'Uncommon', odds: 34 },
  rare: { name: 'Rare', odds: 18 },
  legendary: { name: 'Legendary', odds: 6 },
}
export const kindOf = (id) => (projects[id] ? 'build' : perks[id]?.bad ? 'bargain' : 'perk')
export const cardOf = (id) => projects[id] ?? cards[id]
export const tierOf = (id) => cardOf(id).tier ?? 'common'
// Buildings roll per card, since one of their rarities may hold only one.
const weight = { common: 6, uncommon: 3, rare: 1 }
const bargainOdds = 0.14
// A perk may return after three shifts, so that it can be levelled up. A
// building waits five.
const memory = { build: 5, perk: 3, bargain: 5 }
export const answers = (id, drawn) => {
  const wanted = [...(strains[drawn?.strain]?.helps ?? []), ...(events[drawn?.event]?.helps ?? [])]
  return !!perks[id]?.helps?.some((tag) => wanted.includes(tag))
}

export function draft(s) {
  const seen = s.seen ?? {},
    chosen = []
  const dice = (...parts) => roll(luck(s), 'draft', s.shift, chosen.length, ...parts)
  // Prefer what has not been shown lately, then whatever was shown longest ago.
  const rested = (ids) => {
    const left = ids.filter((id) => !chosen.includes(id))
    const fresh = left.filter((id) => !(s.shift - seen[id] < memory[kindOf(id)]))
    const oldest = Math.min(...left.map((id) => seen[id] ?? 0))
    return fresh.length ? fresh : left.filter((id) => (seen[id] ?? 0) === oldest)
  }
  function perk(ids) {
    const pool = rested(ids)
    if (!pool.length) return false
    // Rarity first, then a card of that rarity, so adding cards never makes
    // the rare ones common. Perks the crew has are twice as likely.
    const open = Object.keys(tiers).filter((tier) => pool.some((id) => tierOf(id) === tier))
    let n = dice('tier') * open.reduce((sum, tier) => sum + tiers[tier].odds, 0)
    const tier = open.find((t) => (n -= tiers[t].odds) < 0) ?? open[0]
    const left = pool.filter((id) => tierOf(id) === tier).flatMap((id) => (level(s, id) ? [id, id] : [id]))
    chosen.push(left[Math.floor(dice('card') * left.length)])
    return true
  }
  function build() {
    const ids = history(s)
    let pool = rested(projectIds.filter((id) => !projects[id].workshop && available(ids, id)))
    if (!pool.length) return false
    let n = dice('card') * pool.reduce((sum, id) => sum + weight[tierOf(id)], 0)
    chosen.push(pool.find((id) => (n -= weight[tierOf(id)]) < 0) ?? pool[0])
    return true
  }
  const legal = Object.keys(perks).filter((id) => possible(s, id))
  const plain = legal.filter((id) => kindOf(id) === 'perk'),
    bargains = legal.filter((id) => kindOf(id) === 'bargain')
  perk(plain.filter((id) => answers(id, s.drawn))) || perk(plain)
  build() || perk(plain)
  ;(s.shift > 1 && dice('kind') < bargainOdds && perk(bargains)) || perk(plain) || build()
  return shuffled(chosen, luck(s), 'table', s.shift)
}
