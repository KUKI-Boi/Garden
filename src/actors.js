import { portrait } from "./portrait";
import { specimen } from "./specimens";
import { builder, PI, sin, cos, tau } from "./models";
import flowers from "./data/flowers.json";
import * as T from "three";
import { updateIndexedNormals } from "./renderMath";

// Revolved tailoring profiles, with a little fullness around the seams.
function profile(parent, color, points, depth = 1, folds = 0) {
  const fabric = folds >= 0.02 && folds < 0.059;
  const sleeve = fabric && points[0][0] < 0 && points.at(-1)[0] > 0;
  const coords = points.map(([y, r]) => new T.Vector3(r, y, 0));
  const pattern = fabric
    ? new T.CatmullRomCurve3(coords).getPoints(43)
    : coords;
  const geometry = new T.LatheGeometry(
    pattern.map((v) => new T.Vector2(v.x, v.y)),
    folds > 0.05 ? 96 : 64,
  );
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const angle = Math.atan2(p.getX(i), p.getZ(i));
    const y = p.getY(i);
    const crease = fabric
      ? 0.68 * sin(69 * y + 3 * sin(2 * angle + y * 4)) +
        0.42 * sin(121 * y + angle * 3) +
        0.36 * cos(11 * angle + 23 * y)
      : 0;
    const pleat = sin(13 * angle + y * 5) + 0.34 * sin(21 * angle + 2);
    let puff = 1 + folds * (pleat + crease);
    if (sleeve) {
      // Gather the fabric above the cuff and on the inside of the elbow.
      // Broad diagonal compression folds leave the shoulder cap smooth.
      const upper = points[0][0] < -0.3;
      const bend = upper ? -0.24 : -0.047;
      const pressure = Math.exp(-(((y - bend) / 0.079) ** 2));
      const cuff = upper ? 0 : Math.exp(-(((y + 0.153) / 0.039) ** 2));
      const compression = pressure * (0.72 - 0.39 * cos(angle)) + cuff;
      const bias = 93 * y + 2.7 * sin(angle + 5 * y) + 0.74 * sin(3 * angle);
      puff =
        1 +
        0.008 * pleat +
        0.013 * crease +
        compression * (0.04 + 0.069 * sin(bias) + 0.029 * cos(bias * 1.77));
    }
    if (fabric) geometry.attributes.uv.setY(i, y);
    p.setX(i, p.getX(i) * puff);
    p.setZ(
      i,
      p.getZ(i) * puff * depth -
        (fabric && y > 0.12
          ? 0.023 * Math.exp(-(((y - 0.32) / 0.094) ** 2))
          : 0),
    );
  }
  geometry.computeVertexNormals();
  const mesh = new T.Mesh(
    geometry,
    folds
      ? new T.MeshPhysicalMaterial({
          color,
          side: T.DoubleSide,
          roughness: 0.84,
          sheenColor: 0xffe8ce,
          sheenRoughness: 0.78,
        })
      : new T.MeshStandardMaterial({
          color,
          side: T.DoubleSide,
          roughness: 0.8,
        }),
  );
  if (folds) {
    mesh.material.sheen = 0.25;
    mesh.material.defines = { USE_UV: "" };
    mesh.material.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader.replace(
        "#include <color_fragment>",
        `#include <color_fragment>
      float thread=vUv.x*156.;
      float stitch=vUv.y*182.+.94*abs(fract(thread)-.5);
      float lod=1.-smoothstep(.13,.95,fwidth(thread)*.62);
      float cable=sin(6.283*thread+.46*cos(4.*stitch));
      float row=cos(6.283*stitch);
      float highlight=.065*cable+.13*row-.089*pow(.5+.5*cable,8.);
      vec3 fleck=vec3(1.+.041*cos(vUv.y*46.),1.+.018*sin(vUv.y*96.),1.-.026*cos(vUv.y*47.));
      diffuseColor.rgb*=fleck*(.962+.023*sin(137.*vUv.x)+lod*highlight);`,
      );
    };
  }
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

export function gardener(ride, user) {
  const body = new T.Group(),
    torso = new T.Group();
  const skin = "#d79b78",
    linen = user?.outfit || "#f2e9d5",
    denim = "#e6d8c5",
    boot = "#b58c62";
  const legs = [],
    arms = [];
  torso.position.set(0, 0.89, ride ? 0.085 : 0);
  torso.rotation.x = ride ? -0.21 : 0;
  body.add(torso);
  profile(
    torso,
    denim,
    [
      [-0.112, 0.06],
      [-0.07, 0.138],
      [0, 0.139],
      [0.09, 0.147],
      [0.146, 0.13],
    ],
    0.8,
    0.009,
  );
  const sweater = profile(
    torso,
    linen,
    [
      [0.092, 0.14],
      [0.114, 0.147],
      [0.126, 0.145],
      [0.142, 0.151],
      [0.161, 0.163],
      [0.179, 0.157],
      [0.23, 0.15],
      [0.292, 0.157],
      [0.337, 0.162],
      [0.372, 0.158],
      [0.401, 0.17],
      [0.418, 0.152],
      [0.434, 0.13],
      [0.447, 0.092],
      [0.452, 0.069],
      [0.443, 0.024],
    ],
    0.744,
    0.023,
  );
  const knit = sweater.geometry.attributes.position;
  // Decompose the three travelling creases into sine/cosine pairs. Compute
  // positions and smooth normals once, then animate only seven weights.
  const clothShape = sweater.geometry;
  const normals = clothShape.attributes.normal;
  const shapes = Array.from(
    { length: 7 },
    () => new Float32Array(knit.count * 3),
  );
  for (let i = 0; i < knit.count; i++) {
    const x = knit.getX(i),
      y = knit.getY(i),
      z = knit.getZ(i),
      k = i * 3;
    const f = Math.max(0, sin((PI * (y - 0.105)) / 0.334));
    shapes[0][k] = x * f * 0.018;
    shapes[0][k + 2] = z * f * 0.041;
    for (let j = 0; j < 2; j++) {
      const shift = j * PI * 0.5;
      const a = f * 0.028 * sin(63 * y + 12 * x + shift),
        b = f * 0.018 * cos(119 * y + 23 * x + shift);
      shapes[1 + j][k] = x * a;
      shapes[1 + j][k + 2] = z * a;
      shapes[3 + j][k] = x * b;
      shapes[3 + j][k + 2] = z * b;
      shapes[5 + j][k + 1] = f * 0.006 * sin(x * 17 + shift);
    }
  }
  const scratch = new T.BufferGeometry();
  scratch.setIndex(clothShape.index);
  scratch.setAttribute("position", knit.clone());
  clothShape.morphTargetsRelative = true;
  clothShape.morphAttributes.position = shapes.map(
    (v) => new T.BufferAttribute(v, 3),
  );
  clothShape.morphAttributes.normal = shapes.map((v) => {
    const pos = scratch.attributes.position.array;
    for (let i = 0; i < v.length; i++) pos[i] = knit.array[i] + v[i];
    scratch.computeVertexNormals();
    const n = scratch.attributes.normal.clone();
    for (let i = 0; i < v.length; i++) n.array[i] -= normals.array[i];
    return n;
  });
  sweater.updateMorphTargets();
  // Ribbed hem and a rolled neckline.
  profile(
    torso,
    linen,
    [
      [0.085, 0.147],
      [0.091, 0.153],
      [0.119, 0.152],
      [0.124, 0.146],
    ],
    0.8,
    0.025,
  );
  profile(
    torso,
    linen,
    [
      [0.438, 0.087],
      [0.447, 0.091],
      [0.464, 0.079],
      [0.469, 0.071],
      [0.465, 0.055],
      [0.456, 0.046],
    ],
    0.86,
    0.022,
  );
  const moveHead = portrait(torso, user?.crown || "#ed9fa6");
  for (const side of [-1, 1]) {
    const upper = new T.Group(),
      lower = new T.Group(),
      shoe = new T.Group();
    upper.position.set(side * (ride ? 0.153 : 0.095), 0.865, ride ? 0.085 : 0);
    lower.position.y = -0.395;
    shoe.position.y = -0.394;
    body.add(upper);
    upper.add(lower);
    lower.add(shoe);
    if (!ride)
      profile(
        upper,
        denim,
        [
          [-0.413, 0.056],
          [-0.359, 0.062],
          [-0.321, 0.068],
          [-0.12, 0.091],
          [-0.052, 0.093],
          [0, 0.083],
          [0.08, 0.047],
        ],
        1.14,
        0.012,
      );
    profile(
      lower,
      denim,
      [
        [-0.33, 0.048],
        [-0.21, 0.057],
        [-0.107, 0.068],
        [-0.045, 0.06],
        [0, 0.06],
        [0.06, 0.049],
      ],
      1.05,
      0.018,
    );
    profile(
      lower,
      boot,
      [
        [-0.411, 0.048],
        [-0.383, 0.052],
        [-0.35, 0.048],
        [-0.307, 0.049],
        [-0.298, 0.054],
        [-0.287, 0.053],
        [-0.279, 0.048],
      ],
      1.06,
      0.01,
    );
    profile(
      lower,
      "#f3e5c7",
      [
        [-0.285, 0.052],
        [-0.274, 0.054],
        [-0.25, 0.055],
        [-0.231, 0.059],
        [-0.221, 0.056],
      ],
      1.13,
      0.028,
    );
    const shoes = builder();
    shoes.add("ball", boot, 0, -0.025, -0.05, 0.054, 0.049, 0.119);
    shoes.add("ball", boot, 0, 0.001, -0.031, 0.052, 0.057, 0.082);
    shoes.add("ball", "#573d2b", 0, -0.064, -0.045, 0.057, 0.013, 0.126);
    shoes.add("box", "#513121", 0, -0.068, 0.024, 0.084, 0.026, 0.065);
    for (let j = 0; j < 5; j++)
      for (const s of [-1, 1]) {
        const y = 0.014 + j * 0.016,
          z = -0.091 + j * 0.01;
        shoes.add("brass", "#a98149", s * 0.025, y, z, 0.005);
        shoes.line(
          "#ebcea4",
          [s * 0.024, y, z - 0.004],
          [-s * 0.024, y + 0.013, z + 0.006],
          0.0028,
        );
      }
    shoe.add(shoes.build());
    legs.push({ upper, lower, shoe });
    const sleeve = new T.Group();
    sleeve.position.set(side * 0.158, 0.37, 0);
    sleeve.rotation.z = side * (ride ? 0.47 : 0.15);
    profile(
      sleeve,
      linen,
      [
        [-0.336, 0.017],
        [-0.32, 0.044],
        [-0.285, 0.063],
        [-0.265, 0.061],
        [-0.258, 0.056],
        [-0.18, 0.056],
        [-0.064, 0.064],
        [-0.025, 0.069],
        [0.008, 0.066],
        [0.035, 0.049],
        [0.054, 0.008],
      ],
      1,
      0.04,
    );
    const forearm = new T.Group();
    profile(
      forearm,
      linen,
      [
        [-0.244, 0.03],
        [-0.234, 0.039],
        [-0.204, 0.041],
        [-0.195, 0.039],
        [-0.185, 0.051],
        [-0.18, 0.056],
        [-0.12, 0.059],
        [0, 0.053],
        [0.028, 0.032],
      ],
      1,
      0.025,
    );
    const hand = builder();
    hand.add("ball", skin, 0, -0.252, 0, 0.038, 0.049, 0.029);
    for (let digit = 0; digit < 4; digit++) {
      const x = (digit - 1.5) * 0.0175;
      hand.add(
        "ball",
        skin,
        x,
        ride ? -0.282 : -0.291,
        ride ? 0.02 : 0.006,
        0.0097,
        0.036 - 0.004 * Math.abs(digit - 1),
        0.011,
        ride ? -0.91 : -0.21,
      );
    }
    hand.add(
      "ball",
      skin,
      -side * 0.034,
      -0.27,
      -0.009,
      0.014,
      0.029,
      0.016,
      0.21,
      0,
      -side * 0.46,
    );
    if (ride)
      for (let i = 0; i < 4; i++)
        hand.add(
          "ball",
          skin,
          (i - 1.5) * 0.0175,
          -0.291,
          0.041,
          0.0095,
          0.013,
          0.016,
          0.61,
        );
    forearm.add(hand.build());
    forearm.position.y = -0.283;
    sleeve.add(forearm);
    torso.add(sleeve);
    arms.push({ sleeve, forearm });
  }
  const skirt = profile(
    body,
    "#f5e4d0",
    Array.from({ length: 27 }, (_, i) => {
      const v = 1 - i / 26;
      return [1.006 - 0.68 * v, 0.147 + 0.16 * Math.pow(v, 0.59)];
    }),
    1,
    0.059,
  );
  const cloth = skirt.geometry.attributes.position,
    base = cloth.array.slice();
  const angles = Float32Array.from({ length: cloth.count }, (_, i) =>
    Math.atan2(base[3 * i], base[3 * i + 2]),
  );
  const influence = Float32Array.from({ length: cloth.count }, (_, i) =>
    Math.tanh(base[3 * i] * 14),
  );
  // Every meridian has the same hem-to-waist coordinates. Calculate the
  // moving bands once per row, then reuse them around the full skirt.
  const rows = skirt.geometry.parameters.points.length;
  const bands = Array.from({ length: rows }, (_, j) => {
    const v = T.MathUtils.clamp((1.006 - base[j * 3 + 1]) / 0.68, 0, 1);
    const b = 7.999 * v;
    return {
      v,
      lo: Math.floor(b),
      hi: Math.ceil(b),
      u: b % 1,
      flare: sin(v * PI * 0.85),
      dx: 0,
      dz: 0,
      bias: 0,
      knee: 0,
    };
  });
  const folds = Float32Array.from(
    angles,
    (a, i) => a + 0.035 * sin(3 * a + 5 * bands[i % rows].v),
  );
  // The cloth equations are sums of a fixed vertex phase and a moving
  // time/row phase. Precompute the former, keeping the very same folds and
  // gusts while replacing thousands of per-frame trigonometric evaluations.
  const waves = new Float64Array(cloth.count * 16);
  for (let i = 0; i < cloth.count; i++) {
    const v = bands[i % rows].v,
      a = angles[i],
      x = base[i * 3],
      z = base[i * 3 + 2];
    const phases = [
      5 * a - 6 * v,
      9 * a - 7 * v,
      12 * folds[i] + 4 * v,
      23 * folds[i] - 5 * v,
      16 * a + 7 * v,
      17 * x + 6 * z,
      24 * x,
      8 * x,
    ];
    for (let k = 0; k < phases.length; k++) {
      waves[i * 16 + 2 * k] = sin(phases[k]);
      waves[i * 16 + 2 * k + 1] = cos(phases[k]);
    }
  }
  cloth.setUsage(T.DynamicDrawUsage);
  skirt.geometry.attributes.normal.setUsage(T.DynamicDrawUsage);
  skirt.material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <color_fragment>",
      `#include <color_fragment>
    vec2 st=vUv*vec2(23.,11.);
    st.x+=.5*floor(st.y);
    vec2 d=fract(st)-.5;
    float variation=sin(127.4*floor(st.x)+36.1*floor(st.y));
    d+=vec2(.09*variation,.085*cos(135.*variation));
    d=mat2(cos(variation),-sin(variation),sin(variation),cos(variation))*d;
    float r=length(d);
    float bloom=.122+.035*cos(5.*atan(d.y,d.x));
    diffuseColor.rgb*=mix(vec3(1.),mix(vec3(.79,.38,.33),vec3(.64,.54,.79),smoothstep(.15,.6,variation)),.72*(1.-smoothstep(bloom-.025,bloom+.025,r)));
    if(length((d-vec2(.14,-.13))*vec2(.6,1.4))<.075)diffuseColor.rgb*=vec3(.55,.63,.38);
    if(length((d+vec2(.09,.17))*vec2(.83,1.52))<.066)diffuseColor.rgb*=vec3(.54,.66,.48);
    float weave=1.-smoothstep(.001,.006,fwidth(vUv.y));
    diffuseColor.rgb*=.985+weave*(.014*cos(vUv.y*1250.)+.021*sin(vUv.x*2120.));
    float thread=abs(vUv.y-.027);
    diffuseColor.rgb*=1.-.16*(1.-smoothstep(.001,.003+fwidth(vUv.y),thread))*(.6+.4*sin(vUv.x*880.));
    if(vUv.y<.021)diffuseColor.rgb*=.91;
    `,
    );
  };
  skirt.material.defines = { USE_UV: "" };
  const down = new T.Vector3(0, -1, 0),
    axis = new T.Vector3(0, 1, 0);

  const hand = new T.Group(),
    cupAnchor = new T.Group();
  for (const [i, grip] of [hand, cupAnchor].entries()) {
    arms[i].forearm.add(grip);
    grip.position.y = -0.266;
  }
  const china = builder();
  china.add("taper", "#fff3dc", -0.068, 0, 0, 0.063, 0.083, 0.063, PI);
  china.add("ring", "#c48f41", -0.068, 0.041, 0, 0.063, 0.063, 0.033, PI / 2);
  china.add("rod", "#7b411d", -0.068, 0.04, 0, 0.061, 0.005, 0.061);
  china.add("ring", "#fff3dc", 0.001, 0, 0, 0.026, 0.026, 0.055);
  const cup = china.build();
  cupAnchor.add(cup);
  cup.visible = false;
  function solveArm(sleeve, forearm, reach) {
    const elbow = reach.clone().multiplyScalar(0.52);
    const unit = reach.clone().normalize();
    const normal = down
      .clone()
      .addScaledVector(unit, -down.dot(unit))
      .normalize();
    elbow.addScaledVector(
      normal,
      Math.sqrt(Math.max(0.0001, 0.283 ** 2 - elbow.lengthSq())),
    );
    sleeve.quaternion.setFromUnitVectors(down, elbow.clone().normalize());
    forearm.position
      .copy(elbow)
      .applyQuaternion(sleeve.quaternion.clone().invert());
    const fore = reach
      .sub(elbow)
      .applyQuaternion(sleeve.quaternion.clone().invert());
    forearm.scale.y = fore.length() / 0.266;
    forearm.quaternion.setFromUnitVectors(down, fore.normalize());
  }
  // The waist follows the hips, then each band of the cloth follows the
  // previous one with a damped spring. Integrate short steps on slow devices.
  const panels = Array.from({ length: 9 }, () => ({
    x: 0,
    z: 0,
    vx: 0,
    vz: 0,
  }));
  let lastTime;
  function animate(phase, stride, steer = 0, lean = 0, support = 0, pose = {}) {
    const { sit = false, plant = 0, time = 0, wave = 0, held = false } = pose;
    const sip = sit ? Math.pow(0.5 + 0.5 * cos(time * 1.55), 3) : 0;
    cup.visible = sit;
    torso.rotation.x = ride
      ? -0.21 + 0.018 * stride * sin(phase * 2)
      : sit
        ? 0.105 - 0.17 * sip
        : -1.07 * plant - 0.044 * stride;
    torso.position.y = 0.89 + 0.003 * sin(time * 2.7);
    const step = sin(phase),
      breath = sin(time * 2.45);
    const gait = sit || plant ? 0 : stride;
    const sway = ride ? 0.011 * step : 0.024 * cos(phase - 0.17);
    torso.position.x = sway * gait + 0.0038 * sin(time * 1.05) * (1 - gait);
    for (let j = 0; j < 2; j++) {
      const side = j ? 1 : -1;
      const shoulder = arms[j].sleeve.position;
      shoulder.y =
        0.37 + side * gait * 0.009 * cos(phase + 0.33) + 0.0025 * breath;
      shoulder.z =
        side * (ride ? -0.012 * steer : 0.017 * gait * sin(phase - 0.14));
      if (!ride)
        legs[j].upper.position.x =
          side * 0.095 + 0.014 * gait * cos(phase - 0.17);
    }
    torso.rotation.z = ride
      ? -0.33 * lean + 0.032 * gait * step
      : -0.038 * gait * cos(phase - 0.25) + 0.009 * sin(time * 1.62);
    torso.rotation.y = ride
      ? 0.044 * step * gait + 0.072 * steer
      : 0.126 * gait * step + 0.022 * sin(time * 1.37);
    torso.position.y += (ride ? 0.006 : 0.016) * gait * cos(2 * phase + 0.43);
    torso.rotation.x += 0.008 * breath - 0.015 * gait * cos(2 * phase - 0.22);
    const dt = T.MathUtils.clamp(time - (lastTime ?? time), 0, 0.16);
    lastTime = time;
    for (let left = dt; left > 0; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120);
      panels[0].x = torso.position.x - 0.112 * lean + 0.016 * sin(time * 1.72);
      panels[0].z = gait * (ride ? 0.065 : 0.036) + 0.013 * cos(time * 2.17);
      for (let j = 1; j < panels.length; j++) {
        const q = panels[j],
          above = panels[j - 1];
        q.vx += ((above.x - q.x) * 800 - 42 * q.vx) * h;
        q.vz += ((above.z - q.z) * 650 - 39 * q.vz) * h;
        q.x += h * q.vx;
        q.z += h * q.vz;
      }
    }
    const weights = sweater.morphTargetInfluences;
    weights[0] = breath;
    weights[1] = cos(2 * step * gait + breath);
    weights[2] = sin(2 * step * gait + breath);
    weights[3] = cos(time * 1.5);
    weights[4] = sin(time * 1.5);
    weights[5] = cos(step * gait + time * 1.2);
    weights[6] = sin(step * gait + time * 1.2);
    moveHead(
      time,
      stride,
      phase,
      lean,
      steer,
      ride,
      sip,
      plant,
      wave,
      pose.distant,
    );
    for (const row of bands) {
      const { v, lo, hi, u } = row;
      row.dx = T.MathUtils.lerp(panels[lo].x, panels[hi].x, u);
      row.dz = T.MathUtils.lerp(panels[lo].z, panels[hi].z, u);
      row.bias = 0.108 * v * stride * sin(phase - 1.6 * v) + 0.19 * v * row.dx;
      row.knee = sin(phase - 0.31 * v);
      row.s12 = sin(12 * row.bias);
      row.c12 = cos(12 * row.bias);
      row.s23 = sin(23 * row.bias);
      row.c23 = cos(23 * row.bias);
    }
    const g1s = sin(time * 3.9),
      g1c = cos(time * 3.9),
      g2s = sin(time * 5.1),
      g2c = cos(time * 5.1),
      ps = sin(2 * step),
      pc = cos(2 * step),
      f1s = sin(time * 2.8),
      f1c = cos(time * 2.8),
      f2s = sin(time * 1.91),
      f2c = cos(time * 1.91),
      ks = sin(phase),
      kc = cos(phase),
      walkDrop = 0.015 * stride * cos(phase * 2);
    for (let i = 0; i < cloth.count; i++) {
      const row = bands[i % rows];
      const { v, dx, dz, bias, flare } = row;
      const x = base[i * 3],
        y = base[i * 3 + 1],
        z = base[i * 3 + 2];
      if (sit) {
        const h = Math.max(
          -0.154,
          0.116 -
            0.11 * v -
            0.64 * z * Math.sin(PI * v * 0.89) +
            0.038 * Math.sin(v * PI),
        );
        cloth.setXYZ(i, x * 1.23, 0.889 + h, -0.59 * v + z * (1 - 0.88 * v));
        continue;
      }
      const w = i * 16;
      const gust =
        waves[w] * g1c +
        waves[w + 1] * g1s +
        0.51 * (waves[w + 3] * g2c - waves[w + 2] * g2s);
      // Shear the bias of the cloth around each advancing knee.
      const pleats =
        0.046 * v * (waves[w + 4] * row.c12 + waves[w + 5] * row.s12) +
        0.021 * v * (waves[w + 6] * row.c23 + waves[w + 7] * row.s23) +
        v * (0.044 + 0.075 * stride) * gust +
        0.04 * v * (waves[w + 8] * pc + waves[w + 9] * ps);
      const knee = row.knee * influence[i];
      const flutter =
        v *
        v *
        (0.011 * (waves[w + 10] * f1c + waves[w + 11] * f1s) +
          0.007 * (waves[w + 13] * f2c + waves[w + 12] * f2s));
      if (plant) {
        const fall = Math.max(0, v - 0.62) * plant;
        cloth.setXYZ(
          i,
          x * (1 + 0.17 * plant),
          y + fall * 0.43,
          z - 0.31 * plant * Math.sin(v * PI * 0.76),
        );
        continue;
      }
      const front = Math.max(0, -z * 4);
      cloth.setXYZ(
        i,
        x * (1 + pleats + (ride ? 0.18 : 0) * flare) +
          z * bias +
          dx * v +
          torso.position.x * (1 - v) +
          flutter,
        y +
          v * v * (0.008 + 0.013 * stride) * gust +
          (ride ? v * (0.086 - 0.14 * z + 0.047 * front * knee) : v * walkDrop),
        z * (1 + pleats) -
          x * bias +
          (ride
            ? 0.085 -
              0.125 * flare -
              0.13 * front * flare +
              0.074 * flare * Math.max(0, z * 5) +
              0.052 * knee * v
            : 0.092 * stride * knee * v) +
          0.022 * stride * v * (waves[w + 14] * kc + waves[w + 15] * ks) +
          flutter +
          dz * v * v,
      );
    }
    legs.forEach(({ upper, lower, shoe }, i) => {
      const t = phase + i * PI;
      // Solve the two-link leg from hip to pedal, keeping each sole level.
      if (ride) {
        const footDown = i === 0 ? support : 0;
        // Reach a little outside the crank to support the bike at rest.
        upper.position.x = (i ? 1 : -1) * 0.177 - 0.114 * footDown;
        upper.position.y = 0.865 - 0.048 * footDown;
        const forward = T.MathUtils.lerp(
            0.151 - 0.135 * sin(t),
            0.025,
            footDown,
          ),
          drop = T.MathUtils.lerp(
            0.938 - (0.35 + 0.135 * cos(t) + 0.099),
            0.788,
            footDown,
          );
        const bend = Math.acos(Math.min(1, Math.hypot(forward, drop) / 0.789));
        upper.rotation.x = Math.atan2(forward, drop) + bend;
        lower.rotation.x = -2 * bend;
        const { sleeve, forearm } = arms[i];
        const side = i ? 1 : -1;
        const reach = new T.Vector3(
          side * 0.295,
          1.11 - 0.073,
          0.1,
        ).applyAxisAngle(axis, steer);
        reach.z -= 0.56;
        reach
          .sub(torso.position)
          .applyQuaternion(torso.quaternion.clone().invert())
          .sub(sleeve.position);
        solveArm(sleeve, forearm, reach);
      } else {
        // Keep the supporting foot planted through the stance half of each step.
        const swing = Math.max(0, cos(t));
        const progress = Math.asin(sin(t));
        const offset = stride * (progress / 4.52 + 0.04 * sin(2 * t) * swing);
        const hipLift = -0.077 * stride * Math.sin(t) ** 2;
        const drop =
          0.787 + hipLift - 0.098 * stride * swing * (1 + 0.35 * sin(t));
        const bend = Math.acos(Math.min(1, Math.hypot(offset, drop) / 0.789));
        upper.rotation.x = Math.atan2(offset, drop) + bend;
        lower.rotation.x = -2 * bend;
        arms[i].sleeve.rotation.x =
          (-0.318 * sin(t - 0.21) + 0.037 * sin(2 * t + 0.1) + 0.055) * stride +
          0.06 +
          0.023 * cos(time * 1.5);
      }
      if (!ride) {
        const { sleeve, forearm } = arms[i],
          side = i ? 1 : -1;
        sleeve.rotation.z =
          side * (0.146 + 0.026 * gait * cos(t - 0.23) + 0.012 * breath);
        sleeve.rotation.y = side * (0.052 + 0.079 * gait * sin(t - 0.45));
        forearm.rotation.set(0.21 + (0.1 - 0.095 * sin(t - 0.48)) * gait, 0, 0);
        forearm.scale.y = 1;
        forearm.position.set(0, -0.283, 0);
        if (sit) {
          upper.rotation.x = 1.91;
          lower.rotation.x = -0.81;
          sleeve.rotation.x = i ? 0.45 + 0.47 * sip : 0.83;
          forearm.rotation.x = i ? 1.45 + 1.14 * sip : 0.82;
          sleeve.rotation.z = side * (i ? 0.08 : 0.25);
          forearm.rotation.z = i ? -0.32 : 0;
          if (i)
            solveArm(
              sleeve,
              forearm,
              new T.Vector3(
                -0.052 - 0.049 * sip,
                -0.212 + 0.354 * sip,
                -0.368 + 0.167 * sip,
              ),
            );
          else solveArm(sleeve, forearm, new T.Vector3(0.012, -0.19, -0.373));
        } else if (plant) {
          upper.rotation.x = plant * 1.19;
          lower.rotation.x = -plant * 2.16;
          sleeve.rotation.x = plant * (i ? 1.48 : 1.03);
        }
        if (!i && held) {
          sleeve.rotation.z = -0.375;
          sleeve.rotation.x = 0.38;
          forearm.rotation.x = 1.18;
        }
        if (i && wave) {
          sleeve.rotation.z = 0.15 + wave * 1.49;
          forearm.rotation.z = wave * (1.51 + sin(time * 14) * 0.38);
        }
      }
      shoe.rotation.x =
        -upper.rotation.x -
        lower.rotation.x +
        gait * (ride ? 0.088 * sin(t) : 0.21 * Math.max(0, cos(t)) * sin(t));
    });

    // Drape each side over the actual thigh and shin after solving the stride.
    // Blend the contact band so the folds continue smoothly past the knee.
    if (ride) {
      // A raised pedal can put the thigh nearly horizontal. Fit a rounded
      // envelope around the knee instead of extrapolating the thigh's slope.
      for (const { upper, lower } of legs) {
        const kneeY = upper.position.y - 0.395 * cos(upper.rotation.x);
        const kneeZ = upper.position.z - 0.395 * sin(upper.rotation.x);
        const shin = Math.tan(upper.rotation.x + lower.rotation.x);
        const side = Math.sign(upper.position.x);
        for (let i = 0; i < cloth.count; i++) {
          const y = cloth.getY(i),
            dy = y - kneeY;
          if (dy > 0.18 || dy < -0.36) continue;
          const z = cloth.getZ(i);
          const x = side * cloth.getX(i);
          const lift =
            (1 - T.MathUtils.smoothstep(dy, 0.025, 0.18)) *
            T.MathUtils.smoothstep(dy, -0.36, -0.14);
          const rim = lift * T.MathUtils.smoothstep(x, 0.045, 0.19);
          const spread =
            Math.max(0, 0.279 - x) *
            rim *
            (1 - T.MathUtils.smoothstep(z, 0.012, 0.21)) *
            0.94;
          const width = x + spread;
          cloth.setX(i, side * width);
          const front =
            1 - T.MathUtils.smoothstep(base[i * 3 + 2], -0.088, 0.006);
          const gap = z - (kneeZ + Math.min(dy, 0) * shin - 0.106);
          const wrap = 1 - T.MathUtils.smoothstep(width, 0.23, 0.31);
          const blend = T.MathUtils.smoothstep(x, -0.145, 0.084);
          cloth.setZ(
            i,
            z -
              0.5 *
                (gap + Math.hypot(gap, 0.026)) *
                lift *
                front *
                wrap *
                blend,
          );
        }
      }
    } else if (!sit && !plant) {
      for (const { upper, lower } of legs) {
        const thigh = upper.rotation.x;
        const shin = thigh + lower.rotation.x;
        const kneeY = upper.position.y - 0.395 * cos(thigh);
        const kneeZ = -0.395 * sin(thigh);
        const slope = Math.tan(thigh);
        const calfSlope = Math.tan(shin);
        for (let i = 0; i < cloth.count; i++) {
          const dx = cloth.getX(i) - upper.position.x;
          const y = cloth.getY(i);
          if (Math.abs(dx) > 0.164 || y > upper.position.y) continue;
          const dy = y - kneeY;
          const side = Math.sign(base[i * 3 + 2]);
          // Let the fabric span the bend rather than creasing at the joint.
          const arc = 0.5 * (Math.hypot(dy, 0.096) - Math.abs(dy));
          const axis =
            kneeZ +
            dy * (dy > 0 ? slope : calfSlope) +
            arc * (slope - calfSlope);
          const gap = side * (cloth.getZ(i) - axis);
          const width =
            0.108 + 0.025 * Math.max(0, slope - calfSlope) - 1.7 * dx * dx;
          const weight = 1 - T.MathUtils.smoothstep(Math.abs(dx), 0.074, 0.164);
          const overlap = width - gap;
          const push = 0.5 * (overlap + Math.hypot(overlap, 0.026));
          cloth.setZ(i, cloth.getZ(i) + side * push * weight);
        }
      }
    }
    cloth.needsUpdate = true;
    updateIndexedNormals(skirt.geometry);

    for (const grip of [hand, cupAnchor]) {
      grip.quaternion
        .copy(torso.quaternion)
        .multiply(grip.parent.parent.quaternion)
        .multiply(grip.parent.quaternion)
        .invert();
    }
    cup.rotation.x = sip * 0.42;
  }
  return { body, animate, hand, cupAnchor };
}
export function bicycle(ids, tint) {
  const b = builder(),
    steering = builder(),
    basket = builder();
  let a = b.add,
    l = b.line,
    mint = tint || "#83cfbe",
    rubber = "#453637",
    leather = "#9c4d28",
    ivory = "#fff4da";
  const wheels = [];
  for (const s of [-1, 1]) {
    l = s < 0 ? steering.line : b.line;
    const w = builder();
    w.add("ring", rubber, 0, 0, 0, 0.379, 0.379, 0.52, 0, PI / 2);
    w.add("ring", ivory, 0, 0, 0, 0.351, 0.351, 0.34, 0, PI / 2);
    w.add("wire", "#909289", 0, 0, 0, 0.332, 0.332, 0.4, 0, PI / 2);
    for (let i = 0; i < 18; i++)
      w.line(
        "#d9ccaf",
        [0, 0, 0],
        [0, 0.334 * sin((i * tau) / 18), 0.334 * cos((i * tau) / 18)],
        0.0027,
      );
    w.add("rod", mint, 0, 0, 0, 0.034, 0.14, 0.034, 0, 0, PI / 2);
    let wheel = w.build();
    wheel.position.set(0, 0.406, s * 0.658);
    wheels.push(wheel);
    for (let j of [-1, 1]) {
      l(
        mint,
        [j * 0.067, 0.406, s * 0.658],
        [j * 0.045, s === 1 ? 0.815 : 0.877, s === 1 ? 0.114 : -0.5],
        0.026,
      );
      if (s > 0)
        l(mint, [j * 0.067, 0.406, s * 0.658], [j * 0.045, 0.35, 0], 0.014);
    }
    for (let i = 0; i < 16; i++) {
      const pt = (t) => [
        0,
        0.406 + 0.436 * cos(t),
        s * (0.658 + 0.436 * sin(t)),
      ];
      l(mint, pt(-1.36 + i * 0.17), pt(-1.19 + i * 0.17), 0.021);
    }
  }
  l(mint, [0, 0.35, 0], [0, 0.788, 0.118], 0.026);
  l(mint, [0, 0.35, 0], [0, 0.783, -0.543], 0.032);
  l(mint, [0, 0.568, 0.044], [0, 0.839, -0.53], 0.03);
  a("steel", "#d1bf9c", 0, 0.608, 1.053, 0.057, 0.04, 0.057, PI / 2);
  a("ball", "#cb1512", 0, 0.61, 1.075, 0.05, 0.05, 0.026);
  a = steering.add;
  l = steering.line;
  l("#c4bba1", [0, 0.78, -0.54], [0, 1.105, -0.46], 0.021, "steel");
  l("#c4bba1", [-0.33, 1.11, -0.46], [0.33, 1.11, -0.46], 0.022, "steel");
  for (let s of [-1, 1])
    l(leather, [s * 0.23, 1.11, -0.46], [s * 0.38, 1.11, -0.46], 0.035);
  b.add("ball", leather, 0, 0.868, 0.106, 0.113, 0.045, 0.15);
  b.add("steel", "#c5bdac", 0, 0.35, -0.115, 0.048, 0.158, 0.048, 0, 0, PI / 2);
  a("steel", "#34312e", 0.185, 1.141, -0.46, 0.054, 0.013, 0.054);
  a("brass", "#efbd5a", 0.185, 1.147, -0.46, 0.056, 0.042, 0.056);
  a("steel", "#d7d6d1", 0.185, 1.189, -0.46, 0.008, 0.01, 0.008);
  l("#404446", [0.184, 1.135, -0.441], [0.12, 1.135, -0.399], 0.008, "steel");
  a("ball", "#33342f", 0.12, 1.135, -0.399, 0.017, 0.008, 0.013);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 12; i++)
      l(
        i === 0 || i === 11 ? "#e5deca" : "#713820",
        [side * (0.234 + 0.0129 * i), 1.11, -0.46],
        [side * (0.237 + 0.0129 * i), 1.11, -0.46],
        0.036,
        i === 0 || i === 11 ? "steel" : "rod",
      );
    l(
      "#a2a5a0",
      [side * 0.232, 1.109, -0.46],
      [side * 0.26, 1.1, -0.53],
      0.008,
      "steel",
    );
    l(
      "#c6c9c9",
      [side * 0.26, 1.1, -0.53],
      [side * 0.366, 1.09, -0.526],
      0.008,
      "steel",
    );
    const cable = new T.CatmullRomCurve3(
      [
        [side * 0.26, 1.1, -0.53],
        [side * 0.215, 1.04, -0.66],
        [side * 0.11, 0.87, -0.68],
        [side * 0.068, 0.73, -0.57],
      ].map((p) => new T.Vector3(...p)),
    ).getPoints(14);
    for (let i = 1; i < cable.length; i++)
      l("#292825", cable[i - 1].toArray(), cable[i].toArray(), 0.004);
  }
  a = b.add;
  l = b.line;
  const pedals = builder();
  a = pedals.add;
  l = pedals.line;
  // Polished hub, small flanges and a chainring
  for (const side of [-1, 1]) {
    a("wire", "#7a746a", side * 0.071, 0, 0, 0.104, 0.104, 0.29, 0, PI / 2);
    for (let j = 0; j < 5; j++) {
      const t = (j * tau) / 5;
      l(
        "#898784",
        [side * 0.071, 0, 0],
        [side * 0.071, 0.104 * cos(t), 0.104 * sin(t)],
        0.012,
        "steel",
      );
    }
  }
  b.add("steel", "#ddd9ca", 0, 0.818, 0.121, 0.026, 0.12, 0.026);
  a = basket.add;
  l = basket.line;
  for (let i = 0; i < 23; i++) {
    const d = 0.183 + i * 0.0031;
    a(
      "wicker",
      ["#c5955d", "#b8824b", "#d2a375"][i % 3],
      0,
      0.85 + 0.0136 * i,
      -0.849,
      d,
      d * 0.82,
      0.247,
      PI / 2,
    );
  }
  a("rod", "#774021", 0, 0.85, -0.849, 0.18, 0.016, 0.149);
  for (let i = 0; i < 48; i++) {
    const pt = (d, h) => [
      d * sin((i * tau) / 48),
      h,
      -0.849 + d * 0.82 * cos((i * tau) / 48),
    ];
    l(i % 2 ? "#905321" : "#d8aa76", pt(0.185, 0.85), pt(0.255, 1.154), 0.005);
  }
  for (let side of [-1, 1]) {
    b.line(
      "#423932",
      [side * 0.072, 0.45, -0.115],
      [side * 0.114, 0.41, 0.658],
      0.007,
    );
    b.line(
      "#221e1d",
      [side * 0.072, 0.25, -0.115],
      [side * 0.114, 0.38, 0.658],
      0.006,
    );
    l(
      "#bbc7be",
      [side * 0.115, 0.87, -0.745],
      [side * 0.06, 0.53, -0.65],
      0.009,
    );
  }
  const platforms = [];
  for (let s of [-1, 1]) {
    pedals.line("#817563", [s * 0.085, 0, 0], [s * 0.14, -s * 0.135, 0], 0.017);
    const foot = builder();
    foot.add("box", rubber, 0, 0, 0, 0.123, 0.037, 0.084);
    const pad = foot.build();
    pad.position.set(s * 0.18, -s * 0.135, 0);
    platforms.push(pad);
  }
  const crank = pedals.build();
  crank.position.set(0, 0.35, -0.115);
  const body = b.build();
  crank.add(...platforms);
  const fork = new T.Group(),
    bars = steering.build(),
    frontBasket = basket.build();
  frontBasket.name = "Front wicker basket";
  fork.position.z = -0.56;
  bars.position.z = 0.56;
  bars.add(wheels[0], frontBasket);
  fork.add(bars);
  const legs = builder();
  for (const side of [-1, 1])
    legs.line(
      "#443934",
      [side * 0.05, 0.35, 0.08],
      [side * 0.164, 0.01, 0.22],
      0.016,
    );
  const stand = legs.build();
  body.add(wheels[1], fork, crank, stand);
  const basketMaterial = new T.MeshLambertMaterial({
    side: T.DoubleSide,
    vertexColors: true,
  });
  ids.forEach((id, i) => {
    const f = flowers.find((f) => f.id === id);
    const mini = new T.Mesh(specimen(f, false), basketMaterial);
    mini.scale.setScalar(
      0.278 * f.scale * Math.min(1, Math.sqrt(15 / ids.length)),
    );
    mini.rotation.y = i * 2.4;
    mini.position.set(
      (i < 15 ? 0.14 : 0.075) * sin(i * 2.4),
      1.002 + 0.035 * (i % 3) + (i >= 15 ? 0.067 : 0),
      -0.85 + (i < 15 ? 0.116 : 0.061) * cos(i * 2.4),
    );
    frontBasket.add(mini);
  });
  body.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const shape = mesh.geometry.type;
    if (mesh.material.metalness > 0.8) return;
    if (shape === "CylinderGeometry") {
      mesh.material.metalness = 0.53;
      mesh.material.roughness = 0.26;
    } else if (shape === "SphereGeometry") mesh.material.roughness = 0.35;
  });
  return { body, wheels, crank, fork, platforms, stand, frontBasket };
}
