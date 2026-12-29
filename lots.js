import { CatmullRomCurve3, Vector3 } from 'three'
import { rect } from './geometry.js'

// Generate the unbuilt city's lots once per parcel. Rendering, planning and
// site selection all refer to these stable plots and use the same rotation.
// Any alternate use is a new development on the same surveyed block.
const cache = new Map()
export function parcel(city, block) {
  const { x, z, u, v, use } = block
  const key = city.seed + '|' + block.id + '|' + use
  if (cache.has(key)) return cache.get(key)
  const field = city.world,
    segment = (x, z, u, v) => city.line(x, z, u, v)
  let seed =
    (city.seed + 1) ^ Math.imul(Math.round(x * 10), 73856093) ^ Math.imul(Math.round(z * 10), 19349663)
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const lots = [],
    plants = [],
    details = [],
    walks = [],
    locals = []
  const ivory = 0xfff3ce
  const tree = (x, z) => plants.push([x, z, 0.45 + rand() * 0.42, rand() < 0.5 ? 0x28956c : 0x52af66])
  const box = (...args) => details.push(args)
  const ribbon = (...args) => walks.push(args)
  const streets = (trace) => locals.push(trace)
  function building(u, v, w, d, height, style, angle = 0) {
    const at = field(u, v),
      [a, b] = field(u + 0.1, v)
    const yaw = angle + Math.atan2(b - at[1], a - at[0])
    const polygon = rect(0, 0, w + 0.11, d + 0.11).map(([x, z]) => [
      at[0] + x * Math.cos(yaw) - z * Math.sin(yaw),
      at[1] + x * Math.sin(yaw) + z * Math.cos(yaw),
    ])
    const mast = style === 2 && height > 2.4
    const roof =
      style === 0
        ? [0xae6959, 0xc98b6c, 0x8c7470, 0xd9aa88, 0x526d7b][Math.floor(rand() * 5)]
        : [0xc2cfd0, 0x8c989e, 0xe3d6bd, 0xb19888][Math.floor(rand() * 4)]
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
      mast,
      roof,
      yaw,
      polygon,
      radius: Math.hypot(w + 0.11, d + 0.11) / 2,
    })
  }
  const cx = (x + u) / 2,
    mid = (z + v) / 2,
    w = u - x,
    d = v - z
  const patch = (a, b, width, depth, c, y = -0.045) => {
    const [px, pz] = field(a, b)
    box(px, y, pz, width, 0.018, depth, c)
  }
  const path = (a, b, e, f) => ribbon(segment(a, b, e, f), 0.12, -0.012, 0xe6d5aa)
  const grove = (a, b, n, r) => {
    for (let j = 0; j < n; j++) {
      const t = rand() * Math.PI * 2,
        l = Math.sqrt(rand()) * r
      tree(...field(a + Math.cos(t) * l, b + Math.sin(t) * l))
    }
  }
  if (use === 'suburb') {
    // Local streets vary by catchment. Paired cul-de-sacs buffer the
    // approach, while a crescent links two edges in the outer suburbs.
    const mirror = mid > 0 ? -1 : 1
    const local = (a, b) => [cx + a * w, mid + mirror * b * d]
    const housing = (controls, deadEnd = false) => {
      const curve = new CatmullRomCurve3(controls.map(([a, b]) => new Vector3(...local(a, b), 0)))
      const at = (t) => curve.getPointAt(t)
      const trace = curve.getSpacedPoints(40).map((q) => field(q.x, q.y))
      streets(trace)
      if (deadEnd) {
        const end = at(1)
        ribbon([field(end.x - 0.31, end.y), field(end.x + 0.31, end.y)], 0.62, -0.031, 0x7d8989)
      }
      const length = curve.getLength()
      for (const sign of [-1, 1]) {
        for (let along = 1.34; along < length - (deadEnd ? 0.1 : 1.1); along += 1.49) {
          const t = along / length,
            q = at(t),
            dir = curve.getTangentAt(t)
          const a = q.x - sign * dir.y * 1.02,
            b = q.y + sign * dir.x * 1.02
          if (a < x + 1 || a > u - 1 || b < z + 1 || b > v - 1) continue
          if (occupied.some(([px, pz]) => Math.hypot(px - a, pz - b) < 1.28)) continue
          occupied.push([a, b])
          path(q.x, q.y, a, b)
          const angle = Math.atan2(dir.y, dir.x)
          building(a, b, 0.82 + rand() * 0.26, 0.64 + rand() * 0.23, 0.3 + rand() * 0.21, 0, angle)
          if (rand() < 0.75) tree(...field(a + dir.x * 0.64, b + dir.y * 0.64))
        }
      }
    }
    const occupied = []
    if (cx < 0 && Math.abs(mid) < 7) {
      housing(
        [
          [-0.5, -0.28],
          [-0.22, -0.28],
          [0.04, -0.2],
          [0.29, -0.21],
        ],
        true,
      )
      housing(
        [
          [0.5, 0.26],
          [0.21, 0.26],
          [0.04, 0.18],
          [-0.31, 0.22],
        ],
        true,
      )
      grove(cx, mid, 9, 0.88)
    } else if (cx < -23) {
      housing([
        [-0.28, 0.5],
        [-0.28, 0.02],
        [-0.19, -0.2],
        [0.04, -0.26],
        [0.24, -0.18],
        [0.28, 0.04],
        [0.28, 0.5],
      ])
      grove(cx, mid + d * 0.26 * mirror, 12, 1.04)
    } else {
      housing([
        [-0.5, 0.2],
        [-0.15, 0.2],
        [0.11, 0.09],
        [0.25, -0.12],
        [0.25, -0.5],
      ])
      housing(
        [
          [-0.26, -0.5],
          [-0.26, -0.34],
          [-0.18, -0.16],
        ],
        true,
      )
      grove(cx + w * 0.27, mid + d * 0.29 * mirror, 16, 1.25)
    }
    for (const a of [x + 1, u - 1]) for (const b of [z + 1, v - 1]) grove(a, b, 3, 0.4)
  } else if (use === 'freight' || use === 'depot' || use === 'yard') {
    // Larger lots face the airport service road. Leave a truck apron by the docks.
    const active = use !== 'yard'
    if (active) {
      building(cx + 0.48, mid, 2.4, 4.8, 0.68, 1)
      for (let j = -2; j <= 2; j++) {
        patch(cx - 0.75, mid + j * 0.82, 0.51, 0.5, 0x435768, 0.05)
        patch(cx - 1.29, mid + j * 0.82, 0.76, 0.41, j % 2 ? 0xda7753 : 0xf4e1b8, 0.15)
      }
    } else {
      for (let j = -3; j <= 3; j++) patch(cx, mid + j * 0.72, 3.37, 0.04, ivory)
      for (let j = 0; j < 12; j++)
        patch(
          cx + ((j % 3) - 1) * 1.1,
          mid + (Math.floor(j / 3) - 1.5) * 0.72,
          0.77,
          0.38,
          j % 3 ? 0x607687 : 0xba6b4c,
          0.07,
        )
    }
  } else if (use === 'greenbelt' || use === 'estates') {
    if (use === 'estates') {
      for (const sign of [-1, 1])
        for (let j = 0; j < 3; j++) building(x + 1.15 + j * 1.22, 0.65 + sign * 1.52, 0.89, 0.74, 0.44, 0)
    }
    // The western approach is intentionally kept low and open.
    for (let j = 0; j < 12; j++) grove(x + 1.85 + rand() * (w - 3.7), j % 2 ? z + 2 : v - 2, 7, 1.06)
    const trail = Array.from({ length: 33 }, (_, j) =>
      field(x + (w * j) / 32, mid - 1.7 + 1.4 * Math.sin(j / 10)),
    )
    ribbon(trail, 0.11, -0.012, 0xe4d7ab)
    for (const sign of [-1, 1]) for (let j = 0; j < 3; j++) grove(x + 2 + j * 3.7, mid + sign * 3.35, 6, 0.84)
    for (const sign of [-1, 1])
      for (let j = 0; j < 5; j++) patch(cx - 2.5 + j * 1.13, 0.65 + sign * 0.68, 0.07, 0.1, 0xf8a944, 0.05)
    for (let j = 0; j < 6; j++) patch(cx - 3 + j * 1.13, 0.65, 0.32, 0.09, ivory, 0.03)
  } else if (use === 'park' || use === 'reserve' || use === 'square' || use === 'casino') {
    path(x, mid, u, mid)
    path(cx, z, cx, v)
    if (use === 'square') {
      patch(cx, mid, 1.44, 1.44, ivory)
      patch(cx, mid, 1.2, 1.2, 0x4bb3c7, 0.006)
      for (const a of [x + 0.86, u - 0.86]) for (const b of [z + 0.86, v - 0.86]) tree(...field(a, b))
    } else {
      for (const a of [x + 1.4, u - 1.4]) for (const b of [z + 1.4, v - 1.4]) grove(a, b, 5, 0.57)
      if (use === 'park' && w > 8) {
        for (let n = 0; n < 16; n++) {
          const angle = (n * Math.PI) / 8
          grove(cx + Math.cos(angle) * 3.46, mid + Math.sin(angle) * 3.47, 4, 0.59)
        }
        const walk = Array.from({ length: 49 }, (_, n) => [
          cx + 2.71 * Math.cos((n * Math.PI) / 24),
          mid + 2.13 * Math.sin((n * Math.PI) / 24),
        ])
        ribbon(walk, 0.135, 0.008, 0xe4d7ab)
        const water = Array.from({ length: 32 }, (_, i) => [
          cx + 2 * Math.cos((i * Math.PI) / 16),
          mid + 1.25 * Math.sin((i * Math.PI) / 16),
        ])
        ribbon([...water, water[0]], 0.25, 0.005, 0xe5ce9c)
        for (let i = -10; i <= 10; i++)
          patch(cx, mid + i * 0.117, 4 * Math.sqrt(1 - (i / 11) ** 2), 0.125, 0x55abb4, 0.015)
      }
    }
  } else if (use === 'sports') {
    patch(cx, mid, 5.04, 2.85, ivory)
    for (const sign of [-1, 1]) {
      patch(cx + sign * 1.24, mid, 2.4, 2.72, 0x45946c, -0.015)
      patch(cx + sign * 2.21, mid, 0.45, 1.1, ivory, 0.01)
      patch(cx + sign * 2.21, mid, 0.37, 0.99, 0x45946c, 0.03)
    }
    for (let j = -2; j <= 2; j++) tree(...field(cx + j, mid + 1.77))
  } else if (use === 'core' || use === 'mixed' || use === 'quay') {
    const downtown = use === 'core',
      quay = use === 'quay'
    const cols = w >= 4.6 || quay ? 2 : 1,
      rows = d >= 4.4 && !quay ? 2 : 1
    if (quay)
      for (let j = 0; j < 6; j++)
        patch(cx - 1.55 + j * 0.56, mid + 2.18, 0.29, 0.64, j % 2 ? 0xf6e8d1 : 0x617885, 0.06)
    const step = (w - 1.52) / cols,
      depth = (d - 1.55) / rows
    for (let i = 0; i < cols; i++)
      for (let j = 0; j < rows; j++) {
        const a = x + 0.76 + (i + 0.5) * step,
          b = z + 0.775 + (j + 0.5) * depth
        const h = downtown ? 1.6 + rand() * 1.55 : quay ? 0.63 + rand() * 0.31 : 0.8 + rand() * 0.56
        const scale = downtown ? 0.65 + rand() * 0.19 : 0.81
        building(a, b, step * scale, quay ? depth * 0.58 : depth * scale, h, downtown ? 2 : 1)
        if (!downtown && rand() < 0.65) tree(...field(a + 0.65, b + depth * 0.42))
      }
    for (let j = 1; j <= 3; j++) tree(...field(x + (w * j) / 4, z + 0.59))
  } else {
    const n = Math.max(2, Math.floor((w - 1.1) / 1.32)),
      step = (w - 1.35) / n
    for (let i = 0; i < n; i++) {
      const a = x + 0.675 + step * (i + 0.5)
      for (const sign of [-1, 1]) {
        const b = mid + sign * (d / 2 - 1.48)
        path(a, b, a, mid + sign * (d / 2 - 0.21))
        building(a, b, step * (0.69 + rand() * 0.17), 0.87 + rand() * 0.23, 0.42 + rand() * 0.2, 0)
      }
      tree(...field(a, mid))
    }
  }

  const result = { lots, plants, details, walks, locals }
  if (cache.size >= 1100) cache.delete(cache.keys().next().value)
  cache.set(key, result)
  return result
}
