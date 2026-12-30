import * as T from 'three'
import { airfield } from '../airport/airfield.js'
import { dist } from '../geometry/geometry.js'
import { manual } from '../game/roles.js'
import { depotReach, network } from '../game/trucks.js'

// The roads that service trucks use, painted on top of the apron. Tunnels
// show as a row of dots, and only when somebody drives the trucks.
const asphalt = new T.MeshBasicMaterial({ color: 0x46545f }),
  line = new T.MeshBasicMaterial({ color: 0xf4d35e }),
  dot = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45 })
export function serviceRoads(scene) {
  let shown, group
  return (s) => {
    const plan = airfield(s),
      driven = manual(s, 'drive')
    if (shown?.plan === plan && shown.driven === driven) return
    shown = { plan, driven }
    if (group) {
      scene.remove(group)
      group.children.forEach((m) => m.dispose())
    }
    group = new T.Group()
    const slabs = [],
      dashes = [],
      dots = [],
      net = network(plan)
    for (const { a, b, kind } of net.links) {
      if (kind === 'taxi' || (kind === 'tunnel' && !driven)) continue
      const length = dist(a, b)
      if (kind !== 'tunnel') slabs.push([a, b, length + 0.34, 0.34])
      const tunnel = kind === 'tunnel',
        gap = tunnel ? 0.7 : 0.42,
        half = tunnel ? 0.045 : 0.08
      for (let d = gap / 2; d < length; d += gap) {
        const at = (n) => [a[0] + ((b[0] - a[0]) * n) / length, a[1] + ((b[1] - a[1]) * n) / length]
        ;(tunnel ? dots : dashes).push([at(d - half), at(d + half), 2 * half, tunnel ? 2 * half : 0.035])
      }
    }
    const [x, z] = net.depot
    slabs.push([[x - 0.1, z], [x + 0.1, z], depotReach * 3.2, depotReach * 3.2])
    const box = new T.BoxGeometry(1, 0.01, 1),
      dummy = new T.Object3D()
    for (const [list, material, y] of [
      [slabs, asphalt, 0.15],
      [dashes, line, 0.162],
      [dots, dot, 0.262],
    ]) {
      const m = new T.InstancedMesh(box, material, list.length)
      list.forEach(([a, b, length, width], i) => {
        dummy.position.set((a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2)
        dummy.rotation.y = -Math.atan2(b[1] - a[1], b[0] - a[0])
        dummy.scale.set(length, 1, width)
        dummy.updateMatrix()
        m.setMatrixAt(i, dummy.matrix)
      })
      group.add(m)
    }
    scene.add(group)
  }
}
