import * as T from 'three'
import { rampAnimation } from './ramp-model.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

const scene = new T.Scene(),
  camera = new T.OrthographicCamera(-18, 18, 10, -10, 0.1, 120)
const lowGraphics = new URLSearchParams(location.search).get('graphics') === 'low'
const renderer = new T.WebGLRenderer({ antialias: !lowGraphics, canvas: document.querySelector('#world') })
import { airfield, standBy } from '../airport/airfield.js'
import { buildCity } from './city-model.js'
import { stormCloud } from './storm.js'
import { oddities } from './oddities.js'
import { serviceRoads } from './roads.js'
import { hasEvent } from '../game/effects.js'
import { traffic } from './traffic.js'
renderer.setPixelRatio(lowGraphics ? 0.75 : Math.min(devicePixelRatio, 1.5))
// Each city is surveyed on its own bearing. Turning the view a few degrees
// keeps the airport easy to reason about without squaring it to the screen.
let bearing = 0
function aim(x = 0, z = 0) {
  const c = Math.cos(bearing),
    s = Math.sin(bearing)
  camera.position.set(15 * s, 50, 15 * c)
  camera.lookAt(0, 0, 0)
  camera.position.x += x * c + z * s
  camera.position.z += z * c - x * s
  camera.updateMatrixWorld()
}
aim()
scene.background = new T.Color(0x87bf93)
const sun = new T.DirectionalLight(0xfff1dc, 1.95)
sun.position.set(-34, 58, 30)
sun.castShadow = !lowGraphics
sun.shadow.mapSize.set(4096, 4096)
Object.assign(sun.shadow.camera, { left: -62, right: 62, top: 44, bottom: -44, near: 5, far: 150 })
sun.shadow.bias = -0.0006
sun.shadow.normalBias = 0.03
renderer.shadowMap.enabled = !lowGraphics
renderer.shadowMap.type = T.PCFShadowMap
// Only buildings and trees cast. They are drawn into the map once per layout.
renderer.shadowMap.autoUpdate = false
scene.add(sun, new T.HemisphereLight(0xfffaff, 0x93a1c7, 1.85))
const animateTraffic = traffic(scene),
  animateRamp = rampAnimation(scene),
  animateStorm = stormCloud(scene),
  animateOddities = oddities(scene),
  paintRoads = serviceRoads(scene)
let cityKey, disposeCity
const pi = Math.PI,
  white = 0xfff9e7,
  red = 0xf34235,
  ink = 0x183451,
  glass = 0x2484aa,
  gold = 0xffb41c
const materials = new Map()
function mesh(g, geo, c, x, y, z) {
  if (!materials.has(c))
    materials.set(
      c,
      c.isMaterial ? c : new T.MeshStandardMaterial({ color: c, roughness: 0.83, flatShading: true }),
    )
  const m = new T.Mesh(geo, materials.get(c))
  m.position.set(x, y, z)
  g.add(m)
  return m
}
const box = (g, c, x, y, z, w, h, d, r = 0) =>
  mesh(g, r ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d), c, x, y, z)
const ball = (g, c, x, y, z, w, h = w, d = w, n = 1) =>
  mesh(g, new T.IcosahedronGeometry(1, n).scale(w, h, d), c, x, y, z)
const cyl = (g, c, x, y, z, r, h, b = r, n = 16) => mesh(g, new T.CylinderGeometry(r, b, h, n), c, x, y, z)
function group(g, x, y, z) {
  const a = new T.Group()
  a.position.set(x, y, z)
  g.add(a)
  return a
}
const skin = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.83, flatShading: true })
function batch(g) {
  g.updateMatrixWorld()
  const parts = []
  g.traverse((o) => {
    if (!o.isMesh) return
    const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()
    geo.applyMatrix4(o.matrixWorld)
    const data = new Float32Array(geo.getAttribute('position').count * 3)
    for (let i = 0; i < data.length; i += 3) o.material.color.toArray(data, i)
    geo.setAttribute('color', new T.BufferAttribute(data, 3))
    parts.push(geo)
  })
  g.clear()
  mesh(g, mergeGeometries(parts), skin, 0, 0, 0)
}
function texture(w, h, paint) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  paint(canvas.getContext('2d'))
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 8
  return tex
}

const shadowMap = texture(64, 64, (c) => {
  const fade = c.createRadialGradient(32, 32, 2, 32, 32, 32)
  fade.addColorStop(0, '#0c1a3ac9')
  fade.addColorStop(1, '#0c1a3a00')
  c.fillStyle = fade
  c.fillRect(0, 0, 64, 64)
})
const shade = new T.MeshBasicMaterial({
  map: shadowMap,
  opacity: 0.66,
  transparent: true,
  depthWrite: false,
  depthTest: true,
})
const shadows = Array.from({ length: maxFlights }, () => {
  const m = new T.Mesh(new T.PlaneGeometry(1, 1), shade)
  m.rotation.x = -pi / 2
  scene.add(m)
  return m
})
const point = new T.Vector3()
export function screen(x, z, y = 0) {
  point.set(x, y, z).project(camera)
  return [((point.x + 1) * innerWidth) / 2, ((1 - point.y) * innerHeight) / 2]
}
// The point at a given height under a place on the screen.
export function ground(x, y, height = 0) {
  point.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2, 0).unproject(camera)
  const drop = (point.y - height) * 0.3
  return [point.x - drop * Math.sin(bearing), point.z - drop * Math.cos(bearing)]
}
import { types } from '../game/game.js'
import { position, rollingWay, maxFlights } from '../game/flight.js'
function airplane(color, cargo = false) {
  const g = new T.Group()
  ball(g, white, 0, 0, 0, 1.39, 0.46, 0.45, 2)
  ball(g, color, -0.85, 0.02, 0, 0.63, 0.39, 0.375, 2)
  ball(g, ink, 0.88, 0.18, 0, 0.36, 0.236, 0.362, 2)
  ball(g, white, 1.05, -0.025, 0, 0.37, 0.3, 0.345, 2)
  box(g, color, -1.01, 0.53, 0, 0.5, 0.95, 0.13, 0.064).rotation.z = 0.39
  for (const s of [-1, 1]) {
    const wing = box(g, white, -0.1, 0, s * 0.92, 0.64, 0.145, 1.85, 0.07)
    wing.rotation.y = -s * 0.33
    box(g, color, -0.39, 0.075, s * 1.74, 0.58, 0.22, 0.26, 0.065).rotation.y = -s * 0.33
    box(g, color, -1.16, 0.13, s * 0.48, 0.37, 0.12, 0.89, 0.055).rotation.y = -s * 0.33
    if (cargo) {
      box(g, gold, -0.12, 0.09, s * 0.421, 1.12, 0.23, 0.044)
      box(g, ink, 0.265, 0.09, s * 0.442, 0.055, 0.24, 0.029)
    } else
      for (let i = 0; i < 5; i++)
        ball(g, ink, 0.55 - i * 0.24, 0.137, s * (0.433 - (0.55 - i * 0.24) ** 2 * 0.12), 0.072, 0.089, 0.035)
    cyl(g, color, 0.25, -0.15, s * 0.93, 0.205, 0.66).rotation.z = pi / 2
    cyl(g, white, 0.58, -0.15, s * 0.93, 0.21, 0.09).rotation.z = pi / 2
    cyl(g, ink, 0.63, -0.15, s * 0.93, 0.149, 0.015).rotation.z = pi / 2
  }
  if (cargo) {
    box(g, gold, 0.06, 0.424, 0, 0.62, 0.088, 0.36, 0.03)
    box(g, ink, -0.54, 0.388, 0, 0.092, 0.072, 0.54)
  }
  batch(g)
  return g
}
// Sizes are exaggerated so that a heavy never passes for a jet.
const bulk = [1, 0.82, 1, 0.8, 1.42]
// Reuse the merged model and materials on later arrivals of the same type.
const models = new Map()
const fleet = new Map()

const ring = mesh(
  scene,
  new T.RingGeometry(1.84, 1.935, 80),
  new T.MeshBasicMaterial({ color: 0xffe548, side: T.DoubleSide }),
  0,
  0,
  0,
)
ring.rotation.x = -pi / 2
ring.castShadow = false
const canvas = renderer.domElement
let zoom = 1,
  panX = 0,
  panY = 0
function updateView() {
  viewSerial++
  const w = innerWidth / zoom,
    h = innerHeight / zoom
  const clamp = (x, max) => Math.max(-max, Math.min(x, max))
  panX = clamp(panX, (innerWidth - w) / 2)
  panY = clamp(panY, (innerHeight - h) / 2)
  camera.setViewOffset(
    innerWidth,
    innerHeight,
    (innerWidth - w) / 2 + panX,
    (innerHeight - h) / 2 + panY,
    w,
    h,
  )
  canvas.style.cursor = zoom > 1 ? 'grab' : 'default'
}
window.addEventListener('wheel', (e) => {
  if (document.querySelector('dialog[open]') || e.ctrlKey || e.target.closest('#workshop')) return
  const old = zoom
  zoom = T.MathUtils.clamp(zoom * Math.exp(-e.deltaY * 0.001), 1, 4)
  panX += (e.clientX - innerWidth / 2) * (1 / old - 1 / zoom)
  panY += (e.clientY - innerHeight / 2) * (1 / old - 1 / zoom)
  updateView()
})
canvas.onpointerdown = (e) => canvas.setPointerCapture(e.pointerId)
canvas.onpointermove = (e) => {
  if (!canvas.hasPointerCapture(e.pointerId)) return
  panX -= e.movementX / zoom
  panY -= e.movementY / zoom
  updateView()
}
canvas.ondblclick = () => {
  zoom = 1
  updateView()
}
let studio = null,
  viewSerial = 0
export function configureView(layout = null) {
  studio = layout
  zoom = 1
  panX = panY = 0
  resize()
}
export function cameraVersion() {
  return viewSerial
}
function resize() {
  const ratio = innerWidth / innerHeight
  let w = Math.max(68, ratio * 40)
  if (studio) {
    const { left, top, bottom, span, height } = studio()
    w = Math.max(
      (span * innerWidth) / (innerWidth - left),
      (height * innerWidth) / Math.max(120, innerHeight - top - bottom),
    )
    aim(-1.6 - (left * w) / (2 * innerWidth), -0.25 + ((bottom - top) * w) / (2 * innerWidth * 0.958))
  } else aim()

  camera.left = -w / 2
  camera.right = w / 2
  camera.top = w / ratio / 2
  camera.bottom = -camera.top
  updateView()
  renderer.setSize(innerWidth, innerHeight)
}
resize()
window.addEventListener('resize', resize)
let previousFrame

export function render(planes, selected, now, label, s = { seed: 5, deal: '' }) {
  const plan = airfield(s),
    key = plan.key
  if (key !== cityKey) {
    disposeCity?.()
    disposeCity = buildCity(scene, s)
    cityKey = key
    renderer.shadowMap.needsUpdate = true
    const turn = (((s.seed * 0.7548776662) % 1) - 0.5) * 0.2
    if (turn !== bearing) {
      bearing = turn
      resize()
    }
  }
  animateTraffic(now)
  animateStorm(s, now)
  animateOddities(s, now)
  paintRoads(s)
  animateRamp(s, planes, plan, now)
  shadows.forEach((m) => (m.visible = false))
  const frames = previousFrame === undefined ? 1 : (now - previousFrame) * 60
  previousFrame = now
  for (const [id, g] of fleet)
    if (!planes.some((p) => p.id === id)) {
      scene.remove(g)
      fleet.delete(id)
    }
  ring.visible = false

  const scale = (hasEvent(s, 'toys') ? 0.5 : 1) * (hasEvent(s, 'inflated') ? 1.65 : 1)
  for (const p of planes) {
    const target = position(p),
      air = ['Holding', 'Inbound', 'Flying'].includes(p.state)
    let g = fleet.get(p.id)
    const created = !g
    if (!g) {
      const model = p.freighter ? 'freight' : p.kind
      if (!models.has(model)) models.set(model, airplane(types[p.kind][1], p.freighter))
      g = models.get(model).clone()
      scene.add(g)
      fleet.set(p.id, g)
      g.position.set(...target)
      g.rotation.y = 0
    }
    const pos = new T.Vector3(...target)
    let angle = g.rotation.y
    if (air) {
      const sway = hasEvent(s, 'moon') ? 5 : 1
      pos.y += 0.12 * sway * Math.sin((now * 2) / Math.sqrt(sway) + p.slot)
      g.rotation.z = 0.045 * Math.sin(now * 2 + p.slot)
    } else g.rotation.z = 0
    {
      const next = position(p, 0.05),
        stand = p.gate && standBy(plan, p.gate),
        way = p.state === 'Taxiing' && rollingWay(p)
      if (stand && p.state === 'At gate')
        angle = Math.atan2(stand.join[1] - stand.at[1], stand.at[0] - stand.join[0])
      else if (way) angle = Math.atan2(-way[1], way[0])
      else if (Math.abs(next[0] - target[0]) + Math.abs(next[2] - target[2]) > 0.001)
        angle = Math.atan2(target[2] - next[2], next[0] - target[0])
    }
    if (created) g.rotation.y = angle
    g.rotation.y +=
      (1 - 0.86 ** frames) * Math.atan2(Math.sin(angle - g.rotation.y), Math.cos(angle - g.rotation.y))
    g.position.lerp(pos, 1 - 0.76 ** frames)
    const size = Math.min(1, 0.52 + Math.max(0, pos.y - 0.4) * 0.24) * bulk[p.kind] * scale
    g.scale.setScalar(size * 0.69)
    const sh = shadows[p.slot]
    sh.visible = true
    sh.position.set(g.position.x + pos.y * 0.14, 0.24, g.position.z - pos.y * 0.07)
    sh.scale.set(3 * size, 2.5 * size, 1)
    if (p.id === selected) {
      ring.visible = true
      ring.position.copy(g.position)
      ring.position.y = Math.max(0.265, g.position.y - 0.32)
      ring.scale.setScalar(size)
    }
    const v = g.position.clone().project(camera)
    label(
      p,
      ((v.x + 1) * innerWidth) / 2,
      ((1 - v.y) * innerHeight) / 2,
      (size * 0.8 * zoom * innerWidth) / (camera.right * 2),
    )
  }

  renderer.render(scene, camera)
  if (metrics && now - lastReport > 0.5) {
    lastReport = now
    metrics.textContent =
      renderer.info.render.calls + ' draws · ' + renderer.info.render.triangles + ' triangles · 460 cars'
  }
}
let lastReport = -1
const metrics = new URLSearchParams(location.search).has('stats')
  ? document.body.appendChild(document.createElement('output'))
  : null
