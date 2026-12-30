import { add, sub, mul, mix, dist, unit, normal, dot, intersections } from '../geometry/geometry.js'
import { bezier, crossings, random, lineDistance } from '../geometry/curves.js'
import { union, difference, closing, stroke } from '../geometry/shapes.js'

// Distances along a road, for anything placed a set way from a junction.
export function stations(path) {
  const at = [0]
  for (let i = 1; i < path.length; i++) at.push(at[i - 1] + dist(path[i - 1], path[i]))
  const length = at.at(-1)
  const point = (s) => {
    s = Math.max(0, Math.min(length, s))
    let i = 1
    while (i < path.length - 1 && at[i] < s) i++
    return mix(path[i - 1], path[i], (s - at[i - 1]) / (at[i] - at[i - 1] || 1))
  }
  const locate = (p) => {
    let best = Infinity,
      s = 0
    for (let i = 1; i < path.length; i++) {
      const [a, b] = [path[i - 1], path[i]],
        d = sub(b, a)
      const t = Math.max(0, Math.min(1, dot(sub(p, a), d) / (dot(d, d) || 1)))
      const gap = dist(p, mix(a, b, t))
      if (gap < best) [best, s] = [gap, at[i - 1] + t * (at[i] - at[i - 1])]
    }
    return s
  }
  const slice = (from, to) =>
    from >= to
      ? []
      : [point(from), ...path.filter((_, i) => at[i] > from + 1e-3 && at[i] < to - 1e-3), point(to)]
  return { length, point, locate, slice }
}

export const roundabout = { outer: 1.42, island: 0.62, lane: 0.82 }
export const disk = ([x, z], r, n = 28) =>
  Array.from({ length: n }, (_, i) => [
    x + r * Math.cos((i * 2 * Math.PI) / n),
    z + r * Math.sin((i * 2 * Math.PI) / n),
  ])
// How far down each arm a green triangle spreads: along the branch, along the main road.
const spread = { delta: [3.5, 2.4], turn: [0.95, 0.95] }

// Where main roads meet, and what the city built there. Every choice depends on
// the place itself, so a junction survives changes elsewhere on the map.
export function junctions(city, streets, blocked = () => false) {
  const roads = streets.filter((a) => a.kind === 'avenue')
  const found = []
  const note = (at, ...ids) => {
    if (Math.abs(at[0]) > 57 || Math.abs(at[1]) > 34) return
    const near = found.find((n) => dist(n.at, at) < 1.5)
    if (near) ids.forEach((id) => near.ids.add(id))
    else found.push({ at, ids: new Set(ids) })
  }
  roads.forEach((a, i) => {
    for (const b of roads.slice(i + 1)) for (const { at } of crossings(a.path, b.path)) note(at, a.id, b.id)
    for (const end of [a.path[0], a.path.at(-1)])
      for (const b of roads) if (a !== b && lineDistance(end, b.path) < 0.3) note(end, b.id, a.id)
  })
  return found.map(({ at, ids }) => {
    const arms = []
    for (const id of ids) {
      const road = roads.find((a) => a.id === id && lineDistance(at, a.path) < 1.6)
      if (!road) continue
      const line = stations(road.path),
        s = line.locate(at)
      for (const sign of [-1, 1]) {
        if (sign < 0 ? s < 2 : line.length - s < 2) continue
        arms.push({
          road,
          line,
          s,
          sign,
          dir: unit(line.point(s), line.point(s + sign * 1.6)),
          ends: s < 2 || line.length - s < 2,
        })
      }
    }
    const roll = random(city.seed + Math.round(at[0]) * 977 + Math.round(at[1]) * 7919)()
    const tight = arms.some((a, i) => arms.some((b, j) => j > i && dot(a.dir, b.dir) > 0.5))
    const crowded = found.some((n) => n.at !== at && dist(n.at, at) < 4.4)
    const space =
      !crowded &&
      !blocked(at) &&
      Math.abs(at[0] - city.riverX(at[1])) > 4.6 &&
      lineDistance(at, city.highway) > 3.4 &&
      !arms.some((a) => a.road.width > 1.2)
    const branch = arms.find((a) => a.ends)
    let kind = 'signal'
    if (
      space &&
      (arms.length > 4 ||
        (arms.length === 4 && roll < (tight ? 0.6 : 0.2)) ||
        (arms.length === 3 && roll < 0.1))
    )
      kind = 'roundabout'
    else if (space && arms.length === 3 && branch && roll < 0.65) kind = 'delta'
    else if (arms.length === 3) kind = 'tee'
    return { at, arms, kind, branch, turning: kind === 'signal' && roll > 0.45, tight }
  })
}
// The connecting curve from a branch onto one direction of the main road.
function leg(node, arm, delta) {
  const [far, wide] = delta ? spread.delta : spread.turn
  const { branch } = node
  const tip = branch.line.point(branch.s + branch.sign * far),
    end = arm.line.point(arm.s + arm.sign * wide)
  return bezier(tip, mix(node.at, mix(tip, end, 0.5), delta ? 0.18 : 0), end, 10)
}
export const legs = (node) =>
  node.arms
    .filter((a) => a !== node.branch)
    .map((arm) => ({ arm, line: leg(node, arm, node.kind === 'delta') }))
// Ground a junction needs beyond the roads themselves.
export function plot(node) {
  if (node.kind === 'roundabout') return [disk(node.at, roundabout.outer + 0.16)]
  if (node.kind !== 'delta') return []
  const lines = legs(node).map((l) => l.line)
  return union(
    ...lines.map((l) => stroke(l, 0.8)),
    ...(lines.length > 1 ? [[[...lines[0], ...lines[1].slice().reverse()]]] : []),
  )
}
const reachOf = (node, arm) => {
  if (node.kind === 'roundabout') return roundabout.outer + 0.05
  let clear = 0.5
  for (const other of node.arms) {
    if (other.road === arm.road) continue
    const c = Math.min(0.85, Math.abs(dot(arm.dir, other.dir)))
    clear = Math.max(clear, (other.road.width / 2 + (arm.road.width / 2) * c) / Math.sqrt(1 - c * c) + 0.22)
  }
  return Math.min(1.9, clear)
}

// One paved surface with rounded kerbs, plus the paint that belongs on it.
export function roadworks(nodes, streets) {
  const avenues = streets.filter((a) => a.kind === 'avenue')
  const paved = [],
    islands = [],
    greens = [],
    stops = [],
    zebras = [],
    solid = [],
    dashed = [],
    arrows = []
  const breaks = new Map(avenues.map((a) => [a, []]))
  const trims = new Map()
  for (const node of nodes) {
    if (node.kind === 'roundabout') {
      paved.push([disk(node.at, roundabout.outer)])
      islands.push([disk(node.at, roundabout.island)])
    }
    if (node.kind === 'delta') {
      const [a, b] = legs(node).map((l) => l.line)
      paved.push(stroke(a, 0.62), stroke(b, 0.62))
      greens.push(
        difference(
          [[...a, ...b.slice().reverse()]],
          union(stroke(a, 0.74), stroke(b, 0.74), stroke(mainThrough(node), 0.96)),
        ),
      )
      const { road, s, sign } = node.branch
      if (!trims.has(road)) trims.set(road, [])
      trims.get(road).push(sign > 0 ? [s - 9, s + spread.delta[0]] : [s - spread.delta[0], s + 9])
    }
    for (const arm of node.arms) {
      const { road, line, s, sign } = arm
      const gap = node.kind === 'delta' && arm === node.branch ? spread.delta[0] : reachOf(node, arm)
      const at = (d) => line.point(s + sign * d)
      const stretch = (from, to) => (sign > 0 ? line.slice(s + from, s + to) : line.slice(s - to, s - from))
      breaks.get(road).push([Math.min(s, s + sign * (gap + 2)), Math.max(s, s + sign * (gap + 2))])
      const room = sign > 0 ? line.length - s : s
      if (room < gap + 2.2) continue
      const dir = unit(at(gap), at(gap + 0.4))
      // Traffic keeps right, so arrivals stop on the left as seen from the junction.
      const left = mul(normal(dir), -1)
      const yields = node.kind === 'signal' || (arm === node.branch && node.kind !== 'roundabout')
      let half = road.width / 2
      if (node.turning && road.width < 1.2 && room > gap + 5) {
        half += 0.17
        const lane = [at(gap - 0.5), at(gap), at(gap + 1.9), at(gap + 3.3)]
        const side = (k) => lane.map((p, i) => add(p, mul(left, k * [half, half, half, road.width / 2][i])))
        paved.push([[...side(1), ...side(-1).reverse()]])
        solid.push(stretch(gap + 0.12, gap + 1.9).map((p) => add(p, mul(left, half * 0.52))))
        arrows.push([at(gap + 0.75), dir, left, half])
      }
      solid.push(stretch(gap + 0.12, gap + 2))
      if (yields) stops.push([at(gap + 0.1), add(at(gap + 0.1), mul(left, half - 0.05))])
      if (node.kind === 'signal') {
        const p = at(gap - 0.09)
        for (let k = -half + 0.09; k < half - 0.03; k += 0.13)
          zebras.push([add(add(p, mul(left, k)), mul(dir, -0.09)), add(add(p, mul(left, k)), mul(dir, 0.09))])
      }
    }
  }
  // A branch cut off by a tunnel ends in a turning circle.
  for (const road of avenues)
    for (const end of [road.path[0], road.path.at(-1)])
      if (
        Math.abs(end[0]) < 57 &&
        Math.abs(end[1]) < 34 &&
        !avenues.some((a) => a !== road && lineDistance(end, a.path) < 0.35)
      )
        paved.push([disk(end, 0.72)])
  const keep = (road, cuts) => {
    const line = stations(road.path),
      out = []
    let from = 0
    for (const [a, b] of cuts.slice().sort((x, y) => x[0] - y[0])) {
      if (a > from + 0.05) out.push(line.slice(from, Math.min(a, line.length)))
      from = Math.max(from, b)
    }
    if (from < line.length - 0.05) out.push(line.slice(from, line.length))
    return out
  }
  for (const road of avenues) {
    paved.push(...keep(road, trims.get(road) ?? []).map((path) => stroke(path, road.width)))
    for (const path of keep(road, breaks.get(road)))
      if (path.length > 2) dashed.push({ path, width: road.width })
  }
  const surface = difference(closing(union(...paved), 0.5), union(...islands, ...greens))
  return { surface, islands, greens, stops, zebras, solid, dashed, arrows }
}
function mainThrough(node) {
  const arm = node.arms.find((a) => a !== node.branch)
  return arm.line.slice(arm.s - 3, arm.s + 3)
}

// Round trips for traffic. A road that ends at a junction carries on along the
// road it meets, and roundabouts are driven around the correct side.
export function circuits(streets, nodes) {
  const roads = streets.filter((a) => a.kind === 'avenue')
  const circles = nodes.filter((n) => n.kind === 'roundabout')
  return roads.flatMap((road) => {
    let path = road.path
    for (const node of nodes) {
      if (node.kind === 'roundabout' || node.branch?.road !== road) continue
      const { s, sign, line } = node.branch
      if (sign < 0 ? s < line.length - 2 : s > 2) continue
      const exits = legs(node)
      const { arm, line: turn } = exits[Math.floor(Math.abs(node.at[0]) * 10) % exits.length]
      const wide = node.kind === 'delta' ? spread.delta : spread.turn
      const onward =
        arm.sign > 0
          ? arm.line.slice(arm.s + wide[1], arm.line.length)
          : arm.line.slice(0, arm.s - wide[1]).reverse()
      const whole = stations(path)
      path =
        sign < 0
          ? [...whole.slice(0, whole.length - wide[0]), ...turn.slice(1), ...onward.slice(1)]
          : [
              ...onward.reverse(),
              ...turn.slice().reverse().slice(1),
              ...whole.slice(wide[0], whole.length).slice(1),
            ]
    }
    return [{ id: road.id, path: [...around(path, circles), ...around(path.slice().reverse(), circles)] }]
  })
}
function around(path, circles) {
  for (const { at } of circles) {
    if (lineDistance(at, path) > roundabout.lane) continue
    const rim = disk(at, roundabout.lane, 36)
    const hits = []
    for (let i = 1; i < path.length; i++)
      for (let j = 0; j < 36; j++)
        for (const p of intersections(path[i - 1], path[i], rim[j], rim[(j + 1) % 36])) hits.push({ p, i })
    hits.sort((a, b) => a.i - b.i || dist(path[a.i - 1], a.p) - dist(path[b.i - 1], b.p))
    const startsIn = dist(path[0], at) < roundabout.lane,
      endsIn = dist(path.at(-1), at) < roundabout.lane
    if (startsIn || endsIn) {
      // A road that begins here turns around at the island.
      if (hits.length)
        path = startsIn
          ? [hits.at(-1).p, ...path.slice(hits.at(-1).i)]
          : [...path.slice(0, hits[0].i), hits[0].p]
      continue
    }
    if (hits.length < 2) continue
    const [a, b] = [hits[0], hits.at(-1)]
    const angle = (p) => Math.atan2(p[1] - at[1], p[0] - at[0])
    // Keeping the island on the left means a falling angle with z pointing south.
    const from = angle(a.p)
    let sweep = from - angle(b.p)
    while (sweep <= 0) sweep += 2 * Math.PI
    const n = Math.max(2, Math.ceil(sweep / 0.25))
    const arc = Array.from({ length: n + 1 }, (_, k) => {
      const t = from - (sweep * k) / n
      return [at[0] + roundabout.lane * Math.cos(t), at[1] + roundabout.lane * Math.sin(t)]
    })
    path = [...path.slice(0, a.i), ...arc, ...path.slice(b.i)]
  }
  return path
}
