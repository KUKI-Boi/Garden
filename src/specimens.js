import * as T from 'three'
import { Surface, foliage } from './botany'
import { useCoarseShadow } from './visibility'
import { light } from './quality'
import { sin, cos, PI, tau, random } from './models'

const V = (...p) => new T.Vector3(...p)
const dir = (a, h) => V(cos(a), h, sin(a)).normalize()
const offset = (o, n, d) => o.clone().addScaledVector(n, d)
const golden = 2.399963
const shapes = new Map()

// Reuse one indexed mesh for a species in the world, basket and specimen viewer.
export function specimen(f, detailed = true) {
  const key = f.id + Number(detailed)
  if (shapes.has(key)) return shapes.get(key)
  const s = new Surface(),
    r = random(f.name.charCodeAt(0) + f.id.length * 75)
  const k = f.petalShape,
    stem = new T.Color('#477132'),
    p = new T.Color(f.petalColor),
    c = new T.Color(f.centerColor)
  const sun = k === 'pointed',
    bell = k === 'bell',
    heart = k === 'heart',
    layers = k === 'ruffled' || k === 'spiral',
    spike = k === 'spike'
  const n = detailed ? 2 : 1
  const top = sun ? 1.36 : bell ? 0.93 : 1
  const at = (t) => V(0.045 * sin(t * 4), top * t, 0.035 * (cos(5 * t) - 1))
  const tube = (a, b, w) => s.tube([a, b], [w, w * 0.7], stem, detailed ? 8 : 5)
  const spine = Array.from({ length: 13 }, (_, i) => at(i / 12))
  s.tube(
    spine,
    spine.map((_, i) => (sun ? 0.019 : 0.011) * (1 - 0.028 * i)),
    stem,
    detailed ? 12 : 8,
  )
  for (let i = 0; i < (bell ? 8 : k === 'cup' ? 5 : k === 'pendant' ? 4 : 11); i++) {
    const basal = ['pendant', 'goblet', 'trumpet', 'falls', 'cup'].includes(k)
    const t = basal ? 0.013 + i * 0.007 : 0.06 + i * 0.073
    const start = at(bell ? 0.02 : t)
    const length = basal
      ? 0.65 + 0.28 * r()
      : bell
        ? 0.62 + r() * 0.23
        : spike
          ? 0.24
          : (0.42 - t * 0.23) * (0.8 + 0.32 * r())
    const radial = dir(
      golden * i,
      basal ? 2.1 + 1.48 * r() : bell ? 1.12 + r() * 2 : 0.4 + r() * 0.62,
    )
    const node = offset(start, radial, bell ? 0.012 : 0.038)
    tube(start, node, 0.005)
    const width = basal
      ? k === 'cup'
        ? 0.084
        : k === 'falls'
          ? 0.048
          : 0.023
      : k === 'rays'
        ? 0.012
        : spike
          ? 0.018
          : bell
            ? f.id === 'bluebell'
              ? 0.038
              : 0.087
            : k === 'cluster'
              ? 0.119
              : 0.082
    if (k === 'rays' || k === 'silk') {
      const up = V(0, 1, 0)
      const axis = radial.clone().cross(up).normalize()
      for (let j = 1; j <= 5; j++)
        for (const sign of [-1, 1]) {
          const along = (length * j) / 7
          const split = offset(offset(node, radial, along), up, (-0.24 * along * along) / length)
          const tip = offset(radial, axis, sign * 1.16).normalize()
          s.blade(
            split,
            tip,
            up,
            length * (0.4 - j * 0.04),
            k === 'silk' ? 0.024 : 0.005,
            -0.13,
            stem,
            1,
            false,
            0.15 * sign,
          )
        }
    }
    s.blade(
      node,
      radial,
      V(0, 1, 0),
      length,
      k === 'silk' ? 0.017 : width,
      bell ? -0.28 : -0.37,
      new T.Color(i % 2 ? '#658d39' : '#477632'),
      n,
      false,
      0.42 * sin(i),
    )
  }
  function head(center, normal, radius, petals, kind = k) {
    const recurring = kind === 'spiral' || kind === 'ruffled'
    const count = recurring ? (f.id === 'ranunculus' ? 8 : 6) : kind === 'pointed' ? 2 : 1
    const side = V(0, 1, 0).cross(normal).normalize(),
      back = normal.clone().cross(side)
    const radial = (a) => offset(side.clone().multiplyScalar(cos(a)), back, sin(a))
    // A calyx joins the head to the stalk even from behind the flower.
    s.mound(offset(center, normal, -radius * 0.056), normal, 0.22 * radius, 0.11 * radius, stem)
    for (let i = 0; i < 6; i++)
      s.blade(
        center,
        radial((tau * i) / 6)
          .addScaledVector(normal, -0.18)
          .normalize(),
        normal,
        radius * 0.53,
        radius * 0.105,
        -0.18,
        stem,
        1,
      )
    for (let layer = 0; layer < count; layer++) {
      const level = layer / count
      const number = recurring ? petals - Math.floor(level * 6) : petals
      for (let j = 0; j < number; j++) {
        const angle = (tau * j) / number + layer * golden + 0.045 * r()
        const lean = recurring ? 0.07 + level * 1.66 : kind === 'butterfly' ? 0.6 : 0.04
        const tangent = radial(angle)
        const heading = tangent
          .clone()
          .addScaledVector(normal, lean + 0.18 * r())
          .normalize()
        const width =
          kind === 'pointed'
            ? 0.108
            : kind === 'star'
              ? 0.163
              : kind === 'butterfly'
                ? 0.73
                : recurring
                  ? 0.49
                  : 0.514
        const shade = p
          .clone()
          .lerp(new T.Color('#ffe8d5'), 0.09 * r())
          .multiplyScalar((0.82 + 0.32 * r()) * (1 - 0.35 * level))
        const start = offset(
          offset(center, normal, radius * level * 0.273),
          tangent,
          radius * (sun ? 0.26 : 0.025),
        )
        const length = radius * (sun ? 0.74 : 1) * (0.92 + 0.11 * r()) * (1 - 0.61 * level)
        const curl =
          kind === 'ruffled' ? 0.34 : kind === 'spiral' ? 0.46 : kind === 'pointed' ? -0.16 : 0.11
        s.blade(
          start,
          heading,
          normal,
          length,
          width * length,
          curl,
          shade,
          n,
          true,
          kind === 'ruffled' ? 0.56 * sin(j * 5) : 0.18 * cos(j),
        )
      }
    }
    const core = offset(center, normal, radius * (recurring ? 0.61 : 0.088))
    s.mound(core, normal, radius * (sun ? 0.391 : 0.155), radius * 0.093, c, detailed ? 20 : 8)
    const seeds = sun ? (detailed ? 274 : 78) : kind === 'floret' ? 4 : 22
    for (let j = 0; j < seeds; j++) {
      const distance = Math.sqrt((j + 0.5) / seeds)
      const base = offset(core, radial(j * golden), radius * (sun ? 0.368 : 0.172) * distance)
      const pollen = offset(
        base,
        normal,
        radius * (sun ? 0.098 - 0.056 * distance ** 2 : 0.11 + 0.121 * r()),
      )
      if (!sun && detailed)
        s.tube([base, pollen], [radius * 0.006, radius * 0.003], new T.Color('#f5db9e'), 4)
      const color = sun ? c.clone().multiplyScalar(0.7 + r() * 1.16) : new T.Color('#ffca4f')
      s.mound(pollen, normal, radius * 0.021, radius * 0.026, color, 4)
    }
  }
  if (
    ['cup', 'goblet', 'pendant', 'silk', 'trumpet', 'cone', 'rays', 'falls', 'quill'].includes(k)
  ) {
    // Specimens are modelled about their own flower axes, including the
    // returning lips of the trumpet and the nodding neck of the snowdrop.
    const end = at(1)
    let normal = V(0.13, 1, 0.34).normalize()
    if (k === 'pendant') {
      const neck = [
        end,
        offset(end, V(0.02, 0.11, 0), 1),
        offset(end, V(0.17, 0.12, 0), 1),
        offset(end, V(0.2, 0.038, 0), 1),
      ]
      const arc = new T.CatmullRomCurve3(neck).getPoints(12)
      s.tube(
        arc,
        arc.map(() => 0.009),
        stem,
        6,
      )
      end.copy(neck[3])
      normal = V(0.12, -1, 0.17).normalize()
      s.mound(end, normal, 0.037, 0.056, c)
    }
    if (k === 'trumpet') normal = V(0.24, 0.36, 1).normalize()
    const side = V(0, 1, 0).cross(normal).normalize(),
      back = normal.clone().cross(side)
    const radial = (a) => offset(side.clone().multiplyScalar(cos(a)), back, sin(a))
    const layers = {
      cup: [
        [3, 0.276, 0.128, 1.12, 0.41],
        [3, 0.252, 0.114, 1.64, 0.31],
      ],
      goblet: [[6, 0.303, 0.074, 1.42, 0.145]],
      pendant: [
        [3, 0.208, 0.069, 2.5, 0.24],
        [3, 0.125, 0.05, 4, 0.22],
      ],
      silk: [[4, 0.213, 0.18, 0.19, 0.28]],
      trumpet: [[6, 0.185, 0.076, 0.01, -0.08]],
      cone: [[17, 0.185, 0.032, -0.48, -0.29]],
      rays: [[8, 0.186, 0.068, 0.08, 0.08]],
      falls: [
        [3, 0.222, 0.082, 0.18, -0.78],
        [3, 0.206, 0.092, 1.74, 0.53],
      ],
      quill: Array.from({ length: detailed ? 8 : 5 }, (_, i) => [
        18 - i,
        0.2 - i * 0.015,
        0.033,
        0.09 + i * 0.25,
        0.19 + i * 0.045,
      ]),
    }[k]
    layers.forEach(([count, len, w, lean, bend], row) => {
      for (let i = 0; i < count; i++) {
        const ray = radial((tau * (i + row * 0.5)) / count + 0.04 * r())
        const base = offset(end, ray, k === 'cone' ? 0.052 : 0.013)
        const direction = offset(ray, normal, lean + 0.087 * r()).normalize()
        const shade =
          k === 'pendant' && row
            ? c
            : p
                .clone()
                .multiplyScalar(0.84 + 0.22 * r())
                .lerp(c, k === 'quill' ? row * 0.067 : 0)
        s.blade(
          base,
          direction,
          normal,
          len * (0.95 + 0.1 * r()),
          w,
          bend,
          shade,
          n,
          true,
          (r() - 0.5) * (k === 'silk' ? 0.86 : 0.24),
        )
        if (k === 'falls' && !row)
          for (let j = 0; j < 12; j++) {
            const t = j / 12
            s.mound(
              offset(offset(base, direction, t * 0.128), normal, 0.015 - 0.054 * t * t),
              normal,
              0.007,
              0.013,
              c,
              4,
            )
          }
      }
    })
    if (k === 'trumpet') {
      const slices = detailed ? 48 : 18
      for (let i = 0; i <= 9; i++) {
        const t = i / 9,
          start = s.points.length / 3
        for (let j = 0; j <= slices; j++) {
          const a = (tau * j) / slices,
            frill = cos(9 * a) * t ** 5
          const pt = offset(
            offset(end, normal, 0.156 * t + frill * 0.009),
            radial(a),
            0.046 + 0.02 * t + 0.023 * t ** 6 + 0.007 * frill,
          )
          s.point(pt, c, 0.54 + 0.6 * t, j / slices, t)
        }
        if (i) s.strip(start - slices - 1, start, slices)
      }
    }
    if (k !== 'pendant') {
      const height = k === 'cone' ? 0.099 : k === 'goblet' || k === 'cup' ? 0.142 : 0.038
      const width = k === 'cone' ? 0.077 : k === 'silk' ? 0.051 : 0.038
      const count = detailed ? 82 : 18
      for (let i = 0; i < count; i++) {
        const t = Math.sqrt(i / count)
        const tip = offset(
          offset(end, radial(i * golden), width * t),
          normal,
          height * (1 - 0.68 * t * t),
        )
        s.mound(
          tip,
          normal,
          detailed ? 0.008 : 0.012,
          0.016,
          c.clone().multiplyScalar(0.69 + 0.61 * r()),
          4,
        )
      }
      if (k === 'silk') s.mound(offset(end, normal, 0.048), normal, 0.023, 0.025, stem)
    }
  } else if (bell || heart) {
    const arch = (t) =>
      offset(at(1), V(0.61 * t, 0.16 * sin(PI * t) - 0.098 * t, 0.085 * sin(t * 3)), 1)
    const curve = Array.from({ length: 25 }, (_, i) => arch(i / 24))
    s.tube(
      curve,
      curve.map((_, i) => 0.009 - 0.00024 * i),
      stem,
      8,
    )
    for (let i = 0; i < 7; i++) {
      const branch = arch((i + 1) / 7)
      const node = offset(branch, V(0.012, -0.049 - 0.04 * r(), (i % 2 ? 1 : -1) * 0.049), 1)
      tube(branch, node, 0.004)
      if (heart) {
        for (const side of [-1, 1]) {
          const path = [
            V(0.025 * side, 0.012, 0),
            V(0.036 * side, -0.013, 0),
            V(0.027 * side, -0.052, 0),
            V(0.002 * side, -0.096, 0),
          ].map((v) => v.add(node))
          s.tube(path, [0.002, 0.036, 0.029, 0.004], p, 14)
        }
        s.mound(offset(node, V(0, -1, 0), 0.098), V(0, 1, 0), 0.014, 0.033, c)
      } else {
        const segs = detailed ? 42 : 18,
          steps = detailed ? 14 : 7
        for (let j = 0; j <= steps; j++) {
          const v = j / steps,
            base = s.points.length / 3
          for (let u = 0; u <= segs; u++) {
            const a = (tau * u) / segs,
              flute = 0.5 + 0.5 * cos(6 * a)
            const width =
              (0.004 + 0.03 * Math.pow(sin(v * PI * 0.87), 0.48) + 0.024 * v ** 6) *
              (0.93 + 0.16 * flute)
            const pt = V(
              width * cos(a) + 0.027 * v * v,
              -0.129 * v + 0.024 * flute * v ** 6,
              width * sin(a) + 0.018 * v,
            ).add(node)
            const shade = p.clone().lerp(new T.Color('#efedff'), 0.07 + 0.52 * v ** 3)
            s.point(pt, shade, 0.68 + 0.27 * flute + 0.11 * v, u / segs, v)
          }
          if (j) s.strip(base - segs - 1, base, segs)
        }
        s.patch(steps, segs, true)
        for (let j = 0; j < 4; j++) {
          const pollen = V(
            0.024 + 0.012 * sin(j * 1.57),
            -0.122,
            0.018 + 0.012 * cos(j * 1.57),
          ).add(node)
          tube(node, pollen, 0.0014)
          s.mound(pollen, V(0, 1, 0), 0.004, 0.008, c, 6)
        }
      }
    }
  } else if (spike) {
    for (let i = 0; i < 5; i++) {
      const root = at(0.27),
        end = offset(at(1), dir(i * golden, i === 0 ? 5 : 0.16), 0.26)
      end.y = 1.19 + r() * 0.2
      tube(root, end, 0.006)
      for (let j = 0; j < 18; j++) {
        const base = end.clone().lerp(root, 0.331 - j * 0.018)
        const d = dir(j * golden, 1.3)
        const tip = offset(base, d, 0.043)
        s.mound(base, d, 0.022, 0.042, c, 6)
        for (let k = 0; k < 4; k++)
          s.blade(tip, dir(j * golden + k * 1.57, 1.24), d, 0.029, 0.015, 0.14, p, 1, true)
      }
    }
  } else if (k === 'cluster' || k === 'round' || k === 'star') {
    const baby = f.id === 'babys-breath',
      cluster = k === 'cluster'
    const count = cluster ? 42 : k === 'round' ? 9 : 6
    for (let j = 0; j < count; j++) {
      const t = j / count,
        axis = dir(j * golden, (0.85 - t) / Math.sqrt(0.08 + t))
      const tip = offset(at(1), axis, cluster ? (baby ? 0.21 + r() * 0.22 : 0.196) : 0.186)
      tube(at(baby ? 0.66 : cluster ? 0.94 : 0.81), tip, 0.004)
      head(
        tip,
        axis,
        baby ? 0.032 : cluster ? 0.079 : k === 'round' ? 0.094 : 0.129,
        baby ? 5 : cluster ? 4 : 5,
        k === 'star' ? 'star' : 'floret',
      )
    }
  } else {
    const normal = V(-0.15, layers ? 0.92 : 0.37, 1).normalize()
    head(
      at(1),
      normal,
      sun ? 0.261 : layers ? 0.202 : 0.19,
      sun ? 21 : layers ? 12 : k === 'butterfly' ? 4 : 5,
    )
  }
  const geometry = s.geometry()
  shapes.set(key, geometry)
  return geometry
}

export function flowerBed(f, wind) {
  const r = random(f.name.length * 541),
    group = new T.Group()
  const material = foliage(wind, 'specimen')
  const flower = new T.Mesh(specimen(f), material)
  flower.scale.setScalar(f.scale)
  flower.castShadow = flower.receiveShadow = true
  if (light) useCoarseShadow(flower)
  flower.userData.curveDistance = 12
  group.add(flower)
  const count = f.petalShape === 'bell' ? 17 : 7
  const cluster = new T.InstancedMesh(specimen(f, false), material, count)
  const o = new T.Object3D()
  for (let j = 0; j < count; j++) {
    const t = j * golden,
      d = 0.175 + r() * 0.462
    o.position.set(d * sin(t), 0, d * cos(t))
    if (f.id === 'bluebell') o.position.x = Math.min(0.29, o.position.x)
    o.rotation.set(0.18 * r(), j * golden, 0.34 * (r() - 0.5))
    o.scale.setScalar(f.scale * (0.51 + 0.34 * r()))
    o.updateMatrix()
    cluster.setMatrixAt(j, o.matrix)
    cluster.setColorAt(j, new T.Color().setScalar(0.79 + 0.39 * r()))
  }
  cluster.userData.curveDistance = 10
  cluster.receiveShadow = true
  group.add(cluster)
  group.position.fromArray(f.position)
  return group
}
