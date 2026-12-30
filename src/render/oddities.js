import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { airfield } from '../airport/airfield.js'
import { mainId } from '../airport/ids.js'
import { center } from '../game/airspace.js'
import { elapsed } from '../game/cards/tools.js'
import { hasEvent } from '../game/effects.js'
import { balloonPace, balloonTiles, cattle, ufoWarning } from '../game/oddities.js'

// The visitors that events bring: cows, balloons and a flying saucer.
// Built on first use, since most games never see all of them.
const paint = (color, more) =>
  new T.MeshStandardMaterial({ color, roughness: 0.8, flatShading: true, ...more })
function part(group, geometry, material, x, y, z) {
  const m = new T.Mesh(geometry, material)
  m.position.set(x, y, z)
  group.add(m)
  return m
}
// One mesh with vertex colors, so that a herd stays cheap to draw.
function merged(group) {
  const parts = group.children.map((m) => {
    const geometry = m.geometry.clone().translate(...m.position.toArray())
    const colors = new Float32Array(geometry.getAttribute('position').count * 3)
    for (let i = 0; i < colors.length; i += 3) m.material.color.toArray(colors, i)
    return geometry.setAttribute('color', new T.BufferAttribute(colors, 3))
  })
  return new T.Mesh(mergeGeometries(parts), paint(0xffffff, { vertexColors: true }))
}
function cow() {
  const g = new T.Group(),
    white = paint(0xfff8ea),
    dark = paint(0x3a2c28),
    pink = paint(0xf2a7a0)
  part(g, new T.BoxGeometry(0.95, 0.42, 0.46), white, 0, 0.55, 0)
  part(g, new T.BoxGeometry(0.34, 0.44, 0.48), dark, -0.18, 0.56, 0)
  part(g, new T.BoxGeometry(0.32, 0.32, 0.34), white, 0.6, 0.72, 0)
  part(g, new T.BoxGeometry(0.12, 0.18, 0.3), pink, 0.79, 0.66, 0)
  for (const x of [-0.34, 0.34])
    for (const z of [-0.15, 0.15]) part(g, new T.BoxGeometry(0.11, 0.36, 0.11), dark, x, 0.18, z)
  return merged(g)
}
function balloon(color) {
  const g = new T.Group()
  part(g, new T.SphereGeometry(1.5, 14, 10).scale(1, 1.12, 1), paint(color), 0, 1.2, 0)
  part(g, new T.SphereGeometry(1.53, 14, 10, 0, Math.PI / 2).scale(1, 1.12, 1), paint(0xfff5dc), 0, 1.2, 0)
  part(
    g,
    new T.SphereGeometry(1.53, 14, 10, Math.PI, Math.PI / 2).scale(1, 1.12, 1),
    paint(0xfff5dc),
    0,
    1.2,
    0,
  )
  part(g, new T.BoxGeometry(0.6, 0.45, 0.6), paint(0x9b6335), 0, -0.9, 0)
  return g
}
function saucer() {
  const g = new T.Group()
  const hull = new T.Group()
  g.add(hull)
  part(hull, new T.SphereGeometry(1.9, 20, 8).scale(1, 0.24, 1), paint(0xb8c4d6), 0, 0, 0)
  part(
    hull,
    new T.SphereGeometry(0.85, 14, 8),
    paint(0x7dffcf, { emissive: 0x2bbd8c, emissiveIntensity: 0.6 }),
    0,
    0.35,
    0,
  )
  const lamp = new T.MeshBasicMaterial({ color: 0xffe14f })
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4
    part(hull, new T.SphereGeometry(0.17, 6, 5), lamp, 1.5 * Math.cos(a), 0.2, 1.5 * Math.sin(a))
  }
  const beam = part(
    g,
    new T.CircleGeometry(2.7, 40),
    new T.MeshBasicMaterial({ color: 0x8dffcf, transparent: true, opacity: 0.4, depthWrite: false }),
    0,
    -2.4,
    0,
  )
  beam.rotation.x = -Math.PI / 2
  return { g, hull, beam }
}
export function oddities(scene) {
  let herd, balloons, visitor
  const slide = (k) => T.MathUtils.smoothstep(k, 0.7, 1)

  function cows(s, now) {
    // Walk on a little early, and off again after the runway is clear.
    const window = cattle(s).find((w) => w.start < 3 && w.end > 0)
    if (herd) herd.visible = !!window
    if (!window) return
    if (!herd) {
      herd = new T.Group()
      const one = cow()
      for (let i = 0; i < 7; i++) herd.add(one.clone())
      scene.add(herd)
    }
    herd.visible = true
    const r = airfield(s).runways.find((q) => q.id === mainId),
      [ax, az] = r.axis,
      way = window.n % 2 ? -1 : 1
    const k = 1 - window.end / (window.end - window.start + 3)
    herd.children.forEach((g, i) => {
      const along = r.length * 0.42 + ((i * 5) % 7) * 0.62 - 1.9,
        across = way * (-3.6 + 7.2 * k + (((i * 3) % 7) - 3) * 0.24)
      g.position.set(
        r.a[0] + ax * along - az * across,
        0.24 + Math.abs(Math.sin(now * 7 + i)) * 0.07,
        r.a[1] + az * along + ax * across,
      )
      g.rotation.y = Math.atan2(-ax * way, -az * way)
      // Fade in and out at the edge of the grass.
      g.scale.setScalar(Math.max(0.01, Math.min(1, 9 * k, 9 * (1 - k))) * 1.05)
    })
  }
  function drift(s, now) {
    const on = hasEvent(s, 'balloons')
    if (balloons) balloons.visible = on
    if (!on) return
    if (!balloons) {
      balloons = new T.Group()
      for (const color of [0xff5d5d, 0xffb52e, 0x9a6bff]) balloons.add(balloon(color))
      scene.add(balloons)
    }
    const here = balloonTiles(s),
      next = balloonTiles(s, balloonPace),
      k = slide((elapsed(s) % balloonPace) / balloonPace)
    balloons.visible = here.length > 0
    balloons.children.forEach((g, i) => {
      if (!here[i]) return
      const [x, z] = center(here[i]),
        [x2] = center(next[i] ?? here[i])
      // A balloon that leaves the map comes back on the other side.
      const go = Math.abs(x2 - x) > 8 ? 0 : (x2 - x) * k
      g.position.set(x + go, 5.6 + 0.25 * Math.sin(now * 0.8 + i * 2), z)
      g.rotation.y = now * 0.15 + i
    })
  }
  function ufo(s, now) {
    if (visitor) visitor.g.visible = !!s.ufo
    if (!s.ufo) return
    if (!visitor) {
      visitor = saucer()
      scene.add(visitor.g)
      visitor.g.position.set(...center(s.ufo.at).toSpliced(1, 0, 9))
    }
    const [x, z] = center(s.ufo.target ?? s.ufo.at)
    visitor.g.position.lerp(new T.Vector3(x, 8, z), 0.03)
    visitor.hull.rotation.y = now * 1.6
    visitor.hull.rotation.z = 0.09 * Math.sin(now * 2.3)
    const { material } = visitor.beam
    // The beam brightens until it takes whoever is under it.
    material.opacity = s.ufo.target
      ? 0.25 + 0.4 * (1 - s.ufo.wait / ufoWarning) + 0.08 * Math.sin(now * 14)
      : 0
  }
  return (s, now) => {
    cows(s, now)
    drift(s, now)
    ufo(s, now)
  }
}
