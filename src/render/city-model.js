import * as T from 'three'
import { parcel, mixColor } from '../city/lots.js'
import { masterPlan } from '../airport/planning.js'
import { drawAirport } from './airport-model.js'
import { outside } from '../city/footprint.js'
import { surface } from './surface.js'
import { random, tangent } from '../geometry/curves.js'
import { offset } from '../geometry/shapes.js'
import { dist } from '../geometry/geometry.js'
import { roadworks } from '../city/roads.js'
import { cube, crown, gable, ground, instances } from './shapes-3d.js'
import { configureTraffic } from './traffic.js'
import { drawBuilding, forecourt } from './buildings.js'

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
export function buildCity(scene, s) {
  const master = masterPlan(s),
    { city, footprint, works } = master
  const r = random(s.seed + 9)
  const group = new T.Group(),
    boxes = [],
    trees = [],
    roofs = []
  const land = surface()
  const taken = (p, margin = 0) => footprint.owns(p, margin) || works?.owns(p, margin)
  const box = (...a) => boxes.push(a)
  const tree = (x, z, h, c, inRoad = false) => {
    if ((inRoad ? footprint.owns([x, z]) : taken([x, z], 0.3)) || master.cap([x, z], h * 0.5) < 1.45 * h)
      return
    box(x, 0.12, z, 0.09, 0.34, 0.09, 0x7d5a40)
    trees.push([x, h * 0.72, z, h * 0.95, h * 1.15, h * 0.95, c, x * 7])
    if (h > 0.55)
      trees.push([
        x + h * 0.3,
        h * 0.5,
        z + h * 0.16,
        h * 0.62,
        h * 0.7,
        h * 0.62,
        mixColor(c, 0x1d5a45, 0.22),
        z * 5,
      ])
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
      if (
        dist(
          p,
          city.highway.reduce((a, b) => (dist(a, p) < dist(b, p) ? a : b)),
        ) < 1.8
      )
        continue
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
    } else
      for (let k = 0; k < 3; k++)
        tree(
          x + 0.26 * Math.cos(k * 2.1 + x),
          z + 0.26 * Math.sin(k * 2.1 + x),
          0.34 + 0.07 * k,
          k % 2 ? 0x4f9d5b : 0x3f8f5e,
          true,
        )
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
