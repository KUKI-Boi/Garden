import * as T from "three";
import { distantIndex } from "./visibility";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { builder, random, tau, PI, sin, cos } from "./models";

const spark = new T.SphereGeometry(0.00089, 6, 4),
  catchlight = new T.MeshBasicMaterial({ color: 0xfff6df });
const distanceHair = new WeakMap();
const textures = new T.TextureLoader();
let template, cap, plait;
export async function preparePortrait() {
  const [model, ...maps] = await Promise.all([
    new GLTFLoader().loadAsync("/portrait.glb"),
    ...["skin", "brown_eye", "eyebrow005", "eyelashes02"].map((n) =>
      textures.loadAsync("/" + n + ".webp"),
    ),
  ]);
  const names = ["base", "high-poly", "eyebrow005", "eyelashes02"];
  template = model.scene;
  template.traverse((o) => {
    if (!o.isMesh) return;
    const i = names.indexOf(o.name);
    const map = maps[i];
    map.flipY = false;
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    o.material = new T.MeshStandardMaterial({
      map,
      color: i === 0 ? "#ffe8db" : i === 1 ? "#ede4d7" : "#816050",
      roughness: i === 1 ? 0.19 : 0.56,
      side: i >= 2 ? T.DoubleSide : T.FrontSide,
      transparent: i >= 2,
      alphaTest: i >= 1 ? 0.08 : 0,
      depthWrite: i < 2,
    });
    if (i === 0) {
      // Soft, warm light at grazing angles, especially on ears and cheeks.
      o.material.onBeforeCompile = (shader) => {
        shader.vertexShader =
          "varying vec3 skinLocal;\n" +
          shader.vertexShader.replace(
            "#include <begin_vertex>",
            `#include <begin_vertex>
          skinLocal=position;`,
          );
        shader.fragmentShader =
          "varying vec3 skinLocal;\n" +
          shader.fragmentShader
            .replace(
              "#include <color_fragment>",
              `#include <color_fragment>
          vec2 cheek=(vec2(abs(skinLocal.x),skinLocal.y)-vec2(.045,.609))/vec2(.028,.021);
          float flush=exp(-dot(cheek,cheek))*smoothstep(.04,.084,-skinLocal.z);
          vec2 freckle=skinLocal.xy*178.;
          vec3 hash3=fract(vec3(floor(freckle),sign(skinLocal.x))*.1031);
          hash3+=dot(hash3,hash3.yzx+33.33);
          vec2 seed=fract((hash3.xy+hash3.yz)*hash3.zx);
          float spot=1.-smoothstep(.042,.093+length(fwidth(freckle)),length(fract(freckle)-.18-.64*seed));
          diffuseColor.rgb*=mix(vec3(1.),vec3(1.054,.858,.847),flush);
          diffuseColor.rgb*=1.-.29*flush*spot*step(.58,seed.x)*(1.-smoothstep(.18,.79,length(fwidth(freckle))));
        `,
            )
            .replace(
              "#include <opaque_fragment>",
              `
          vec2 socket=(vec2(abs(skinLocal.x),skinLocal.y)-vec2(.033,.639))/vec2(.021,.009);
          float shadow=exp(-dot(socket,socket))*smoothstep(.08,.096,-skinLocal.z);
          outgoingLight*=1.-.21*shadow;
          float wrap = pow(1.-abs(dot(normal,normalize(vViewPosition))), 2.);
          float facing = dot(normal,normalize(mat3(viewMatrix)*vec3(17.,14.,-15.)));
          outgoingLight += diffuseColor.rgb*vec3(.29,.105,.061)*(.32+wrap)*(1.-smoothstep(-.55,.28,facing));
          #include <opaque_fragment>`,
            );
      };
      const p = o.geometry.attributes.position;
      for (let j = 0; j < p.count; j++) {
        const h = p.getY(j),
          s = T.MathUtils.smoothstep(h, 0.455, 0.529);
        p.setXYZ(
          j,
          p.getX(j) * (0.44 + 0.56 * s),
          h - 0.036 * (1 - s),
          p.getZ(j) * (0.59 + 0.41 * s) - 0.014 * (1 - s),
        );
      }
      o.geometry.computeVertexNormals();
    }
    if (i === 2) {
      const p = o.geometry.attributes.position;
      for (let j = 0; j < p.count; j++) {
        const u = Math.abs(p.getX(j));
        p.setY(
          j,
          p.getY(j) +
            0.0035 * (1 - T.MathUtils.smoothstep(u, 0.012, 0.04)) -
            0.0014 * T.MathUtils.smoothstep(u, 0.035, 0.056),
        );
      }
      o.material.opacity = 0.81;
    }
    if (i === 1) {
      // Two independent ocular centres, with horizontal and vertical gaze
      // deltas shared by all visitors. The surrounding eyelids stay fixed.
      const g = o.geometry,
        p = g.attributes.position;
      const lateral = [],
        vertical = [];
      for (let j = 0; j < p.count; j++) {
        const x = p.getX(j) - Math.sign(p.getX(j)) * 0.0327,
          y = p.getY(j) - 0.6356,
          z = p.getZ(j) + 0.0923;
        lateral.push(-z, 0, x);
        vertical.push(0, -z, y);
      }
      g.morphAttributes.position = [lateral, vertical].map(
        (a) => new T.Float32BufferAttribute(a, 3),
      );
      g.morphTargetsRelative = true;
      o.updateMorphTargets();
    }
    o.castShadow = i === 0;
    o.receiveShadow = true;
  });
  cap = hairMesh(false);
  plait = hairMesh(true);
}

// Continuous tapered locks. The coordinates along and around each lock also
// drive the fine highlights so the fibres follow the actual direction of growth.
function hairMesh(braid) {
  const p = [],
    uv = [],
    colors = [],
    faces = [],
    silhouette = [],
    strands = [],
    r = random(564);
  function lock(points, radius, shade, segments = 20, sides = 7) {
    const curve = new T.CatmullRomCurve3(
      points.map((a) => new T.Vector3(...a)),
    );
    const frames = curve.computeFrenetFrames(segments, false);
    const start = p.length / 3,
      tint = new T.Color(shade),
      seed = r() * 20;
    for (let i = 0; i <= segments; i++) {
      const v = i / segments,
        c = curve.getPointAt(v),
        w = radius(v);
      for (let j = 0; j <= sides; j++) {
        const t = (j * tau) / sides,
          pos = c
            .clone()
            .addScaledVector(frames.normals[i], w * cos(t))
            .addScaledVector(frames.binormals[i], w * sin(t));
        p.push(pos.x, pos.y, pos.z);
        const tangent = frames.tangents[i];
        strands.push(tangent.x, tangent.y, tangent.z);
        uv.push(j / sides + seed, v);
        const color = tint
          .clone()
          .multiplyScalar(0.63 + 0.4 * sin(PI * v) + 0.12 * cos(t));
        colors.push(...color.toArray());
        if (i && j) {
          const k = start + i * (sides + 1) + j;
          faces.push(k - sides - 2, k - sides - 1, k, k - sides - 2, k, k - 1);
        }
      }
    }
    // All locks survive at gameplay distance, with fewer longitudinal samples.
    const jump = braid ? 2 : 3;
    for (let i = 0; i < segments; i += jump) {
      const row = start + i * (sides + 1),
        next = start + Math.min(segments, i + jump) * (sides + 1);
      const step = sides > 5 ? 2 : 1;
      for (let j = 0; j < sides; j += step) {
        const k = Math.min(j + step, sides);
        silhouette.push(
          row + j,
          row + k,
          next + k,
          row + j,
          next + k,
          next + j,
        );
      }
    }
  }
  if (braid) {
    lock(
      [
        [0, 0.582, 0.091],
        [0, 0.495, 0.119],
        [-0.005, 0.374, 0.15],
        [-0.024, 0.21, 0.166],
      ],
      (t) => 0.023 - 0.013 * t,
      "#432318",
      32,
      10,
    );
  }
  const palette = [
    "#472516",
    "#683922",
    "#58301d",
    "#77412a",
    "#522917",
    "#804a2a",
  ];
  if (!braid) {
    // Comb the back in overlapping layers from the part to the gathered braid.
    for (let j = 0; j < 64; j++) {
      const u = (j - 31.5) / 32,
        v = Math.abs(u),
        s = Math.sign(u),
        z = Math.sqrt(1 - u * u),
        f = r() * 0.005;
      const path = [
        [0.008 * u, 0.755 - 0.02 * v, 0.002],
        [0.036 * u, 0.755 - 0.015 * v, 0.048 + 0.012 * z],
        [0.071 * u, 0.725 - 0.021 * v, 0.025 + 0.079 * z],
        [0.081 * u, 0.674 - 0.033 * v, 0.029 + 0.094 * z + f],
        [0.082 * u, 0.615 - 0.039 * v, 0.044 + 0.083 * z + f],
        [0.042 * u, 0.557 - 0.012 * v, 0.083 + 0.037 * z],
        [0.02 * u, 0.521, 0.107],
      ];
      lock(
        path,
        (t) => (0.009 + 0.005 * sin(PI * t)) * (1 - 0.61 * t ** 4),
        palette[j % 6],
        27,
        9,
      );
      if (j % 2)
        lock(
          path.map(([x, y, b]) => [x * 1.11, y + 0.006, b + 0.009]),
          (t) => 0.00056 * (1 - t * 0.73),
          palette[j % 6],
          22,
          4,
        );
    }
    for (let side of [-1, 1]) {
      // Short hairs follow the temples and escape under the wreath.
      const hairline = random(side < 0 ? 614 : 509);
      for (let j = 0; j < 34; j++) {
        const d = hairline(),
          length = 0.029 + 0.049 * hairline();
        const a = hairline() * tau;
        lock(
          Array.from({ length: 9 }, (_, i) => {
            const t = i / 8;
            return [
              side * (0.038 + 0.035 * d + 0.014 * t + 0.003 * cos(a + 5 * t)),
              0.707 - 0.035 * d - t * length,
              -0.086 +
                0.023 * d -
                0.011 * sin(PI * t) +
                0.009 * t +
                0.004 * cos(a + t * 4),
            ];
          }),
          (t) => 0.00061 - 0.00054 * t,
          palette[j % 6],
          12,
          3,
        );
      }
      for (let i = 0; i < 56; i++) {
        const v = i / 56;
        const slip = 0.002 * cos(i * 5) + 0.001 * sin(18 * i);
        lock(
          [
            [side * 0.002, 0.707 + 0.065 * sin(v * 1.83), -0.087 + 0.082 * v],
            [
              side * 0.042,
              0.725 + 0.039 * sin(v * 1.7) + slip,
              -0.087 + 0.069 * v,
            ],
            [side * 0.083, 0.675 + 0.062 * v + slip, -0.064 + 0.068 * v],
            [side * (0.094 + slip), 0.634 + 0.054 * v, -0.024 + 0.065 * v],
            [side * 0.086, 0.609 + 0.035 * v, 0.041 + 0.026 * v],
            [side * 0.043, 0.56 + 0.022 * v, 0.093],
          ],
          (t) => (0.00034 + 0.00019 * cos(i * 11)) * (1 - 0.68 * t),
          palette[i % 6],
          25,
          3,
        );
      }
      for (let j = 0; j < 44; j++) {
        const v = j / 43,
          d = 0.004 * r(),
          z = -0.091 + 0.161 * v;
        const pts = [
          [
            side * 0.001,
            0.705 + 0.067 * Math.pow(sin(0.01 + v * 2.95), 0.79),
            z,
          ],
          [side * (0.047 - 0.014 * v), 0.711 + 0.051 * sin(PI * v), z - 0.009],
          [side * (0.077 - 0.028 * v * v), 0.673 + 0.065 * v, z + 0.012],
          [
            side * (0.082 - 0.031 * v * v),
            0.637 + 0.061 * v,
            -0.022 + 0.114 * v,
          ],
          [side * (0.075 - 0.039 * v), 0.601 + 0.06 * v, 0.056 + 0.044 * v],
          [side * (0.038 - 0.026 * v), 0.553 + 0.053 * v, 0.093],
          [side * 0.012, 0.516 + 0.033 * v, 0.098],
        ];
        for (const q of pts) {
          q[0] += side * d;
          q[1] += 0.002 * r();
        }
        lock(
          pts,
          (t) => (0.009 + 0.004 * sin(t * PI)) * (1 - 0.64 * t ** 4),
          palette[j % 6],
          24,
          8,
        );
        if (j % 2 === 0)
          lock(
            pts.map(([x, y, z]) => [x * 1.115, y + 0.009, z * 1.06]),
            (t) => 0.00064 * (1 - t * 0.84),
            "#ad7146",
            20,
            4,
          );
      }
      for (let j = 0; j < 10; j++) {
        const v = j / 9;
        lock(
          [
            [side * 0.076, 0.67, -0.017],
            [side * 0.089, 0.646 + v * 0.028, 0.006],
            [side * 0.078, 0.604 + v * 0.033, 0.039 + v * 0.016],
            [side * 0.06, 0.56 + v * 0.025, 0.069 + v * 0.018],
            [side * 0.017, 0.532, 0.112],
          ],
          (t) => 0.004 + 0.008 * sin(PI * t),
          palette[j % 6],
          20,
          6,
        );
      }
      for (let j = 0; j < 14; j++) {
        const s = j / 14;
        lock(
          [
            [side * 0.063, 0.707, -0.056],
            [side * (0.073 + 0.01 * s), 0.66, -0.055],
            [side * (0.076 + 0.009 * r()), 0.616, -0.06 + 0.018 * s],
            [side * 0.07, 0.572, -0.065 + 0.028 * s],
            [side * (0.081 - 0.015 * s), 0.516, -0.029],
            [
              side * 0.074 + 0.005 * cos(5 * s),
              0.476 + 0.057 * s,
              -0.039 + 0.012 * sin(8 * s),
            ],
          ],
          (t) => (0.00053 + 0.00054 * (j % 3)) * (1 - t * 0.94),
          palette[j % 6],
          21,
          5,
        );
      }
    }
  } else {
    // Three separate sections pass over and under one another.
    for (let j = 0; j < 3; j++)
      for (let k = 0; k < 16; k++) {
        const a = k * 2.39996,
          d = 0.019 * Math.sqrt(k / 16);
        const path = Array.from({ length: 57 }, (_, i) => {
          const v = i / 56,
            t = 5.4 * PI * v + (j * tau) / 3 + 0.13 * sin(v * 9 + j);
          const taper = 1 - 0.54 * v;
          return [
            (0.032 * sin(t) + d * cos(a + v)) * taper -
              0.03 * v * v +
              0.006 * sin(7 * v),
            0.57 - 0.355 * v,
            0.093 +
              0.074 * sin(1.57 * v) +
              (0.011 * sin(2 * t) + d * sin(a + v)) * taper,
          ];
        });
        lock(
          path,
          (t) => (k === 0 ? 0.017 : k < 10 ? 0.007 : 0.0026) * (1 - t * 0.53),
          palette[k % 6],
          60,
          k === 0 ? 10 : 5,
        );
      }
    for (let i = 0; i < 25; i++) {
      const t = (tau * i) / 25;
      lock(
        [
          [-0.02, 0.219, 0.165],
          [-0.018 + 0.012 * sin(t), 0.181, 0.171 + 0.009 * cos(t)],
          [-0.029 + 0.021 * sin(t), 0.14 + 0.013 * r(), 0.177 + 0.012 * cos(t)],
          [
            -0.045 + 0.016 * sin(t),
            0.118 + 0.027 * r(),
            0.168 + 0.018 * cos(t),
          ],
        ],
        (v) => 0.006 * (1 - 0.87 * v),
        palette[i % 6],
        10,
        5,
      );
    }
  }
  // Fine, tapered fibres break up the rim of the solid locks. Give them
  // their own random stream so changing density doesn't change the hairstyle.
  const fuzz = random(braid ? 901 : 745);
  const flyaways = p.length / 3;
  // Loose curls at the nape follow their own shorter arcs.
  if (!braid)
    for (const side of [-1, 1])
      for (let j = 0; j < 42; j++) {
        const u = fuzz(),
          a = 6.28 * fuzz(),
          length = 0.105 + 0.079 * fuzz();
        lock(
          Array.from({ length: 13 }, (_, i) => {
            const v = i / 12;
            return [
              side *
                (0.079 - 0.032 * v + 0.01 * u + 0.012 * sin(8 * v + a) * v),
              0.635 - length * v,
              0.032 + 0.043 * u + 0.047 * v + 0.017 * sin(10 * v + a) * v,
            ];
          }),
          (v) => (0.00036 + 0.00045 * u) * (1 - 0.91 * v),
          palette[j % 6],
          18,
          4,
        );
      }
  for (let j = 0; j < (braid ? 120 : 164); j++) {
    const side = j % 2 ? 1 : -1;
    const a = fuzz() * tau,
      seed = fuzz(),
      spread = fuzz();
    const points = Array.from({ length: 34 }, (_, i) => {
      const t = i / 33;
      if (braid) {
        const v = t * (0.64 + 0.36 * seed);
        const theta = v * 5.4 * PI + ((j % 3) * tau) / 3;
        const taper = 1 - 0.54 * v;
        const width = 0.021 + 0.005 * spread + 0.005 * sin(9 * v + a);
        return [
          (0.031 * sin(theta) + width * cos(a + v)) * taper - 0.03 * v * v,
          0.57 - 0.355 * v,
          0.093 +
            0.074 * sin(1.57 * v) +
            (0.011 * sin(2 * theta) + width * sin(a + v)) * taper,
        ];
      }
      const theta = (0.22 + seed * 1.35) * (1 - 0.77 * t ** 4);
      const arc = 0.11 + t * (1.93 + 0.56 * spread);
      const wave = 0.006 * sin(a + 7 * t) + 0.003 * sin(18 * t + a);
      return [
        side * (0.097 + wave + 0.006 * spread) * sin(arc) * sin(theta),
        0.648 + (0.126 + wave) * cos(arc),
        0.012 + (0.125 + wave) * sin(arc) * cos(theta) + 0.014 * t ** 3,
      ];
    });
    lock(
      points,
      (t) => (0.00031 + 0.00047 * spread) * (1 - 0.91 * t ** 2),
      j % 7 ? palette[j % 6] : "#ac7650",
      braid ? 48 : 26,
      3,
    );
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(p, 3));
  geo.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  geo.setAttribute("strand", new T.Float32BufferAttribute(strands, 3));
  geo.setIndex(faces);
  geo.computeVertexNormals();
  // Shared relative targets, independent per character. The ends can trail
  // the roots without copying the whole hair mesh each frame.
  const ripple = [],
    lateral = [],
    lift = [],
    breeze = [];
  for (let i = 0; i < p.length; i += 3) {
    const x = p[i],
      y = p[i + 1],
      z = p[i + 2];
    const v = T.MathUtils.clamp((0.57 - y) / 0.46, 0, 1);
    const free = i / 3 >= flyaways;
    const weight = braid
      ? v * v
      : T.MathUtils.smoothstep(0.66 - y, 0, 0.17) * Number(z < 0);
    const looseness = free ? T.MathUtils.smoothstep(0.66 - y, 0, 0.18) : 0;
    ripple.push(
      (braid ? 0.028 * sin(v * PI) : 0.013 * looseness) * sin(26 * y + 10 * z),
      0.004 * looseness,
      0.018 * looseness,
    );
    lateral.push(weight * (braid ? 0.092 : 0.022), 0, 0);
    lift.push(0, 0.016 * weight, 0.057 * weight);
    const flutter = free ? 0.008 : 0.0015;
    breeze.push(
      flutter * sin(y * 34 + z * 28),
      flutter * sin(x * 40 + y * 26),
      flutter * cos(y * 42 + x * 60),
    );
  }
  geo.morphTargetsRelative = true;
  geo.morphAttributes.position = [lateral, lift, breeze, ripple].map(
    (values) => new T.Float32BufferAttribute(values, 3),
  );
  const mat = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.56,
    side: T.DoubleSide,
  });
  mat.defines = { USE_UV: "" };
  distanceHair.set(geo, distantIndex(geo, silhouette));
  mat.onBeforeCompile = (s) => {
    s.vertexShader =
      "attribute vec3 strand; varying vec3 flow;\n" +
      s.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
      flow=normalMatrix*strand;`,
      );
    s.fragmentShader =
      "varying vec3 flow;\n" +
      s.fragmentShader
        .replace(
          "#include <color_fragment>",
          `#include <color_fragment>
  float w=vUv.x*68.+.61*sin(vUv.y*14.);
  float strands=.21*sin(w)+.15*sin(2.3*w)+.13*cos(4.6*w);
  diffuseColor.rgb*=.92+strands*(1.-smoothstep(.3,3.9,fwidth(w)))+.08*sin(w*.48); `,
        )
        .replace(
          "#include <opaque_fragment>",
          `
      vec3 eyeRay=normalize(vViewPosition);
      vec3 ray=normalize(mat3(viewMatrix)*vec3(17.,14.,-15.));
      vec3 h=normalize(ray+eyeRay);
      float alongHair=dot(normalize(flow),h);
      float sheen=exp(-52.*pow(abs(alongHair-.11),2.))+.35*exp(-24.*pow(abs(alongHair+.23),2.));
      float rim=pow(1.-abs(dot(normal,eyeRay)),3.);
      float lit=smoothstep(-.28,.75,dot(ray,normal));
      outgoingLight+=(.066*sheen*lit+.036*rim)*vec3(1.,.64,.37)*(.95+strands);
      #include <opaque_fragment>`,
        );
  };
  const hair = new T.Mesh(geo, mat);
  hair.castShadow = hair.receiveShadow = true;
  return hair;
}

export function portrait(torso, crown) {
  const pivot = new T.Group(),
    head = new T.Group(),
    face = template.clone(),
    detail = builder();
  pivot.position.set(0, 0.526, 0.006);
  head.position.copy(pivot.position).negate();
  pivot.position.y -= 0.012;
  const comb = cap.clone();
  head.add(face, comb);
  pivot.add(head);
  torso.add(pivot);
  const a = detail.add;
  a("ball", "#472718", 0, 0.661, 0.013, 0.083, 0.108, 0.107);
  a("ball", "#4b2817", 0, 0.599, 0.064, 0.061, 0.065, 0.055);
  const r = random(227);
  for (let i = 0; i < 35; i++) {
    const t = (i * tau) / 35,
      x = (0.092 + 0.002 * cos(11 * t)) * sin(t),
      y = 0.694 - 0.02 * cos(t) + 0.006 * sin(t * 5) + 0.003 * sin(17 * t),
      z = 0.016 + 0.13 * cos(t);
    a("petal", "#537435", x, y, z, 0.008, 0.021, 0.006, 0, t, 0.96);
    const size = 0.003 + 0.007 * r();
    for (let j = 0; j < 6; j++) {
      const v = (j * tau) / 6 + i;
      a(
        "petal",
        i % 3 ? crown : "#fff3de",
        x + 0.009 * sin(t) + size * cos(t) * sin(v),
        y + size * cos(v),
        z + 0.009 * cos(t) - size * sin(t) * sin(v),
        size * 0.8,
        size * 1.15,
        size * 0.56,
        -0.43,
        t,
        -v,
      );
    }
    a(
      "ball",
      "#e3ae43",
      x + 0.011 * sin(t),
      y,
      z + 0.011 * cos(t),
      size * 0.49,
    );
  }
  for (let side of [-1, 1])
    a("brass", "#e7b364", side * 0.082, 0.595, -0.008, 0.004, 0.008, 0.004);
  head.add(detail.build());
  const braid = new T.Group(),
    tail = plait.clone(),
    tie = builder();
  braid.position.set(0, 0.57, 0.093);
  tail.position.copy(braid.position).negate();
  braid.position.y -= 0.012;
  tie.add("rod", "#6f3925", -0.019, 0.205, 0.168, 0.021, 0.014, 0.021);
  braid.add(tail);
  const tieOffset = tie.build();
  tail.add(tieOffset);
  torso.add(braid);
  const highlights = [];
  for (const side of [-1, 1]) {
    const glint = new T.Mesh(spark, catchlight);
    highlights.push(glint);
    glint.position.set(side * 0.032 - 0.002, 0.6375, -0.104);
    head.add(glint);
  }
  const eyes = face.getObjectByName("high-poly");
  const shapes = [];
  face.traverse((m) => {
    if (m.morphTargetDictionary?.blink !== undefined) shapes.push(m);
  });
  let previous,
    swing = 0,
    velocity = 0,
    drift = 0,
    lift = 0;
  return function move(
    time,
    stride,
    phase,
    lean,
    steer,
    ride,
    sip,
    plant,
    wave,
    distant,
  ) {
    comb.geometry = distant ? distanceHair.get(cap.geometry) : cap.geometry;
    tail.geometry = distant ? distanceHair.get(plait.geometry) : plait.geometry;
    const t = (time + 0.108 * sin(time * 0.71)) % 4.87,
      b = Math.max(
        0,
        1 - Math.abs(t - 2.86) / 0.106,
        1 - Math.abs(t - 4.68) / 0.089,
      );
    const glance =
      0.049 * Math.tanh(5 * sin(time * 1.72 + 0.47 * sin(time))) +
      0.034 * sin(time * 0.59) -
      steer * 0.135;
    const focus =
      -0.02 +
      0.017 * Math.tanh(6 * cos(time * 1.32)) -
      0.1 * plant -
      0.049 * sip;
    if (eyes) {
      eyes.morphTargetInfluences[0] = glance;
      eyes.morphTargetInfluences[1] = focus;
    }
    for (const [i, g] of highlights.entries()) {
      g.visible = b < 0.32;
      g.position.x = (i ? 1 : -1) * 0.032 - 0.002 + glance * 0.01;
      g.position.y = 0.6375 + focus * 0.012;
    }
    for (const m of shapes) {
      const dict = m.morphTargetDictionary;
      const rest = 0.096 + 0.024 * sin(time * 0.84) + 0.047 * stride;
      m.morphTargetInfluences[dict.blink] =
        rest + (1 - rest) * T.MathUtils.smoothstep(b, 0, 0.91);
      m.morphTargetInfluences[dict.smile] =
        0.53 +
        0.14 * sin(time * 1.24) +
        0.084 * cos(0.46 * time) +
        wave * 0.24 -
        0.22 * sip;
    }
    pivot.rotation.set(
      (ride ? 0.142 : -0.025) -
        0.019 * stride * cos(phase * 2 - 0.37) +
        0.025 * sin(time * 1.71) -
        0.12 * plant +
        0.077 * sip,
      -0.45 * glance +
        0.08 * sin(time * 0.81) +
        0.062 * sin(0.51 * time) +
        0.49 * steer -
        0.054 * stride * sin(phase - 0.26),
      0.026 * sin(time * 0.92) +
        0.019 * stride * sin(phase + 0.48) -
        lean * 0.21,
      "YXZ",
    );
    const dt = T.MathUtils.clamp(time - (previous ?? time), 0, 0.15);
    previous = time;
    const gust =
      0.51 * sin(time * 1.7) + 0.32 * sin(time * 3.6) + 0.17 * cos(time * 5.4);
    const target = 0.38 * stride * sin(phase - 0.42) + lean * 1.6 + 0.21 * gust;
    for (let left = dt; left > 0; left -= 1 / 90) {
      const h = Math.min(left, 1 / 90);
      velocity += ((target - swing) * 107 - velocity * 10) * h;
      swing += h * velocity;
      drift += (swing - drift) * h * 8;
      lift += (stride * (ride ? 0.81 : 0.31) - lift) * h * 6;
    }
    braid.rotation.z = 0.137 * swing + 0.03 * gust - 0.12 * pivot.rotation.y;
    braid.rotation.x = -0.056 * lift + 0.019 * cos(time * 2.5);
    braid.position.x = 0.063 * pivot.rotation.y - 0.024 * pivot.rotation.z;
    tail.morphTargetInfluences[3] =
      0.33 * gust + 0.32 * drift - 0.063 * velocity;
    comb.morphTargetInfluences[3] =
      0.43 * sin(3.13 * time) + 0.29 * swing + 0.44 * lift;
    const bend = 0.64 * drift - 0.042 * velocity;
    tail.morphTargetInfluences.splice(0, 3, bend, lift + 0.09 * gust, gust);
    comb.morphTargetInfluences.splice(
      0,
      3,
      0.47 * swing + 0.4 * gust,
      0.21 * lift,
      0.48 * gust,
    );
    tieOffset.position.set(
      0.63 * 0.092 * bend +
        0.028 *
          sin(0.795 * PI) *
          sin(26 * 0.205 + 10 * 0.168) *
          tail.morphTargetInfluences[3],
      0.01 * lift,
      0.036 * (lift + 0.09 * gust),
    );
  };
}
