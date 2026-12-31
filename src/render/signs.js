import * as T from 'three'
import { airfield } from '../airport/airfield.js'
import { windowFor } from '../game/cards/events.js'
import { gateClosed } from '../game/movement.js'
import { jobsStopped } from '../game/pressure.js'

// Marks on the pavement for whatever holds things up: wakes, resting runways,
// runway windows, gates that are closed and gate jobs that stand still.
const wakeColor = 0xa8ecff,
  restColor = 0xffa62b,
  landColor = 0x62f0a0,
  launchColor = 0xc79bff,
  closedColor = 0xff5a48,
  foam = 0xe9fbff
export function signs(scene) {
  const pool = (geometry, count, opacity) => {
    const m = new T.InstancedMesh(
      geometry,
      new T.MeshBasicMaterial({ transparent: true, opacity, depthWrite: false, side: T.DoubleSide }),
      count,
    )
    m.instanceMatrix.setUsage(T.DynamicDrawUsage)
    m.frustumCulled = false
    m.renderOrder = 1
    m.count = 0
    scene.add(m)
    return m
  }
  const swirls = pool(new T.RingGeometry(0.62, 1, 20, 1, 0, 4.4).rotateX(-Math.PI / 2), 240, 0.62),
    bars = pool(new T.BoxGeometry(1, 0.02, 1), 420, 0.72),
    bubbles = pool(new T.IcosahedronGeometry(1, 1), 240, 0.8)
  const part = new T.Object3D(),
    tint = new T.Color()
  function put(m, x, y, z, w, h, d, turn, color) {
    if (m.count >= m.instanceMatrix.count) return
    part.position.set(x, y, z)
    part.rotation.y = turn
    part.scale.set(w, h, d)
    part.updateMatrix()
    m.setMatrixAt(m.count, part.matrix)
    m.setColorAt(m.count++, tint.set(color))
  }
  // A place on a runway: along it from the threshold, and across it.
  const on = (r, along, across) => [
    r.a[0] + r.axis[0] * along - r.axis[1] * across,
    r.a[1] + r.axis[1] * along + r.axis[0] * across,
  ]
  const facing = (r) => -Math.atan2(r.axis[1], r.axis[0])

  // Two rows of air that spin against each other and drift outwards.
  function wake(r, left, now) {
    const fade = Math.min(1, left)
    for (let i = 0; i * 1.25 < r.length; i++)
      for (const side of [-1, 1]) {
        const k = (now * 0.55 + i * 0.37) % 1,
          size = (0.3 + 0.42 * Math.sin(k * Math.PI)) * fade
        const [x, z] = on(r, i * 1.25 + 0.5, side * (0.3 + 0.75 * k))
        put(swirls, x, 0.34, z, side * size, 1, size, side * now * 7 + i, wakeColor)
      }
  }
  function rest(r, left, now) {
    const pulse = 0.75 + 0.25 * Math.sin(now * 12)
    for (let d = (now * 1.2) % 1; d < r.length; d += 1) {
      const [x, z] = on(r, d, 0)
      put(bars, x, 0.3, z, 0.24 * pulse, 1, r.width * 0.95, facing(r) + 0.6, restColor)
    }
  }
  // Arrowheads run the way traffic may go: down onto the runway, or up and off.
  function arrows(r, launches, now) {
    for (let d = (now * (launches ? 4 : 2.2)) % 2.6; d < r.length - 0.4; d += 2.6)
      for (const side of [-1, 1]) {
        const [x, z] = on(r, d, side * 0.24)
        put(bars, x, 0.3, z, 0.7, 1, 0.13, facing(r) + side * 0.7, launches ? launchColor : landColor)
      }
  }
  function clean([x, z], left, now) {
    for (let i = 0; i < 12; i++) {
      const k = (now * 0.5 + i * 0.27) % 1,
        a = i * 2.4 + now * 0.5,
        w = 0.17 * Math.sin(k * Math.PI) * Math.min(1, left)
      put(bubbles, x + 0.75 * Math.cos(a), 0.3 + k, z + 0.75 * Math.sin(a), w, w, w, 0, foam)
    }
  }
  return (s, now) => {
    for (const m of [swirls, bars, bubbles]) m.count = 0
    if (s.phase === 'live' || s.phase === 'paused') {
      const plan = airfield(s),
        open = windowFor(s)
      for (const r of plan.runways) {
        if (s.wakes[r.id] > 0) wake(r, s.wakes[r.id], now)
        if (s.rest[r.id] > 0) rest(r, s.rest[r.id], now)
        else if (open) arrows(r, open === 'launch', now)
      }
      for (const g of plan.stands)
        if (s.cleaning[g.id] > 0) clean(g.at, s.cleaning[g.id], now)
        else if (gateClosed(s, g.id))
          for (const turn of [-1, 1])
            put(bars, g.at[0], 0.3, g.at[1], 1.9, 1, 0.2, (turn * Math.PI) / 4, closedColor)
      if (jobsStopped(s) && now % 0.8 < 0.55)
        for (const p of s.planes)
          if (p.state === 'At gate' && p.step < 3)
            for (const side of [-1, 1])
              put(bars, p.park[0] + side * 0.17, 1.5, p.park[1], 0.16, 1, 0.62, 0, closedColor)
    }
    for (const m of [swirls, bars, bubbles]) {
      m.instanceMatrix.needsUpdate = true
      if (m.instanceColor) m.instanceColor.needsUpdate = true
    }
  }
}
