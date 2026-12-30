import * as T from 'three'
import { terminalRoad } from '../airport/planning.js'
import { tangent } from '../geometry/curves.js'
import { dist } from '../geometry/geometry.js'
import { circuits } from '../city/roads.js'
import { cube, paint, place } from './shapes-3d.js'

// Each row samples one route at equal intervals, shared by its cars. Height is stored per sample,
// so traffic climbs onto the motorway and drops out of sight in a tunnel.
const count = 460,
  samples = 1024,
  routes = 220
const tracks = new T.DataTexture(
  new Float32Array(samples * routes * 4),
  samples,
  routes,
  T.RGBAFormat,
  T.FloatType,
)
const speeds = new T.InstancedBufferAttribute(new Float32Array(count), 1),
  lanes = new T.InstancedBufferAttribute(new Float32Array(count), 1),
  rowOf = new T.InstancedBufferAttribute(new Float32Array(count), 1)
export let city,
  trucks = false,
  repaint = false
export function configureTraffic(master) {
  city = master.city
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
  assign(
    wide ? 64 : 34,
    () => road,
    1.6,
    (i) => (wide ? 0.24 + (i % 2) * 0.27 : 0.2),
  )
  const fast = both(city.highway)
  assign(
    96,
    () => fast,
    3.1,
    (i) => 0.29 + (i % 2) * 0.35,
    0.21,
  )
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
    place(cars, i, [
      0,
      0.05,
      0,
      0.27,
      0.12,
      0.13,
      [0xf3c04f, 0xcf5a4c, 0xf0ece2, 0x4a8db3, 0x2b3a48, 0x8fa0a6][i % 6],
    ])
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
        place(cars, i, [
          0,
          0.08,
          0,
          trucks ? 0.6 : 0.3,
          trucks ? 0.18 : 0.12,
          0.16,
          trucks ? 0xf19741 : 0xf0ece2,
        ])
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
      for (let j = 0; j < 3; j++)
        piece(-0.19 + j * 0.31, 0, 0.26, 0.33, -0.05, [0xe79054, 0x5593ad, 0xe9c27a][(i + j) % 3])
      for (const side of [-1, 1]) piece(-1.12, side * 0.27, 0.74, 0.05, -0.057, 0xb9e4da, -side * 0.21)
    }
    vessels.instanceMatrix.needsUpdate = true
  }
}
