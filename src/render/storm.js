import * as T from 'three'
import { center, stormPace, stormTiles } from '../game/airspace.js'

// A dark cloud bank over the storm's tiles, drifting smoothly between steps.
export function stormCloud(scene) {
  const group = new T.Group()
  const skin = new T.MeshStandardMaterial({
    color: 0x4a5a70,
    roughness: 1,
    flatShading: true,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
  })
  const puff = new T.IcosahedronGeometry(1, 1)
  const puffs = new T.InstancedMesh(puff, skin, 26)
  const m = new T.Matrix4()
  for (let i = 0; i < 26; i++) {
    const a = i * 2.4,
      r = 6.6 * Math.sqrt(i / 26),
      k = 1.5 + ((i * 7) % 5) * 0.24
    m.makeScale(k * 1.25, k * 0.42, k)
    m.setPosition(r * Math.cos(a), ((i * 5) % 7) * 0.12, r * Math.sin(a))
    puffs.setMatrixAt(i, m)
  }
  const bolt = new T.Mesh(
    new T.PlaneGeometry(12, 11),
    new T.MeshBasicMaterial({ color: 0xe8f0ff, transparent: true, opacity: 0 }),
  )
  bolt.rotation.x = -Math.PI / 2
  bolt.position.y = -0.5
  group.add(puffs, bolt)
  group.visible = false
  scene.add(group)
  return (s, now) => {
    const [tile] = stormTiles(s)
    group.visible = !!tile
    if (!tile) return
    const [x, z] = center(tile),
      [ahead] = stormTiles(s, stormPace),
      k = (s.storm.age % stormPace) / stormPace
    const drift = ahead ? center(ahead)[0] - x : 0
    // Slide across in the last part of each step, so tiles stay readable.
    group.position.set(x + drift * T.MathUtils.smoothstep(k, 0.75, 1), 7.5, z)
    group.rotation.y = Math.sin(now * 0.2) * 0.12
    const flash = Math.sin(now * 1.7) * Math.sin(now * 4.3)
    bolt.material.opacity = flash > 0.93 ? 0.5 : 0
  }
}
