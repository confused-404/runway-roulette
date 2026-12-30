import { onStrip } from '../airport/airfield.js'
import { dist, mix, normal, unit, add, mul, inside, pointDistance, rect } from '../geometry/geometry.js'
import { pavement, laneWidth } from '../airport/pavement.js'
import { intersect, offset, difference } from '../geometry/shapes.js'

const cream = 0xfff5d9,
  glass = 0x236083,
  slate = 0x546675,
  amber = 0xffc842,
  night = 0x273849,
  red = 0xe85843
// All shapes feed the same city instance batch. The airport never adds a draw
// call per building, painted line, runway light or terminal module.
export function drawAirport(master, box, land) {
  const paved = pavement(master.plan)
  const { plan, footprint, tunnels, obstacle } = master
  const band = (a, b, w, y, h, c, extra = 0) => {
    const [x, z] = mix(a, b, 0.5)
    box(x, y, z, dist(a, b) + extra, h, w, c, Math.atan2(b[1] - a[1], b[0] - a[0]))
  }
  // Mown stripes and a fence follow the negotiated boundary exactly.
  land.fill(footprint.region, 0.044, 0x86b766)
  const [x0, z0, x1, z1] = footprint.box
  for (let x = Math.floor(x0 / 2.4) * 2.4; x < x1; x += 2.4)
    land.fill(intersect(footprint.region, [rect(x + 0.6, (z0 + z1) / 2, 1.2, z1 - z0)]), 0.047, 0x8fbf6d)
  land.fill(difference(footprint.region, offset(footprint.region, -0.17)), 0.05, 0xb9b48f)
  for (const ring of footprint.region)
    for (const [i, a] of ring.entries()) {
      const b = ring[(i + 1) % ring.length]
      land.wall([a, b], 0.0001, 0.044, 0.17, 0x6f8478)
      land.wall([a, b], -0.0001, 0.044, 0.17, 0x6f8478)
    }
  // The cut between retaining walls darkens as traffic descends. Only
  // surface entrances get portals, never buried intersections.
  for (const { portals, kind } of tunnels) {
    const w = kind === 'avenue' ? 0.94 : 0.5
    for (const [p, inside] of portals) {
      const out = unit(inside, p),
        side = normal(out)
      const at = (d, s = 0) => add(add(p, mul(out, d)), mul(side, s))
      for (let i = 0; i < 4; i++)
        band(at(i * 0.18), at((i + 1) * 0.18), w, -0.005, 0.025, [0x1e303a, 0x283d48, 0x394d5a, 0x536372][i])
      for (const sign of [-1, 1]) {
        band(at(0, (sign * w) / 2), at(0.76, (sign * w) / 2), 0.09, 0.079, 0.22, 0x9bacae)
        band(at(0, (sign * w) / 2), at(0.76, (sign * w) / 2), 0.063, 0.2, 0.03, cream)
        band(at(0.04, sign * 0.23 * w), at(0.39, sign * 0.23 * w), 0.04, 0.026, 0.03, 0x879293)
      }
      band(at(0.015, -w * 0.55), at(0.015, w * 0.55), 0.18, 0.135, 0.21, 0x284658)
      for (let j = -2; j <= 2; j++) {
        band(at(0.015, (j - 0.28) * w * 0.2), at(0.015, (j + 0.28) * w * 0.2), 0.18, 0.247, 0.025, amber)
      }
    }
  }
  for (const t of plan.terminals) {
    const [x, z] = t.at,
      cargo = t.kind === 'cargo',
      remote = t.kind === 'remote'
    const gates = plan.stands.filter((g) => g.terminal === t.id)
    if (gates.length) {
      const orientation = Math.sign(gates[0].at[1] - z)
      const taxi = gates[0].join[1]
      const front = z + orientation * (t.d * 0.5 - 0.05)
      const edge = taxi - orientation * 0.16
      const padWidth = t.w + 0.14
      const mid = (front + edge) * 0.5,
        depth = Math.abs(front - edge)
      land.fill(
        offset([rect(x, mid, padWidth - 0.5, Math.max(0.2, depth - 0.5))], 0.25),
        0.068,
        cargo ? 0xb8a58d : 0xa9b4b2,
      )
      for (let i = 1; i < Math.round(padWidth / 0.94); i++) {
        const seam = x - padWidth / 2 + (i * padWidth) / Math.round(padWidth / 0.94)
        box(seam, 0.071, mid, 0.018, 0.006, depth, 0x839497)
      }
      box(x, 0.071, edge + orientation * 0.11, padWidth, 0.012, 0.21, 0x839197)
      const service = front + 0.19 * orientation
      box(x, 0.082, service, padWidth, 0.02, 0.31, 0x6d8288)
      for (let d = 0.3; d < padWidth - 0.17; d += 0.52)
        box(x - padWidth / 2 + d, 0.098, service, 0.23, 0.012, 0.032, cream)
      // Restrict airside furniture to the gaps between stand envelopes.
      const sorted = gates.slice().sort((a, b) => a.at[0] - b.at[0])
      for (let i = 1; i < sorted.length; i++) {
        const a = sorted[i - 1],
          b = sorted[i]
        if (b.at[0] - a.at[0] < 3.65) continue
        const sx = (a.at[0] + b.at[0]) * 0.5
        const start = front + orientation * 0.55
        if (plan.links.some((link) => Math.abs(link.points[0][0] - sx) < 0.62)) continue
        for (let j = 0; j < 3; j++) {
          const zz = start + orientation * j * 0.28
          box(sx, 0.132, zz, 0.34, 0.075, 0.21, 0x414f5c)
          box(sx, 0.199, zz, 0.29, 0.081, 0.18, j === 0 ? amber : cream)
        }
        box(sx + 0.29, 0.402, start, 0.043, 0.66, 0.043, slate)
        box(sx + 0.29, 0.751, start, 0.25, 0.064, 0.17, cream)
      }
    }
    const accent = cargo
      ? 0xf89535
      : remote
        ? 0xa679d3
        : t.id === 'T4'
          ? 0xc2872d
          : t.id === 'T3'
            ? 0x1b9c96
            : 0x298ab3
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
      if (cargo) box(xx, 0.43, z + (z > 0 ? -1 : 1) * t.d * 0.5, 0.52, 0.72, 0.09, slate)
    }
  }
  for (const link of plan.links) {
    const a = link.points[0],
      b = link.points.at(-1)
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
  land.fill(paved.shoulder, 0.09, 0x9aa79b)
  land.fill(paved.taxi, 0.104, slate)
  for (const { line, strip } of paved.curves) land.ribbon(line, strip ? 0.035 : 0.05, 0.124, amber)
  const onRunway = (p, margin = 0) =>
    plan.runways.some((r) => pointDistance(p, r.a, r.b) < r.width / 2 + margin)
  for (const lane of plan.lanes) {
    for (let i = 1; i < lane.points.length; i++) {
      const a = lane.points[i - 1],
        b = lane.points[i],
        width = laneWidth[lane.size ?? 3]
      const n = Math.ceil(dist(a, b) / 0.2)
      for (let k = 0; k < n; k++)
        if (
          !onRunway(mix(a, b, (k + 0.5) / n), 0.05) &&
          !paved.corners.some((c) => dist(c.p, mix(a, b, (k + 0.5) / n)) < c.r)
        )
          band(mix(a, b, k / n), mix(a, b, (k + 1) / n), 0.05, 0.122, 0.006, amber, 0.01)
      if (lane.closed) {
        band(a, b, width, 0.142, 0.024, 0x644d42)
        const dir = unit(a, b),
          across = normal(dir)
        for (let j = 0; j < 5; j++) {
          const mid = mix(a, b, 0.12 + j * 0.19)
          const delta = add(mul(across, width * 0.36), mul(dir, 0.115))
          band(add(mid, delta), add(mid, mul(delta, -1)), 0.131, 0.161, 0.018, j % 2 ? cream : 0xff9335)
        }
        for (const end of [a, b]) {
          const at = add(end, mul(dir, end === a ? 0.09 : -0.09))
          band(add(at, mul(across, -0.4)), add(at, mul(across, 0.4)), 0.11, 0.22, 0.22, 0xdc5342)
        }
      }
      if (!lane.spur && dist(a, b) > 1.2) {
        const side = normal(unit(a, b))
        for (let d = 0.5; d < dist(a, b) - 0.28; d += 1.45) {
          const p = mix(a, b, d / dist(a, b))
          for (const sign of [-1, 1]) {
            const [x, z] = add(p, mul(side, width * 0.49 * sign))
            if (
              onRunway([x, z], 0.1) ||
              plan.graph.edges.some((e) => e.lane !== lane.id && pointDistance([x, z], e.a, e.b) < 0.6)
            )
              continue
            box(x, 0.141, z, 0.065, 0.04, 0.065, 0x68ccff)
          }
        }
      }
    }
  }
  // One asphalt surface, however many strips share it. The longer runway keeps
  // its markings through an intersection and the shorter one breaks off.
  land.fill(offset(paved.strips, 0.05), 0.108, 0x7d8b8f)
  land.fill(paved.strips, 0.114, night)
  for (const [index, r] of plan.runways.entries()) {
    const h = 0.118
    const senior = plan.runways.slice(0, index).map((q) => offset([q.polygon], 0.07)[0])
    const other = plan.runways.filter((q) => q !== r).map((q) => q.polygon)
    const hidden = (p, edge) => (edge ? other : senior).some((polygon) => inside(p, polygon))
    const angle = Math.atan2(r.axis[1], r.axis[0])
    const mark = (d, side, w, depth, color = cream, y = 0.012) => {
      const [x, z] = onStrip(r, d, side)
      if (!hidden([x, z])) box(x, h + y, z, w, 0.008, depth, color, angle)
    }
    for (const sign of [-1, 1]) {
      for (let d = -0.3; d < r.length + 0.3; d += 0.2) {
        const [x, z] = onStrip(r, d + 0.1, sign * (r.width * 0.5 - 0.087))
        if (!hidden([x, z], true)) box(x, h + 0.008, z, 0.21, 0.008, 0.05, cream, angle)
      }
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
    // Point down the selected departure direction, including after a reversal.
    for (const sign of [-1, 1])
      band(onStrip(r, 1.21, sign * r.width * 0.18), onStrip(r, 1.61), 0.085, h + 0.014, 0.01, 0x87fff1)
    // Paired touchdown bars and distance markers scale with the strip.
    for (const sign of [-1, 1]) {
      for (const d of [2.35, r.length - 2.35]) {
        mark(d, sign * r.width * 0.28, 0.72, r.width * 0.085)
      }
      for (let d = 3.5; d < r.length - 3.5; d += 3.5) {
        const p = onStrip(r, d, sign * (r.width * 0.5 + 0.23))
        if (plan.graph.edges.some((e) => pointDistance(p, e.a, e.b) < 0.6)) continue
        if (plan.runways.some((q) => q !== r && pointDistance(p, q.a, q.b) < q.width / 2 + 0.31)) continue
        if (footprint.owns(p, -0.22)) mark(d, sign * (r.width * 0.5 + 0.23), 0.21, 0.17, 0x293b4c, 0.02)
      }
    }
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
        band(add(p, mul(side, -0.34)), add(p, mul(side, 0.34)), 0.05, 0.124, 0.008, amber)
      }
    }
  }
  if (obstacle) {
    const [x, z] = obstacle.at
    box(x, 1.9, z, 1.55, 3.8, 1.45, 0x975ba8)
    for (let i = 1; i <= 8; i++) box(x, i * 0.49, z, 1.64, 0.1, 1.54, 0xffbf54)
  }
}
