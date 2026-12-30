import { communityImpact, settleImpact } from './community.js'
import { launchBonus, paceFactor, rush } from './civic.js'
import { CubicBezierCurve3, Vector3 } from 'three'
import { airfield, aircraftSize, standBy, stripBy, runwayFits } from '../airport/airfield.js'
import { mainId } from '../airport/ids.js'
import { available, history, has, projects, optionsFor } from '../airport/projects.js'
import { masterPlan } from '../airport/planning.js'
import { dot, pointDistance } from '../geometry/geometry.js'
import {
  chosenRunway,
  dispatchPlan,
  gateReason,
  freeStands,
  conflict,
  serviceSeconds,
  servicePool,
  serviceCapacity,
  taxiSnapshot,
  validIntent,
} from './movement.js'
import {
  district,
  slots,
  maxFlights,
  sideFor,
  detour,
  cache,
  forgetCurve,
  curve,
  position,
} from './flight.js'

export const types = [
  ['Jet', '#2986ff', 62, 8],
  ['Commuter', '#ff5245', 78, 10],
  ['Budget', '#ffb71c', 44, 8],
  ['Student', '#a663ef', 84, 13],
  ['Heavy', '#10bbaa', 75, 11],
]
export const services = ['Bags', 'Fuel', 'Tug']
export const jobFor = (p) => (p.freighter && p.step === 0 ? 'Pallets' : services[p.step])
export const typeFor = (p) => (p.freighter ? 'Freighter' : types[p.kind][0])
export const airborne = (p) => p?.state === 'Inbound' || p?.state === 'Holding'
export const gates = (s) => airfield(s).stands.map((g) => g.id)
export const busy = (s) => s.planes.find((p) => p.state === 'Landing' || p.state === 'Departing')
export const maxShifts = (s) => s.shiftCount || 2
const fieldData = ({ id, a, b, axis, width }) => ({ id, a, b, axis, width })
export function closedApproach(s, p, side) {
  return has(s, 'casino') && p.runway === mainId && p.field.axis[0] > 0 && side === district(s.seed)
}
function assignRunway(s, p, r) {
  const reversal = p.field && dot(p.field.axis, r.axis) < 0
  if (p.runway !== r.id || reversal) {
    if (reversal) p.route *= -1
    delete p.taxi
    delete p.short
    delete p.path
  }
  p.runway = r.id
  if (p.taxi && !validIntent(airfield(s), p, airborne(p), p.taxi)) {
    delete p.taxi
    delete p.short
  }
  p.field = fieldData(r)
  if (airborne(p) && closedApproach(s, p, p.route)) {
    p.route = -district(s.seed)
    delete p.path
  }
}
export function towerConflict(s, p, course) {
  if (!has(s, 'casino')) return false
  course ??= curve(p)
  const obstacle = masterPlan(s).obstacle
  if (!obstacle) return false
  // The protected radius includes the roof and a wing margin. Check every
  // drawn segment, even when the last stroke ends on the open side.
  let prev = course.getPoint(0)
  for (const segment of course.curves) {
    for (let j = 1; j <= 16; j++) {
      const next = segment.getPoint(j / 16)
      if (
        Math.min(prev.y, next.y) < obstacle.height + 0.32 &&
        pointDistance(obstacle.at, [prev.x, prev.z], [next.x, next.z]) < 1.46
      )
        return true
      prev = next
    }
  }
  return false
}
export const canWaveOff = (p) => p?.state === 'Landing' && p.age < p.duration * 0.75
// A missed approach starts at the interpolated flight, climbs along the
// current heading and meets the holding orbit on its tangent. Only four
// points and the rejoin phase need to travel to the other controllers.
function waveOff(s, p) {
  if (!canWaveOff(p)) return 'Already on the runway'
  const t = p.age / (0.75 * p.duration),
    path = curve(p)
  const start = path.getPoint(t)
  const heading = path.getPoint(Math.min(1, t + 0.015)).sub(start)
  heading.y = 0
  if (heading.length() < 0.0001) heading.set(p.field.axis[0], 0, p.field.axis[1])
  heading.normalize()
  const [cx, , cz] = slots[p.slot]
  const angle = Math.atan2((start.x - cx) / 6.2, (start.z - cz) / 4.7) + 0.95
  const finish = new Vector3(cx + 6.2 * Math.sin(angle), 4.8, cz + 4.7 * Math.cos(angle))
  const tangent = new Vector3(6.2 * Math.cos(angle), 0, -4.7 * Math.sin(angle)).normalize()
  const distance = start.distanceTo(finish)
  const climb = start.clone().addScaledVector(heading, Math.min(6, distance * 0.28 + 2))
  climb.y = 5.3
  const join = finish.clone().addScaledVector(tangent, -Math.min(6, distance * 0.31 + 1))
  join.y = 5.25
  const points = [start, climb, join, finish]
  p.climb = points.map((q) => q.toArray())
  p.rejoin = (angle - p.slot + Math.PI * 4) / 0.47
  p.duration = Math.max(4, new CubicBezierCurve3(...points).getLength() / 5.6)
  p.age = 0
  p.state = 'Going around'
  p.fuel = Math.max(0.1, p.fuel - 3)
  forgetCurve(p)
  for (const key of [
    'start',
    'path',
    'track',
    'park',
    'entryAge',
    'gate',
    'travel',
    'impact',
    'works',
    'wait',
    'padIndex',
  ])
    delete p[key]
  s.stats.waveOffs++
  s.notice = p.id + ' going around · Gate released'
  s.ttl = 3
}
export function ballot(s) {
  return s.offers?.length ? s.offers : optionsFor(s.seed, history(s), s.shift)
}
export function startNextShift(s, votes) {
  if (s.phase !== 'vote') return
  const ids = history(s)
  const options = ballot(s)
  // Raw votes are validated by the room too. Ties use the printed order.
  const valid = votes.filter((v) => options.includes(v))
  const count = (id) => valid.filter((v) => v === id).length
  const deal = options.slice().sort((a, b) => count(b) - count(a))[0]
  if (deal) {
    if (!available(ids, deal)) throw Error('Invalid ballot ' + deal)
    const next = [...ids, deal]
    const plan = airfield({ seed: s.seed, projects: next })
    s.projects = next
    s.deal = deal
    for (const p of s.planes)
      if (airborne(p) || p.state === 'At gate') assignRunway(s, p, chosenRunway(plan, p))
    if (deal === 'estates') s.score += 350
    s.notice = projects[deal].name + ' approved · Shift ' + (s.shift + 1)
    if (deal === 'casino') {
      for (const p of s.planes) {
        if (!canWaveOff(p) || !towerConflict(s, p)) continue
        // Do not recall an aircraft which has already passed the new tower.
        const path = curve(p),
          start = p.age / (0.75 * p.duration),
          building = masterPlan(s).obstacle
        if (
          !Array.from({ length: 80 }, (_, i) => path.getPoint(start + ((1 - start) * i) / 79)).some(
            (q) => Math.hypot(q.x - building.at[0], q.z - building.at[1]) < 1.55,
          )
        )
          continue
        waveOff(s, p)
        s.notice = 'New tower · ' + p.id + ' going around'
      }
    }
  } else {
    s.notice = 'Full build-out · Shift ' + (s.shift + 1)
  }
  s.shift++
  s.phase = 'live'
  s.time = 120
  s.next = 0
  s.ttl = 6
  s.offers = []
  s.voteTime = 0
}
// More controllers only raise demand if the layout can absorb it. A
// second intersecting strip does not double throughput. Leave a longer
// service window after each clustered pair of arrivals.
export function demand(s) {
  const plan = airfield(s)
  const independent = plan.runways.some((r) =>
    plan.runways.some((q) => q !== r && !r.conflicts.includes(q.id)),
  )
  const team = Math.max(1, Math.min(5, s.controllers || 1))
  const headroom = Math.max(0, Math.floor((plan.stands.length - 3) / 2))
  const bonus = independent ? Math.min(headroom, 1 + Math.floor(team / 2)) : 0
  const capacity = Math.min(maxFlights, 5 + bonus)
  const base = has(s, 'express') ? 10 : s.shift >= 2 ? 12 : 16
  const groundTime = (has(s, 'deice') ? 4 : 0) + (has(s, 'cargo') ? 2 : 0)
  const interval =
    independent && headroom
      ? Math.max(8, base - (team === 1 ? 0 : team >= 4 ? 3 : 1.5)) + groundTime * 0.35
      : base + groundTime
  const paired = independent && headroom > 0 && team > 1
  const delay = Math.max(5, (paired ? interval * [0.58, 1.42, 1, 1][s.count % 4] : interval) * paceFactor(s))
  const limit = independent && headroom ? 4 : has(s, 'deice') && has(s, 'cargo') ? 2 : 3
  const waiting = s.planes.filter((p) => airborne(p) || p.state === 'Going around')
  const next = incoming(s)
  const blocked =
    s.planes.length >= capacity
      ? 'Bank full'
      : waiting.length >= limit
        ? 'Stack full'
        : next.freighter && waiting.some((p) => p.freighter)
          ? 'Freight hold'
          : ''
  return { capacity, delay, blocked, initial: independent && headroom >= 2 ? 4 : 3 }
}
export function incoming(s, n = s.count) {
  const heavyInterval = has(s, 'sorting') ? 3 : 4
  const kind =
    n < 3
      ? n
      : (has(s, 'cargo') || has(s, 'wide')) && (n - 3) % heavyInterval === 0
        ? 4
        : (n + Math.floor(n / 4)) % 4
  const freighter = kind === 4 && has(s, 'cargo') && (!has(s, 'wide') || ((n - 3) / heavyInterval) % 3 !== 2)
  return { kind, freighter, id: ['SK', 'FL', 'BJ', 'ST', freighter ? 'MC' : 'HV'][kind] + (101 + n * 17) }
}
function spawn(s) {
  const slot = slots.findIndex((_, i) => !s.planes.some((p) => p.slot === i))
  if (slot < 0) return
  const { id, kind, freighter } = incoming(s)
  s.count++
  const p = {
    id,
    ...(kind === 4 ? { freighter } : {}),
    slot,
    kind,
    seed: s.seed,
    route: Math.sign(slots[slot][2]),
    state: 'Inbound',
    fuel: types[kind][2],
    age: 0,
    owner: 0,
  }
  assignRunway(s, p, airfield(s).runways[0])
  s.planes.push(p)
}
export function fresh(seed = 1, initial = [], shiftCount = 2) {
  const s = {
    seed,
    shift: 1,
    shiftCount,
    projects: [...initial],
    offers: [],
    time: 120,
    score: 0,
    lives: 3,
    planes: [],
    count: 0,
    controllers: 1,
    next: 18,
    wake: 0,
    wakes: {},
    letters: {},
    deal: '',
    phase: 'ready',
    notice: '',
    ttl: 0,
    stats: {
      landed: 0,
      launched: 0,
      lost: 0,
      diverted: 0,
      treated: 0,
      fines: 0,
      waveOffs: 0,
      rush: 0,
      reports: 0,
      quiet: 0,
    },
  }
  const { initial: bank } = demand(s)
  for (let i = 0; i < bank; i++) spawn(s)
  return s
}
function clear(s, p, to) {
  const plan = airfield(s),
    active = airborne(p),
    strip = chosenRunway(plan, p)
  if (p.state === 'At gate' && p.step < services.length) return 'Finish ground service first'
  if (!active && p.state !== 'At gate') return 'Already cleared'
  if (!strip || !runwayFits(strip, aircraftSize(p.kind))) return 'Runway too short'
  if (s.planes.some((a) => a.state === 'Landing' && active && a.runway === strip.id)) return 'Runway occupied'
  if (active && s.wakes[strip.id] > 0 && p.kind !== 4) return 'Wait for the wake to clear'
  let gate = p.gate
  if (active) {
    if (to === undefined && p.taxi) to = p.taxi.gate
    const g = to === undefined ? freeStands(s, p)[0] : standBy(plan, to)
    if (!g) return to === undefined ? 'Gates full! Launch a compatible departure' : 'Gate unavailable'
    const why = gateReason(s, p, g)
    if (why) return why
    gate = g.id
  }
  const path = dispatchPlan(s, p, active, gate)
  if (!path) return 'No compatible taxi route'
  if (!active && p.kind !== 4 && s.wakes[strip.id] > path.taxiTime + path.dwell - 0.75)
    return 'Wait for the wake to clear'
  const candidate = {
    ...p,
    ...taxiSnapshot(path),
    age: 0,
    gate,
    field: fieldData(strip),
    park: standBy(plan, gate).at,
  }
  if (active) {
    candidate.entryAge = p.age
    candidate.start = position(p)
    candidate.state = 'Landing'
    candidate.duration =
      types[p.kind][3] +
      detour(candidate, p.route) +
      Math.min(7, Math.max(0, curve(candidate).getLength() - 43) / 8)
    if (candidate.path && towerConflict(s, candidate))
      return 'Casino tower in path · Redraw or choose a preset'
    candidate.impact = communityImpact(s, p.kind, strip.id, false)
    candidate.works = has(s, 'repave')
  } else {
    candidate.state = 'Departing'
    candidate.impact = communityImpact(s, p.kind, strip.id, true)
    candidate.duration = path.taxiTime + path.dwell + 4
  }
  const error = conflict(s, candidate)
  if (error) return error
  Object.assign(p, candidate)
  // A traced arrival is a plan, never an early gate reservation.
  if (active)
    for (const other of s.planes) {
      if (airborne(other) && other.taxi?.gate === gate) delete other.taxi
    }
  delete p.taxi
  delete p.short
}
export function command(s, id, action, who, to) {
  const p = s.planes.find((a) => a.id === id)
  if (!p || !['ready', 'live'].includes(s.phase)) return
  if (p.owner && p.owner !== who) return 'Another controller has this flight'
  const active = airborne(p)
  if (action === 'runway' && (active || p.state === 'At gate')) {
    const r = stripBy(airfield(s), to)
    if (!r || !runwayFits(r, aircraftSize(p.kind))) return 'Runway too short'
    assignRunway(s, p, r)
    return
  }
  if (action === 'draw' && active) {
    if (
      !Array.isArray(to) ||
      !to.length ||
      to.length > 10 ||
      !to.every(
        (a) =>
          Array.isArray(a) &&
          a.length === 2 &&
          a.every(Number.isFinite) &&
          Math.abs(a[0]) <= 34 &&
          Math.abs(a[1]) <= 19,
      )
    )
      return 'Invalid path'
    const side = sideFor(p, to.at(-1))
    if (closedApproach(s, p, side)) return 'Approach closed'
    if (towerConflict(s, { ...p, path: to, route: side }))
      return 'Casino tower in path · Redraw or choose a preset'
    p.route = side
    p.path = to
    return
  }
  if (action === 'resetTaxi' && (active || p.state === 'At gate')) {
    delete p.taxi
    delete p.short
    return
  }
  if (action === 'taxi' && (active || p.state === 'At gate') && typeof to !== 'boolean') {
    const plan = airfield(s)
    if (!validIntent(plan, p, active, to)) return 'Invalid taxi route'
    if (active) {
      const why = gateReason(s, p, standBy(plan, to.gate))
      if (why) return why
    }
    const intent = { gate: to.gate, portal: to.portal, stroke: to.stroke }
    const path = dispatchPlan(s, p, active, to.gate, false, [], intent)
    if (!path) return 'No compatible taxi route'
    p.taxi = intent
    p.short = path.fast
    return
  }
  if (action === 'taxi' && p.state === 'At gate') {
    if (typeof to !== 'boolean') return 'Invalid junction'
    const path = dispatchPlan(s, p, false, p.gate, to, [], null)
    if (to && !path?.fast) return 'Use the full runway for this flight'
    delete p.taxi
    p.short = to
    return
  }
  if (action === 'route' && active) {
    if (![-1, 1].includes(to) || closedApproach(s, p, to)) return 'Approach closed'
    p.route = to
    delete p.path
    return
  }
  if (action === 'wave') {
    const error = waveOff(s, p)
    if (error) return error
  } else if (action === 'service' && p.state === 'At gate') {
    if (p.remaining || p.step >= services.length) return 'Already assigned'
    if (
      s.planes.filter((a) => a.remaining && servicePool(s, a) === servicePool(s, p)).length >=
      serviceCapacity(s, p)
    )
      return jobFor(p) + ' crew busy'
    p.remaining = p.duration = serviceSeconds(s, p)
  } else if (action === 'clear') {
    const error = clear(s, p, to)
    if (error) return error
  } else if (action === 'hold' && active) {
    if (p.state === 'Holding') return 'Already holding'
    p.state = 'Holding'
  } else if (action === 'divert' && active) {
    p.start = position(p)
    p.state = 'Diverting'
    p.age = 0
    s.score -= 50
    s.stats.diverted++
  } else return 'Flight already committed'
  p.owner = 0
  s.phase = 'live'
}
function award(s, p, points, reason = '') {
  const civic = settleImpact(s, p.impact)
  points += civic.points
  delete p.impact
  s.score += points
  s.notice = p.id + '  +' + points + reason + civic.label
  s.ttl = 2
  if (p.kind === 4) {
    s.wakes[p.runway] = 6
    s.wake = 6
  }
}
export function tick(s, dt) {
  if (s.phase === 'vote') {
    s.voteTime = Math.max(0, s.voteTime - dt)
    return
  }
  if (s.phase === 'ready') for (const p of s.planes) p.age += dt
  if (s.phase !== 'live') return
  const beforeRush = rush(s)
  s.time = Math.max(0, s.time - dt)
  s.ttl -= dt
  const afterRush = rush(s)
  for (const id in s.wakes) s.wakes[id] = Math.max(0, s.wakes[id] - dt)
  s.wake = Math.max(0, ...Object.values(s.wakes))
  s.next = Math.max(0, s.next - dt)
  if (s.next <= 0 && !demand(s).blocked) {
    spawn(s)
    s.next = demand(s).delay
  }
  s.planes = s.planes.filter((p) => {
    p.age += dt
    if (p.remaining) p.remaining = Math.max(0, p.remaining - dt)
    if (p.remaining === 0) {
      p.step++
      delete p.remaining
    }
    if (airborne(p) || p.state === 'Going around') {
      p.fuel -= dt * (p.state === 'Holding' ? 0.74 : 1)
      if (p.fuel <= 0) {
        s.lives = Math.max(0, s.lives - 1)
        s.stats.lost++
        s.notice = p.id + ' out of fuel!'
        s.ttl = 3
        return false
      }
    }
    if (p.state === 'Going around' && p.age >= p.duration) {
      p.state = 'Holding'
      p.age = p.rejoin
      delete p.climb
      delete p.rejoin
      cache.delete(p)
      assignRunway(s, p, chosenRunway(airfield(s), p))
    }
    if (p.state === 'Diverting' && p.age >= 3) return false
    if (p.state === 'Landing' && p.age >= p.duration) {
      p.state = 'Taxiing'
      p.age = 0
      s.stats.landed++
      award(s, p, (p.kind === 4 ? 200 : 100) + (p.works ? 25 : 0), p.works ? ' · works bonus' : '')
    } else if (p.state === 'Taxiing' && p.age >= p.travel) {
      p.state = 'At gate'
      p.age = 0
      p.step = 0
      delete p.track
      delete p.path
      delete p.start
      assignRunway(s, p, chosenRunway(airfield(s), p))
    } else if (p.state === 'Departing' && p.age >= p.duration) {
      s.stats.launched++
      if (p.wait) s.stats.treated++
      const bonus = launchBonus(s)
      if (bonus.points >= 40) s.stats.rush++
      award(s, p, (p.wait ? 125 : 75) + bonus.points, (p.wait ? ' · winter bonus' : '') + bonus.label)
      return false
    }
    return true
  })
  if (afterRush?.state === 'on' && beforeRush?.state !== 'on') {
    s.next = Math.min(s.next, demand(s).delay)
    s.notice = 'Convention rush · 30s of extra flights'
    s.ttl = 4
  } else if (afterRush?.state === 'soon' && beforeRush?.state !== 'soon') {
    s.notice = 'Convention opens in 15s · Free up stands'
    s.ttl = 4
  }
  if (s.lives <= 0 || (s.time <= 0 && s.shift >= maxShifts(s))) s.phase = 'over'
  else if (s.time <= 0) {
    s.offers = optionsFor(s.seed, history(s), s.shift)
    if (s.offers.length) {
      s.phase = 'vote'
      s.voteTime = 15
    } else {
      s.phase = 'vote'
      startNextShift(s, [])
    }
  }
}
