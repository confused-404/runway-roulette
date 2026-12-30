import { add, mul, mix, dist, unit, normal, inside, overlap } from '../geometry/geometry.js'
import { random, resample, chords, frame } from '../geometry/curves.js'
import { offset, opening, pieces, signedArea, area, contains, centroid } from '../geometry/shapes.js'

// Plots follow the streets that border a block, whatever its shape. Rendering,
// planning and site selection share these lots. A new use is a new development
// on the same surveyed block and leaves its neighbors alone.
const cache = new Map()
const houseRoofs = [0xb5705c, 0xc98b6c, 0x9b6a5e, 0x7d6a68, 0x5c7280, 0xa85c4e]
const flatRoofs = [0xb9c4c4, 0x97a2a6, 0xd8ccb6, 0xa99683, 0x8c9aa0]
const walls = [0xe9dcc3, 0xd9c4a5, 0xcfd3cc, 0xc99f84, 0xe4e1d6]

export function parcel(city, block) {
  const key = city.seed + '|' + block.id + '|' + block.use
  if (cache.has(key)) return cache.get(key)
  let hash = city.seed * 131 + 7
  for (const c of block.id) hash = Math.imul(hash ^ c.charCodeAt(0), 16777619)
  const r = random(hash)
  const { use } = block
  const ring = signedArea(block.boundary) < 0 ? block.boundary.slice().reverse() : block.boundary
  const region = [ring, ...block.holes]
  const lots = [],
    plants = [],
    details = [],
    walks = [],
    locals = [],
    fills = [],
    water = [],
    taken = []
  const box = (at, y, w, h, d, c, yaw = 0) => details.push([at[0], y, at[1], w, h, d, c, yaw])
  const free = (polygon, radius, at) =>
    polygon.every((p) => contains(region, p)) &&
    !taken.some((t) => dist(t.at, at) < t.radius + radius && overlap(t.polygon, polygon))
  const oriented = (at, yaw, w, d) => {
    const u = [Math.cos(yaw), Math.sin(yaw)],
      v = normal(u)
    return [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([a, b]) => add(at, add(mul(u, (a * w) / 2), mul(v, (b * d) / 2))))
  }
  const occupy = (at, yaw, w, d) =>
    taken.push({ at, polygon: oriented(at, yaw, w, d), radius: Math.hypot(w, d) / 2 })
  function building(at, yaw, w, d, height, style, options = {}) {
    const polygon = oriented(at, yaw, w + 0.11, d + 0.11),
      radius = Math.hypot(w + 0.11, d + 0.11) / 2
    if (!free(polygon, radius, at)) return false
    const roofs = style === 0 ? houseRoofs : flatRoofs
    taken.push({ at, polygon, radius })
    lots.push({
      id: block.id + '/' + use + '/' + lots.length,
      blockId: block.id,
      residential: block.residential,
      use,
      at,
      w,
      d,
      height,
      style,
      mast: style === 2 && height > 2.8,
      roof: roofs[Math.floor(r() * roofs.length)],
      wall: walls[Math.floor(r() * walls.length)],
      form: Math.floor(r() * 4),
      yaw,
      polygon,
      radius,
      ...options,
    })
    return true
  }
  const tree = (at, size = 0.42 + r() * 0.42) => {
    if (
      !contains(region, at) ||
      contains(water, at) ||
      taken.some((t) => dist(t.at, at) < t.radius + 0.12 && inside(at, t.polygon))
    )
      return
    plants.push([at[0], at[1], size, [0x2f8a5f, 0x3f9c62, 0x57a75f, 0x77a84f, 0x2c7a62][Math.floor(r() * 5)]])
  }
  const bounds = ring.reduce(
    ([a, b, c, d], [x, z]) => [Math.min(a, x), Math.min(b, z), Math.max(c, x), Math.max(d, z)],
    [Infinity, Infinity, -Infinity, -Infinity],
  )
  const somewhere = () => [
    bounds[0] + r() * (bounds[2] - bounds[0]),
    bounds[1] + r() * (bounds[3] - bounds[1]),
  ]
  const scatter = (density, where = region) => {
    for (let i = 0; i < area(region) * density; i++) {
      const p = somewhere()
      if (contains(where, p)) tree(p)
    }
  }
  // Walk a street and offer it one frontage after another.
  // side 1 builds on the left of travel, which is the inside of a block edge.
  function rows(path, side, setback, plan) {
    const closed = path === ring || path.closed
    const line = resample(path, 0.25, closed)
    let at = 0.35 + r() * 0.3
    const end = (line.length - 1) * 0.25
    while (at < end - 0.4) {
      const lot = plan(at)
      const point = (s) => line[Math.max(0, Math.min(line.length - 1, Math.round(s / 0.25)))]
      const a = point(at),
        b = point(at + lot.w)
      if (dist(a, b) < lot.w * 0.86) {
        at += 0.4
        continue
      }
      const dir = unit(a, b),
        yaw = Math.atan2(dir[1], dir[0])
      const deep = lot.set ?? setback
      const center = add(mix(a, b, 0.5), mul(normal(dir), side * (deep + lot.d / 2)))
      const built = lot.skip || building(center, yaw, lot.w, lot.d, lot.h, lot.style, lot.options)
      if (built && !lot.skip) lot.after?.(a, b, dir, center, yaw)
      at += built ? lot.w + (lot.gap ?? 0.2) : 0.35
    }
  }
  const house = () => ({
    w: 0.66 + r() * 0.3,
    d: 0.56 + r() * 0.24,
    h: 0.28 + r() * 0.2,
    gap: 0.3 + r() * 0.28,
    set: 0.26 + r() * 0.14,
    style: 0,
    skip: r() < 0.05,
    after(a, b, dir, center, yaw) {
      if (r() < 0.6) {
        const s = center[0] * dir[1] - center[1] * dir[0] > a[0] * dir[1] - a[1] * dir[0] ? 1 : -1
        tree(add(center, mul(normal(dir), s * -0.72)), 0.32 + r() * 0.3)
      }
    },
  })
  const f = frame(ring),
    yaw = Math.atan2(f.axis[1], f.axis[0])
  const court = (inset, color, y = -0.05) => {
    const inner = offset(region, -inset)
    if (inner.length) fills.push({ region: inner, y, color })
    return inner
  }

  if (use === 'suburb' || use === 'estates') {
    if (use === 'estates') {
      for (const sign of [-1, 1])
        for (let j = 0; j < 4; j++) building([-22.8 + j * 1.24, 0.65 + sign * 1.42], 0, 0.88, 0.7, 0.42, 0)
      const drive = [
        [-24, 0.65],
        [-18.6, 0.65],
      ]
      locals.push(drive)
    } else {
      // A collector loop echoes the shape of the land, or a short close
      // reaches into blocks too small for one.
      const inner = pieces(opening(offset(region, -2.05), 0.85))[0]
      const edge = resample(ring, 0.5, true)
      const connect = (p) => {
        const q = edge.reduce((a, b) => (dist(b, p) < dist(a, p) ? b : a))
        const out = add(q, mul(unit(p, q), 0.32))
        const mid = mix(p, out, 0.5)
        occupy(mid, Math.atan2(out[1] - p[1], out[0] - p[0]), dist(p, out), 0.5)
        return [p, out]
      }
      if (inner && area([inner.outer]) > 5.5) {
        const loop = resample(inner.outer, 0.4, true)
        const n = loop.length - 1
        const first = Math.floor(r() * n)
        locals.push(loop, connect(loop[first]))
        if (area([inner.outer]) > 12)
          locals.push(connect(loop[(first + Math.floor(n * (0.4 + r() * 0.2))) % n]))
        loop.closed = false
        const winding = signedArea(inner.outer) > 0 ? 1 : -1
        rows(loop, winding, 0.4, house)
        rows(loop, -winding, 0.4, house)
      } else if (f.long > 4.5) {
        const sign = r() < 0.5 ? 1 : -1
        const [chord] = chords(region, f.center, mul(f.axis, sign))
        if (chord) {
          const at = (t) => add(f.center, mul(f.axis, sign * t))
          const from = at(chord[0] - 0.3),
            to = at(chord[1] - 1.7)
          const close = [from, to]
          locals.push(close)
          fills.push({ region: offset([oriented(to, yaw, 0.1, 0.1)], 0.4), y: -0.036, color: 0x7f8b8b })
          occupy(mix(from, to, 0.5), yaw, dist(from, to), 0.46)
          occupy(to, yaw, 0.85, 0.85)
          rows(close, 1, 0.42, house)
          rows(close, -1, 0.42, house)
        }
      }
      rows(ring, 1, 0.3, house)
    }
    scatter(0.5)
  } else if (use === 'terrace') {
    const w = 0.62 + r() * 0.14,
      d = 0.72 + r() * 0.16
    rows(ring, 1, 0.24, () => ({
      w: w + r() * 0.12,
      d: d + r() * 0.08,
      h: 0.42 + r() * 0.22,
      gap: r() < 0.22 ? 0.32 : 0.07,
      style: 0,
      skip: r() < 0.03,
    }))
    scatter(0.55)
  } else if (['core', 'mixed', 'quay', 'square', 'convention'].includes(use)) {
    const deep = use === 'core'
    if (use === 'square') {
      const inner = court(0.5, 0x79ad72)
      const pool = pieces(offset(region, -Math.min(1.5, f.short * 0.36)))[0]
      if (pool) {
        fills.push({ region: offset([pool.outer], 0.22), y: -0.03, color: 0xe9dfc6 })
        fills.push({ region: [pool.outer], y: -0.022, color: 0x55adb9 })
      }
      const walk = resample(offset(region, -0.62)[0] ?? ring, 0.75, true)
      for (const p of walk) if (contains(inner, p)) plants.push([...p, 0.42, 0x3f9c62])
    } else if (use === 'convention') {
      court(0.16, 0xc9c3b4)
      const w = Math.min(f.long * 0.6, 4.4),
        d = Math.min(f.short * 0.52, 2.5)
      for (const k of [1, 0.85, 0.7, 0.55])
        if (building(f.center, yaw, w * k, d * k, 1.05, 3, { roof: 0xf2ead6, wall: 0x5f8fa3 })) break
      rows(ring, 1, 0.2, () => ({ w: 0.36, d: 0.36, h: 0.2, style: 0, skip: true, gap: 0.6 }))
      for (const p of resample(ring, 1.1, true)) tree(add(p, mul(unit(p, f.center), 0.32)), 0.4)
    } else {
      court(0.13, deep ? 0xaeb2ad : use === 'quay' ? 0xb3bdb0 : 0xb7bba9)
      rows(ring, 1, 0.16, () => {
        const near = Math.exp(-dist(block.center, city.core) / 4.2)
        const tall = deep && r() < 0.62
        return {
          w: (deep ? 0.95 : 0.85) + r() * 0.75,
          d: (deep ? 0.95 : 0.8) + r() * 0.35,
          h: deep ? 0.95 + (tall ? r() * 2.5 * near + 0.8 * near : r() * 0.6) : 0.55 + r() * 0.62,
          gap: r() < 0.25 ? 0.3 : 0.08,
          style: deep && tall ? 2 : 1,
          skip: r() < 0.05,
        }
      })
      if (deep) building(f.center, yaw, 1.05, 1.0, 1.7 + r() * 1.3, 2)
      scatter(deep ? 0.16 : 0.4)
    }
  } else if (['freight', 'depot', 'yard'].includes(use)) {
    court(0.12, use === 'yard' ? 0xb3b09c : 0xa5abab)
    const across = normal(f.axis)
    const spot = (a, b) => add(f.center, add(mul(f.axis, a), mul(across, b)))
    if (use !== 'yard') {
      for (let i = 0; i < 3; i++) {
        const a = (i - 1) * 2.7
        building(
          spot(a, -f.short * 0.12),
          yaw,
          2.2 - r() * 0.5,
          Math.min(2, f.short * 0.42),
          0.55 + r() * 0.25,
          3,
        )
      }
      rows(ring, 1, 0.3, () => ({
        w: 1 + r() * 0.7,
        d: 0.85 + r() * 0.3,
        h: 0.42 + r() * 0.24,
        gap: 0.5,
        style: 3,
        skip: r() < 0.25,
      }))
    }
    const colors = [0xc9694a, 0x5a7f96, 0xe0ae58, 0x7b8f82, 0xe8e0cf]
    for (let a = -f.long / 2; a < f.long / 2; a += 0.92)
      for (let b = -f.short / 2; b < f.short / 2; b += 0.52) {
        const at = spot(a, b),
          shape = oriented(at, yaw, 0.8, 0.36)
        if (r() < (use === 'yard' ? 0.42 : 0.62) || !free(shape, 0.44, at)) continue
        const high = 1 + Math.floor(r() * 2)
        box(at, 0.1 * high, 0.74, 0.2 * high, 0.3, colors[Math.floor(r() * colors.length)], yaw)
      }
  } else if (use === 'farm') {
    // Furrows run the length of each field. Hedges mark the old boundaries.
    const tone = [0xb9b765, 0xa3b860, 0xcdb96e, 0x8fae5c][Math.floor(r() * 4)]
    court(0.2, tone)
    const across = normal(f.axis)
    for (let b = -f.short / 2 + 0.3; b < f.short / 2; b += 0.52) {
      const origin = add(f.center, mul(across, b))
      for (const [u, v] of chords(offset(region, -0.4), origin, f.axis))
        if (v - u > 0.8)
          walks.push([
            [add(origin, mul(f.axis, u)), add(origin, mul(f.axis, v))],
            0.2,
            -0.042,
            mixColor(tone, 0x6f8b45, 0.3),
          ])
    }
    rows(ring, 1, 0.35, () => ({ ...house(), skip: r() < 0.93, gap: 1.6 }))
    for (const p of resample(ring, 0.8, true)) if (r() < 0.45) tree(p, 0.3 + r() * 0.3)
  } else if (use === 'sports' || use === 'school') {
    const across = normal(f.axis)
    const at = add(f.center, mul(f.axis, use === 'school' ? f.long * 0.16 : 0))
    for (const size of [4.4, 3.6, 2.8, 2.1]) {
      const pitch = oriented(at, yaw, size, size * 0.62)
      if (!free(pitch, size * 0.6, at)) continue
      const inner = oriented(at, yaw, size - 0.12, size * 0.62 - 0.12)
      fills.push(
        { region: [pitch], y: -0.046, color: 0xeff0dc },
        { region: [inner], y: -0.041, color: 0x5ba567 },
      )
      for (let i = 0; i < 3; i++)
        fills.push({
          region: [
            oriented(add(at, mul(f.axis, (i - 1) * size * 0.3)), yaw, size * 0.14, size * 0.62 - 0.12),
          ],
          y: -0.038,
          color: 0x66b071,
        })
      walks.push([
        [add(at, mul(across, -size * 0.3)), add(at, mul(across, size * 0.3))],
        0.05,
        -0.034,
        0xeff0dc,
      ])
      occupy(at, yaw, size, size * 0.62)
      break
    }
    if (use === 'school')
      building(add(f.center, mul(f.axis, -f.long * 0.3)), yaw, 0.9, Math.min(2.2, f.short * 0.55), 0.5, 1)
    scatter(0.6)
  } else {
    // Parks, commons and leftover corners.
    const pond = use === 'park' && pieces(opening(offset(region, -f.short * 0.32), 0.35))[0]
    if (pond && area([pond.outer]) > 1) {
      water.push(...offset([pond.outer], 0.12))
      fills.push(
        { region: offset([pond.outer], 0.2), y: -0.048, color: 0xe0cf9f },
        { region: [pond.outer], y: -0.043, color: 0x5cb0bb },
      )
      occupy(centroid(pond.outer), yaw, f.long * 0.36, f.short * 0.3)
    }
    if (use === 'park' || use === 'greenbelt' || use === 'reserve') {
      const inner = pieces(opening(offset(region, -Math.min(0.9, f.short * 0.2)), 0.5))[0]
      if (inner && area([inner.outer]) > 3)
        walks.push([resample(inner.outer, 0.5, true), 0.13, -0.038, 0xe4d7ab])
    }
    if (use === 'greenbelt') {
      // Kept low for the approach. Clumps of trees leave the centerline open.
      for (let i = 0; i < area(region) / 6; i++) {
        const c = somewhere()
        if (Math.abs(c[1] - 0.65) < 1.6) continue
        for (let j = 0; j < 6; j++) {
          const t = r() * 6.28,
            l = Math.sqrt(r()) * 1.1
          tree(add(c, [Math.cos(t) * l, Math.sin(t) * l]))
        }
      }
    } else if (use === 'airfield') {
      // Rough grazing between the fence and the public road.
      const verge = offset(region, -0.35)
      for (let i = 0; i < area(region) / 7; i++) {
        const c = somewhere()
        for (let j = 0; j < 5; j++) {
          const p = add(c, [(r() - 0.5) * 2.2, (r() - 0.5) * 1.6])
          const arrivals = p[1] < -5 && Math.abs(p[0] + 1) < 6.8
          if (!arrivals && contains(verge, p)) tree(p, 0.26 + r() * 0.4)
        }
      }
    } else if (use !== 'casino') scatter(use === 'park' ? 0.9 : 1.1)
  }
  const result = { lots, plants, details, walks, locals, fills }
  if (cache.size >= 6000) cache.delete(cache.keys().next().value)
  cache.set(key, result)
  return result
}
export function mixColor(a, b, t) {
  let out = 0
  for (const shift of [16, 8, 0]) {
    const u = (a >> shift) & 255,
      v = (b >> shift) & 255
    out |= Math.round(u + (v - u) * t) << shift
  }
  return out
}
