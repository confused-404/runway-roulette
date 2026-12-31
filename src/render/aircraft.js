import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { luck, roll } from '../game/chance.js'

// Planes with the outlines of real ones. Which shape a flight gets is only for
// the eye: rules look at its kind. The nose points along +x, and a medium jet
// is about 2.8 long.
const white = 0xfff9e7,
  ink = 0x183451,
  gold = 0xffb41c,
  metal = 0xc3ccd2
// Shapes and how often they turn up, by aircraft kind. Freighters have their own.
const passenger = [
    { twinjet: 40, longjet: 22, reartwin: 16, trijet: 9, concorde: 3 },
    { turboprop: 55, regional: 45 },
    { sharklets: 60, twinjet: 28, reartwin: 12 },
    { trainer: 55, lowwing: 28, twinprop: 17 },
    { widebody: 34, raked: 28, fourjet: 16, jumbo: 12, superjumbo: 10 },
  ],
  freight = { jumbofreighter: 55, heavytrijet: 20, widebody: 13, highwing: 8, whale: 4 }
export function shapeOf(s, p) {
  const odds = Object.entries(p.freighter ? freight : passenger[p.kind])
  let n = roll(luck(s), 'shape', p.id) * odds.reduce((sum, [, k]) => sum + k, 0)
  return (odds.find(([, k]) => (n -= k) < 0) ?? odds[0])[0]
}

//   body   [length, radius, height of the middle]
//   wing   x of the leading edge at the body, half the span, chord there and at
//          the tip, how far the tip is swept back, height, and the kind of tip
//   jets   [x, z, radius, length, y], one for each side unless z is 0
//   props  the same for propellers
//   tail   chord and height of the fin, half the span of the tailplane, and
//          how high up the fin that sits (1 makes a T)
const jet = (x, z, r = 0.17, l = 0.5, y = -0.2) => [x, z, r, l, y]
const shapes = {
  twinjet: {
    body: [2.75, 0.27],
    wing: { x: 0.42, span: 1.62, root: 0.86, tip: 0.24, sweep: 0.88, end: 'winglet' },
    jets: [jet(0.5, 0.58)],
    tail: { chord: 0.62, height: 0.78, span: 0.68 },
  },
  sharklets: {
    body: [2.7, 0.28],
    wing: { x: 0.4, span: 1.68, root: 0.8, tip: 0.24, sweep: 0.8, end: 'tall' },
    jets: [jet(0.46, 0.62, 0.2, 0.54)],
    tail: { chord: 0.6, height: 0.76, span: 0.68 },
  },
  longjet: {
    body: [3.2, 0.25],
    wing: { x: 0.45, span: 1.7, root: 0.92, tip: 0.24, sweep: 0.92, end: 'winglet' },
    jets: [jet(0.55, 0.62, 0.19, 0.6)],
    tail: { chord: 0.66, height: 0.82, span: 0.72 },
  },
  reartwin: {
    body: [3.05, 0.24],
    wing: { x: 0.2, span: 1.5, root: 0.82, tip: 0.24, sweep: 0.8 },
    jets: [jet(-0.78, 0.4, 0.15, 0.6, 0.1)],
    tail: { chord: 0.62, height: 0.74, span: 0.62, high: 1 },
  },
  trijet: {
    body: [2.95, 0.26],
    wing: { x: 0.28, span: 1.55, root: 0.94, tip: 0.26, sweep: 0.92 },
    jets: [jet(-0.8, 0.41, 0.14, 0.5, 0.1), jet(-1.02, 0, 0.15, 0.5, 0.3)],
    tail: { chord: 0.72, height: 0.78, span: 0.62, high: 1 },
  },
  concorde: {
    body: [3.5, 0.19],
    nose: 0.36,
    delta: true,
    jets: [jet(-0.78, 0.46, 0.12, 0.62, -0.14), jet(-0.78, 0.7, 0.12, 0.62, -0.14)],
    tail: { chord: 0.95, height: 0.62 },
  },
  turboprop: {
    body: [2.75, 0.27],
    wing: { x: 0.36, span: 1.75, root: 0.44, tip: 0.27, sweep: 0.12, y: 0.29 },
    props: [jet(0.45, 0.62, 0.13, 0.66, 0.24)],
    tail: { chord: 0.6, height: 0.8, span: 0.68, high: 1 },
  },
  regional: {
    body: [3, 0.23],
    wing: { x: 0.12, span: 1.4, root: 0.78, tip: 0.24, sweep: 0.74, end: 'winglet' },
    jets: [jet(-0.72, 0.4, 0.16, 0.52, 0.1)],
    tail: { chord: 0.56, height: 0.72, span: 0.6, high: 1 },
  },
  trainer: {
    body: [2.35, 0.24],
    small: true,
    wing: { x: 0.52, span: 1.72, root: 0.52, tip: 0.38, sweep: 0.05, y: 0.32 },
    props: [jet(1.16, 0, 0.07, 0.16, 0)],
    tail: { chord: 0.46, height: 0.55, span: 0.62 },
  },
  lowwing: {
    body: [2.3, 0.24],
    small: true,
    wing: { x: 0.5, span: 1.62, root: 0.6, tip: 0.4, sweep: 0.12, y: -0.12 },
    props: [jet(1.14, 0, 0.07, 0.16, 0)],
    tail: { chord: 0.48, height: 0.56, span: 0.6 },
  },
  twinprop: {
    body: [2.5, 0.24],
    small: true,
    wing: { x: 0.44, span: 1.72, root: 0.56, tip: 0.32, sweep: 0.16, y: -0.1 },
    props: [jet(0.5, 0.56, 0.14, 0.62, -0.02)],
    tail: { chord: 0.5, height: 0.62, span: 0.64, high: 0.9 },
  },
  widebody: {
    body: [3, 0.29],
    wing: { x: 0.5, span: 1.62, root: 1, tip: 0.22, sweep: 0.98 },
    jets: [jet(0.52, 0.6, 0.23, 0.62)],
    tail: { chord: 0.66, height: 0.8, span: 0.72 },
  },
  raked: {
    body: [2.85, 0.28],
    wing: { x: 0.48, span: 1.55, root: 0.94, tip: 0.24, sweep: 0.92, end: 'raked', rise: 0.16 },
    jets: [jet(0.5, 0.58, 0.21, 0.56)],
    tail: { chord: 0.62, height: 0.78, span: 0.7 },
  },
  fourjet: {
    body: [3.1, 0.25],
    wing: { x: 0.52, span: 1.7, root: 0.92, tip: 0.22, sweep: 1, end: 'winglet' },
    jets: [jet(0.44, 0.52, 0.14, 0.46), jet(0.02, 1.05, 0.14, 0.46, -0.14)],
    tail: { chord: 0.64, height: 0.8, span: 0.7 },
  },
  jumbo: {
    body: [3.05, 0.29],
    hump: [0.78, 0.62],
    wing: { x: 0.58, span: 1.68, root: 1.06, tip: 0.24, sweep: 1.12, end: 'winglet' },
    jets: [jet(0.44, 0.54, 0.155, 0.5), jet(-0.02, 1.06, 0.155, 0.5, -0.14)],
    tail: { chord: 0.72, height: 0.86, span: 0.76 },
  },
  superjumbo: {
    body: [3, 0.35],
    hump: [0.2, 1.12],
    wing: { x: 0.66, span: 1.78, root: 1.26, tip: 0.26, sweep: 1.12, end: 'fence' },
    jets: [jet(0.5, 0.62, 0.17, 0.52), jet(0.04, 1.14, 0.17, 0.52, -0.14)],
    tail: { chord: 0.8, height: 0.94, span: 0.84 },
  },
  heavytrijet: {
    body: [3.1, 0.29],
    wing: { x: 0.44, span: 1.6, root: 1, tip: 0.24, sweep: 1, end: 'winglet' },
    jets: [jet(0.46, 0.58, 0.19, 0.56), jet(-1.12, 0, 0.18, 0.66, 0.42)],
    tail: { chord: 0.66, height: 0.94, span: 0.72 },
  },
  highwing: {
    body: [2.85, 0.35],
    wing: { x: 0.5, span: 1.7, root: 0.98, tip: 0.26, sweep: 0.86, y: 0.32, rise: -0.05 },
    jets: [jet(0.42, 0.56, 0.17, 0.5, 0.12), jet(0.08, 1.04, 0.17, 0.5, 0.1)],
    tail: { chord: 0.7, height: 0.8, span: 0.84, high: 1 },
  },
  whale: {
    body: [2.9, 0.27],
    hump: [-0.1, 1.02, 0.46, 0.3],
    wing: { x: 0.36, span: 1.52, root: 0.92, tip: 0.24, sweep: 0.88 },
    jets: [jet(0.42, 0.6, 0.2, 0.54)],
    tail: { chord: 0.6, height: 0.95, span: 0.8, ends: true },
  },
}
shapes.jumbofreighter = { ...shapes.jumbo, hump: [0.86, 0.42] }
export const shapeNames = Object.keys(shapes)

const paint = new T.Color()
export function airplane(name, color, cargo = false) {
  const { body, wing, jets = [], props = [], tail, hump, delta, nose = 0.2, small } = shapes[name],
    [length, radius] = body
  const parts = []
  function add(geometry, tint) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry
    g.deleteAttribute('uv')
    const colors = new Float32Array(g.getAttribute('position').count * 3)
    paint.set(tint)
    for (let i = 0; i < colors.length; i += 3) paint.toArray(colors, i)
    parts.push(g.setAttribute('color', new T.BufferAttribute(colors, 3)))
  }
  const box = (tint, x, y, z, w, h, d) => add(new T.BoxGeometry(w, h, d).translate(x, y, z), tint)
  const ball = (tint, x, y, z, w, h, d) =>
    add(new T.IcosahedronGeometry(1, 2).scale(w, h, d).translate(x, y, z), tint)
  // A round body along x, from [x, radius] pairs, back to front.
  const turned = (tint, profile, y = 0, z = 0, sides = 14) =>
    add(
      new T.LatheGeometry(
        profile.map(([x, r]) => new T.Vector2(r, x)),
        sides,
      )
        .rotateZ(-Math.PI / 2)
        .translate(0, y, z),
      tint,
    )
  const slab = (points, thick) =>
    new T.ExtrudeGeometry(new T.Shape(points.map((q) => new T.Vector2(...q))), {
      depth: thick,
      bevelEnabled: false,
    })
  // A flat piece seen from above, from [x, z] corners. The tip rises.
  const flat = (tint, points, y, thick, rise = 0) => {
    const g = slab(points, thick)
        .rotateX(Math.PI / 2)
        .translate(0, y, 0),
      at = g.getAttribute('position')
    for (let i = 0; i < at.count; i++) at.setY(i, at.getY(i) + Math.abs(at.getZ(i)) * rise)
    g.computeVertexNormals()
    add(g, tint)
  }
  // An upright piece seen from the side, from [x, y] corners.
  const upright = (tint, points, z, thick) => add(slab(points, thick).translate(0, 0, z - thick / 2), tint)

  const front = length / 2,
    back = -front
  const tailCone = length * (small ? 0.5 : 0.3)
  turned(
    color,
    [
      [back, 0.02],
      [back + tailCone * 0.35, radius * 0.5],
      [back + tailCone, radius * 0.97],
    ],
    radius * 0.12,
  )
  turned(white, [
    [back + tailCone - 0.02, radius * 0.97],
    [back + tailCone + 0.12, radius],
    [front - nose * 2, radius],
    [front - nose, radius * 0.86],
    [front - nose * 0.35, radius * 0.53],
    [front, 0.01],
  ])
  if (hump) {
    const [x, half, up = 0.2, wide = radius * 0.72] = hump
    ball(white, x, radius * (up > 0.4 ? 0.75 : 0.55), 0, half, up > 0.4 ? up : radius * 0.86, wide)
  }
  // The cockpit sits on the upper deck of a jumbo.
  const cockpit =
    hump && hump[0] > 0.5 ? [hump[0] + hump[1] * 0.62, radius * 1.02] : [front - nose * 1.7, radius * 0.62]
  if (small) {
    ball(ink, front - 0.82, radius * 0.72, 0, 0.36, 0.2, radius * 0.82)
    box(color, 0.1, radius * 0.2, 0, length * 0.62, 0.05, radius * 2.04)
  } else {
    ball(ink, cockpit[0], cockpit[1], 0, 0.15, radius * 0.38, radius * 0.66)
    for (const side of [-1, 1])
      if (cargo) box(gold, 0.05, 0.02, side * radius * 0.96, length * 0.5, 0.13, 0.05)
      else box(ink, 0.02, radius * 0.36, side * radius * 0.93, length * 0.56, 0.055, 0.03)
  }
  if (cargo) {
    // A painted band over the back, and the cargo door.
    turned(gold, [
      [-0.62, radius * 1.03],
      [-0.42, radius * 1.03],
    ])
    box(ink, front - nose * 2 - 0.3, radius * 0.3, radius * 0.97, 0.3, 0.2, 0.04)
  }

  for (const side of [-1, 1]) {
    if (delta) {
      flat(
        white,
        [
          [1.02, 0.12],
          [0.35, 0.34],
          [-0.35, 0.62],
          [-0.92, 1.24],
          [-1.12, 1.24],
          [-1.16, 0.12],
        ].map(([x, z]) => [x, z * side]),
        -0.04,
        0.07,
      )
      flat(
        color,
        [
          [-0.78, 1.08],
          [-0.92, 1.25],
          [-1.13, 1.25],
          [-1.13, 1.08],
        ].map(([x, z]) => [x, z * side]),
        -0.025,
        0.1,
      )
    } else {
      const { x, span, root, tip, sweep, y = -0.07, end, rise = 0.07 } = wing
      const edge = (k) => x - sweep * k
      // The back edge runs straight out before it turns, as on most jets.
      const bend = sweep > 0.4 ? 0.36 : 0.5,
        behind = (k) =>
          k <= bend ? x - root + (sweep > 0.4 ? 0 : (k / bend) * 0.5 * (root - sweep - tip)) : 0
      const mid = sweep > 0.4 ? behind(bend) - 0.05 : (x - root + edge(1) - tip) / 2
      const paintFrom = 0.87,
        cut = mid + ((edge(1) - tip - mid) * (paintFrom - bend)) / (1 - bend)
      const place = (points) => points.map(([a, k]) => [a, k * span * side])
      flat(
        white,
        place([
          [x, 0],
          [edge(paintFrom), paintFrom],
          [cut, paintFrom],
          [mid, bend],
          [x - root, 0],
        ]),
        y,
        0.08,
        rise,
      )
      const outer =
        end === 'raked'
          ? [
              [edge(paintFrom), paintFrom],
              [edge(1), 1],
              [edge(1) - 0.3, 1.14],
              [edge(1) - tip, 1],
              [cut, paintFrom],
            ]
          : [
              [edge(paintFrom), paintFrom],
              [edge(1), 1],
              [edge(1) - tip, 1],
              [cut, paintFrom],
            ]
      flat(color, place(outer), y + 0.004, 0.09, rise)
      const high = { winglet: 0.24, tall: 0.38, fence: 0.18 }[end]
      if (high) {
        const tipY = y + span * rise - 0.05,
          low = end === 'fence' ? 0.16 : 0
        upright(
          color,
          [
            [edge(1), tipY - low / 2],
            [edge(1) - tip * 0.75, tipY + high],
            [edge(1) - tip * 1.25, tipY + high],
            [edge(1) - tip, tipY - low],
          ],
          side * span,
          0.05,
        )
      }
      if (name === 'trainer') box(metal, x - 0.2, 0.08, side * (radius + 0.3), 0.06, 0.05, 0.6)
    }
  }
  const sides = (z) => (z ? [-1, 1] : [1])
  for (const [x, z, r, l, y] of jets)
    for (const side of sides(z)) {
      turned(
        z ? color : white,
        [
          [x - l / 2, r * 0.55],
          [x - l * 0.1, r * 0.95],
          [x + l * 0.36, r],
        ],
        y,
        z * side,
        12,
      )
      turned(
        metal,
        [
          [x + l * 0.36, r],
          [x + l / 2, r * 0.86],
        ],
        y,
        z * side,
        12,
      )
      turned(
        ink,
        [
          [x + l * 0.46, 0.005],
          [x + l * 0.47, r * 0.85],
        ],
        y,
        z * side,
        12,
      )
      // Something has to hold an engine at the back of the body.
      if (x < -0.5 && z && !delta)
        box(white, x, y, (side * (z + radius * 0.5)) / 2, l * 0.5, 0.05, z - radius * 0.5)
    }
  for (const [x, z, r, l, y] of props)
    for (const side of sides(z)) {
      if (z)
        turned(
          color,
          [
            [x - l / 2, 0.01],
            [x - l * 0.2, r * 0.9],
            [x + l * 0.36, r],
            [x + l / 2, r * 0.4],
          ],
          y,
          z * side,
          10,
        )
      const tipX = x + l / 2
      turned(
        ink,
        [
          [tipX - 0.03, r],
          [tipX + 0.11, 0.01],
        ],
        y,
        z * side,
        8,
      )
      for (const turn of [0.5, 0.5 + Math.PI / 2])
        add(
          new T.BoxGeometry(0.035, 0.07, z ? 0.72 : 0.86).rotateX(turn).translate(tipX + 0.03, y, z * side),
          ink,
        )
    }

  const { chord, height, span: wide, high = 0, ends } = tail,
    x = back + chord + 0.1,
    lean = height * (small ? 0.35 : 0.68)
  const top = radius * 0.4
  upright(
    color,
    [
      [x, top],
      [x - lean, top + height],
      [x - lean - chord * 0.48, top + height],
      [x - chord * 0.98, top],
    ],
    0,
    0.075,
  )
  if (wide) {
    const stabX = high ? x - lean * high + 0.06 : x - chord * 0.18,
      stabY = high ? top + height * high : radius * 0.32,
      c = chord * 0.66
    for (const side of [-1, 1]) {
      const back = small || name === 'turboprop' ? 0.08 : wide * 0.6
      flat(
        color,
        [
          [stabX, 0],
          [stabX - back, wide * side],
          [stabX - back - c * 0.5, wide * side],
          [stabX - c, 0],
        ],
        stabY,
        0.06,
      )
      if (ends)
        upright(
          color,
          [
            [stabX - back, stabY - 0.12],
            [stabX - back - 0.12, stabY + 0.34],
            [stabX - back - 0.36, stabY + 0.34],
            [stabX - back - 0.36, stabY - 0.12],
          ],
          side * wide,
          0.05,
        )
    }
  }
  const merged = mergeGeometries(parts)
  for (const g of parts) g.dispose()
  return merged
}
