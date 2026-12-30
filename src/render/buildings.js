import { offset, intersect, contains } from '../geometry/shapes.js'

export function drawBuilding({ plot, h, style, mast }, box, roofs) {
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
export function forecourt(master, box, land, r) {
  const { plan, footprint, streets } = master
  const front = plan.terminals
    .filter((t) => ['T1', 'T2'].includes(t.id) || (t.id === 'T4' && t.at[1] < 0))
    .sort((a, b) => a.at[1] - b.at[1])[0]
  const roads = streets.filter((a) => a.kind === 'avenue')
  const [x, z] = front.at,
    back = z - front.d / 2
  const across = roads
    .flatMap((a) =>
      a.path.filter((p) => Math.abs(p[0] - x) < front.w / 2 && p[1] < back).map((p) => ({ p, a })),
    )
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
      if (r() < 0.74 && contains(paved, [a, row]))
        box(a, 0.105, row, 0.13, 0.09, 0.27, colors[Math.floor(r() * 6)])
}
