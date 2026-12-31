import * as T from 'three'
import { rampAnimation } from './ramp-model.js'
import { airplane, shapeOf } from './aircraft.js'

const scene = new T.Scene(),
  camera = new T.OrthographicCamera(-18, 18, 10, -10, 0.1, 120)
const lowGraphics = new URLSearchParams(location.search).get('graphics') === 'low'
const renderer = new T.WebGLRenderer({ antialias: !lowGraphics, canvas: document.querySelector('#world') })
import { airfield, standBy } from '../airport/airfield.js'
import { buildCity } from './city-model.js'
import { stormCloud } from './storm.js'
import { oddities } from './oddities.js'
import { signs } from './signs.js'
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
  paintSigns = signs(scene),
  paintRoads = serviceRoads(scene)
let cityKey, disposeCity
const pi = Math.PI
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
const skin = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.83, flatShading: true })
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
const shadows = Array.from({ length: flightSlots }, () => {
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
import { position, rollingWay, flightSlots } from '../game/flight.js'
// Sizes are exaggerated so that a heavy never passes for a jet.
const bulk = [1, 0.82, 1, 0.8, 1.42]
// Later arrivals of the same shape and color share one merged model.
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
  paintSigns(s, now)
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
      const shape = shapeOf(s, p),
        model = shape + p.kind + !!p.freighter
      if (!models.has(model)) models.set(model, airplane(shape, types[p.kind][1], p.freighter))
      g = new T.Mesh(models.get(model), skin)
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
