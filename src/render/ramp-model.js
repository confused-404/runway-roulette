import * as T from 'three'
import { standBy } from '../airport/airfield.js'
import { clamp, unit } from '../geometry/geometry.js'
import { servicePool } from '../game/movement.js'
import { position } from '../game/flight.js'
import { truckAt } from '../game/trucks.js'

// One streaming instance buffer covers every service vehicle, hose, cargo
// cart, beacon and ice particle. Motion is derived from server timers.
// Animations never complete a job or change which resource the room owns.
const ink = 0x233948,
  metal = 0x94aeb2,
  white = 0xfff5df,
  orange = 0xfb8445,
  gold = 0xffc335,
  glass = 0x2986ad,
  paint = 0x79debf
const ease = (t) => {
  t = clamp(t)
  return t * t * (3 - 2 * t)
}
export function rampAnimation(scene) {
  const capacity = 1400
  const pool = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshLambertMaterial(), capacity)
  pool.instanceMatrix.setUsage(T.DynamicDrawUsage)
  pool.frustumCulled = false
  scene.add(pool)
  const part = new T.Object3D(),
    tint = new T.Color()
  let n,
    last,
    received = 0,
    clock = 0,
    prev
  function box(x, y, z, w, h, d, color, angle = 0) {
    part.position.set(x, y, z)
    part.scale.set(w, h, d)
    part.rotation.y = -angle
    part.updateMatrix()
    pool.setMatrixAt(n, part.matrix)
    pool.setColorAt(n++, tint.set(color))
  }
  // Stand-relative coordinates. The terminal is behind the parked nose and
  // the taxi lane lies in the direction of positive longitudinal distance.
  function drawService(s, p, g, t) {
    const mode = servicePool(p)
    const fuel = mode === 'fuel',
      tug = mode === 'tug',
      cargo = mode === 'loader'
    const forward = unit(g.at, g.join),
      angle = Math.atan2(-forward[0], forward[1])
    const inPlace = Math.min(ease(t / 0.31), ease((1 - t) / 0.29))
    const activity = clamp((t - 0.27) / 0.43)
    const side = fuel ? -1 : 1
    const x = tug ? 0.91 * (1 - inPlace) : side * ((g.size === 1 ? 0.67 : 0.89) + 0.34 * (1 - inPlace))
    const z = tug ? -0.66 : -0.69 + inPlace * 0.63
    const local = (a, y, b, w, h, d, c, ang = 0) => {
      const u = x + a,
        v = z + b
      box(
        g.at[0] + u * forward[1] + v * forward[0],
        y,
        g.at[1] - u * forward[0] + v * forward[1],
        w,
        h,
        d,
        c,
        angle + ang,
      )
    }
    const body = fuel ? 0.71 : tug ? 0.38 : 0.46
    local(0.035, 0.143, 0.046, 0.31, 0.009, body + 0.09, 0x50636c)
    local(0, 0.205, 0, 0.26, 0.09, body, ink)
    for (const sign of [-1, 1])
      for (const ax of [-1, 1]) local(0.125 * sign, 0.192, ax * body * 0.33, 0.058, 0.113, 0.087, ink)
    local(0, 0.27, body * 0.32, 0.276, 0.12, 0.211, tug ? gold : white)
    local(0, 0.346, body * 0.32, 0.225, 0.075, 0.188, glass)
    local(0, 0.406, body * 0.32, 0.248, 0.048, 0.201, white)
    local(0.059, 0.462, body * 0.32, 0.065, 0.063, 0.067, clock % 0.54 < 0.25 ? gold : orange)
    if (tug) {
      local(0, 0.263, -0.104, 0.321, 0.13, 0.204, gold)
      local(-0.13, 0.2, 0.16, 0.06, 0.04, 0.12, metal)
    } else if (fuel) {
      local(0, 0.308, -0.102, 0.279, 0.172, 0.487, white)
      local(0, 0.403, -0.103, 0.205, 0.064, 0.464, 0xcedada)
      local(0, 0.439, -0.087, 0.223, 0.02, 0.085, orange)
      if (inPlace > 0.5) {
        const span = 0.46 * (inPlace - 0.5) * 2
        local(span / 2, 0.247, -0.09, span, 0.036, 0.047, ink)
        local(span, 0.305, -0.09, 0.045, 0.15, 0.051, orange)
      }
    } else if (cargo) {
      const lift = 0.29 + 0.17 * Math.sin(activity * Math.PI)
      local(0, lift, -0.19, 0.39, 0.062, 0.481, gold)
      local(-0.1, 0.275, -0.17, 0.047, 0.246, 0.29, metal)
      local(0.1, 0.275, -0.17, 0.047, 0.246, 0.29, metal)
      const carry = 0.49 * activity * inPlace
      local(-carry, lift + 0.125, -0.19, 0.3, 0.193, 0.31, activity < 0.92 ? orange : gold)
      local(-carry, lift + 0.235, -0.19, 0.25, 0.032, 0.28, white)
    } else {
      local(0, 0.269, -0.116, 0.236, 0.091, 0.157, paint)
      for (let i = 0; i < 2; i++) {
        const v = -0.41 - i * 0.35
        local(0, 0.191, v, 0.265, 0.087, 0.3, ink)
        local(0, 0.254, v, 0.283, 0.06, 0.31, gold)
        for (let j = 0; j < 2; j++) {
          const q = ease((activity * 4 - (i * 2 + j)) / 0.9) * inPlace
          local(
            -q * 0.54,
            0.324 + 0.111 * Math.sin(q * Math.PI),
            v + (j === 1 ? 0.07 : -0.07),
            0.194,
            0.096,
            0.117,
            [orange, glass, paint, white][2 * i + j],
          )
        }
      }
    }
  }
  // A truck on its way, seen from above: a cab, a body in its own colour and
  // a flashing light.
  const bodies = { bags: paint, loader: gold, fuel: white, tug: 0xffa21c, rescue: 0xe23b32 }
  const headings = new Map()
  function drawTruck(t, later) {
    const { at, on, toward, from } = truckAt(t, later)
    if (on === 'tunnel') return
    if (toward) headings.set(t.id, Math.atan2(toward[1] - from[1], toward[0] - from[0]))
    const a = headings.get(t.id) ?? 0,
      c = Math.cos(a),
      d = Math.sin(a)
    const local = (x, y, z, w, h, l, color) =>
      box(at[0] + x * c - z * d, y, at[1] + x * d + z * c, w, h, l, color, a)
    local(0, 0.2, 0, 0.52, 0.08, 0.27, ink)
    local(-0.08, 0.3, 0, 0.34, 0.16, 0.27, bodies[t.kind])
    local(0.17, 0.31, 0, 0.16, 0.18, 0.25, t.kind === 'rescue' ? white : orange)
    local(0.2, 0.39, 0, 0.09, 0.07, 0.22, glass)
    if (t.kind === 'fuel') local(-0.08, 0.41, 0, 0.32, 0.06, 0.17, orange)
    local(0.1, 0.45, 0, 0.06, 0.05, 0.06, clock % 0.5 < 0.25 ? gold : 0xff5a3c)
  }
  // Debris and smoke where something crashed.
  function smoke([x, z], size) {
    for (let i = 0; i < 5; i++)
      box(
        x + Math.sin(i * 2.4) * 0.5 * size,
        0.27,
        z + Math.cos(i * 2.4) * 0.4 * size,
        0.3,
        0.14,
        0.2,
        i % 2 ? white : ink,
        i,
      )
    for (let i = 0; i < 9; i++) {
      const k = (clock * 0.45 + i * 0.111) % 1,
        w = (0.16 + 0.42 * k) * size
      box(
        x + 0.5 * k + Math.sin(i * 7) * 0.16,
        0.4 + 1.9 * k * size,
        z + Math.cos(i * 5) * 0.16,
        w,
        w,
        w,
        k < 0.2 ? orange : 0x56616a,
        k * 3 + i,
      )
    }
  }
  // The moment of the crash: a ball of parts flying apart.
  let boom = 0,
    blast
  function explode(age, [x, z]) {
    for (let i = 0; i < 26; i++) {
      const a = i * 2.4,
        far = (0.6 + (i % 5) * 0.55) * (1 - (1 - age) ** 3),
        w = 0.62 * (1 - age) * (0.6 + (i % 3) * 0.3)
      box(
        x + Math.cos(a) * far,
        blast.y + 1.6 * age * (i % 4) * 0.4,
        z + Math.sin(a) * far,
        w,
        w,
        w,
        [gold, orange, white, 0xe23b32][i % 4],
        age * 5 + i,
      )
    }
  }
  function spray(p) {
    for (let i = 0; i < 24; i++) {
      const step = (clock * 1.47 + i * 0.173) % 1
      const x = (i % 2 ? 1 : -1) * (0.69 + Math.sin(i + clock * 10) * 0.12)
      const z = (i % 4 > 1 ? 1 : -1) * (0.66 - 0.55 * step)
      const w = 0.064 + 0.073 * step
      box(
        p[0] + x,
        0.68 - 0.38 * step + 0.09 * Math.sin(step * Math.PI),
        p[1] + z,
        w,
        w,
        w,
        i % 3 ? 0x9efaff : 0xe7ffff,
        step * 2,
      )
    }
  }
  return (s, planes, plan, now) => {
    if (last !== s) {
      if (last?.planes && s.fx?.[2] && s.fx[0] !== last.fx?.[0]) {
        boom = now
        const [x, z] = s.fx[2]
        // In the air it happens at the height of the planes nearby.
        const high = last.planes.some((p) => {
          const [px, y, pz] = position(p)
          return y > 1.5 && Math.hypot(px - x, pz - z) < 2
        })
        blast = { at: [x, z], y: high ? 3.6 : 0.5, size: s.fx[1] === 'crash' ? 1 : 0 }
      }
      last = s
      received = now
    }
    const moving = !['lobby', 'paused', 'vote', 'brief', 'over'].includes(s.phase)
    if (moving) clock += Math.min(0.15, now - (prev ?? now))
    prev = now
    const offset = s.phase === 'live' ? Math.min(0.1, now - received) : 0
    n = 0
    for (const p of planes) {
      if (p.state === 'At gate' && p.remaining > 0) {
        const gate = standBy(plan, p.gate)
        if (gate) drawService(s, p, gate, clamp(1 - (p.remaining - offset) / p.duration))
      }
      const [x, , z] = position(p)
      if (p.pause) spray([x, z])
      if (p.stuck) smoke([x, z], 0.55)
    }
    for (const t of s.trucks ?? []) {
      const works = planes.some((p) => p.id === t.job && p.remaining > 0)
      if (!works) drawTruck(t, offset)
      if (t.stuck) smoke(truckAt(t).at, 0.4)
    }
    for (const w of s.wrecks ?? []) smoke(w.at, 1)
    if (blast?.size && now - boom < 1.1) explode((now - boom) / 1.1, blast.at)
    // A turning beacon and a windsock make the operating direction legible
    // even before the first arrival. They remain inside the tower compound.
    const tower = plan.facilities.find((f) => f.kind === 'tower')
    if (tower) {
      const [x, z] = tower.at
      const rot = clock * 2.6
      for (const side of [-1, 1])
        box(
          x + 0.122 * side * Math.cos(rot),
          3.186,
          z + 0.122 * side * Math.sin(rot),
          0.173,
          0.107,
          0.12,
          side > 0 ? 0xfbfceb : 0x64edc3,
          rot,
        )
      const direction = plan.runways[0].axis[0]
      box(x, 0.39, z + 1.1, 0.045, 0.652, 0.047, ink)
      for (let i = 0; i < 5; i++)
        box(
          x - direction * (i + 0.4) * 0.085,
          0.737 - i * 0.035,
          z + 1.1 + i * 0.024 * Math.sin(clock * 3.1),
          0.094,
          0.163 - i * 0.021,
          0.154 - i * 0.018,
          i % 2 ? white : orange,
        )
    }
    for (const link of plan.links) {
      if (link.mode !== 'bridge') continue
      const [a, b] = link.points
      for (let i = 0; i < 5; i++) {
        const t = (clock * 0.12 + i * 0.21) % 1
        box(
          a[0] + (i % 2 ? 0.075 : -0.075),
          1.555,
          a[1] + (b[1] - a[1]) * (i % 2 ? t : 1 - t),
          0.089,
          0.073,
          0.125,
          i % 2 ? gold : white,
        )
      }
    }
    if (n > capacity) throw Error('Ramp animation pool exhausted')
    pool.count = n
    pool.instanceMatrix.needsUpdate = pool.instanceColor.needsUpdate = true
  }
}
