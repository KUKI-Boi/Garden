import { distantIndex, reducedGeometry, useCoarseShadow } from "./visibility";
import { light } from "./quality";
import * as T from "three";
import { sin, cos, tau, PI, random } from "./models";

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const up = V(0, 1, 0);
const axis = (angle, slope = 0) => V(cos(angle), slope, sin(angle)).normalize();
const along = (o, d, l) => o.clone().addScaledVector(d, l);
const mix = (a, b, t) => a.clone().lerp(b, t);
const tint = (hex, k = 1) => new T.Color(hex).multiplyScalar(k);
const gold = 2.39996323;

// Meshes are assembled in local botanical coordinates. Each leaf and petal
// has its own axis, cross section and bend, independent of the camera.
export class Surface {
  points = [];
  indices = [];
  patches = [];
  // Record the topology so the distance mesh keeps stems connected and petals distinct.
  patch(rows, cols, closed = false) {
    const end = this.indices.length;
    this.patches.push(
      end - rows * cols * 6,
      end,
      this.points.length / 3 - (rows + 1) * (cols + 1),
      rows,
      closed ? -cols : cols,
    );
  }
  rgb = [];
  uv = [];
  point(p, c, brightness = 1, u = 0, v = 0) {
    this.points.push(p.x, p.y, p.z);
    this.rgb.push(c.r * brightness, c.g * brightness, c.b * brightness);
    this.uv.push(u, v);
  }
  strip(prev, next, n) {
    for (let i = 0; i < n; i++)
      this.indices.push(
        prev + i,
        next + i,
        prev + i + 1,
        prev + i + 1,
        next + i,
        next + i + 1,
      );
  }
  tube(path, radii, color, sides = 5, rough = 0) {
    let right = V(1, 0, 0),
      dist = 0;
    for (let i = 0; i < path.length; i++) {
      const p = path[i],
        normal = path[Math.min(path.length - 1, i + 1)]
          .clone()
          .sub(path[Math.max(0, i - 1)])
          .normalize();
      if (Math.abs(right.dot(normal)) > 0.98) right = V(0, 0, 1);
      const out = normal.clone().cross(right).normalize();
      right = out.clone().cross(normal).normalize();
      const base = this.points.length / 3;
      if (i) dist += p.distanceTo(path[i - 1]);
      for (let k = 0; k <= sides; k++) {
        const t = (k / sides) * tau;
        const warp =
          1 +
          rough *
            (0.52 * sin(t * 5 + dist) +
              0.24 * cos(t * 9 + dist * 2) +
              0.24 * cos(t * 3 - dist));
        const v = p
          .clone()
          .addScaledVector(right, cos(t) * radii[i] * warp)
          .addScaledVector(out, sin(t) * radii[i] * warp);
        this.point(
          v,
          color,
          0.71 + (0.29 * i) / (path.length - 1),
          k / sides,
          dist,
        );
      }
      if (i) this.strip(base - sides - 1, base, sides);
    }
    if (sides >= 5 || path.length > 4) this.patch(path.length - 1, sides, true);
  }
  // Ridged lanceolate leaves, cupped corollas and folded rose petals.
  blade(
    origin,
    dir,
    normal,
    length,
    width,
    curl,
    color,
    detail,
    petal = false,
    twist = 0,
  ) {
    const lateral = normal.clone().cross(dir).normalize();
    const vertical = dir.clone().cross(lateral).normalize();
    if (detail === 0 && !petal) {
      const base = this.points.length / 3;
      this.point(origin, color, 0.37, 0.5, 0);
      const m = along(origin, dir, 0.44 * length);
      this.point(along(m, lateral, width), color, 0.91, 1, 0.44);
      this.point(along(m, lateral, -width), color, 0.78, 0, 0.44);
      this.point(
        along(along(origin, dir, length), vertical, curl * length),
        color,
        1,
        0.5,
        1,
      );
      this.indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
      return;
    }
    const steps = detail === 2 ? 9 : detail === 1 ? 3 : 2;
    const across = detail === 2 ? 6 : detail === 1 ? 2 : 1;
    for (let i = 0; i <= steps; i++) {
      const f = i / steps,
        base = this.points.length / 3;
      const w =
        width *
        (petal
          ? 0.018 +
            1.01 * Math.pow(sin(f * (2.89 + 0.105 * sin(twist * 16))), 0.76)
          : (0.014 + Math.pow(sin(f * PI), 0.83)) *
            (1 + 0.044 * sin(34 * f + twist)));
      const arc =
        length *
        (curl * f * f +
          (petal
            ? 0.063 * f * sin(f * PI) - 0.072 * f ** 6
            : 0.034 * sin(f * PI)));
      for (let j = 0; j <= across; j++) {
        const u = (j * 2) / across - 1;
        const rib =
          (petal
            ? (0.34 + 0.08 * sin(13 * twist)) * u * u
            : 0.3 * Math.abs(u)) +
          twist * u * f;
        const ripple = petal
          ? (0.112 * sin(u * 7 + twist * 9) +
              0.048 * sin(14 * u + f * 2) +
              0.027 * sin(22 * u + twist * 18)) *
            f
          : 0.037 * sin(f * 24);
        const tip = petal
          ? 1 -
            0.235 * Math.pow(f, 3) * u * u -
            0.042 * Math.exp(-u * u * 24) * f ** 6
          : 1;
        const p = origin
          .clone()
          .addScaledVector(dir, length * f * tip)
          .addScaledVector(lateral, w * u)
          .addScaledVector(vertical, arc + w * (rib + ripple));
        this.point(
          p,
          color,
          (0.32 + 0.72 * f) * (1 + 0.08 * cos(u * 4)),
          j / across,
          f,
        );
      }
      if (i) this.strip(base - across - 1, base, across);
    }
    if (detail) this.patch(steps, across);
  }
  mound(center, normal, r, h, color, sides = 9) {
    const direction = Math.abs(normal.y) > 0.92 ? V(1) : up;
    const x = normal.clone().cross(direction).normalize(),
      z = x.clone().cross(normal);
    for (let i = 0; i <= 3; i++) {
      const a = (i * PI) / 3,
        base = this.points.length / 3;
      for (let j = 0; j <= sides; j++) {
        const t = (j * tau) / sides;
        const p = along(center, normal, h * cos(a))
          .addScaledVector(x, r * sin(a) * sin(t))
          .addScaledVector(z, r * sin(a) * cos(t));
        this.point(p, color, 1 - i * 0.11);
      }
      if (i) this.strip(base - sides - 1, base, sides);
    }
    this.patch(3, sides, true);
  }
  geometry() {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(this.points, 3));
    g.setAttribute("color", new T.Float32BufferAttribute(this.rgb, 3));
    g.setAttribute("uv", new T.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.indices);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    if (this.indices.length > 4200 && this.patches.length) {
      const reduced = [],
        a = this.patches;
      let at = 0;
      for (let i = 0; i < a.length; i += 5) {
        while (at < a[i]) reduced.push(this.indices[at++]);
        at = a[i + 1];
        const base = a[i + 2],
          rows = a[i + 3],
          cols = Math.abs(a[i + 4]),
          closed = a[i + 4] < 0;
        const sections = closed
          ? Math.min(cols, cols > 14 ? 8 : 4)
          : cols > 2
            ? 2
            : 1;
        const rings = closed
          ? Math.min(rows, Math.max(2, Math.ceil(rows * 0.45)))
          : cols > 2
            ? 3
            : 2;
        for (let j = 0; j < rings; j++) {
          const y = Math.floor((j * rows) / rings),
            next = Math.floor(((j + 1) * rows) / rings);
          const d = (next - y) * (cols + 1);
          for (let k = 0; k < sections; k++) {
            const start = base + y * (cols + 1);
            const p = start + Math.floor((k * cols) / sections),
              q = start + Math.floor(((k + 1) * cols) / sections);
            reduced.push(p, p + d, q, q, p + d, q + d);
          }
        }
      }
      while (at < this.indices.length) reduced.push(this.indices[at++]);
      distantIndex(g, reduced);
    }
    return g;
  }
}

function rosette(mesh, origin, normal, radius, color, kind, detail, seed) {
  const rose = kind === "rose",
    daisy = kind === "daisy",
    sakura = kind === "sakura";
  if (detail === 0 && !rose && !sakura && radius < 0.109) {
    // A single continuous scalloped rim for distant florets instead of
    // repeatedly drawing the overlapping bases of all of their petals.
    const count = daisy ? 9 : 4;
    const a = normal
      .clone()
      .cross(Math.abs(normal.y) > 0.93 ? V(1) : up)
      .normalize();
    const b = a.clone().cross(normal);
    const base = mesh.points.length / 3;
    mesh.point(origin, daisy ? tint("#f6c033") : color, 0.71, 0.5, 0.06);
    for (let i = 0; i < count * 2; i++) {
      const angle = (i * PI) / count + seed;
      const w = radius * (i % 2 ? (daisy ? 0.39 : 0.57) : 1);
      const edge = along(origin, a, w * cos(angle))
        .addScaledVector(b, w * sin(angle))
        .addScaledVector(normal, radius * (0.12 + 0.11 * sin(4 * angle)));
      mesh.point(edge, color, i % 2 ? 0.78 : 1.04, i % 2 ? 0.14 : 0.75, 0.92);
      mesh.indices.push(base, base + 1 + i, base + 1 + ((i + 1) % (count * 2)));
    }
    return;
  }
  const layers = rose ? [2, 3, 5][detail] : 1;
  const n = rose
    ? detail === 2
      ? 9
      : 7
    : daisy
      ? [7, 11, 15][detail]
      : sakura
        ? 5
        : 4;
  const a = normal
    .clone()
    .cross(Math.abs(normal.y) > 0.93 ? V(1) : up)
    .normalize();
  const b = a.clone().cross(normal);
  for (let layer = 0; layer < layers; layer++) {
    const q = layer / layers;
    for (let i = 0; i < n; i++) {
      const t = (tau * i) / n + seed + layer * 1.32;
      const radial = a
        .clone()
        .multiplyScalar(cos(t))
        .addScaledVector(b, sin(t));
      const dir = radial
        .clone()
        .addScaledVector(
          normal,
          (rose ? 0.18 + q * 2.35 : 0.08) + 0.16 * sin(t * 3 + seed),
        )
        .normalize();
      const petal = along(origin, normal, radius * q * 0.17);
      const length = radius * (1 + 0.08 * sin(i * 4 + seed)) * (1 - 0.42 * q);
      const shade = color
        .clone()
        .multiplyScalar((1 - 0.4 * q) * (0.95 + 0.14 * sin(i * 16 + seed)));
      mesh.blade(
        petal,
        dir,
        normal,
        length,
        length * (rose ? 0.56 : daisy ? 0.19 : 0.64),
        rose ? 0.24 - 0.14 * q : daisy ? -0.13 : 0.15,
        shade,
        detail,
        true,
        0.21 * sin(i * 13),
      );
    }
  }
  if (detail > 0 || daisy)
    mesh.mound(
      along(origin, normal, 0.09 * radius),
      normal,
      radius * (daisy ? 0.27 : 0.19),
      radius * 0.18,
      tint(rose ? "#c24747" : sakura ? "#d36f68" : "#eca42d"),
      detail ? 9 : 5,
    );
  if (detail === 2 && !rose) {
    for (let i = 0; i < 13; i++) {
      const t = i * gold;
      const p = along(origin, normal, radius * 0.23)
        .addScaledVector(a, radius * 0.16 * cos(t))
        .addScaledVector(b, radius * 0.16 * sin(t));
      mesh.mound(p, normal, radius * 0.041, radius * 0.065, tint("#ffcb44"), 4);
    }
  }
}

// Bulbs and ornamental grasses share the same leaf, wind and LOD pipeline.
function bulbs(type, detail, variant) {
  const m = new Surface(),
    r = random(159 * type + variant),
    grass = type === 10,
    blue = type === 7;
  const green = tint(grass ? "#929143" : "#57913e");
  const count = grass ? 12 : blue ? 4 : 1;
  for (let j = 0; j < count; j++) {
    const a = gold * j,
      root = along(V(), axis(a), grass ? 0.061 : blue ? 0.065 : 0);
    const tip = along(
      root,
      axis(a, grass ? 3 : 6),
      (0.69 + 0.22 * r()) * (blue ? 0.78 : 1),
    );
    const bend = mix(root, tip, 0.6).addScaledVector(
      axis(a + PI / 2),
      0.035 * sin(j + variant),
    );
    m.tube([root, bend, tip], [grass ? 0.006 : 0.012, 0.008, 0.005], green, 4);
    if (grass) {
      const head = axis(a, 1.3 + r());
      const seedColor = tint("#d6b975", 0.74 + r() * 0.36);
      m.tube(
        [
          tip,
          along(tip, head, 0.065),
          along(tip, head, 0.135),
          along(tip, head, 0.195),
          along(tip, head, 0.245),
        ],
        [0.006, 0.019, 0.022, 0.013, 0.0015],
        seedColor,
        5,
      );
      for (let k = 0; k < (detail ? 9 : 4); k++) {
        const q = k / (detail ? 9 : 4);
        m.blade(
          along(tip, head, 0.025 + q * 0.18),
          axis(k * gold, 2.8),
          up,
          0.065 * (1 - q * 0.35),
          0.009,
          -0.12,
          seedColor,
          0,
        );
      }
      if (detail)
        for (let k = 0; k < 10; k++)
          m.blade(
            along(tip, head, 0.016 * k),
            axis(k * gold, 1.3),
            up,
            0.087,
            0.008,
            -0.12,
            tint("#f5d796"),
            0,
          );
    } else if (blue) {
      const shade = tint(["#536eaf", "#555b9d", "#697dbb"][variant % 3]);
      if (!detail) {
        // Each bell has an independent 3D silhouette even at the lowest LOD.
        // Smooth vertex normals support rounded florets with just 12 faces.
        for (let k = 0; k < 12; k++) {
          const f = k / 12,
            a = k * gold;
          const center = along(
            along(tip, up, 0.237 * f),
            axis(a),
            0.032 * (1 - f * f),
          );
          const color = shade.clone().lerp(tint("#b0b9db"), f * f * 0.65);
          const radius = 0.03 - 0.011 * f;
          const base = m.points.length / 3;
          m.point(along(center, up, radius * 0.9), color, 1.09, 0.5, 1);
          m.point(along(center, up, -radius * 0.95), color, 0.73, 0.5, 0);
          for (let j = 0; j < 6; j++) {
            const angle = (j * tau) / 6;
            m.point(
              along(center, axis(angle), radius),
              color,
              0.86 + 0.12 * cos(angle),
              j / 6,
              0.5,
            );
            const here = base + 2 + j,
              next = base + 2 + ((j + 1) % 6);
            m.indices.push(base, here, next, base + 1, next, here);
          }
        }
      } else
        for (let k = 0; k < 26; k++) {
          const f = k / 26,
            dir = axis(k * gold, -0.4);
          m.mound(
            along(along(tip, up, f * 0.24), dir, 0.031 * (1 - f * f)),
            dir,
            0.024 - 0.009 * f,
            0.026,
            shade.clone().lerp(tint("#a4bcff"), f ** 3),
            4,
          );
        }
    } else {
      const c = tint(
        type === 8
          ? ["#d41b38", "#e53443", "#f24d44"][variant % 3]
          : ["#ffad17", "#ff7125", "#ffba3e"][variant % 3],
      );
      for (let k = 0; k < 6; k++) {
        const angle = (k * PI) / 3;
        m.blade(
          tip,
          axis(angle, 1.14 + 0.17 * (k % 2)),
          up,
          0.174 + 0.018 * r(),
          0.075,
          0.53,
          c.clone().multiplyScalar(0.84 + 0.3 * r()),
          detail,
          true,
          0.09 * sin(k),
        );
      }
    }
  }
  for (let j = 0; j < (grass ? 20 : 7); j++)
    m.blade(
      V(),
      axis(gold * j, 0.9 + 1.51 * r()),
      up,
      (grass ? 0.87 : 0.59) * (0.55 + 0.5 * r()),
      grass ? 0.017 : blue ? 0.022 : 0.058,
      -0.4,
      green.clone().multiplyScalar(0.7 + r() * 0.44),
      detail ? 1 : 0,
      false,
      0.24 * cos(j),
    );
  return m.geometry();
}

function perennial(type, detail, variant) {
  if (type >= 11) {
    const mesh = new Surface(),
      r = random(925 + type * 13 + variant);
    const grass = type === 12;
    for (let i = 0; i < 18; i++) {
      const a = i * gold;
      const root = along(V(), axis(a), 0.13 + 0.15 * r());
      mesh.blade(
        root,
        axis(a, 0.75 + r()),
        up,
        0.35 + 0.45 * r(),
        grass ? 0.025 : 0.065,
        -0.27,
        tint(grass ? "#77913e" : "#557c39", 0.7 + 0.5 * r()),
        0,
      );
    }
    if (!grass) {
      const petal = tint(["#fff8de", "#d8b5e8", "#f4cc6c"][variant % 3]);
      for (let j = 0; j < 4; j++) {
        const a = j * gold;
        const root = along(V(), axis(a), 0.23);
        const tip = along(root, up, 0.35 + 0.29 * r());
        mesh.tube([root, tip], [0.009, 0.006], tint("#53723e"), 3);
        for (let k = 0; k < 5; k++)
          mesh.blade(
            tip,
            axis((k * tau) / 5 + a, 0.08),
            up,
            0.1,
            0.045,
            0.09,
            petal,
            detail ? 1 : 0,
            true,
          );
        mesh.mound(tip, up, 0.028, 0.018, tint("#cba142"), 4);
      }
    }
    return mesh.geometry();
  }
  if (type >= 7) return bulbs(type, detail, variant);
  const mesh = new Surface(),
    r = random(301 + variant * 100 + type * 13);
  const rose = type === 3,
    daisy = type === 4,
    hydra = type === 2,
    lavender = type === 5;
  const stalks = lavender
    ? detail
      ? 24
      : 14
    : daisy
      ? 13
      : rose
        ? 9
        : hydra
          ? 6
          : 16;
  const leafColor = lavender
    ? "#89a46d"
    : rose
      ? "#46713c"
      : hydra
        ? "#407437"
        : "#688332";
  const pink = ["#f3a5ab", "#ed717a", "#ffb495", "#dc4165", "#ffc4cb"];
  const white = ["#cfd2f6", "#91b3ed", "#fff5dd", "#b6c5fa", "#979cdb"];
  const hue = rose
    ? pink[variant % 5]
    : hydra
      ? white[variant % 5]
      : daisy
        ? variant === 2
          ? "#ffca32"
          : "#ffffed"
        : "#9a70da";
  for (let i = 0; i < stalks; i++) {
    const angle = gold * i + r() * 0.36,
      radial = axis(angle);
    const distance = 0.46 * Math.sqrt(i / stalks),
      height = (0.96 - distance * 0.67) * (0.64 + 0.49 * r());
    const root = along(V(), radial, distance * 0.34),
      tip = along(V(0, height, 0), radial, distance);
    const mid = mix(root, tip, 0.53).addScaledVector(
      axis(angle + 1.57),
      0.08 * (r() - 0.5),
    );
    const thickness = hydra || rose ? 0.012 : lavender ? 0.004 : 0.005;
    const green = tint(leafColor, 0.7 + 0.4 * r());
    mesh.tube(
      [root, mid, tip],
      [thickness, thickness * 0.81, thickness * 0.47],
      green,
      detail ? 5 : 3,
    );
    const leaves = lavender ? 6 : hydra ? 10 : daisy ? 5 : 12;
    for (let j = 0; j < leaves; j++) {
      const h = 0.1 + (0.73 * j) / leaves;
      const node =
        h < 0.53 ? mix(root, mid, h / 0.53) : mix(mid, tip, (h - 0.53) / 0.47);
      const dir = axis(angle + j * gold, 0.36 + 0.74 * r());
      const len =
        (hydra ? 0.29 : rose ? 0.19 : lavender ? 0.18 : 0.235) *
        (0.88 + 0.3 * r()) *
        (1 - 0.27 * h);
      if (detail === 0 && j % 2 === 1) continue;
      mesh.blade(
        node,
        dir,
        up,
        len,
        len * (hydra ? 0.38 : rose ? 0.32 : lavender ? 0.066 : 0.121),
        -0.41,
        green.clone().multiplyScalar(0.57 + 0.64 * h),
        Math.max(0, detail - 1),
        false,
        0.23 * sin(i + j),
      );
    }
    const normal = axis(angle, (lavender ? 1.48 : 0.47) + 1.53 * r());
    const color = tint(hue, 0.74 + 0.47 * r()).offsetHSL(
      0.018 * cos(angle * 7),
      -0.037 * variant,
      0.023 * sin(angle),
    );
    if (detail && rose && i % 4 === 0) {
      const side = axis(angle + 0.77, 1.28);
      const bud = along(mix(mid, tip, 0.67), side, 0.114);
      mesh.tube([mix(mid, tip, 0.67), bud], [0.005, 0.003], green, 4);
      mesh.mound(bud, side, 0.026, 0.056, color, 8);
      for (let k = 0; k < 5; k++)
        mesh.blade(
          bud,
          side
            .clone()
            .addScaledVector(axis(gold * k), 0.51)
            .normalize(),
          up,
          0.049,
          0.011,
          -0.1,
          green,
          1,
        );
    }
    if (type === 6) continue;
    if (hydra) {
      const count = [11, 24, 42][detail];
      for (let j = 0; j < count; j++) {
        const u = j / count,
          dir = axis(j * gold, (1.1 - u) / Math.sqrt(0.08 + u));
        const center = along(tip, dir, 0.127);
        if (detail) mesh.tube([tip, center], [0.004, 0.002], green, 3);
        rosette(
          mesh,
          center,
          dir,
          detail ? 0.043 : 0.062,
          color.clone().multiplyScalar(0.83 + 0.23 * dir.y + 0.13 * sin(j * 4)),
          "floret",
          Math.max(0, detail - 1),
          j,
        );
      }
    } else if (lavender) {
      for (let j = 0; j < (detail ? 11 : 6); j++) {
        const u = j / (detail ? 11 : 6),
          p = along(tip, normal, 0.192 * u);
        const w = 0.029 * (1 - u * 0.57);
        p.addScaledVector(axis(j * gold), w * 0.49);
        if (detail === 2) {
          for (let floret = 0; floret < 3; floret++) {
            const ray = axis(j * gold + (floret * tau) / 3, 0.41);
            rosette(
              mesh,
              along(p, ray, 0.009),
              ray,
              w * 0.71,
              color.clone().multiplyScalar(0.65 + 0.51 * u + 0.13 * cos(j)),
              "floret",
              0,
              j,
            );
          }
        } else if (detail) mesh.mound(p, normal, w, 0.028, color, 4);
        else if (j === 0)
          mesh.tube(
            [tip, along(tip, normal, 0.15), along(tip, normal, 0.21)],
            [0.03, 0.032, 0.004],
            color,
            6,
          );
      }
    } else {
      rosette(
        mesh,
        tip,
        normal,
        (rose ? 0.117 : 0.071) * (0.68 + 0.38 * r()),
        color,
        rose ? "rose" : "daisy",
        detail,
        i,
      );
    }
  }
  return mesh.geometry();
}

let foliagePatterns;
function leafPatternTexture() {
  if (foliagePatterns) return foliagePatterns;
  // Bake the UV-only vein and fibre equations at high sampling density.
  // A filtered lookup replaces several trigonometric functions per pixel
  // without altering the underlying botanical pattern.
  const size = 512,
    data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size,
        v = (y + 0.5) / size,
        i = (y * size + x) * 4;
      data[i] = Math.round(
        255 * (0.5 + 0.5 * cos(46 * (v - 0.34 * Math.abs(u - 0.5)))) ** 12,
      );
      data[i + 1] = Math.round(
        255 * (0.5 + 0.5 * sin(116 * u + 2 * sin(v * 9))) ** 3,
      );
      data[i + 2] = Math.round(
        255 * (0.5 + 0.5 * sin(87 * u + sin(v * 13) + sin(u * 23))),
      );
      data[i + 3] = Math.round(
        255 * (0.5 + 0.5 * cos(24 * v + 6 * Math.abs(u - 0.5))),
      );
    }
  foliagePatterns = new T.DataTexture(data, size, size);
  foliagePatterns.minFilter = T.LinearFilter;
  foliagePatterns.magFilter = T.LinearFilter;
  foliagePatterns.generateMipmaps = false;
  foliagePatterns.needsUpdate = true;
  return foliagePatterns;
}

export function foliage(wind, kind = "border") {
  const mat = new T.MeshLambertMaterial({
    vertexColors: true,
    side: T.DoubleSide,
  });
  mat.onBeforeCompile = (s) => {
    s.uniforms.gardenTime = wind;
    s.uniforms.season = wind.season ?? { value: 0 };
    s.uniforms.foliagePatterns = { value: leafPatternTexture() };
    s.vertexShader =
      "uniform float season,gardenTime; varying vec2 bladeUV;\n" +
      s.vertexShader.replace(
        "#include <begin_vertex>",
        `
    #include <begin_vertex>
    bladeUV=uv;
    vec4 world=vec4(position,1.);
    #ifdef USE_INSTANCING
    world=instanceMatrix*world;
    #endif
    world=modelMatrix*world;
    ${
      kind === "specimen"
        ? ""
        : `
    if(season>2.5){
      float patchiness=.5+.5*sin(world.z*.83+world.x*.68+world.y*1.6);
      float luminance=dot(vColor.rgb,vec3(.25,.62,.13));
      float frost=smoothstep(.03,.84,uv.y+.24*patchiness);
      vColor.rgb=mix(vColor.rgb*vec3(.44,.56,.62),vec3(.71,.82,.94)*(.69+.54*luminance),.45+.51*frost);
    }else if(season>1.5){
      float patchiness=.5+.5*sin(world.z*.83+world.x*.68+world.y*1.6);
      float luminance=dot(vColor.rgb,vec3(.25,.62,.13));
      vec3 copper=mix(vec3(1.,.15,.028),vec3(1.,.67,.09),patchiness);
      vColor.rgb=mix(vColor.rgb,copper*(.09+1.44*luminance),${kind === "evergreen" ? ".07" : kind === "tree" || kind === "cherry" ? "1." : ".42"});
    }else if(season>.5){
      ${kind === "cherry" ? "vColor.rgb=vec3(.11,.37,.036)*(.29+dot(vColor.rgb,vec3(.25,.62,.13)));" : "vColor.rgb*=vec3(.76,1.06,.89);"}
    }`
    }
    float wave=sin(gardenTime*1.39+world.x*.86+world.z*.64)+.35*sin(2.1*gardenTime+world.z*2.);
    float bend=smoothstep(.03,1.1,position.y);
    float flutter=sin(gardenTime*3.92+world.x*3.8+world.z*2.4+world.y*1.3);
    float gust=.76+.42*sin(world.z*.24+gardenTime*.71);
    float branch=smoothstep(2.,8.,position.y);
    transformed.x+=branch*.085*sin(gardenTime*.94+world.x*.3+world.z*.2);
    transformed.x+=(.042*wave*gust+.009*flutter*bladeUV.y)*bend;
    transformed.z+=.014*bend*sin(gardenTime*.87+world.x*.77);
    transformed.y+=.012*bend*bladeUV.y*sin(gardenTime*3.25+world.z*3.8);
  `,
      );
    s.fragmentShader =
      "varying vec2 bladeUV; uniform sampler2D foliagePatterns;\n" +
      s.fragmentShader.replace(
        "#include <opaque_fragment>",
        `
   float opticalWidth=max(fwidth(bladeUV.x),fwidth(bladeUV.y));
   float fineDetail=1.-smoothstep(.021,.123,opticalWidth);
   float fibre=0.,lace=.94,lobes=0.;
   float green=smoothstep(0.,.05,diffuseColor.g-diffuseColor.r);
   if (fineDetail>0.){
   float rib=1.-smoothstep(0.,.023,abs(bladeUV.x-.5));
     vec4 pattern;
     if(all(greaterThanEqual(bladeUV,vec2(0.)))&&all(lessThanEqual(bladeUV,vec2(1.)))){
       pattern=texture2D(foliagePatterns,bladeUV);
     }else{
       // Long stems use unbounded length coordinates. Keep that pattern
       // continuous rather than clamping it to the edge of the texture.
       pattern=vec4(
         pow(.5+.5*cos(46.*(bladeUV.y-.34*abs(bladeUV.x-.5))),12.),
         pow(.5+.5*sin(116.*bladeUV.x+2.*sin(bladeUV.y*9.)),3.),
         .5+.5*sin(87.*bladeUV.x+sin(bladeUV.y*13.)+sin(bladeUV.x*23.)),
         .5+.5*cos(24.*bladeUV.y+6.*abs(bladeUV.x-.5))
       );
     }
     float vein=pattern.r;
     float striae=pattern.g;
     fibre=pattern.b*2.-1.;
     lace=mix(.88+.12*striae+.09*vein,.86+.13*vein+.17*rib,green);
     lobes=pattern.a;
   }
     float scatter=pow(1.-abs(dot(normal,normalize(vViewPosition))),2.);
     vec3 light=normalize(mat3(viewMatrix)*vec3(17.,14.,-15.));
     float sun=max(0.,dot(normal,light));
     float transmitted=max(0.,-dot(normal,light))*pow(max(0.,-dot(normalize(vViewPosition),light)),1.7);
     float edge=smoothstep(.68,1.,bladeUV.y);

     float backlight=pow(max(0.,-dot(normalize(vViewPosition),light)),3.);
     float border=smoothstep(.3,.5,abs(bladeUV.x-.5));
     float pigment=.81+.16*smoothstep(.07,.91,bladeUV.y)+.1*border;
     outgoingLight*=mix(vec3(pigment, pigment*.97,pigment*.97),vec3(.94,1.,.935),green);
     outgoingLight+=diffuseColor.rgb*vec3(1.,.83,.38)*(.47*backlight+.11*border*sun);
     // Avoid shimmering on small leaves, and tint petal throats and margins.
     vec3 petalHue=mix(vec3(1.08,.79,.62),vec3(1.03,.99,1.045),smoothstep(.05,.72,bladeUV.y));

     vec3 leafHue=mix(vec3(.91,.95,.87),vec3(1.17,1.09,.82),edge+.12*lobes*fineDetail);
     outgoingLight*=mix(petalHue,leafHue,green);
     outgoingLight=outgoingLight*mix(.94,lace,fineDetail)*(.93+.052*fibre*fineDetail+.16*edge)+diffuseColor.rgb*(.044+.112*scatter+.13*sun*sun+.57*transmitted)*vec3(1.,.89,.56);
   #include <opaque_fragment>`,
      );
  };
  mat.customProgramCacheKey = () => "foliage-" + kind;
  return mat;
}

// Share a handful of growth patterns. Only plants close to the viewer
// draw all petal folds, pollen, and secondary shoots.
export function beds(groups, wind) {
  const root = new T.Group(),
    mat = foliage(wind),
    sets = [];
  for (let id = 2; id < groups.length; id++) {
    const variants = id >= 7 ? 3 : 5;
    for (let variant = 0; variant < variants; variant++) {
      const list = groups[id].filter((_, i) => i % variants === variant);
      if (!list.length) continue;
      const levels = (light ? [0, 1] : [0, 1, 2]).map((level) => {
        const geo = perennial(id, level, variant);
        const mesh = new T.InstancedMesh(geo, mat, list.length);
        // Opaque nearby beds write depth before the distant borders.
        mesh.renderOrder = 2 - level;
        mesh.frustumCulled = false;
        mesh.receiveShadow = true;
        mesh.castShadow = level > 0 && id < 12;
        if (light && mesh.castShadow) useCoarseShadow(mesh);
        mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
        mesh.count = 0;
        mesh.userData.resident = [];
        mesh.userData.pending = [];
        root.add(mesh);
        return mesh;
      });
      const placements = list.map(([x, z, h, y, angle, color]) => ({
        x,
        z,
        h,
        color,
        matrix: new T.Matrix4()
          .makeRotationY(angle)
          .scale(V(h, h, h))
          .setPosition(x, y, z),
      }));
      const cells = new Map();
      for (const p of placements) {
        const ix = Math.floor(p.x / 8),
          iz = Math.floor(p.z / 8);
        const key = ix + ":" + iz;
        if (!cells.has(key))
          cells.set(key, { x: ix * 8 + 4, z: iz * 8 + 4, plants: [] });
        cells.get(key).plants.push(p);
      }
      sets.push({ levels, cells: [...cells.values()] });
    }
  }
  let oldX = 1e3,
    oldZ = 1e3,
    oldYaw = 1e3,
    oldLens = 0,
    oldPitch = 0,
    epoch = 0;
  root.userData.update = (camera) => {
    const { x, z } = camera.position,
      yaw = Math.atan2(
        camera.matrixWorld.elements[8],
        camera.matrixWorld.elements[10],
      );
    const lens = camera.projectionMatrix.elements[0],
      pitch = camera.matrixWorld.elements[9];
    if (
      Math.hypot(x - oldX, z - oldZ) < 0.21 &&
      Math.abs(yaw - oldYaw) < 0.055 &&
      Math.abs(lens - oldLens) < 0.012 &&
      Math.abs(pitch - oldPitch) < 0.035
    )
      return;
    oldLens = lens;
    oldPitch = pitch;
    oldX = x;
    oldZ = z;
    oldYaw = yaw;
    const sy = sin(yaw),
      cy = cos(yaw),
      scale = 1 / lens;
    const vertical = 1 / camera.projectionMatrix.elements[5];
    const margin = Math.hypot(1, scale),
      incline = Math.sqrt(Math.max(0, 1 - pitch * pitch));
    const visibleRadius = light ? 24 : 36;
    epoch++;
    for (const { levels, cells } of sets) {
      for (const mesh of levels) {
        mesh.userData.pending.length = 0;
        mesh.userData.firstChanged = Infinity;
        mesh.userData.lastChanged = -1;
      }
      for (const cell of cells) {
        const cellX = Math.max(0, Math.abs(x - cell.x) - 4);
        const cellZ = Math.max(0, Math.abs(z - cell.z) - 4);
        if (cellX * cellX + cellZ * cellZ > visibleRadius * visibleRadius)
          continue;
        for (const p of cell.plants) {
          const dx = x - p.x,
            dz = z - p.z,
            d2 = dx * dx + dz * dz;
          const front = dx * sy + dz * cy,
            side = dx * cy - dz * sy;
          if (
            d2 > (light ? 24 * 24 : 36 * 36) ||
            front < -1 - p.h ||
            (camera.position.y - 1.32 * p.h) * (incline - pitch * vertical) >
              front * (pitch + vertical * incline) + 1.2 + p.h ||
            Math.abs(side) >
              Math.max(
                0,
                front * incline + pitch * (camera.position.y - 0.5 * p.h),
              ) *
                scale +
                margin * (0.34 + 0.91 * p.h + 0.065 * Math.abs(front)) +
                (d2 < 35 ? 0.63 : 0)
          )
            continue;
          const size = Math.min(1, p.h) ** 2,
            detail = light
              ? Number(d2 < 18 * size)
              : d2 < 10 * size
                ? 2
                : d2 < 47 * size
                  ? 1
                  : 0;
          const mesh = levels[detail];
          p.seen = epoch;
          p.targetMesh = mesh;
          if (p.activeMesh !== mesh) mesh.userData.pending.push(p);
        }
      }
      // Preserve each still-visible plant's buffer slot. Moving the camera
      // only adds or removes the plants that actually cross a visibility/LOD
      // boundary; it no longer shifts every later instance in the list.
      function write(mesh, slot, p) {
        mesh.setMatrixAt(slot, p.matrix);
        mesh.setColorAt(slot, p.color);
        const data = mesh.userData;
        data.firstChanged = Math.min(data.firstChanged, slot);
        data.lastChanged = Math.max(data.lastChanged, slot);
      }
      for (const mesh of levels) {
        const resident = mesh.userData.resident;
        let slot = 0;
        while (slot < resident.length) {
          const p = resident[slot];
          if (p.seen === epoch && p.targetMesh === mesh) {
            slot++;
            continue;
          }
          p.activeMesh = null;
          const last = resident.pop();
          if (slot < resident.length) {
            resident[slot] = last;
            write(mesh, slot, last);
          }
        }
      }
      for (const mesh of levels) {
        const resident = mesh.userData.resident;
        for (const p of mesh.userData.pending) {
          write(mesh, resident.length, p);
          resident.push(p);
          p.activeMesh = mesh;
        }
        mesh.count = resident.length;
        mesh.visible = mesh.count > 0;
        if (mesh.userData.lastChanged < 0) continue;
        const start = mesh.userData.firstChanged;
        const length = mesh.userData.lastChanged - start + 1;
        for (const attribute of [mesh.instanceMatrix, mesh.instanceColor]) {
          if (!attribute) continue;
          attribute.clearUpdateRanges();
          attribute.addUpdateRange(
            start * attribute.itemSize,
            length * attribute.itemSize,
          );
          attribute.needsUpdate = true;
        }
      }
    }
  };
  return root;
}

function bark(wood, texture, species = "broadleaf") {
  const geo = wood.geometry();

  const mesh = new T.Mesh(
    geo,
    new T.MeshStandardMaterial({
      map: texture,
      vertexColors: true,
      side: T.DoubleSide,
      roughness: 1,
    }),
  );
  mesh.material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <map_fragment>",
      `
 vec2 p=vMapUv;
 p.x+=.014*sin(3.14*p.y+sin(11.*p.x))+.004*cos(13.*p.y+21.*p.x);
 vec2 barkUV=vec2(.506+.486*p.x,.008+.48*abs(fract(p.y*.25)*2.-1.));
 vec2 detailUV=vec2(.506,.008)+vec2(.486,.48)*abs(fract(p*vec2(1.5,.82))*2.-1.);
 vec3 bark=mix(texture2D(map,barkUV).rgb,texture2D(map,detailUV).rgb,.37);
 float lichen=texture2D(map,vec2(.013,.517)+fract(p*.62)*.45).g;
 float cracks=sin(174.*p.x+1.6*sin(4.6*p.y+45.*p.x)+sin(7.*p.y+88.*p.x));
 float fissure=smoothstep(.71,1.,cracks)*(1.-smoothstep(.002,.018,fwidth(p.x)));
 bark*=1.-.32*fissure;
 float moss=smoothstep(.087,.23,lichen)*(1.-smoothstep(.08,2.2,p.y));
 ${
   species === "birch"
     ? `
 vec2 grid=p*vec2(7.,11.);
 vec2 cell=floor(grid);
 float seed=fract(sin(dot(cell,vec2(27.17,73.19)))*43758.5453);
 vec2 warp=vec2(fract(seed*13.81),fract(seed*37.42))*.62+.19;
 vec2 mark=fract(grid)-warp;
 float lenticel=(1.-smoothstep(.04,.13,abs(mark.y)+.043*sin(mark.x*21.)))*
   (1.-smoothstep(.07,.10+.19*seed,abs(mark.x)))*step(.38,seed);
 vec2 large=p*vec2(3.5,1.24), largeCell=floor(large);
 float grain=fract(sin(dot(largeCell,vec2(15.7,83.3)))*15328.73);
 vec2 scarUV=fract(large)-vec2(.20+.6*grain,.32+.33*fract(grain*11.));
 float scar=(1.-smoothstep(.12,.31,length(scarUV*vec2(1.,2.2))+
    .045*sin(scarUV.x*42.+scarUV.y*29.)))*step(.67,grain);
 bark=mix(vec3(.84,.82,.74)*(.83+.17*bark),vec3(.11,.075,.052),max(lenticel,.85*scar));
 `
     : ""
 }
 diffuseColor.rgb*=mix(bark,vec3(.13,.208,.046),.61*moss)*(.76+.24*smoothstep(.08,.92,p.y));
 `,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <normal_fragment_maps>",
      `#include <normal_fragment_maps>
      vec3 ridge=texture2D(map,barkUV+vec2(.0014,.0003)).rgb;
      float relief=dot(bark-ridge,vec3(.33))+.031*fissure;
      normal=normalize(normal+cross(normal,mat3(viewMatrix)*vec3(0.,1.,0.))*clamp(2.5*relief,-.29,.29));`,
    );
  };
  mesh.material.customProgramCacheKey = () =>
    species === "birch" ? "bark-birch" : "bark-broadleaf";
  mesh.castShadow = mesh.receiveShadow = true;
  if (light) useCoarseShadow(mesh);
  return mesh;
}

export function cherry(texture, wind) {
  const group = new T.Group(),
    wood = new Surface(),
    clusters = [],
    r = random(748);
  const trunk = tint("#a08472", 1.57);
  const spine = [
    V(0, -0.16, 0),
    V(-0.06, 0.24, 0),
    V(-0.15, 0.54, 0.05),
    V(-0.27, 0.91, 0.1),
    V(-0.42, 1.31, 0.09),
    V(-0.47, 1.74, 0.025),
    V(-0.43, 2.14, 0),
    V(-0.36, 2.58, 0.16),
    V(-0.32, 3.18, 0.4),
  ];
  wood.tube(
    spine,
    [0.91, 0.63, 0.51, 0.47, 0.42, 0.38, 0.34, 0.27, 0.08],
    trunk,
    36,
    0.32,
  );
  for (let i = 0; i < 12; i++) {
    const dir = axis(gold * i);
    wood.tube(
      [
        spine[2],
        along(V(0, 0.15, 0), dir, 0.58),
        along(V(0, 0.031, 0), dir, 0.95),
        along(V(0, -0.1, 0), dir, 1.3 + r() * 0.64),
      ],
      [0.24, 0.21, 0.115, 0.019],
      trunk,
      10,
      0.25,
    );
  }
  function spray(start, dir) {
    const quat = new T.Quaternion().setFromUnitVectors(up, dir);
    const color = tint(
      ["#ffb3c0", "#ff9ba9", "#ffbccb", "#ffdae0", "#f98fa0"][
        Math.floor(r() * 5)
      ],
      0.81 + r() * 0.4,
    );
    clusters.push({ start, quat, color });
    // Preserve the branch pattern independently of the blossom detail.
    for (let i = 0; i < 24; i++) r();
  }
  function limb(o, theta, slope, len, w, depth) {
    const dir = axis(theta, slope);
    const end = along(o, dir, len);
    end.y = Math.max(end.y, depth === 3 ? 2.68 : 3.08 + 0.21 * cos(theta * 2));
    const mid = mix(o, end, 0.51).addScaledVector(
      axis(theta + PI * 0.5),
      len * (r() - 0.5) * 0.34,
    );
    mid.y += len * (0.03 + r() * 0.13);
    const spine = new T.CatmullRomCurve3([o, mid, end]).getPoints(
      depth > 1 ? 11 : 5,
    );
    wood.tube(
      spine,
      spine.map((_, k) => w * (1 - (0.59 * k) / (spine.length - 1))),
      trunk,
      depth > 1 ? 17 : 8,
      0.22,
    );
    if (depth === 0) {
      for (let k = 0; k < 4; k++)
        spray(k === 0 ? mid : end, axis(theta + k * 1.57, -0.82 + r() * 1.95));
      return;
    }
    for (let j = 0; j < 3; j++) {
      const angle = theta + (j - 1) * (0.66 + r() * 0.78);
      limb(
        j === 1 ? spine[Math.floor(spine.length / 2)] : end,
        angle,
        Math.max(-0.66, slope * 0.58 + (r() - 0.48) * 1.7),
        len * (0.53 + r() * 0.27),
        w * 0.51,
        depth - 1,
      );
    }
  }
  for (let i = 0; i < 10; i++) {
    const angle = i * gold;
    limb(
      spine[4 + (i % 4)],
      angle,
      i % 3 === 0 ? 1.55 + r() : 0.36 + 0.41 * r(),
      1.95 + r() * 0.78,
      0.17 + r() * 0.062,
      3,
    );
  }
  const twigs = new Surface(),
    sprig = new Surface(),
    fine = new Surface(),
    distant = new Surface();
  const branch = V(0, 0.56, 0);
  twigs.tube(
    [V(), V(0.017, 0.31, 0.016), branch],
    [0.009, 0.006, 0.002],
    trunk,
    4,
  );
  for (let k = 0; k < 4; k++) {
    const node = V(0.008, k * 0.125 + 0.126, 0.01);
    for (let j = 0; j < 3; j++) {
      const d = axis(k * gold + j * 2.094, r() - 0.31);
      const o = along(node, d, 0.052);
      const size = 0.087 + r() * 0.047,
        paint = tint("#ffffff", 0.85 + r() * 0.36);
      rosette(sprig, o, d, size, paint, "sakura", 0, k + j);
      rosette(fine, o, d, size, paint, "sakura", 1, k + j);
      // Keep five individually oriented scallops, sharing a central vertex.
      const center = distant.points.length / 3;
      const lateral = d.clone().cross(up).normalize(),
        forward = d.clone().cross(lateral);
      distant.point(o, paint, 0.49, 0.5, 0.1);
      for (let n = 0; n < 10; n++) {
        const t = (n * PI) / 5 + k + j;
        const width = size * (n % 2 ? 0.61 : 1);
        const rim = along(o, lateral, width * cos(t))
          .addScaledVector(forward, width * sin(t))
          .addScaledVector(d, size * (n % 2 ? 0.058 : 0.19));
        distant.point(
          rim,
          paint,
          n % 2 ? 0.81 : 1.09,
          n % 2 ? 0.18 : 0.79,
          0.98,
        );
        distant.indices.push(
          center,
          center + n + 1,
          center + 1 + ((n + 1) % 10),
        );
      }
    }
    if (k % 2 === 0)
      sprig.blade(
        node,
        axis(k, 0.48),
        up,
        0.21,
        0.054,
        -0.45,
        tint("#7f6a32"),
        1,
      );
  }
  const blossom = new T.InstancedMesh(
    sprig.geometry(),
    foliage(wind, "cherry"),
    clusters.length,
  );
  const close = new T.InstancedMesh(
    fine.geometry(),
    blossom.material,
    clusters.length,
  );
  const far = new T.InstancedMesh(
    distant.geometry(),
    blossom.material,
    clusters.length,
  );
  far.castShadow = far.receiveShadow = true;
  const stalks = new T.InstancedMesh(
    twigs.geometry(),
    new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }),
    clusters.length,
  );
  clusters.forEach(({ start, quat, color }, i) => {
    const matrix = new T.Matrix4().compose(
      start,
      quat,
      V(0.87 + r() * 0.31, 0.81 + r() * 0.37, 0.91 + r() * 0.26),
    );
    blossom.setMatrixAt(i, matrix);
    blossom.setColorAt(i, color);
    stalks.setMatrixAt(i, matrix);
  });
  blossom.castShadow = blossom.receiveShadow = true;
  close.castShadow = close.receiveShadow = true;
  if (light) {
    useCoarseShadow(blossom);
    useCoarseShadow(close);
  }
  for (const mesh of [close, blossom, far])
    mesh.boundingSphere = new T.Sphere(V(0, 4.5, 0), 8);
  group.add(bark(wood, texture), blossom, stalks, close, far);
  const previous = V(100, 0, 0),
    matrix = new T.Matrix4();
  group.userData.update = (camera) => {
    const view = camera.position.clone().sub(group.position);
    if (previous.distanceToSquared(view) < 0.17) return;
    previous.copy(view);
    close.count = blossom.count = far.count = 0;
    clusters.forEach(({ start, color }, i) => {
      const distance = view.distanceToSquared(start);
      const mesh =
        distance < 24
          ? close
          : distance > (light ? 12 : 26) ** 2
            ? far
            : blossom;
      stalks.getMatrixAt(i, matrix);
      mesh.setMatrixAt(mesh.count, matrix);
      mesh.setColorAt(mesh.count++, color);
    });
    for (const mesh of [close, blossom, far]) {
      mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  };
  group.position.set(-7, 0, 4);
  return group;
}

export function gateVines(x, wind) {
  const fine = new Surface(),
    r = random(604);
  for (let j = 0; j < 3; j++) {
    const nodes = [];
    for (let i = 0; i <= 64; i++) {
      const angle = i * 0.18 + (j * tau) / 3;
      const p = V(x + sin(angle) * 0.323, 0.032 * i, 19 + cos(angle) * 0.323);
      nodes.push(p);
      const d = V(sin(angle), 0.44, cos(angle)).normalize();
      fine.blade(
        p,
        axis(PI / 2 - angle + 1.07 * sin(i * 3), r() - 0.09),
        up,
        0.19,
        0.073,
        -0.21,
        tint("#578042", 0.5 + r() * 0.63),
        2,
        false,
        0.21,
      );
      if (i % 10 === 4)
        rosette(
          fine,
          along(p, d, 0.07),
          d,
          0.112,
          tint(j === 1 ? "#f59789" : "#ea7490"),
          "rose",
          2,
          i,
        );
    }
    fine.tube(
      nodes,
      nodes.map((_, i) => 0.017 - 0.00018 * i),
      tint("#465326"),
      7,
    );
  }
  const vine = new T.Mesh(fine.geometry(), foliage(wind));
  vine.userData.curveDistance = 6;
  vine.castShadow = vine.receiveShadow = true;
  if (light) useCoarseShadow(vine);
  return vine;
}
import { woods, willows } from "./layout";

// Weeping willow boughs reach toward the water before dividing into whips.
// Each whip carries narrow leaves on alternating sides of its stem.
export function pondTrees(texture, wind) {
  const group = new T.Group(),
    wood = new Surface(),
    leaves = new Surface(),
    r = random(910);
  const umber = tint("#887257"),
    twig = tint("#939040");
  const trunk = [
    V(0, -0.2, 0),
    V(0.04, 0.55, 0.08),
    V(-0.32, 1.5, 0.12),
    V(-0.59, 2.56, 0.03),
    V(-0.52, 4.2, 0),
  ];
  wood.tube(trunk, [0.76, 0.49, 0.43, 0.33, 0.15], umber, 24, 0.32);
  for (let i = 0; i < 17; i++) {
    const theta = i * gold;
    const origin = trunk[2 + (i % 3)];
    const elbow = along(origin, axis(theta, 1.32), 1.4 + r());
    const tip = along(
      elbow,
      axis(theta + 0.42 * r(), 0.12 + r() * 0.45),
      1.4 + r() * 1.55,
    );
    const nodes = new T.CatmullRomCurve3([origin, elbow, tip]).getPoints(9);
    wood.tube(
      nodes,
      nodes.map((_, k) => 0.186 - (0.17 * k) / 9),
      umber,
      9,
      0.24,
    );
    for (let j = 0; j < 15; j++) {
      const start = nodes[5 + (j % 5)];
      const d = axis(theta + (r() - 0.5) * 2.94);
      const hook = along(start, d, 0.47 + r() * 0.85);
      hook.y += 0.16 + r() * 0.5;
      const fall = Math.min(hook.y - 0.43, 1.43 + r() * 3.33);
      const points = [start];
      const color = tint(
        ["#85a638", "#adb84f", "#768e2a", "#67863b"][j % 4],
        0.63 + r() * 0.48,
      );
      for (let k = 0; k <= 13; k++) {
        const v = k / 13;
        const node = along(hook, d, 0.52 * (1 - Math.exp(-7 * v)));
        node.y -= fall * v * v;
        node.z += 0.12 * sin(v * 7 + theta) * v;
        points.push(node);
        for (let side of [-1, 1]) {
          const dir = axis(theta + side * (1.14 + 0.69 * r()), -0.55 - v * 2.4);
          leaves.blade(
            node,
            dir,
            up,
            0.22 + r() * 0.19,
            0.026 + r() * 0.019,
            -0.23,
            color,
            1,
            false,
            0.28 * sin(k),
          );
        }
      }
      leaves.tube(
        points,
        points.map((_, n) => 0.018 - 0.00114 * n),
        twig,
        3,
      );
    }
  }
  const branches = bark(wood, texture),
    crown = new T.Mesh(leaves.geometry(), foliage(wind, "tree"));
  crown.castShadow = crown.receiveShadow = true;
  for (const [x, z, scale] of willows) {
    const tree = new T.Group();
    tree.position.set(x, 0, z);
    tree.scale.setScalar(scale);
    tree.rotation.y = x > 0 ? 0 : PI;
    tree.add(branches.clone(), crown.clone());
    group.add(tree);
  }
  return group;
}
function treeLeaf(
  mesh,
  origin,
  direction,
  length,
  width,
  color,
  shape,
  detail,
) {
  // A curved midrib and a shaped perimeter create a real solid silhouette
  // from every angle. The far mesh uses fewer points along the same outline.
  const reference = Math.abs(direction.y) > 0.96 ? V(1) : up;
  const lateral = reference.clone().cross(direction).normalize();
  const normal = direction.clone().cross(lateral).normalize();
  const base = mesh.points.length / 3;
  const mid = along(origin, direction, length * 0.52).addScaledVector(
    normal,
    length * 0.07,
  );
  mesh.point(mid, color, 1.07, 0.5, 0.52);
  const shoulders =
    detail === 2
      ? [0.16, 0.33, 0.52, 0.7, 0.87]
      : detail === 1
        ? [0.22, 0.51, 0.79]
        : [0.35, 0.69];
  const contour = [[0, 0]];
  for (const t of shoulders) contour.push([t, 1]);
  contour.push([1, 0]);
  for (const t of [...shoulders].reverse()) contour.push([t, -1]);
  for (const [t, side] of contour) {
    let profile = sin(PI * t) ** (shape === "needle" ? 0.48 : 0.72);
    if (shape === "oak") profile *= 0.83 + 0.17 * cos(t * 7 * PI);
    if (shape === "maple") profile *= 0.74 + 0.26 * cos((t - 0.35) * 12);
    if (shape === "birch") profile *= 1.14 - 0.37 * t;
    if (shape === "needle") profile *= 0.66 + 0.34 * cos(t * 21);
    const p = along(origin, direction, t * length)
      .addScaledVector(lateral, side * width * profile)
      .addScaledVector(
        normal,
        length * (0.09 * sin(PI * t) - 0.18 * t * t) -
          Math.abs(side) * width * 0.17,
      );
    mesh.point(p, color, 0.77 + 0.22 * t, 0.5 + 0.5 * side * profile, t);
  }
  for (let i = 0; i < contour.length; i++)
    mesh.indices.push(
      base,
      base + 1 + i,
      base + 1 + ((i + 1) % contour.length),
    );
}

export function woodland(texture, wind) {
  const trees = new T.Group();
  const deciduousMaterial = foliage(wind, "tree");
  const pineMaterial = foliage(wind, "evergreen");
  const blossomMaterial = foliage(wind, "specimen");
  const profiles = [
    {
      name: "oak",
      height: 8.9,
      spread: 1.22,
      start: 1.9,
      bend: 0.49,
      leaves: "#688d42",
      bark: "#beb0a0",
      width: 0.14,
    },
    {
      name: "birch",
      height: 11.6,
      spread: 0.67,
      start: 3.2,
      bend: 0.33,
      leaves: "#789a48",
      bark: "#ece0c9",
      width: 0.085,
    },
    {
      name: "maple",
      height: 9.4,
      spread: 1.1,
      start: 2.4,
      bend: -0.48,
      leaves: "#609145",
      bark: "#c7b29b",
      width: 0.14,
    },
    {
      name: "needle",
      height: 12.8,
      spread: 0.86,
      start: 2.75,
      bend: 0.06,
      leaves: "#326646",
      bark: "#b19a83",
      width: 0.027,
    },
    {
      name: "beech",
      height: 12.1,
      spread: 0.91,
      start: 3.7,
      bend: 0.37,
      leaves: "#598540",
      bark: "#d4cfc2",
      width: 0.1,
    },
    {
      name: "ornamental",
      height: 6.6,
      spread: 1.16,
      start: 1.4,
      bend: -0.3,
      leaves: "#859f54",
      bark: "#c1a391",
      width: 0.11,
    },
  ];
  profiles.forEach((profile, type) => {
    const r = random(209 + type * 97);
    const wood = new Surface(),
      far = new Surface(),
      mid = new Surface(),
      near = new Surface(),
      blossoms = profile.name === "ornamental" ? new Surface() : null;
    const color = tint(profile.leaves),
      barkColor = tint(profile.bark);
    const top = profile.height,
      evergreen = profile.name === "needle";
    const trunkWidth = profile.name === "birch" ? 0.23 : evergreen ? 0.3 : 0.38;
    const trunk = Array.from({ length: 21 }, (_, i) => {
      const t = i / 20,
        h = top * t;
      return V(
        profile.bend * t + 0.09 * sin(h * 1.05) * t,
        h - 0.14,
        0.084 * sin(h * 0.93) * t,
      );
    });
    wood.tube(
      trunk,
      trunk.map(
        (_, i) =>
          trunkWidth * (1 - 0.91 * (i / 20) ** 0.83) +
          0.19 * Math.exp(-i * 0.8),
      ),
      barkColor,
      24,
      0.26,
    );
    for (let j = 0; j < 7; j++) {
      const a = axis(j * gold + r() * 0.3);
      wood.tube(
        [
          V(0, 0.62, 0),
          along(V(0, 0.14, 0), a, 0.43),
          along(V(0, -0.045, 0), a, 0.71 + 0.28 * r()),
        ],
        [trunkWidth * 0.49, 0.11, 0.024],
        barkColor,
        8,
        0.22,
      );
    }

    const branches = evergreen ? 25 : 21;
    for (let i = 0; i < branches; i++) {
      const fraction = i / (branches - 1);
      const h = profile.start + (top - profile.start - 0.9) * fraction;
      const t = gold * i + 0.35 * sin(i * type + 3);
      const root = trunk[Math.round((h / top) * 20)];
      // A pine tapers from broad low whorls to short upper sprays. Broadleaf
      // trees have much less regular spreading limbs and a rounded crown.
      const envelope = evergreen
        ? 1.18 - 0.98 * fraction
        : 0.54 + 0.55 * sin(PI * (0.14 + 0.82 * fraction));
      const span = profile.spread * envelope * (2.8 + 1.32 * r());
      const slope = evergreen
        ? -0.15 + 0.4 * fraction
        : profile.name === "birch"
          ? 0.58 + r() * 0.52
          : 0.24 + 0.5 * r();
      const elbow = along(root, axis(t, slope), span * 0.38);
      elbow.addScaledVector(axis(t + PI / 2), 0.22 * sin(i * 3));
      const wrist = along(
        elbow,
        axis(t + 0.14 * sin(i), slope + 0.18),
        span * 0.39,
      );
      const end = along(
        wrist,
        axis(t + 0.3 * sin(i), evergreen ? 0.55 : 0.96),
        span * 0.28,
      );
      const branch = new T.CatmullRomCurve3([
        root,
        elbow,
        wrist,
        end,
      ]).getPoints(7);
      const thickness = trunkWidth * (0.5 - 0.3 * fraction);
      wood.tube(
        branch,
        branch.map((_, k) => thickness * (1 - k / 8) ** 1.1 + 0.009),
        barkColor,
        8,
        0.18,
      );
      for (let k = 0; k < 5; k++) {
        const fork = k < 2 ? elbow : k < 4 ? wrist : end;
        const tang =
          t + (k % 2 ? 1 : -1) * (0.46 + 0.35 * r()) + (k - 2) * 0.15;
        const twigLength =
          (0.65 + 1.0 * r()) * (evergreen ? envelope + 0.24 : profile.spread);
        const p = along(
          fork,
          axis(tang, evergreen ? 0.18 + 0.3 * r() : 0.4 + r() * 0.85),
          twigLength,
        );
        const joint = mix(fork, p, 0.48).addScaledVector(
          axis(tang + PI / 2),
          0.14 * sin(k + i),
        );
        wood.tube(
          [fork, joint, p],
          [thickness * 0.45, 0.038, 0.008],
          barkColor,
          5,
        );
        const clusterColor = color
          .clone()
          .lerp(tint(evergreen ? "#71905a" : "#a9a34f"), 0.07 + 0.17 * r())
          .multiplyScalar(0.78 + 0.38 * r());
        if (blossoms) {
          for (let bloom = 0; bloom < 2; bloom++) {
            const origin = along(
              p,
              axis(tang + bloom * 1.7, 0.55),
              0.22 + bloom * 0.31,
            );
            const normal = axis(tang + bloom, 1.6);
            rosette(
              blossoms,
              origin,
              normal,
              0.12 + 0.02 * sin(k + i + bloom),
              tint("#f6eadb"),
              "dogwood",
              1,
              k + bloom,
            );
          }
        }
        const radius =
          (evergreen ? 0.56 : 0.63) * Math.max(0.64, profile.spread);
        // Small terminal twigs each carry a dense spray of overlapping leaves.
        for (let j = 0; j < 42; j++) {
          const a = j * gold + r() * 0.38;
          const dir = axis(a, (r() - 0.45) * 2.3);
          const center = along(p, dir, radius * Math.cbrt(r()));
          const leaf = axis(a + 0.45 + r() * 0.7, (r() - 0.47) * 1.9);
          const length = (evergreen ? 0.27 : 0.32) * (0.75 + 0.64 * r());
          const width =
            (evergreen ? 0.067 : profile.width) * (0.73 + 0.47 * r());
          const col = clusterColor
            .clone()
            .multiplyScalar(0.74 + 0.36 * r() + 0.14 * dir.y);
          if (j % 9 === 0) wood.tube([p, center], [0.012, 0.003], barkColor, 3);
          treeLeaf(mid, center, leaf, length, width, col, profile.name, 1);
          treeLeaf(near, center, leaf, length, width, col, profile.name, 2);
          const second = along(center, leaf, length * 0.29);
          if (j % 2 === 0)
            treeLeaf(
              near,
              second,
              axis(a + 1.7, (r() - 0.48) * 1.6),
              length * 0.79,
              width * 0.82,
              col,
              profile.name,
              1,
            );
          if (j % 3 !== 1)
            treeLeaf(
              far,
              center,
              leaf,
              length * 1.25,
              width * 1.24,
              col,
              profile.name,
              0,
            );
          if (evergreen) {
            // A fan of narrow, individual needles, with a compact far spray.
            for (let n = 0; n < 3; n++) {
              const needle = axis(a + n * 2.1, 0.22 + n * 0.12);
              const base = along(center, leaf, 0.04 + n * 0.035);
              treeLeaf(
                near,
                base,
                needle,
                length * 0.64,
                width * 0.24,
                col,
                "needle",
                0,
              );
              if (n === 1)
                treeLeaf(
                  mid,
                  base,
                  needle,
                  length * 0.9,
                  width * 0.45,
                  col,
                  "needle",
                  0,
                );
            }
          }
        }
      }
    }
    const tree = bark(wood, texture, profile.name);
    const low = far.geometry(),
      medium = mid.geometry(),
      high = near.geometry(),
      bloomGeometry = blossoms?.geometry();
    for (let i = type; i < woods.length; i += profiles.length) {
      const [x, z, scale] = woods[i];
      const m = new T.Matrix4()
        .makeRotationY(r() * tau)
        .scale(
          V(
            scale * (0.85 + r() * 0.28),
            scale * (0.84 + r() * 0.31),
            scale * (0.88 + r() * 0.25),
          ),
        )
        .setPosition(x, -0.06, z);
      const branches = new T.Mesh(tree.geometry, tree.material);
      if (light) useCoarseShadow(branches);
      const crowns = new T.Mesh(
        low,
        evergreen ? pineMaterial : deciduousMaterial,
      );
      const model = new T.Group();
      model.applyMatrix4(m);
      branches.receiveShadow = branches.castShadow = true;
      crowns.receiveShadow = true;
      model.userData.deciduous = !evergreen;
      model.userData.crown = [low, medium, high];
      model.userData.wood = [reducedGeometry(tree.geometry), tree.geometry];
      model.add(branches, crowns);
      if (bloomGeometry) {
        const flowers = new T.Mesh(bloomGeometry, blossomMaterial);
        flowers.receiveShadow = true;
        flowers.visible = wind.season.value === 0;
        model.userData.blooms = [reducedGeometry(bloomGeometry), bloomGeometry];
        model.add(flowers);
      }
      trees.add(model);
    }
  });
  return trees;
}
