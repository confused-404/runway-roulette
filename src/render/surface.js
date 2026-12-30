import * as T from 'three'
import { pieces } from '../geometry/shapes.js'

// One vertex-colored mesh for everything that lies flat or stands as a wall.
export function surface() {
  const position = [],
    normals = [],
    colors = [],
    tint = new T.Color()
  const vertex = (x, y, z, n) => {
    position.push(x, y, z)
    normals.push(...n)
    colors.push(tint.r, tint.g, tint.b)
  }
  const up = [0, 1, 0]
  function triangle(a, b, c, y) {
    const flip = (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]) < 0
    for (const p of flip ? [a, c, b] : [a, b, c]) vertex(p[0], y, p[1], up)
  }
  function fill(region, y, color) {
    tint.set(color)
    for (const { outer, holes } of pieces(region)) {
      const rings = [outer, ...holes].map((ring) => ring.map((p) => new T.Vector2(...p)))
      // The triangulator may drop duplicate points, so index what it kept.
      const faces = T.ShapeUtils.triangulateShape(rings[0], rings.slice(1))
      const all = rings.flat()
      for (const face of faces) triangle(...face.map((i) => [all[i].x, all[i].y]), y)
    }
  }
  const edges = (path, width, shift = 0) =>
    path.map((p, i) => {
      const a = path[Math.max(0, i - 1)],
        b = path[Math.min(path.length - 1, i + 1)]
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
      const n = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]
      return [shift - width / 2, shift + width / 2].map((k) => [p[0] + n[0] * k, p[1] + n[1] * k])
    })
  // Height may vary along the path, for ramps.
  function ribbon(path, width, y, color, shift = 0) {
    if (path.length < 2) return
    tint.set(color)
    const h = typeof y === 'function' ? y : () => y
    const sides = edges(path, width, shift)
    for (let i = 1; i < path.length; i++) {
      const [a, b] = sides[i - 1],
        [c, d] = sides[i]
      const [u, v] = [h((i - 1) / (path.length - 1)), h(i / (path.length - 1))]
      for (const [p, q] of [
        [a, u],
        [b, u],
        [c, v],
        [b, u],
        [d, v],
        [c, v],
      ])
        vertex(p[0], q, p[1], up)
    }
  }
  function dashes(path, width, y, color, on, off, shift = 0) {
    for (let i = 0; i + 1 < path.length; i += on + off)
      ribbon(path.slice(i, i + on + 1), width, y, color, shift)
  }
  function wall(path, shift, y0, y1, color) {
    tint.set(color)
    const h = typeof y1 === 'function' ? y1 : () => y1
    const line = edges(path, 0, shift).map((s) => s[0])
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1], line[i]]
      const [u, v] = [h((i - 1) / (line.length - 1)), h(i / (line.length - 1))]
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
      const s = Math.sign(shift) || 1
      const n = [(-(b[1] - a[1]) / l) * s, 0, ((b[0] - a[0]) / l) * s]
      for (const [p, y] of [
        [a, y0],
        [b, y0],
        [a, u],
        [b, y0],
        [b, v],
        [a, u],
      ])
        vertex(p[0], y, p[1], n)
    }
  }
  function mesh(material) {
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3))
    geometry.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
    geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    const m = new T.Mesh(geometry, material)
    m.castShadow = m.receiveShadow = true
    return m
  }
  return { fill, ribbon, dashes, wall, mesh }
}
