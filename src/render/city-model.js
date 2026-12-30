import * as T from 'three'
import { parcel, mixColor } from '../city/lots.js'
import { masterPlan, terminalRoad } from '../airport/planning.js'
import { drawAirport } from './airport-model.js'
import { outside } from '../city/land.js'
import { surface } from './surface.js'
import { random, tangent } from '../geometry/curves.js'
import { offset, intersect, contains } from '../geometry/shapes.js'
import { dist } from '../geometry/geometry.js'
import { circuits, roadworks } from '../city/roads.js'

// One instance buffer per shape. The scene is rebuilt only after a vote.
const cube = new T.BoxGeometry(),
  crown = new T.IcosahedronGeometry(0.5, 1),
  gable = new T.BufferGeometry()
{
  const [a, b, c, d, e, f] = [
    [-0.5, 0, -0.5],
    [0.5, 0, -0.5],
    [0.5, 0, 0.5],
    [-0.5, 0, 0.5],
    [-0.5, 1, 0],
    [0.5, 1, 0],
  ]
  gable.setAttribute(
    'position',
    new T.Float32BufferAttribute([d, c, f, d, f, e, b, a, e, b, e, f, a, d, e, c, b, f].flat(), 3),
  )
  gable.computeVertexNormals()
}
const paint = new T.MeshLambertMaterial(),
  ground = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, shadowSide: T.DoubleSide })
const dummy = new T.Object3D(),
  color = new T.Color()
function place(mesh, i, [x, y, z, w, h, d, c, angle = 0]) {
  dummy.rotation.y = -angle
  dummy.position.set(x, y, z)
  dummy.scale.set(w, h, d)
  dummy.updateMatrix()
  mesh.setMatrixAt(i, dummy.matrix)
  mesh.setColorAt(i, color.set(c))
}
function instances(group, shape, items) {
  if (!items.length) return
  const m = new T.InstancedMesh(shape, paint, items.length)
  items.forEach((a, i) => place(m, i, a))
  m.castShadow = m.receiveShadow = true
  group.add(m)
}
const landColors = {
  airfield: 0x86b466,
  core: 0xb4b6b0,
  mixed: 0xb6bda9,
  quay: 0xb0bfae,
  terrace: 0x9dbb80,
  suburb: 0x8fb870,
  estates: 0x9bbb70,
  greenbelt: 0x7fae63,
  freight: 0x9fa8a6,
  depot: 0x9fa8a6,
  yard: 0xb3b09c,
  square: 0xcfc7b0,
  park: 0x74ad6d,
  sports: 0x86b776,
  school: 0x8fba78,
  farm: 0xa9b15f,
  reserve: 0x83ae66,
  casino: 0xbfb6ac,
  pocket: 0x7fb06c,
  convention: 0xc9c3b4,
}
let city
export function buildCity(scene, s) {
  const master = masterPlan(s),
    { footprint, works } = master
  city = master.city
  const r = random(s.seed + 9)
  const group = new T.Group(),
    boxes = [],
    trees = [],
    roofs = []
  const land = surface()
  const taken = (p, margin = 0) => footprint.owns(p, margin) || works?.owns(p, margin)
  const box = (...a) => boxes.push(a)
  const tree = (x, z, h, c, inRoad = false) => {
    if ((inRoad ? footprint.owns([x, z]) : taken([x, z], 0.3)) || master.cap([x, z], h * 0.5) < 1.45 * h) return
    box(x, 0.12, z, 0.09, 0.34, 0.09, 0x7d5a40)
    trees.push([x, h * 0.72, z, h * 0.95, h * 1.15, h * 0.95, c, x * 7])
    if (h > 0.55) trees.push([x + h * 0.3, h * 0.5, z + h * 0.16, h * 0.62, h * 0.7, h * 0.62, mixColor(c, 0x1d5a45, 0.22), z * 5])
  }

  // Ground, then water with shelving banks.
  box(0, -0.29, 0, 220, 0.4, 140, 0xc3c4b4)
  land.ribbon(city.river, 6.2, -0.078, 0x86b06a)
  land.ribbon(city.river, 4.7, -0.074, 0xdccd9c)
  land.ribbon(city.river, 4.35, -0.07, 0x74c0bd)
  land.ribbon(city.river, 3.9, -0.066, 0x48a3b2)
  land.ribbon(city.river, 2.5, -0.062, 0x3a90a6)
  for (let i = 2; i < city.river.length - 2; i++)
    for (const side of [-1, 1]) {
      if (r() < 0.45) continue
      const [dx, dz] = tangent(city.river, i),
        k = side * (2.5 + r() * 0.45)
      const p = [city.river[i][0] - dz * k, city.river[i][1] + dx * k]
      if (master.streets.some((a) => a.kind !== 'street' && a.path.some((q) => dist(p, q) < 1.1))) continue
      if (dist(p, city.highway.reduce((a, b) => (dist(a, p) < dist(b, p) ? a : b))) < 1.8) continue
      tree(...p, 0.35 + r() * 0.35, [0x3f9560, 0x5ba55c, 0x2f8a63][Math.floor(r() * 3)])
    }

  const lane = (path, width = 0.4) => {
    land.ribbon(path, width + 0.17, -0.056, 0xd0d0c2)
    land.ribbon(path, width, -0.04, 0x7a8587)
  }
  for (const block of city.blocks) {
    const shade = mixColor(landColors[block.use], r() < 0.5 ? 0xffffff : 0x4d7a45, r() * 0.07)
    land.fill([block.boundary, ...block.holes], -0.06, shade)
    const lot = parcel(city, block)
    for (const f of lot.fills) land.fill(f.region, f.y, f.color)
    for (const p of lot.plants) tree(...p)
    for (const d of lot.details) if (!taken([d[0], d[2]], 0.4)) box(...d)
    for (const [path, width, y, c] of lot.walks) land.ribbon(path, width, y, c)
    for (const path of lot.locals) for (const part of works ? outside(path, works) : [path]) lane(part, 0.34)
  }
  // Verges where a road used to run, now back to grass.
  land.fill(master.vacated, -0.058, 0x8ab56a)
  // Side streets first, main roads over them, the motorway above both.
  for (const { path, kind, width } of master.streets) if (kind === 'street') lane(path, width)
  const mains = master.streets.filter((a) => a.kind === 'avenue')
  const paving = roadworks(master.nodes, master.streets)
  land.fill(offset(paving.surface, 0.13), -0.036, 0xd6d3c2)
  land.fill(paving.surface, -0.03, 0x566268)
  for (const green of paving.greens) land.fill(green, -0.028, 0x84b765)
  for (const island of paving.islands) {
    land.fill(offset(island, 0.07), -0.026, 0xe0dccb)
    land.fill(island, -0.02, 0x7fb562)
  }
  const line = 0xe7e3d2
  for (const { path, width } of paving.dashed) {
    if (width > 1.2) {
      land.ribbon(path, 0.16, -0.022, 0x8fba78)
      for (const side of [-1, 1]) land.dashes(path, 0.035, -0.022, line, 1, 1, side * width * 0.28)
      for (let i = 2; i < path.length - 2; i += 3) tree(path[i][0], path[i][1], 0.3, 0x4f9d5b, true)
    } else land.dashes(path, 0.045, -0.022, 0xe7d9a4, 1, 1)
  }
  for (const path of paving.solid) land.ribbon(path, 0.035, -0.022, line)
  for (const path of paving.stops) land.ribbon(path, 0.07, -0.022, line)
  for (const path of paving.zebras) land.ribbon(path, 0.06, -0.022, line)
  for (const node of master.nodes) {
    if (node.kind !== 'roundabout') continue
    const [x, z] = node.at
    if (dist(node.at, city.core) < 5) {
      box(x, 0.02, z, 0.5, 0.1, 0.5, 0xd9d2bd)
      box(x, 0.3, z, 0.14, 0.55, 0.14, 0xf0ead8)
    } else for (let k = 0; k < 3; k++) tree(x + 0.26 * Math.cos(k * 2.1 + x), z + 0.26 * Math.sin(k * 2.1 + x), 0.34 + 0.07 * k, k % 2 ? 0x4f9d5b : 0x3f8f5e, true)
  }
  // Rails appear wherever a road is over water.
  for (const { path, width } of master.streets.filter((a) => a.kind === 'avenue')) {
    const deck = path.filter((p) => Math.abs(p[0] - city.riverX(p[1])) < 2.7)
    if (deck.length < 3) continue
    for (const side of [-1, 1]) {
      land.ribbon(deck, 0.09, 0.09, 0xf0e9d2, side * (width / 2 + 0.1))
      land.wall(deck, side * (width / 2 + 0.145), -0.066, 0.09, 0xb9b59f)
    }
  }
  const deck = 0.2
  for (const path of city.ramps) {
    const y = (t) => deck - 0.004 + (-0.03 - deck) * Math.min(1, t * 1.15)
    land.ribbon(path, 0.56, y, 0xc7c5b8)
    land.ribbon(path, 0.44, (t) => y(t) + 0.006, 0x62686f)
  }
  const { highway } = city
  land.ribbon(highway, 2.02, deck, 0xd5d2c3)
  for (const side of [-1, 1]) {
    land.wall(highway, side * 1.01, -0.07, deck, 0x9fa29b)
    land.ribbon(highway, 0.76, deck + 0.008, 0x4b5560, side * 0.47)
    land.dashes(highway, 0.035, deck + 0.014, 0xeee9d8, 1, 1, side * 0.47)
    land.ribbon(highway, 0.028, deck + 0.014, 0xf1c453, side * 0.13)
  }
  land.ribbon(highway, 0.09, deck + 0.05, 0x7fae63)

  for (const building of master.buildings) drawBuilding(building, box, roofs)
  drawAirport(master, box, land)
  forecourt(master, box, land, r)
  configureTraffic(master)
  group.add(land.mesh(ground))
  instances(group, cube, boxes)
  instances(group, crown, trees)
  instances(group, gable, roofs)
  scene.add(group)
  return () => {
    scene.remove(group)
    group.children[0].geometry.dispose()
    group.children.forEach((m) => m.dispose?.())
  }
}

function drawBuilding({ plot, h, style, mast }, box, roofs) {
  const { at, w, d, yaw, roof, wall, form } = plot
  const cos = Math.cos(yaw),
    sin = Math.sin(yaw)
  const spot = (a, b) => [at[0] + a * cos - b * sin, at[1] + a * sin + b * cos]
  const part = (a, b, y, width, height, depth, c) => {
    const [x, z] = spot(a, b)
    box(x, y, z, width, height, depth, c, yaw)
  }
  const pitched = (a, b, y, width, height, depth, c, turn = 0) => {
    const [x, z] = spot(a, b)
    roofs.push([x, y, z, width, height, depth, c, yaw + turn])
  }
  if (style === 0) {
    const long = w >= d
    part(0, 0, h / 2, w * 0.92, h, d * 0.92, wall)
    if (long) pitched(0, 0, h, w + 0.05, 0.22, d + 0.05, roof)
    else pitched(0, 0, h, d + 0.05, 0.22, w + 0.05, roof, Math.PI / 2)
    if (form === 1) pitched(w * 0.2, 0, h, d + 0.04, 0.19, w * 0.42, roof, Math.PI / 2)
    if (form === 2) part(-w * 0.28, d * 0.12, h + 0.15, 0.08, 0.15, 0.08, 0x8b6a5c)
    return
  }
  if (style === 3) {
    part(0, 0, h / 2, w, h, d, wall)
    part(0, 0, h + 0.03, w + 0.05, 0.07, d + 0.05, 0xe5e2d6)
    const n = Math.max(2, Math.round(w / 0.55))
    for (let i = 0; i < n; i++) {
      const a = -w / 2 + ((i + 0.5) * w) / n
      part(a, 0, h + 0.09, (w / n) * 0.62, 0.07, d * 0.82, i % 2 ? roof : 0xcfd6d2)
      part(a, d * 0.1, h + 0.14, 0.11, 0.05, d * 0.3, 0x7fb4bd)
    }
    return
  }
  const cap = 0xd9d7cb
  if (style === 2) {
    const glass = [0x4d7488, 0x5b7f86, 0x47667f, 0x6d8791][form]
    const step = form % 2 && h > 1.5 ? h * 0.68 : h
    part(0, 0, step / 2, w, step, d, glass)
    for (let y = 0.3; y < step - 0.1; y += 0.3) part(0, 0, y, w + 0.03, 0.045, d + 0.03, 0xa9c0c1)
    part(0, 0, step + 0.03, w + 0.05, 0.08, d + 0.05, cap)
    if (step < h) {
      part(0, 0, (step + h) / 2, w * 0.7, h - step, d * 0.7, glass)
      part(0, 0, h + 0.03, w * 0.74, 0.08, d * 0.74, cap)
    }
    const top = step < h ? 0.7 : 1
    part(w * 0.08 * top, 0, h + 0.17, w * 0.5 * top, 0.22, d * 0.5 * top, 0x8d999b)
    if (form === 0) part(0, 0, h + 0.09, w * 0.8, 0.05, d * 0.8, 0x7fae72)
    if (mast) part(0, 0, h + 0.5, 0.05, 0.56, 0.05, 0xeeeee6)
    return
  }
  part(0, 0, h / 2, w, h, d, wall)
  for (let y = 0.24; y < h - 0.08; y += 0.26) part(0, 0, y, w + 0.015, 0.1, d + 0.015, 0x6f8890)
  part(0, 0, h + 0.025, w + 0.05, 0.08, d + 0.05, cap)
  part(0, 0, h + 0.07, w - 0.1, 0.03, d - 0.1, roof)
  if (form === 0) part(0, 0, h + 0.09, w * 0.62, 0.03, d * 0.62, 0x86b070)
  else part(-w * 0.18, d * 0.1, h + 0.13, w * 0.3, 0.13, d * 0.36, 0x9aa5a5)
  if (form > 1) part(w * 0.26, -d * 0.18, h + 0.12, 0.17, 0.1, 0.2, 0x76858a)
}

// The landside terminal gets a drop-off loop and a car park, trimmed to
// whatever room is left before the public road.
function forecourt(master, box, land, r) {
  const { plan, footprint, streets } = master
  const front = plan.terminals
    .filter((t) => ['T1', 'T2'].includes(t.id) || (t.id === 'T4' && t.at[1] < 0))
    .sort((a, b) => a.at[1] - b.at[1])[0]
  const roads = streets.filter((a) => a.kind === 'avenue')
  const [x, z] = front.at,
    back = z - front.d / 2
  const across = roads
    .flatMap((a) => a.path.filter((p) => Math.abs(p[0] - x) < front.w / 2 && p[1] < back).map((p) => ({ p, a })))
    .sort((a, b) => b.p[1] - a.p[1])[0]
  if (!across) return
  const edge = across.p[1] + across.a.width / 2
  const field = master.city.blocks.find((b) => b.id === 'airfield')
  const w = front.w * 0.86
  const lot = [
    [x - w / 2, edge - 0.5],
    [x + w / 2, edge - 0.5],
    [x + w / 2 + 0.1, back - 0.12],
    [x - w / 2 - 0.1, back - 0.12],
  ]
  const paved = intersect([lot], [...offset(footprint.region, 0.05), field.boundary])
  land.fill(paved, 0.054, 0x78848a)
  land.ribbon(
    [
      [x - w / 2 + 0.2, back - 0.34],
      [x + w / 2 - 0.2, back - 0.34],
    ],
    0.3,
    0.06,
    0x59656c,
  )
  for (const side of [-1, 1])
    land.ribbon(
      [
        [x + side * (w / 2 - 0.35), edge - 0.45],
        [x + side * (w / 2 - 0.35), back - 0.25],
      ],
      0.3,
      0.06,
      0x59656c,
    )
  const colors = [0xf0ede2, 0xc7514a, 0x3f7ca8, 0x2f3d4a, 0xe3b04b, 0x9aa7ab]
  for (let row = back - 0.78; row > edge + 0.3; row -= 0.5)
    for (let a = x - w / 2 + 0.85; a < x + w / 2 - 0.8; a += 0.24)
      if (r() < 0.74 && contains(paved, [a, row])) box(a, 0.105, row, 0.13, 0.09, 0.27, colors[Math.floor(r() * 6)])
}

// Each row samples one route at equal intervals, shared by its cars. Height is stored per sample,
// so traffic climbs onto the motorway and drops out of sight in a tunnel.
const count = 460,
  samples = 1024,
  routes = 220
const tracks = new T.DataTexture(new Float32Array(samples * routes * 4), samples, routes, T.RGBAFormat, T.FloatType)
const speeds = new T.InstancedBufferAttribute(new Float32Array(count), 1),
  lanes = new T.InstancedBufferAttribute(new Float32Array(count), 1),
  rowOf = new T.InstancedBufferAttribute(new Float32Array(count), 1)
let trucks = false,
  repaint = false
function configureTraffic(master) {
  const { streets, nodes, footprint, plan } = master
  const both = (path) => [...path, ...path.slice().reverse()]
  const main = streets.filter((a) => a.kind === 'avenue')
  const trips = new Map(circuits(streets, nodes).map((c) => [c.id, c.path]))
  const route = (id) => main.find((a) => a.id === id) ?? main[0]
  const busy = route(terminalRoad(city))
  const pool = city.loops.filter((loop) => !loop.some((p) => footprint.owns(p) || master.works?.owns(p)))
  const assigned = []
  const assign = (n, pick, speed, lane, y = 0) => {
    for (let i = 0; i < n; i++) {
      const path = pick(i)
      if (path) assigned.push({ path, speed, lane: typeof lane === 'function' ? lane(i) : lane, y })
    }
  }
  const quay = trips.get(route('quay').id)
  assign(12, () => quay, 1.7, 0.2)
  const road = trips.get(busy.id)
  const wide = busy.width > 1.2
  assign(wide ? 64 : 34, () => road, 1.6, (i) => (wide ? 0.24 + (i % 2) * 0.27 : 0.2))
  const fast = both(city.highway)
  assign(96, () => fast, 3.1, (i) => 0.29 + (i % 2) * 0.35, 0.21)
  const avenues = [...trips.values()]
  assign(120, (i) => avenues[i % avenues.length], 1.5, 0.2)
  assign(count, (i) => pool[(i * 7) % pool.length], 0.95, 0.09)
  const data = tracks.image.data
  const rows = new Map()
  for (let i = 0; i < count; i++) {
    const { path, speed, lane, y } = assigned[i]
    speeds.array[i] = speed
    lanes.array[i] = lane
    const known = rows.has(path)
    if (!known) rows.set(path, rows.size)
    rowOf.array[i] = rows.get(path)
    if (known) continue
    const start = rows.get(path) * samples * 4
    const line = [...path, path[0]]
    const lengths = [0]
    for (let j = 1; j < line.length; j++) lengths.push(lengths[j - 1] + dist(line[j - 1], line[j]))
    const total = lengths.at(-1)
    for (let j = 0, n = 0; j < samples; j++) {
      const at = (j * total) / samples
      while (n < line.length - 2 && at >= lengths[n + 1]) n++
      const f = (at - lengths[n]) / (lengths[n + 1] - lengths[n] || 1)
      const p = [0, 1].map((k) => line[n][k] + (line[n + 1][k] - line[n][k]) * f)
      data.set([...p, total, footprint.owns(p) ? -3 : y], start + j * 4)
    }
  }
  tracks.needsUpdate = speeds.needsUpdate = lanes.needsUpdate = rowOf.needsUpdate = true
  trucks = plan.projects.includes('cargo')
  repaint = true
}
export function traffic(scene) {
  const clock = { value: 0 },
    mat = new T.MeshLambertMaterial()
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.elapsed = clock
    shader.uniforms.roads = { value: tracks }
    shader.vertexShader =
      'uniform float elapsed;\nuniform sampler2D roads;\nattribute float speed;\nattribute float lane;\nattribute float track;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `
 int id=gl_InstanceID;
 int row=int(track+.5);
 float len=texelFetch(roads,ivec2(0,row),0).z;
 float t=${samples}.*fract(fract(sin(float(id)*12.9898)*4375.85)+elapsed*speed/len);
 vec4 a=texelFetch(roads,ivec2(int(t),row),0);
 vec4 b=texelFetch(roads,ivec2((int(t)+1)%${samples},row),0);
 vec2 dir=normalize(b.xy-a.xy+vec2(1e-6));
 vec4 mvPosition=instanceMatrix*vec4(transformed,1.);
 mvPosition.y+=min(a.w,b.w);
 mvPosition.xz=mix(a.xy,b.xy,fract(t))+dir*mvPosition.x+vec2(-dir.y,dir.x)*(mvPosition.z+lane);
 mvPosition=modelViewMatrix*mvPosition;
 gl_Position=projectionMatrix*mvPosition;`,
      )
  }
  const body = cube.clone()
  body.setAttribute('speed', speeds)
  body.setAttribute('lane', lanes)
  body.setAttribute('track', rowOf)
  const cars = new T.InstancedMesh(body, mat, count)
  for (let i = 0; i < count; i++)
    place(cars, i, [0, 0.05, 0, 0.27, 0.12, 0.13, [0xf3c04f, 0xcf5a4c, 0xf0ece2, 0x4a8db3, 0x2b3a48, 0x8fa0a6][i % 6]])
  cars.frustumCulled = false
  scene.add(cars)
  const vessels = new T.InstancedMesh(cube, paint, 48)
  vessels.frustumCulled = false
  scene.add(vessels)
  return (t) => {
    clock.value = t
    if (!city) return
    if (repaint) {
      repaint = false
      for (let i = 0; i < 12; i++)
        place(cars, i, [0, 0.08, 0, trucks ? 0.6 : 0.3, trucks ? 0.18 : 0.12, 0.16, trucks ? 0xf19741 : 0xf0ece2])
      cars.instanceMatrix.needsUpdate = cars.instanceColor.needsUpdate = true
    }
    let n = 0
    for (let i = 0; i < 6; i++) {
      const sign = i % 2 ? 1 : -1
      const course = ((t * 0.92 + i * 9.7) % 60) / 60
      const at = (sign > 0 ? course : 1 - course) * (city.river.length - 1)
      const k = Math.min(city.river.length - 2, Math.floor(at)),
        f = at - k
      const p = [0, 1].map((j) => city.river[k][j] + (city.river[k + 1][j] - city.river[k][j]) * f)
      const [dx, dz] = tangent(city.river, k)
      const angle = Math.atan2(dz * sign, dx * sign)
      const x = p[0] + dz * 0.7 * sign,
        z = p[1] - dx * 0.7 * sign
      const piece = (along, side, length, width, height, c, turn = 0) =>
        place(vessels, n++, [
          x + along * Math.cos(angle) - side * Math.sin(angle),
          height,
          z + along * Math.sin(angle) + side * Math.cos(angle),
          length,
          0.004,
          width,
          c,
          angle + turn,
        ])
      // Every layer stays between the water and the bridge decks.
      piece(0, 0, 1.52, 0.46, -0.056, 0x254454)
      piece(0.75, 0, 0.18, 0.32, -0.056, 0xd4e4d5)
      piece(-0.52, 0, 0.33, 0.39, -0.05, 0xfff5dc)
      for (let j = 0; j < 3; j++) piece(-0.19 + j * 0.31, 0, 0.26, 0.33, -0.05, [0xe79054, 0x5593ad, 0xe9c27a][(i + j) % 3])
      for (const side of [-1, 1]) piece(-1.12, side * 0.27, 0.74, 0.05, -0.057, 0xb9e4da, -side * 0.21)
    }
    vessels.instanceMatrix.needsUpdate = true
  }
}
