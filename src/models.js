import * as T from 'three'
export const { sin, cos, PI } = Math,
  tau = PI * 2
export function random(seed = 42) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
}
// Fold each blade along its midrib, curl the tip, and carry the vein colour to the edge.
export function blade(kind) {
  const leaf = kind === 'leaf',
    point = kind === 'ray' || leaf
  const geo = new T.PlaneGeometry(2, 2, 6, 9),
    { position, uv } = geo.attributes,
    colors = []
  for (let i = 0; i < position.count; i++) {
    const u = 2 * uv.getX(i) - 1,
      v = uv.getY(i)
    const width = Math.pow(Math.max(0.0001, sin(PI * v)), point ? 0.83 : 0.48) * (0.65 + 0.6 * v)
    const vein = u === 0 ? 1.18 : 1
    const value = (0.58 + 0.42 * v) * vein
    colors.push(value, value, value)
    position.setXYZ(
      i,
      u * width,
      2 * v - 1 - (kind === 'notched' ? 0.2 * Math.exp(-u * u * 15) * v ** 8 : 0),
      (0.24 * u * u + 0.08 * cos(11 * u)) * width +
        (leaf ? -0.59 : 0.38) * v * v +
        (kind === 'ruffled' ? 0.19 * sin(12 * u) * v * v : 0),
    )
  }
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  return geo
}
const shapes = {
  wicker: new T.TorusGeometry(1, 0.031, 8, 56),
  bead: new T.SphereGeometry(1, 12, 9),
  fiber: new T.CylinderGeometry(1, 1, 1, 7),
  ball: new T.SphereGeometry(1, 32, 20),
  brass: new T.SphereGeometry(1, 36, 24),
  steel: new T.CylinderGeometry(1, 1, 1, 24),

  timber: new T.BoxGeometry(),
  box: new T.BoxGeometry(),
  rod: new T.CylinderGeometry(1, 1, 1, 24),
  taper: new T.CylinderGeometry(0.66, 1, 1, 24),
  cone: new T.ConeGeometry(1, 1, 5),
  ring: new T.TorusGeometry(1, 0.075, 12, 72),
  wire: new T.TorusGeometry(1, 0.026, 6, 36),
  petal: blade('petal'),
  glass: new T.BoxGeometry(),
}
const up = new T.Vector3(0, 1, 0)
export function builder() {
  const groups = {},
    dummy = new T.Object3D()
  function add(type, c, x, y, z, w, h = w, d = w, rx = 0, ry = 0, rz = 0) {
    if (type === 'ball' && Math.max(w, h, d) < 0.05) type = 'bead'
    if (type === 'rod' && w < 0.005) type = 'fiber'
    dummy.position.set(x, y, z)
    dummy.scale.set(w, h, d)
    if (rx.isQuaternion) dummy.quaternion.copy(rx)
    else dummy.rotation.set(rx, ry, rz, 'YXZ')
    dummy.updateMatrix()
    ;(groups[type] ??= []).push([dummy.matrix.clone(), new T.Color(c)])
  }
  function line(c, a, b, r = 0.03, type = 'rod') {
    const v = new T.Vector3(...b).sub(new T.Vector3(...a))
    add(
      type,
      c,
      ...a.map((n, i) => (n + b[i]) / 2),
      r,
      v.length(),
      r,
      new T.Quaternion().setFromUnitVectors(up, v.normalize()),
    )
  }
  function build(shadow = true) {
    const g = new T.Group()
    for (const [key, items] of Object.entries(groups)) {
      const glass = key === 'glass'
      const mat = new T.MeshStandardMaterial({
        side: shapes[key].attributes.color ? T.DoubleSide : T.FrontSide,
        vertexColors: !!shapes[key].attributes.color,
        transparent: glass,
        opacity: glass ? 0.32 : 1,
        depthWrite: !glass,
        roughness: glass ? 0.085 : ['brass', 'steel'].includes(key) ? 0.19 : 0.86,
        metalness: key === 'brass' || key === 'steel' ? 0.83 : 0,
      })
      if (mat.vertexColors || key === 'wicker' || key === 'timber') {
        mat.onBeforeCompile = (shader) => {
          shader.vertexShader =
            'varying vec2 localUV;\n' +
            shader.vertexShader.replace(
              '#include <begin_vertex>',
              '#include <begin_vertex>\n localUV=uv;',
            )
          shader.fragmentShader =
            'varying vec2 localUV;\n' +
            shader.fragmentShader.replace(
              '#include <color_fragment>',
              `
          #include <color_fragment>
          float u=localUV.x;
          float v=localUV.y;
          ${
            key === 'timber'
              ? `
            float grain=v*65.+1.85*sin(8.*u+v*5.)+.96*sin(21.*u+13.*v);
            float edge=min(min(u,v),min(1.-u,1.-v));
            diffuseColor.rgb*=.88+.071*sin(grain)+.067*cos(3.2*grain)+.06*sin(11.*grain)+.14*smoothstep(.0,.046,edge);
            `
              : key === 'wicker'
                ? `
            diffuseColor.rgb*=.86+.09*sin(110.*v+4.*sin(22.*u))+.07*sin(151.*u);
          `
                : `
            float center=abs(u-.5);
            float vein=pow(.5+.5*cos(65.*(v-.19*center)),16.);
            diffuseColor.rgb*=.86+.085*vein+.18*(1.-smoothstep(0.,.025,center))+.037*sin(89.*u+11.*v);
          `
          }
          `,
            )
        }
        mat.customProgramCacheKey = () => key
      }
      const mesh = new T.InstancedMesh(shapes[key], mat, items.length)
      mesh.userData.builderShape = key
      items.forEach(([m, c], i) => {
        mesh.setMatrixAt(i, m)
        mesh.setColorAt(i, c)
      })
      mesh.castShadow = shadow && !glass
      mesh.receiveShadow = true
      g.add(mesh)
    }
    return g
  }
  return { add, line, build }
}
