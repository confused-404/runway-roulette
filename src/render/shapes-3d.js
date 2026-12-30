import * as T from 'three'

// One instance buffer per shape. The scene is rebuilt only after a vote.
export const cube = new T.BoxGeometry(),
  crown = new T.IcosahedronGeometry(0.5, 1),
  gable = pitchedRoof()
function pitchedRoof() {
  const shape = new T.BufferGeometry()
  const [a, b, c, d, e, f] = [
    [-0.5, 0, -0.5],
    [0.5, 0, -0.5],
    [0.5, 0, 0.5],
    [-0.5, 0, 0.5],
    [-0.5, 1, 0],
    [0.5, 1, 0],
  ]
  shape.setAttribute(
    'position',
    new T.Float32BufferAttribute([d, c, f, d, f, e, b, a, e, b, e, f, a, d, e, c, b, f].flat(), 3),
  )
  shape.computeVertexNormals()
  return shape
}
export const paint = new T.MeshLambertMaterial(),
  ground = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, shadowSide: T.DoubleSide })
const dummy = new T.Object3D(),
  color = new T.Color()
export function place(mesh, i, [x, y, z, w, h, d, c, angle = 0]) {
  dummy.rotation.y = -angle
  dummy.position.set(x, y, z)
  dummy.scale.set(w, h, d)
  dummy.updateMatrix()
  mesh.setMatrixAt(i, dummy.matrix)
  mesh.setColorAt(i, color.set(c))
}
export function instances(group, shape, items) {
  if (!items.length) return
  const m = new T.InstancedMesh(shape, paint, items.length)
  items.forEach((a, i) => place(m, i, a))
  m.castShadow = m.receiveShadow = true
  group.add(m)
}
