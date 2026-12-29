import { CurvePath, CubicBezierCurve3, Vector3 } from 'three'
import { airfield, aircraftSize, mainId, standBy, stripBy, onStrip, runwayFits } from './airfield.js'
import { available, history, has, projects, optionsFor } from './projects.js'
import { masterPlan } from './planning.js'
import { dot, sub, normal } from './geometry.js'
import {
  chosenRunway,
  dispatchPlan,
  gateReason,
  freeStands,
  conflict,
  serviceSeconds,
  taxiSnapshot,
  surfacePosition,
  departurePosition,
  validIntent,
} from './movement.js'

export const types = [
  ['Jet', '#2986ff', 62, 8],
  ['Commuter', '#ff5245', 78, 10],
  ['Budget', '#ffb71c', 44, 8],
  ['Student', '#a663ef', 84, 13],
  ['Heavy', '#10bbaa', 75, 11],
]
export const services = ['Bags', 'Fuel', 'Tug']
export const district = (seed) => (seed % 2 ? 1 : -1)
const slots = [
  [-23, 4, 2],
  [20, 4, -6],
  [10, 4, 9],
  [-8, 4, -10],
  [24, 4, 8],
]
export const airborne = (p) => p?.state === 'Inbound' || p?.state === 'Holding'
export const gates = (s) => airfield(s).stands.map((g) => g.id)
export const busy = (s) => s.planes.find((p) => p.state === 'Landing' || p.state === 'Departing')
export const maxShifts = (s) => s.shiftCount || 2

const fieldData = ({ id, a, b, axis, width }) => ({ id, a, b, axis, width })
function place3([x, z], y = 0.38) {
  return [x, y, z]
}
function local(field, [x, z]) {
  const delta = sub([x, z], field.a)
  return [dot(delta, field.axis), dot(delta, normal(field.axis))]
}
const scaleFor = (r) => (r.id === '20' ? 0.58 : r.a[0] < -10 ? 0.87 : 1)
export function approachName(r, side) {
  const [x, z] = normal(r.axis)
  return Math.abs(z) > Math.abs(x) ? (side * z > 0 ? 'South' : 'North') : side * x > 0 ? 'East' : 'West'
}
const townSide = (seed, r) => district(seed) * (r.axis[0] < -0.5 ? -1 : 1)
export function fix(seed, side, r) {
  if (!r) r = airfield({ seed }).runways[0]
  const scale = scaleFor(r)
  return place3(
    onStrip(r, -11 * scale, side * (side === townSide(seed, r) ? 10 : 7) * scale - 0.65 * r.axis[0]),
    3,
  )
}
export const sideFor = (p, at) => (local(p.field, at)[1] < 0 ? -1 : 1)
export function detour(p, side) {
  const [x, , z] = slots[p.slot]
  const entry = sideFor(p, [x, z])
  return (side === entry ? 0 : 3) + (side === townSide(p.seed, p.field) ? 1 : 0)
}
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
function spawn(s) {
  const slot = slots.findIndex((_, i) => !s.planes.some((p) => p.slot === i))
  if (slot < 0) return
  const n = s.count++,
    kind = n < 3 ? n : (has(s, 'cargo') || has(s, 'wide')) && n % 3 === 0 ? 4 : (n + Math.floor(n / 4)) % 4
  const p = {
    id: ['SK', 'FL', 'BJ', 'ST', 'MC'][kind] + (101 + n * 17),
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
    next: 18,
    wake: 0,
    wakes: {},
    deal: '',
    phase: 'ready',
    notice: '',
    ttl: 0,
    stats: { landed: 0, launched: 0, lost: 0, diverted: 0, treated: 0, fines: 0 },
  }
  airfield(s)
  for (let i = 0; i < 3; i++) spawn(s)
  return s
}

function clear(s, p, to) {
  const plan = airfield(s),
    active = airborne(p),
    strip = chosenRunway(plan, p)
  if (p.state === 'At gate' && p.step < services.length) return 'Finish ground service first'
  if (!active && p.state !== 'At gate') return 'Already cleared'
  if (!strip || !runwayFits(strip, aircraftSize(p.kind))) return 'Runway too short'
  if (s.planes.some((a) => (a.state === 'Landing' || a.state === 'Departing') && a.runway === strip.id))
    return 'Runway occupied'
  if (s.wakes[strip.id] > 0 && p.kind !== 4) return 'Wait for the wake to clear'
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
    candidate.noisy =
      aircraftSize(p.kind) > 1 && has(s, 'estates') && masterPlan(s).arrivalNoise.includes(strip.id)
    candidate.works = has(s, 'repave')
  } else {
    candidate.state = 'Departing'
    candidate.departureNoise =
      aircraftSize(p.kind) > 1 && has(s, 'estates') && masterPlan(s).departureNoise.includes(strip.id)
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
  if (action === 'service' && p.state === 'At gate') {
    if (p.remaining || p.step >= services.length) return 'Already assigned'
    const capacity = p.step === 1 && has(s, 'maintenance') ? 2 : 1
    if (s.planes.filter((a) => a.remaining && a.step === p.step).length >= capacity)
      return services[p.step] + ' crew busy'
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
  s.score += points
  s.notice = p.id + '  +' + points + reason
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
  s.time = Math.max(0, s.time - dt)
  s.ttl -= dt
  for (const id in s.wakes) s.wakes[id] = Math.max(0, s.wakes[id] - dt)
  s.wake = Math.max(0, ...Object.values(s.wakes))
  if ((s.next -= dt) <= 0 && s.planes.length < slots.length) {
    spawn(s)
    s.next = has(s, 'express') ? 10 : s.shift >= 2 ? 12 : 16
  }
  s.planes = s.planes.filter((p) => {
    p.age += dt
    if (p.remaining) p.remaining = Math.max(0, p.remaining - dt)
    if (p.remaining === 0) {
      p.step++
      delete p.remaining
    }
    if (airborne(p)) {
      p.fuel -= dt * (p.state === 'Holding' ? 0.74 : 1)
      if (p.fuel <= 0) {
        s.lives = Math.max(0, s.lives - 1)
        s.stats.lost++
        s.notice = p.id + ' out of fuel!'
        s.ttl = 3
        return false
      }
    }
    if (p.state === 'Diverting' && p.age >= 3) return false
    if (p.state === 'Landing' && p.age >= p.duration) {
      p.state = 'Taxiing'
      p.age = 0
      s.stats.landed++
      if (p.noisy) s.stats.fines += 40
      award(
        s,
        p,
        (p.kind === 4 ? 200 : 100) + (p.works ? 25 : 0) - (p.noisy ? 40 : 0),
        (p.works ? ' · works bonus' : '') + (p.noisy ? ' · −40 noise' : ''),
      )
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
      if (p.departureNoise) s.stats.fines += 40
      award(
        s,
        p,
        (p.wait ? 125 : 75) - (p.departureNoise ? 40 : 0),
        (p.wait ? ' · winter bonus' : '') + (p.departureNoise ? ' · −40 noise' : ''),
      )
      return false
    }
    return true
  })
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
const line = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k)
// Keep significant turns, independent of the frequency of pointer events.
export function simplify(samples, tolerance = 0.85) {
  const indices = [0, samples.length - 1]
  while (indices.length < 11) {
    let best = tolerance,
      insert,
      index
    for (let j = 1; j < indices.length; j++) {
      const [x, z] = samples[indices[j - 1]],
        end = samples[indices[j]]
      const dx = end[0] - x,
        dz = end[1] - z
      for (let i = indices[j - 1] + 1; i < indices[j]; i++) {
        const [u, v] = samples[i],
          t = Math.max(0, Math.min(1, ((u - x) * dx + (v - z) * dz) / (dx * dx + dz * dz || 1)))
        const d = Math.hypot(u - x - t * dx, v - z - t * dz)
        if (d > best) {
          best = d
          insert = j
          index = i
        }
      }
    }
    if (!insert) break
    indices.splice(insert, 0, index)
  }
  return indices.slice(1).map((i) => samples[i])
}
const cache = new WeakMap()
export function curve(p) {
  if (p.start && cache.has(p)) return cache.get(p)
  const start = p.start || position(p),
    a = (p.entryAge ?? p.age) * 0.47 + p.slot
  const nodes = [new Vector3(...start)]
  const r = p.field,
    scale = scaleFor(r),
    entry = fix(p.seed, p.route, r)
  const via = p.path?.map(([x, z]) => [x, 3.6, z]) || [entry]
  const [forward] = local(r, [start[0], start[2]])
  if (!p.path && forward < -7 * scale) {
    const shift = Math.min(8 * scale, (-7 * scale - forward) * 1.5)
    via[0] = [entry[0] - r.axis[0] * shift, 3, entry[2] - r.axis[1] * shift]
  }
  const join = new Vector3(...place3(onStrip(r, -10 * scale), 2))
  for (const v of via) {
    const q = new Vector3(...v)
    if (q.distanceTo(nodes.at(-1)) > 1.6 && q.distanceTo(join) > 2) nodes.push(q)
  }
  // Avoid a hairpin when a stroke ends on the runway itself.
  const last = () => local(r, [nodes.at(-1).x, nodes.at(-1).z])
  if (nodes.length > 1 && last()[0] > -10 * scale && Math.abs(last()[1]) < 3 * scale) nodes.pop()
  if (last()[0] > -13 * scale)
    nodes.push(new Vector3(...place3(onStrip(r, -16 * scale, p.route * 4.5 * scale), 2.9)))
  // Round sudden direction reversals by moving the corner onto its inside arc.
  for (let i = 1; i < nodes.length - 1; i++) {
    const q = nodes[i],
      left = nodes[i - 1].clone().sub(q),
      right = nodes[i + 1].clone().sub(q)
    const cut = Math.min(3, left.length() * 0.35, right.length() * 0.35)
    const bend = left.normalize().dot(right.normalize())
    if (bend > 0.1) q.addScaledVector(left, cut * bend * 0.5).addScaledVector(right, cut * bend * 0.5)
  }
  nodes.push(join, new Vector3(...place3(r.a)))
  const tangents = nodes.map((q, i) => {
    if (!i) {
      const heading = new Vector3(6.2 * Math.cos(a), 0, -4.7 * Math.sin(a)).normalize()
      return nodes[1].clone().sub(q).normalize().lerp(heading, 0.28).normalize()
    }
    if (i >= nodes.length - 2) return new Vector3(r.axis[0], -0.162 / scale, r.axis[1]).normalize()
    const incoming = q
        .clone()
        .sub(nodes[i - 1])
        .normalize(),
      outgoing = nodes[i + 1].clone().sub(q).normalize()
    const bisector = incoming.clone().add(outgoing)
    if (bisector.length() < 0.5) return new Vector3(-r.axis[0], 0, -r.axis[1])
    return bisector.normalize()
  })
  const c = new CurvePath()
  for (let i = 1; i < nodes.length; i++) {
    const u = nodes[i - 1],
      v = nodes[i],
      h = Math.min(7, u.distanceTo(v) * 0.39)
    const seg = new CubicBezierCurve3(
      u,
      u.clone().addScaledVector(tangents[i - 1], h),
      v.clone().addScaledVector(tangents[i], -h),
      v,
    )
    seg.arcLengthDivisions = 36
    c.add(seg)
  }
  if (p.start) cache.set(p, c)
  return c
}
export function approach(p, t) {
  return curve(p)
    .getPoint(Math.max(0, Math.min(1, t)))
    .toArray()
}
export function position(p) {
  const t = p.age
  if (p.state === 'Landing') {
    const f = Math.min(1, t / p.duration)
    return f < 0.75 ? approach(p, f / 0.75) : line(place3(p.field.a), place3(p.track[0]), (f - 0.75) * 4)
  }
  if (p.state === 'Taxiing') return place3(surfacePosition(p, t))
  if (p.state === 'At gate') return place3(p.park)
  if (p.state === 'Departing') return departurePosition(p, t)
  if (p.state === 'Diverting') return line(p.start, [Math.sign(p.start[0]) * 38, 6, 16], t / 3)
  const [x, y, z] = slots[p.slot],
    a = t * 0.47 + p.slot
  return [x + 6.2 * Math.sin(a), y + (p.state === 'Holding' ? 0.8 : 0), z + 4.7 * Math.cos(a)]
}
