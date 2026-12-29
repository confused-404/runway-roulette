import { onStrip } from './airfield.js'
import { dist, mix, normal, unit, add, mul, pointDistance } from './geometry.js'

const cream = 0xfff5d9,
  glass = 0x236083,
  slate = 0x546675,
  amber = 0xffc842,
  night = 0x273849,
  red = 0xe85843
// All shapes feed the same city instance batch. The airport never adds a draw
// call per building, painted line, runway light or terminal module.
export function drawAirport(master, box) {
  const { plan, footprint, tunnels, obstacle } = master
  const band = (a, b, w, y, h, c, extra = 0) => {
    const [x, z] = mix(a, b, 0.5)
    box(x, y, z, dist(a, b) + extra, h, w, c, Math.atan2(b[1] - a[1], b[0] - a[0]))
  }
  // Exact union of acquired parcels, including narrow attachments. Fence
  // around the exterior only, never between two neighboring concessions.
  for (const [a, , b] of footprint.cells) {
    const [x, z] = mix(a, b, 0.5)
    box(x, -0.012, z, b[0] - a[0], 0.116, b[1] - a[1], 0x8ebc72)
  }
  for (const [a, b] of footprint.border) {
    band(a, b, 0.115, 0.065, 0.04, 0x78907b)
    for (let i = 0; i < dist(a, b); i += 1.18) {
      const [x, z] = mix(a, b, i / dist(a, b))
      box(x, 0.13, z, 0.073, 0.16, 0.073, 0xeee5c1)
    }
  }
  for (const { start, end, kind } of tunnels) {
    const across = normal(unit(start, end))
    for (const p of [start, end])
      for (const side of [-1, 1]) {
        const [x, z] = add(p, mul(across, side * (kind === 'avenue' ? 0.47 : 0.27)))
        box(x, 0.08, z, 0.16, 0.22, 0.16, amber)
      }
  }
  for (const t of plan.terminals) {
    const [x, z] = t.at,
      cargo = t.kind === 'cargo',
      remote = t.kind === 'remote'
    const accent = cargo ? 0xf89535 : remote ? 0xa679d3 : t.id === 'T3' ? 0x1b9c96 : 0x298ab3
    const h = cargo ? 1.04 : remote ? 0.5 : 0.82
    box(x, 0.065, z, t.w + 0.33, 0.035, t.d + 0.19, 0x829292)
    box(x, h * 0.5 + 0.085, z, t.w, h, t.d, cargo ? 0xbec8ca : glass)
    box(x, h + 0.12, z, t.w + 0.16, 0.15, t.d + 0.17, cream)
    const count = Math.ceil(t.w / 0.87)
    for (let i = 0; i < count; i++) {
      const xx = x - t.w / 2 + ((i + 0.5) * t.w) / count
      box(xx, h + 0.22, z, t.w / count - 0.09, 0.07, t.d * 0.74, accent)
      box(xx, h + 0.26, z - 0.05, t.w / count - 0.11, 0.04, t.d * 0.14, cargo ? 0xfed481 : 0x8dd6df)
      for (const s of [-1, 1]) box(xx, h * 0.5 + 0.06, z + (s * t.d) / 2, 0.082, h, 0.09, cream)
      if (cargo) box(xx, 0.43, z + t.d * 0.5, 0.52, 0.72, 0.09, slate)
    }
  }
  for (const link of plan.links) {
    const [a, b] = link.points
    if (link.mode === 'bridge') {
      band(a, b, 0.56, 1.23, 0.34, glass)
      band(a, b, 0.61, 1.42, 0.09, cream)
      band(a, b, 0.39, 1.49, 0.06, 0x6ed6d8)
      for (const t of [0.28, 0.79]) {
        const [x, z] = mix(a, b, t)
        box(x, 0.61, z, 0.19, 1.24, 0.22, slate)
      }
    } else {
      // A below-grade passenger train has only its entrance canopies above ground.
      for (const [x, z] of [a, b]) {
        box(x, 1.12, z, 0.68, 0.22, 0.68, 0xe78837)
        box(x, 1.25, z, 0.46, 0.06, 0.46, cream)
      }
    }
  }
  for (const station of plan.facilities) {
    const [x, z] = station.at
    if (station.kind === 'tower') {
      for (let i = 0; i < 6; i++) box(x, 0.21 + i * 0.34, z, 0.64, 0.34, 0.64, i % 2 ? cream : red)
      box(x, 2.18, z, 1.05, 0.43, 1.05, glass)
      box(x, 2.46, z, 1.16, 0.14, 1.16, cream)
      box(x, 2.81, z, 0.08, 0.63, 0.08, slate)
      box(x, 3.14, z, 0.13, 0.13, 0.13, red)
    } else if (station.kind === 'deice') {
      box(x, 0.075, z, 2.6, 0.035, 1.96, 0x65939f)
      for (const s of [-1, 1]) {
        box(x, 0.11, z + s * 0.84, 2.56, 0.03, 0.1, 0x99faff)
        for (const offset of [-0.8, 0.8]) {
          box(x + offset, 0.36, z + s * 0.77, 0.2, 0.64, 0.22, 0x1a859c)
          box(x + offset, 0.69, z + s * 0.66, 0.22, 0.13, 0.44, 0xe2fbff)
        }
      }
    } else {
      box(x, 0.6, z, station.w, 1.1, station.d, slate)
      box(x, 0.53, z - station.d / 2, station.w - 0.28, 0.86, 0.12, 0x273f56)
      for (let i = 0; i < 5; i++) box(x - 1.36 + i * 0.68, 1.18, z, 0.64, 0.15, 2.11, i === 2 ? red : cream)
      for (const dx of [-1.1, 1.1]) box(x + dx, 0.24, z - 1.28, 0.44, 0.35, 0.53, amber)
    }
  }
  for (const g of plan.stands) {
    const [x, z] = g.at
    const w = [0, 1.52, 2.07, 2.73][g.size]
    const facing = Math.sign(g.join[1] - z)
    const h = g.role === 'cargo' ? 0xc7aa8b : 0xa9b3b1
    box(x, 0.075, z, w + 0.16, 0.06, 1.66, h)
    box(x, 0.111, z, w - 0.08, 0.02, 1.58, 0x768991)
    for (const side of [-1, 1]) box(x + side * (w / 2 - 0.08), 0.125, z, 0.055, 0.014, 1.58, cream)
    for (let i = 0; i < g.size; i++)
      box(x + w / 2 - 0.22 - i * 0.14, 0.131, z - facing * 0.64, 0.09, 0.02, 0.17, cream)
    if (g.role === 'passenger') {
      box(x - 0.47, 0.36, z - facing * 0.72, 0.22, 0.28, 0.59, cream)
      box(x - 0.47, 0.53, z - facing * 0.72, 0.19, 0.06, 0.54, 0x7baec5)
    } else
      for (let i = 0; i < 3; i++)
        box(x + w / 2 - 0.24, 0.19, z - 0.42 + 0.34 * i, 0.23, 0.17, 0.29, i === 1 ? red : amber)
  }
  for (const lane of plan.lanes) {
    for (let i = 1; i < lane.points.length; i++) {
      const a = lane.points[i - 1],
        b = lane.points[i],
        width = lane.size === 1 ? 0.62 : lane.size === 2 ? 0.78 : 0.92
      if (!lane.spur) {
        band(a, b, width + 0.15, 0.077, 0.052, 0x98a8a5, 0.38)
        band(a, b, width, 0.106, 0.044, slate, 0.3)
      }
      band(a, b, 0.055, 0.138, 0.015, amber, 0.035)
      if (!lane.spur && dist(a, b) > 1.2) {
        const side = normal(unit(a, b))
        for (let d = 0.5; d < dist(a, b) - 0.28; d += 1.45) {
          const p = mix(a, b, d / dist(a, b))
          for (const sign of [-1, 1]) {
            const [x, z] = add(p, mul(side, width * 0.49 * sign))
            box(x, 0.141, z, 0.065, 0.04, 0.065, 0x68ccff)
          }
        }
      }
    }
  }
  for (const [index, r] of plan.runways.entries()) {
    const h = 0.164 + index * 0.022
    const angle = Math.atan2(r.axis[1], r.axis[0])
    const mark = (d, offset, w, depth, color = cream, y = 0.012) => {
      const [x, z] = onStrip(r, d, offset)
      box(x, h + y, z, w, 0.012, depth, color, angle)
    }
    band(onStrip(r, -0.48), onStrip(r, r.length + 0.48), r.width + 0.1, h - 0.012, 0.018, 0x879396)
    band(onStrip(r, -0.43), onStrip(r, r.length + 0.43), r.width, h, 0.016, night)
    for (const sign of [-1, 1]) {
      mark(r.length / 2, sign * (r.width * 0.5 - 0.087), r.length + 0.74, 0.05)
      for (let d = 0; d <= r.length; d += 0.66) {
        const p = onStrip(r, d, sign * (r.width * 0.5 + 0.11))
        if (plan.runways.some((q) => q !== r && pointDistance(p, q.a, q.b) < q.width / 2 + 0.15)) continue
        mark(
          d,
          sign * (r.width * 0.5 + 0.11),
          0.078,
          0.078,
          d < 1 ? 0x6effae : d > r.length - 1 ? red : 0xffdb65,
          0.036,
        )
      }
      for (let i = -3; i <= 3; i++)
        mark(sign < 0 ? 0.06 : r.length - 0.06, (i * r.width) / 9, 0.71, r.width * 0.052)
    }
    for (let n = 1; n < r.length - 0.6; n += 1.05) mark(n, 0, 0.58, 0.065)
    // Hold bars are computed from the actual lane/runway intersections.
    for (const edge of plan.graph.edges) {
      if (!edge.crosses.includes(r.id)) continue
      const d1 = pointDistance(edge.a, r.a, r.b),
        d2 = pointDistance(edge.b, r.a, r.b)
      if (Math.max(d1, d2) < r.width / 2 + 0.21) continue
      const a = d1 > d2 ? edge.a : edge.b,
        b = a === edge.a ? edge.b : edge.a
      const side = normal(unit(a, b))
      for (const delta of [0.13, 0.25]) {
        const p = mix(a, b, (Math.max(d1, d2) - r.width / 2 - delta) / Math.abs(d1 - d2))
        band(add(p, mul(side, -0.34)), add(p, mul(side, 0.34)), 0.05, 0.146, 0.01, amber)
      }
    }
  }
  if (obstacle) {
    const [x, z] = obstacle.at
    box(x, 1.9, z, 1.55, 3.8, 1.45, 0x975ba8)
    for (let i = 1; i <= 8; i++) box(x, i * 0.49, z, 1.64, 0.1, 1.54, 0xffbf54)
  }
}
