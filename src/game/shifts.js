import { airfield } from '../airport/airfield.js'
import { available, history, projects } from '../airport/projects.js'
import { nearestHold, walled } from './airspace.js'
import { demand, spawn, spawnParked } from './arrivals.js'
import { earn, heal } from './cards/tools.js'
import { draft, draftSites, kindOf } from './draft.js'
import { cards, fire, level, shiftLength, take, usualShift, worsen } from './effects.js'
import { position } from './flight.js'
import { airborne, canWaveOff } from './planes.js'
import { beginStorm, milestoneEvery, shiftDiversions } from './pressure.js'
import { dealRoles } from './roles.js'
import { park, waveOff } from './steer.js'
import { drawTrouble } from './trouble.js'
import { fleet, settleTrucks } from './trucks.js'

// A run goes: lobby, then for each shift a vote, a look at the new jobs
// ("brief") and the shift itself ("live"), until the lives are gone ("over").
// The board shows the trouble first, then opens the vote.
export const revealTime = 4
export const voteTime = 24
// Two votes at once: a building from `sites`, and a perk from `offers`.
export const ballot = (s) => [...(s.sites ?? []), ...s.offers]
// Bigger crews start with an airport that has work for all of them.
export const openingFor = (crew) =>
  [[], [], [], ['east'], ['parallel', 'south'], ['parallel', 'south', 'north']][Math.min(5, crew)]
const briefTime = 7

// `salt` makes two games on the same map deal different cards.
export function fresh(seed = 1, initial = [], shiftCount = 0, salt = 0) {
  const s = {
    seed,
    salt,
    shift: 0,
    shiftCount,
    projects: [...initial],
    sites: [],
    offers: [],
    time: usualShift,
    lives: 3,
    maxLives: 3,
    // Flights the crew may still send away.
    diversions: 2,
    planes: [],
    trucks: [],
    wrecks: [],
    count: 0,
    controllers: 1,
    next: 0,
    wake: 0,
    wakes: {},
    letters: {},
    // What the last votes brought: a building and a perk.
    deal: '',
    choice: '',
    // Cards in force, by level. `drawn` is what comes with the next shift and
    // `past` lists the events so far.
    perks: {},
    strains: {},
    event: '',
    drawn: { strain: '', event: '' },
    past: [],
    gained: [],
    // The shift each card was last offered.
    seen: {},
    // Gate jobs that will take no time.
    instant: 0,
    // Seconds that runways rest and gates are cleaned.
    rest: {},
    cleaning: {},
    // Who is in the room and what each of them does this shift.
    crew: [],
    roles: {},
    // Counters that cards keep, for this shift and for the whole run.
    now: {},
    tally: {},
    clock: 0,
    phase: 'lobby',
    notice: '',
    ttl: 0,
    stats: {
      landed: 0,
      launched: 0,
      lost: 0,
      crashes: 0,
      bumps: 0,
      diverted: 0,
      treated: 0,
      fines: 0,
      waveOffs: 0,
      ontime: 0,
      late: 0,
      used: 0,
      milestones: 0,
      rush: 0,
      reports: 0,
      quiet: 0,
    },
  }
  s.mark = opening(s)
  return s
}
// What the vote screen compares the finished shift against.
const opening = (s) => ({
  lives: s.lives,
  landed: s.stats.landed,
  launched: s.stats.launched,
  ontime: s.stats.ontime,
  used: s.stats.used,
})
// Everybody is ready: show the first trouble and the first vote.
export function startRun(s) {
  if (s.phase !== 'lobby') return
  if (!s.projects.length) s.projects = [...openingFor(s.crew.length)]
  openVote(s)
}
export function openVote(s) {
  s.drawn = drawTrouble(s)
  s.sites = draftSites(s)
  s.offers = draft(s)
  s.seen = { ...s.seen, ...Object.fromEntries(ballot(s).map((id) => [id, s.shift])) }
  s.phase = 'vote'
  s.voteTime = revealTime + voteTime
}
export function endShift(s, over) {
  if (s.lives > 0) {
    fire(s, 'shift')
    s.gained = []
  }
  if (over) s.phase = 'over'
  else openVote(s)
}
export function startNextShift(s, votes) {
  if (s.phase !== 'vote') return
  // Ties use the printed order, and so do votes that nobody took part in.
  const count = (id) => votes.filter((v) => v === id).length
  const winner = (options) => options.slice().sort((a, b) => count(b) - count(a))[0]
  const won = [winner(s.sites ?? []), winner(s.offers)].filter(Boolean)
  const deal = won.find((id) => kindOf(id) === 'build'),
    card = won.find((id) => kindOf(id) !== 'build')
  s.choice = card ?? deal ?? ''
  s.deal = ''
  s.added = []
  s.gained = []
  const { strain = '', event = '' } = s.drawn ?? {}
  if (strain) worsen(s, strain)
  s.notice = 'Shift ' + (s.shift + 1)
  if (deal) construct(s, deal)
  if (card) {
    const news = deal ? s.notice : ''
    take(s, card)
    s.notice = cards[card].name + (level(s, card) > 1 ? ' · Level ' + level(s, card) : '')
    if (s.gained.length) s.notice += ' · ' + s.gained.map((id) => cards[id].name).join(', ')
    if (news) s.notice = news + ' · ' + s.notice
  }
  // Surviving five shifts earns back a life.
  if (s.shift && s.shift % milestoneEvery === 0) {
    s.stats.milestones++
    const healed = heal(s)
    if (!healed) earn(s, 2)
    s.notice = 'Shift ' + s.shift + ' survived · ' + (healed ? 'A life back' : '+2 diversions')
  }
  s.event = event
  if (event) s.past.push(event)
  beginShift(s)
}
export function beginShift(s) {
  s.shift++
  s.now = {}
  for (const p of s.planes) delete p.vip
  if (s.shift > 1) earn(s, shiftDiversions(s))
  delete s.ufo
  delete s.strike
  delete s.sky
  s.storm = beginStorm(s)
  s.mark = opening(s)
  s.length = shiftLength(s)
  s.time = s.length
  s.ttl = 6
  s.sites = []
  s.offers = []
  s.voteTime = 0
  dealRoles(s)
  fleet(s)
  if (s.shift === 1) {
    // The first arrivals are already on their way.
    const { initial } = demand(s)
    for (let i = 0; i < initial; i++) spawn(s, Math.max(0, 0.75 - i * 0.3))
    // With three or more, some would have nothing to do until one has landed.
    if (s.crew.length > 2) spawnParked(s)
    s.next = demand(s).delay * 0.8
  } else s.next = Math.min(s.next, 4)
  // Alone, the job never changes.
  s.brief = s.crew.length > 1 || s.shift === 1 ? briefTime : 0
  s.phase = s.brief ? 'brief' : 'live'
}
function construct(s, deal) {
  const ids = history(s)
  if (!available(ids, deal)) throw Error('Invalid ballot ' + deal)
  const next = [...ids, deal]
  const before = airfield(s)
  const plan = airfield({ seed: s.seed, projects: next })
  const added = (list, old) => list.filter((a) => !old.some((b) => a.id === b.id)).map((a) => a.id)
  s.added = [...added(plan.stands, before.stands), ...added(plan.runways, before.runways)]
  s.projects = next
  s.deal = deal
  if (deal === 'estates') earn(s, 3)
  s.notice = projects[deal].name + ' approved'
  settleTrucks(s)
  for (const p of s.planes) {
    // Lines drawn for the old airport may lead through a new tower, or to the
    // wrong end of a runway.
    const strip = p.state === 'Landing' && plan.runways.find((r) => r.id === p.runway)
    const turned = strip && strip.axis[0] * p.field.axis[0] + strip.axis[1] * p.field.axis[1] < 0
    if (canWaveOff(p) && (turned || p.tiles.some((tile) => walled(s, tile)))) {
      waveOff(s, p)
      s.notice = 'New tower · ' + p.id + ' goes around'
    } else if (airborne(p) && ((p.orbit && walled(s, p.orbit)) || p.tiles?.some((tile) => walled(s, tile)))) {
      const tile = nearestHold(s, p, [position(p)[0], position(p)[2]])
      if (tile) park(s, p, tile)
    }
    delete p.next
    if (p.plan?.some((tile) => walled(s, tile))) delete p.plan
  }
}
