import { facts } from '../airport/facts.js'
import { events } from '../game/cards/events.js'
import { perks } from '../game/cards/perks.js'
import { strains } from '../game/cards/strains.js'
import { canHeal } from '../game/cards/tools.js'
import { kindOf, tierOf, tiers } from '../game/draft.js'
import { bonus, cards, level, maxLevel, strain, strength } from '../game/effects.js'
import { backingFrom, layoverFrom, milestoneEvery } from '../game/pressure.js'
import { proposal, terminalRoad } from '../airport/planning.js'
import { projects } from '../airport/projects.js'
import { airfield, onStrip } from '../airport/airfield.js'

const points = (ps) => ps.map((p) => p.map((n) => +n.toFixed(2)).join(',')).join(' ')
const poly = (ps, color) => '<polygon points="' + points(ps) + '" fill="' + color + '"/>'
const trace = (ps, width, color, dash = '') =>
  '<polyline points="' +
  points(ps) +
  '" fill="none" stroke="' +
  color +
  '" stroke-width="' +
  width +
  '" stroke-dasharray="' +
  dash +
  '"/>'
const dot = ([x, z], r, c) => '<circle cx="' + x + '" cy="' + z + '" r="' + r + '" fill="' + c + '"/>'
const gold = '#ffd164',
  teal = '#86ddd0',
  steel = '#527286'

export function diagram(after, before = null) {
  const p = after.plan,
    base = before?.plan
  const changed = (key, item) => {
    if (!base) return false
    const old = base[key].find((other) => other.id === item.id)
    return !old || JSON.stringify(item) !== JSON.stringify(old)
  }
  let art = ''
  const extra = before ? before.footprint.region : after.footprint.region
  for (const { points: bend } of after.detours) art += trace(bend, 0.5, '#6f8a93')
  art += poly(after.footprint.region[0], before ? '#5a7a55' : '#234854') + poly(extra[0], '#234854')
  for (const lane of p.lanes)
    art += trace(
      lane.points,
      lane.spur ? 0.18 : 0.36,
      lane.closed ? '#ff765c' : changed('lanes', lane) ? gold : '#87a0ac',
    )
  for (const r of p.runways) {
    const revised = !base
      ? false
      : !base.runways.some((q) => r.id === q.id && r.length === q.length && r.axis[0] === q.axis[0])
    art +=
      poly(r.polygon, revised ? gold : steel) +
      trace([r.a, r.b], 0.11, revised ? '#473518' : '#eaf4eb', '.7 .44')
    art += poly(
      [onStrip(r, 2), onStrip(r, 0.59, -r.width * 0.32), onStrip(r, 0.59, r.width * 0.32)],
      revised ? '#473518' : '#96fff1',
    )
  }
  for (const k of ['terminals', 'facilities'])
    for (const b of p[k]) art += poly(b.polygon, changed(k, b) ? gold : '#e4f0eb')
  for (const l of p.links) art += trace(l.points, 0.29, changed('links', l) ? gold : teal, '.46 .29')
  for (const g of p.stands) art += dot(g.at, 0.3 + 0.11 * g.size, changed('stands', g) ? gold : teal)
  // City deals happen beyond the fence, so draw the part that changes.
  const civic = []
  if (p.projects.includes('boulevard')) {
    const road = after.streets
      .find((a) => a.id === terminalRoad(after.city))
      .path.filter((q) => Math.abs(q[0]) < 13)
    const fresh = base && !base.projects.includes('boulevard')
    art += trace(road, 1.42, fresh ? gold : '#6f8a93') + trace(road, 0.14, '#234854')
    civic.push(...road)
  }
  const hall = after.city.blocks.find((b) => b.use === 'convention')
  if (hall) {
    const fresh = base && !base.projects.includes('convention')
    art += poly(hall.boundary, fresh ? '#5a7a55' : '#35566a')
    for (const { plot } of after.buildings)
      if (plot.blockId === hall.id) art += poly(plot.polygon, fresh ? gold : '#e4f0eb')
    civic.push(...hall.boundary)
  }
  if (after.obstacle) {
    const [x, z] = after.obstacle.at
    art +=
      trace(
        [
          [x - 1, z - 1],
          [x + 1, z + 1],
        ],
        0.48,
        '#ff846d',
      ) +
      trace(
        [
          [x + 1, z - 1],
          [x - 1, z + 1],
        ],
        0.48,
        '#ff846d',
      )
  }
  if (p.projects.includes('council'))
    for (const plot of after.exposedHomes) art += dot(plot.at, 0.39, '#ff9676')
  for (const home of after.homes) art += dot(home, 0.42, '#ff9b86')
  const area = [...civic, ...after.footprint.region[0], ...after.homes]
  if (after.obstacle) area.push(after.obstacle.at)
  const xs = area.map((a) => a[0]),
    zs = area.map((a) => a[1])
  const x = Math.min(...xs) - 2,
    z = Math.min(...zs) - 2
  return (
    '<svg class="plan" viewBox="' +
    [x, z, Math.max(...xs) - x + 2, Math.max(...zs) - z + 2].join(' ') +
    '">' +
    art +
    '</svg>'
  )
}

export function describeChange(change) {
  const parts = []
  for (const [items, noun] of [
    [change.parcels, 'block'],
    [change.homes, 'home'],
    [change.exposedHomes, 'new overflight'],
    [change.reduced, 'roof limit'],
    [change.detours, 'road'],
    [change.tunnels, 'underpass'],
  ]) {
    const n = Array.isArray(items) ? items.length : items
    if (n)
      parts.push(
        n +
          ' ' +
          noun +
          (n === 1 ? '' : noun === 'underpass' ? 'es' : 's') +
          (noun === 'home' ? ' displaced' : noun === 'road' ? ' realigned' : ''),
      )
  }
  return parts.join(' · ')
}
const factList = (list) =>
  '<ul class="facts">' +
  list.map(({ text, good }) => '<li class="' + (good ? 'gain' : 'cost') + '">' + text + '</li>').join('') +
  '</ul>'
const rarity = (id) => ' <i class="tier ' + tierOf(id) + '">' + tiers[tierOf(id)].name + '</i>'
export const roman = (n) => ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'][n]
const statNames = {
  jobs: 'gate job speed',
  fuel: 'fuel',
  burn: 'circling time',
  clocks: 'clock bonus',
  speed: 'flying speed',
  taxi: 'taxi speed',
  gap: 'time between arrivals',
}
// How a perk adds to what the crew has already, for bonuses that share a number.
function totals(state, id, next) {
  const perk = perks[id]
  if (perk.instant || !perk.stats) return ''
  // Only bonuses that always apply, so leave out whatever this moment adds.
  const calm = { ...state, time: 60, length: 105, lives: 2, now: {}, wakes: {}, planes: [] }
  const after = { ...calm, perks: { ...state.perks, [id]: next } }
  return Object.keys(statNames)
    .map((key) => [statNames[key], bonus(calm, key), bonus(after, key)])
    .filter(([, was, now]) => was && now !== was)
    .map(([name, was, now]) => 'All ' + name + ': ' + signed(was) + ' → ' + signed(now))
    .join('<br>')
}
const signed = (n) => (n < 0 ? '−' : '+') + Math.abs(Math.round(n)) + '%'
function perkCard(state, id) {
  const perk = perks[id],
    has = level(state, id),
    n = strength(perk, has + 1)
  const list = [{ text: perk.text(n), good: true }]
  if (perk.bad) list.push({ text: perk.bad(n), good: false })
  const more = totals(state, id, has + 1)
  return (
    '<button id="' +
    id +
    '" class="mod ' +
    kindOf(id) +
    ' ' +
    tierOf(id) +
    '" aria-pressed="false"><span class="project-label">' +
    (perk.bad ? 'Bargain' : 'Perk') +
    rarity(id) +
    '</span><b>' +
    perk.name +
    (has ? ' <i class="level">' + roman(has + 1) + '</i>' : '') +
    '</b>' +
    factList(list) +
    '<div class="art" aria-hidden="true">' +
    perk.art +
    '</div>' +
    (has ? '<small>Now: ' + perk.text(strength(perk, has)) + '</small>' : '') +
    (more ? '<small class="total">' + more + '</small>' : '') +
    '<span class="impact">' +
    (perk.instant
      ? 'Happens once'
      : maxLevel(id) > 1
        ? 'Level ' + (has + 1) + ' of ' + maxLevel(id)
        : 'One level') +
    '</span></button>'
  )
}
// Rules at the gates that start with the next shift.
export function news(state) {
  const text = {
    [backingFrom]:
      'New from now on: planes back out of a gate slowly and block the taxiway behind it for a few seconds.',
    [layoverFrom]:
      'New from now on: planes marked ⏳ stay at their gate 35s longer. Pick a gate you can spare.',
  }[state.shift + 1]
  return text ? '<p class="news">' + text + '</p>' : ''
}
// The trouble that comes whatever the crew picks.
export function trouble(state) {
  const { strain: worse, event } = state.drawn ?? {}
  if (!worse && !event) return ''
  let html = '<div class="trouble">'
  if (worse) {
    const n = strain(state, worse) + 1
    html +=
      '<div class="strain"><span class="project-label">From now on</span><b>' +
      strains[worse].art +
      ' ' +
      strains[worse].name +
      (n > 1 ? ' <i class="level">' + roman(n) + '</i>' : '') +
      '</b><p>' +
      strains[worse].text(n) +
      '</p></div>'
  }
  if (event) {
    const card = events[event]
    html +=
      '<div class="event"><span class="big" aria-hidden="true">' +
      card.art +
      '</span><div><span class="project-label">Next shift only</span><b>' +
      card.name +
      '</b>' +
      factList([
        ...(card.bad ?? []).map((text) => ({ text, good: false })),
        ...(card.good ?? []).map((text) => ({ text, good: true })),
      ]) +
      '</div></div>'
  }
  return html + '</div>'
}
export function voteCard(state, id) {
  if (cards[id]) return perkCard(state, id)
  const { before, after, change } = proposal(state, id)
  const item = projects[id]
  return (
    '<button id="' +
    id +
    '" aria-pressed="false"><span class="project-label">' +
    item.group +
    rarity(id) +
    '</span><b>' +
    item.name +
    '</b>' +
    factList(facts(state, id)) +
    diagram(after, before) +
    '<span class="impact">' +
    (describeChange(change) || 'Inside existing boundaries') +
    '</span></button>'
  )
}
// How the finished shift went, and what the last project was worth.
export function report(state) {
  const { stats, mark, deal, added } = state
  if (!mark) return ''
  const items = [
    [stats.landed - mark.landed, 'landed'],
    [stats.launched - mark.launched, 'launched'],
    [stats.ontime - mark.ontime, 'on time'],
  ]
  const lost = mark.lives - state.lives
  const used = stats.used - mark.used
  return (
    '<div class="report">' +
    items.map(([n, name]) => '<span><b>' + n + '</b> ' + name + '</span>').join('') +
    (lost > 0 ? '<span class="bad"><b>−' + lost + '</b> ' + (lost > 1 ? 'lives' : 'life') + '</span>' : '') +
    (deal && added?.length ? '<span>' + projects[deal].name + ' used by <b>' + used + '</b></span>' : '') +
    '</div>'
  )
}
export function milestone(state) {
  if (!state.shift) return 'Every ' + milestoneEvery + ' shifts you get a life back.'
  const left = milestoneEvery - (state.shift % milestoneEvery)
  return left === milestoneEvery
    ? '<b>Shift ' +
        state.shift +
        ' survived.</b> You get ' +
        (canHeal(state) ? 'a life back.' : '2 diversions.')
    : left + ' more shift' + (left === 1 ? '' : 's') + ' to the next bonus life.'
}
const collection = (levels) => {
  const ids = Object.keys(levels ?? {})
  if (!ids.length) return ''
  const name = (id) => cards[id].art + ' ' + cards[id].name + (levels[id] > 1 ? ' ' + roman(levels[id]) : '')
  return '<p>' + ids.map(name).join(' · ') + '</p>'
}
export function recap(state) {
  const { stats } = state,
    p = airfield(state)
  return (
    '<div class="summary">' +
    [
      ['Landings', stats.landed],
      ['Departures', stats.launched],
      ['On time', stats.ontime ?? 0],
      ['Late, life lost', stats.late ?? 0],
      ['Diversions', stats.diverted],
      ['Go-arounds', stats.waveOffs ?? 0],
      ['Fuel losses', stats.lost],
      ['Crashes', stats.crashes ?? 0],
      ['Bumps', stats.bumps ?? 0],
      ...(stats.treated ? [['De-iced', stats.treated]] : []),
      ...(stats.reports ? [['Noise reports', stats.reports]] : []),
      ...(stats.rush ? [['Rush launches', stats.rush]] : []),
    ]
      .map(([name, value]) => '<div><b>' + value + '</b>' + name + '</div>')
      .join('') +
    '</div>' +
    collection(state.perks) +
    collection(state.strains) +
    '<p>' +
    p.runways.length +
    ' runway' +
    (p.runways.length === 1 ? '' : 's') +
    ' · ' +
    p.stands.length +
    ' gates' +
    (p.projects.length ? ' · ' + p.projects.map((id) => projects[id].name).join(', ') : '') +
    '</p>'
  )
}
