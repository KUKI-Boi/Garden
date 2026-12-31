import * as T from 'three'
import { specimen } from './specimens'
import flowers from './data/flowers.json'
import { builder, cos, sin, tau, PI } from './models'

// Gather the lower leaves into the cone before the stems fan out at the rim.
const cuttings = new Map()
function cutting(f, height) {
  if (cuttings.has(f.id)) return cuttings.get(f.id)
  const geo = specimen(f, true).clone(),
    attr = geo.attributes.position
  for (let j = 0; j < attr.count; j++) {
    const y = attr.getY(j) / height
    const radius = Math.hypot(attr.getX(j), attr.getZ(j)) / height
    const limit = 0.052 + 0.072 * y + 0.5 * T.MathUtils.smoothstep(y, 0.49, 0.83)
    const s = Math.min(1, limit / Math.max(0.001, radius))
    attr.setXYZ(j, s * attr.getX(j), attr.getY(j), s * attr.getZ(j))
  }
  geo.computeVertexNormals()
  cuttings.set(f.id, geo)
  return geo
}
const petals = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
const paperGeometry = new T.CylinderGeometry(0.32, 0.082, 0.57, 72, 12, true)
const attr = paperGeometry.attributes.position
for (let i = 0; i < attr.count; i++) {
  const t = Math.atan2(attr.getX(i), attr.getZ(i)),
    v = attr.getY(i) / 0.57 + 0.5
  const h = 0.045 * sin(5 * t + 0.65) + 0.022 * cos(9 * t) - 0.082 * cos(t)
  const fold = 1 + 0.048 * sin(11 * t + v)
  attr.setXYZ(i, attr.getX(i) * fold, attr.getY(i) + v * v * h, attr.getZ(i) * fold)
}
paperGeometry.computeVertexNormals()
const papers = Object.fromEntries(
  Object.entries({ Kraft: '#c2986b', Pearl: '#f9ecd5', Blush: '#ecaaa5' }).map(([key, color]) => [
    key,
    new T.MeshStandardMaterial({ color, side: T.DoubleSide, roughness: 0.9 }),
  ]),
)
export function bouquet({ ids, paper, ribbon }) {
  const root = new T.Group(),
    tie = builder()
  for (let j = 0; j < 2; j++) {
    const wrap = new T.Mesh(paperGeometry, papers[paper])
    wrap.rotation.y = j * 0.91
    wrap.position.y = 0.28 - 0.048 * j
    wrap.scale.setScalar(1 + j * 0.075)
    wrap.castShadow = true
    root.add(wrap)
  }
  ids.forEach((id, i) => {
    const f = flowers.find((v) => v.id === id),
      t = (i * tau) / ids.length
    const h = f.petalShape === 'pointed' ? 1.36 : f.petalShape === 'bell' ? 0.93 : 1
    const bloom = new T.Mesh(cutting(f, h), petals)
    bloom.scale.setScalar((0.875 + 0.06 * cos(t * 2)) / h)
    bloom.rotation.set(-0.26 * cos(t), 0.32 * sin(t), -0.275 * sin(t), 'ZXY')
    bloom.position.set(0, 0.025, 0)
    bloom.castShadow = true
    root.add(bloom)
    tie.line('#526437', [0.08 * sin(t), -0.16, 0.08 * cos(t)], [0, 0.18, 0], 0.012)
  })
  tie.add('taper', ribbon, 0, 0.119, 0, 0.179, 0.096, 0.179, PI)
  for (const side of [-1, 1]) {
    tie.add('ring', ribbon, 0.095 * side, 0.142, 0.178, 0.101, 0.058, 0.64, 0, 0, side * 0.28)
    tie.add('box', ribbon, 0.064 * side, 0.009, 0.171, 0.049, 0.265, 0.012, 0.12, 0, side * 0.44)
  }
  tie.add('ball', ribbon, 0, 0.132, 0.191, 0.05, 0.043, 0.03)
  root.add(tie.build())
  return root
}
export function disposeInstances(root) {
  root.traverse((o) => {
    if (o.isInstancedMesh) {
      o.dispose()
      o.material.dispose()
    } else if (o.geometry?.type === 'LatheGeometry') {
      o.material.dispose()
      o.geometry.dispose()
    }
  })
}
