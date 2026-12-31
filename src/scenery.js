import * as T from "three";
import { builder, random, tau, PI, cos, sin } from "./models";
import {
  bridgeHeight,
  bridgeZ,
  pools,
  pergolas,
  pathX,
  shoreRadius,
} from "./layout";
import { foliage } from "./botany";
import { specimen } from "./specimens";
import flowers from "./data/flowers.json";

export function scenery(wind) {
  const group = new T.Group(),
    r = random(821);
  const b = builder(),
    a = b.add,
    wood = "#865435",
    brass = "#d49b46",
    porcelain = "#fff3da";
  // Planked workbench and terracotta pots
  for (const x of [6.66, 9.54])
    for (const z of [5.38, 6.04])
      a("timber", wood, x, 0.475, z, 0.126, 0.95, 0.126);
  for (let j = 0; j < 5; j++)
    for (const y of [0.24, 0.97])
      a(
        "timber",
        j % 2 ? "#966443" : wood,
        8.1,
        y,
        5.3 + j * 0.196,
        3.2,
        0.085,
        0.188,
      );
  a("timber", "#73462c", 8.1, 0.83, 6, 3.04, 0.2, 0.1);
  for (const x of [7.15, 8.1, 9.05]) {
    a("timber", "#a06942", x, 0.835, 6.062, 0.9, 0.17, 0.075);
    a("brass", brass, x, 0.835, 6.13, 0.045);
  }
  // Loose paper, spools and shears on the apron of the bench.
  for (let i = 0; i < 3; i++) {
    const x = 6.79 + i * 0.119;
    for (const y of [1.031, 1.144])
      a("rod", "#cab387", x, y, 6.01, 0.061, 0.015, 0.061);
    a(
      "rod",
      ["#aa364e", "#527d63", "#ce9749"][i],
      x,
      1.085,
      6.01,
      0.052,
      0.105,
      0.052,
    );
    a("rod", wood, x, 1.154, 6.01, 0.015, 0.03, 0.015);
    a(
      "box",
      i === 1 ? "#e3d0ad" : "#ede2c9",
      8.95,
      1.019 + i * 0.006,
      6,
      0.56,
      0.005,
      0.28,
      0,
      i * 0.081,
    );
  }
  for (const side of [-1, 1]) {
    a(
      "ring",
      "#805639",
      7.6,
      1.032,
      6 + side * 0.053,
      0.075,
      0.049,
      0.144,
      PI / 2,
    );
    b.line(
      "#a69e8e",
      [7.656, 1.034, 6 + side * 0.033],
      [7.91, 1.036, 6 - side * 0.028],
      0.012,
      "steel",
    );
  }
  a("brass", brass, 7.77, 1.044, 6, 0.019);
  for (const u of [6.76, 9.44])
    for (const y of [0.833, 0.246]) a("brass", brass, u, y, 6.083, 0.016);
  const blooms = [];
  for (let j = 0; j < 12; j++) {
    const x = 6.89 + (j % 6) * 0.48,
      z = 5.64 + r() * 0.26,
      y = j < 6 ? 1.017 : 0.286,
      h = 0.195 + r() * 0.145;
    const pot = j % 3 ? "#b86443" : "#ab8566";
    a("taper", pot, x, y + h * 0.5, z, h * 0.67, h, h * 0.67, PI);
    a("rod", pot, x, y + 0.91 * h, z, h * 0.74, 0.07, h * 0.74);
    a("rod", "#3f2f20", x, y + h + 0.008, z, h * 0.64, 0.02, h * 0.64);
    if (j < 6)
      for (let k = 0; k < 4; k++)
        blooms.push([
          j % 2 ? 1 : 8,
          x + 0.067 * sin(k * 2),
          z + 0.067 * cos(k * 2),
          y + h,
          0.33 + r() * 0.21,
        ]);
  }
  // Woven gingham blanket and a portable gramophone
  for (let i = 0; i < 28; i++)
    for (let j = 0; j < 18; j++)
      a(
        "box",
        ["#fff0db", "#e79789", "#bc4643"][(i % 2) + (j % 2)],
        -6.62 + i * 0.12,
        0.019,
        6 + j * 0.12,
        0.121,
        0.016,
        0.121,
      );
  for (let i = 0; i < 80; i++)
    for (const side of [-1, 1])
      a(
        "box",
        porcelain,
        -6.66 + i * 0.042,
        0.015,
        7.02 + 1.114 * side,
        0.019,
        0.012,
        0.092,
        0,
        r() * 0.36,
      );
  a("timber", "#532e20", -6.45, 0.17, 7.3, 0.63, 0.275, 0.57);
  for (const y of [0.056, 0.303])
    a("timber", wood, -6.45, y, 7.3, 0.695, 0.054, 0.62);
  a("rod", "#24211e", -6.42, 0.359, 7.3, 0.234, 0.044, 0.234);
  a("rod", brass, -6.42, 0.387, 7.3, 0.071, 0.018, 0.071);
  b.line(brass, [-6.73, 0.29, 7.08], [-6.73, 0.69, 7.08], 0.043, "steel");
  for (const y of [0.086, 0.267])
    a("box", brass, -6.45, y, 7.3, 0.645, 0.012, 0.594);
  for (const side of [-1, 1]) {
    a("brass", brass, -6.45 + side * 0.26, 0.166, 7.586, 0.019);
    a("brass", brass, -6.13, 0.166, 7.3 + side * 0.228, 0.019);
  }
  a("box", brass, -6.45, 0.17, 7.592, 0.215, 0.082, 0.018);
  for (let i = 0; i < 13; i++)
    a(
      "wire",
      "#443e38",
      -6.42,
      0.381,
      7.3,
      0.087 + i * 0.011,
      0.087 + i * 0.011,
      0.054,
      PI / 2,
    );
  b.line(brass, [-6.68, 0.407, 7.489], [-6.486, 0.421, 7.45], 0.012, "steel");
  a("brass", brass, -6.495, 0.406, 7.45, 0.03);
  const horn = new T.Mesh(
    new T.LatheGeometry(
      [
        [0.036, 0],
        [0.059, 0.18],
        [0.105, 0.31],
        [0.17, 0.415],
        [0.297, 0.49],
        [0.34, 0.5],
      ].map((q) => new T.Vector2(...q)),
      48,
    ),
    new T.MeshStandardMaterial({
      color: brass,
      metalness: 0.72,
      roughness: 0.29,
      side: T.DoubleSide,
    }),
  );
  horn.position.set(-6.73, 0.68, 7.08);
  horn.rotation.z = -0.93;
  const rim = new T.Mesh(
    new T.TorusGeometry(0.34, 0.011, 8, 64),
    horn.material,
  );
  rim.rotation.x = PI / 2;
  rim.position.y = 0.5;
  horn.add(rim);
  for (let i = 0; i < 14; i++) {
    const v = (tau * i) / 14;
    const path = new T.CatmullRomCurve3(
      [
        [0.037, 0],
        [0.061, 0.18],
        [0.107, 0.31],
        [0.172, 0.415],
        [0.298, 0.49],
        [0.34, 0.5],
      ].map(([rad, y]) => new T.Vector3(rad * sin(v), y, rad * cos(v))),
    );
    horn.add(
      new T.Mesh(new T.TubeGeometry(path, 24, 0.0036, 5), horn.material),
    );
  }
  horn.castShadow = true;
  group.add(horn);
  for (const x of [-4.47, -4.91]) {
    a("rod", porcelain, x, 0.056, 7.45, 0.172, 0.03, 0.172);
    a("taper", porcelain, x, 0.14, 7.45, 0.109, 0.134, 0.109, PI);
    a("ring", brass, x, 0.212, 7.45, 0.109, 0.109, 0.055, PI / 2);
    a("ring", brass, x, 0.075, 7.45, 0.157, 0.157, 0.058, PI / 2);
    a("rod", "#823e21", x, 0.211, 7.45, 0.096, 0.011, 0.096);
    a("ring", porcelain, x + 0.115, 0.152, 7.45, 0.047, 0.046, 0.1);
  }
  group.add(b.build());
  // Archways follow the path even through the north bend.
  for (const [x, z, t] of pergolas) {
    const arch = builder(),
      green = "#416544";
    const pt = (v, j) => [
      x + cos(t) * 2.08 * cos(v) + sin(t) * j + (t === 0 ? pathX(z + j) : 0),
      2.19 + 1.54 * sin(v),
      z - sin(t) * 2.08 * cos(v) + cos(t) * j,
    ];
    for (const j of [-3, 0, 3]) {
      for (const side of [0, PI]) {
        const [u, , w] = pt(side, j);
        arch.add("rod", green, u, 1.1, w, 0.109, 2.2, 0.109);
        arch.add("box", "#94866f", u, 0.22, w, 0.36, 0.44, 0.36);
        for (const h of [0.09, 0.43])
          arch.add("box", "#b2a489", u, h, w, 0.418, 0.068, 0.418);
        for (let i = 0; i < 35; i++) {
          const a = i * 0.51 + j,
            h = 0.45 + i * 0.052;
          arch.add(
            "petal",
            i % 2 ? "#52722d" : "#66873c",
            u + 0.128 * sin(a),
            h,
            w + 0.128 * cos(a),
            0.069,
            0.165,
            0.091,
            0.75,
            a,
          );
          if (i % 6 === 1)
            for (let k = 0; k < 10; k++)
              arch.add(
                "petal",
                k % 2 ? "#d24457" : "#fea1a4",
                u + 0.192 * sin(a) + 0.04 * sin(k * 2.4),
                h + 0.04 * cos(k * 2.4),
                w + 0.192 * cos(a),
                0.059,
                0.073,
                0.051,
                -0.81,
                k * 2.4,
                k,
              );
        }
      }
      for (let k = 0; k < 32; k++) {
        const v = (PI * k) / 32;
        arch.line(green, pt(v, j), pt(v + PI / 32, j), 0.077);
        if (k % 4 === 0 && j < 3)
          arch.line(green, pt(v, j), pt(v, j + 3), 0.047);
        const [u, y, w] = pt(v, j);
        for (let q = 0; q < 7; q++)
          arch.add(
            "petal",
            "#54782a",
            u + 0.28 * (r() - 0.5),
            y + 0.32 * (r() - 0.5),
            w + 0.29 * (r() - 0.5),
            0.084,
            0.184,
            0.074,
            r() * PI,
            q,
          );
        if (k % 2)
          for (let q = 0; q < 11; q++) {
            const d = q * 2.4;
            arch.add(
              "petal",
              q % 3 ? "#e5747a" : "#ffcab1",
              u + 0.068 * cos(d),
              y - 0.11 + 0.064 * sin(d),
              w + 0.09,
              0.07,
              0.091,
              0.08,
              -0.76,
              d,
              d,
            );
          }
      }
    }
    group.add(arch.build());
  }
  const crossing = builder();
  const jade = "#347665";
  for (let i = 0; i < 80; i++) {
    const z = bridgeZ - 7 + (i + 0.5) * 0.175;
    const y = bridgeHeight(z);
    const pitch = Math.atan(
      (bridgeHeight(z - 0.0875) - bridgeHeight(z + 0.0875)) / 0.175,
    );
    crossing.add(
      "timber",
      ["#967d60", "#a58d70", "#998466"][i % 3],
      0,
      y - 0.044,
      z,
      3.14,
      0.091,
      0.172,
      pitch,
    );
    for (const x of [-1.49, 1.49]) {
      crossing.add(
        "timber",
        "#265949",
        x,
        y - 0.166,
        z,
        0.18,
        0.29,
        0.19,
        pitch,
      );
      for (const h of [0.19, 0.75, 0.98])
        crossing.add(
          "timber",
          jade,
          x,
          y + h,
          z,
          0.135,
          h === 0.98 ? 0.108 : 0.066,
          0.183,
          pitch,
        );
      if (i % 2)
        crossing.add("box", "#468370", x, y + 0.47, z, 0.047, 0.56, 0.047);
      if (i % 10 === 0 || i === 79) {
        crossing.add("timber", jade, x, y + 0.41, z, 0.177, 1.44, 0.177);
        crossing.add("box", "#76a892", x, y + 1.11, z, 0.226, 0.06, 0.226);
        crossing.add("brass", "#aa8a4c", x, y + 1.21, z, 0.077);
      }
    }
  }
  group.add(crossing.build());
  for (const [x, z, radius] of pools) {
    const shore = builder();
    const outline = new T.CircleGeometry(radius, 128);
    const rim = outline.attributes.position;
    for (let i = 1; i < rim.count; i++) {
      const t = Math.atan2(rim.getX(i), -rim.getY(i)),
        d = shoreRadius(radius, t);
      rim.setXYZ(i, d * sin(t), -d * cos(t), 0);
    }
    const water = new T.Mesh(
      outline,
      new T.MeshStandardMaterial({
        color: "#225447",
        metalness: 0.31,
        roughness: 0.09,
      }),
    );
    water.material.onBeforeCompile = (s) => {
      s.uniforms.time = wind;
      s.fragmentShader =
        "uniform float time;\n" +
        s.fragmentShader.replace(
          "#include <normal_fragment_maps>",
          `#include <normal_fragment_maps>
      vec3 p=(vec4(vViewPosition,0.)*viewMatrix).xyz*12.;
      p.x+=1.4*sin(p.z*.55+time*.35);
      p.z+=.67*sin(p.x*.58+time*.55);
      normal=normalize(normal+vec3(.045*sin(p.x+p.z+time)+.022*cos(3.1*p.z-time),.053*cos(p.z*2.-time*.7),0.));`,
        );
    };
    const waveShader = water.material.onBeforeCompile;
    water.material.onBeforeCompile = (s) => {
      waveShader(s);
      s.fragmentShader = s.fragmentShader.replace(
        "#include <opaque_fragment>",
        `
        vec3 skyRay=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
        float fresnel=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
        float reflection=smoothstep(.1,.66,skyRay.y+.13*sin(17.*skyRay.x+sin(skyRay.z*19.))+.1*sin(44.*skyRay.z));
        vec3 reflected=mix(vec3(.05,.12,.057),vec3(.76,.92,1.06),reflection);
        outgoingLight=mix(outgoingLight,reflected,.17+.64*fresnel);
        #include <opaque_fragment>`,
      );
    };
    water.position.set(x, 0.018, z);
    water.rotation.x = -PI / 2;
    water.receiveShadow = true;
    group.add(water);
    for (let j = 0; j < 82; j++) {
      const t = (j * tau) / 82,
        d0 = shoreRadius(radius, t),
        u = x + d0 * sin(t),
        w = z + d0 * cos(t);
      if (z === bridgeZ && Math.abs(u) < 1.89) continue;
      shore.add(
        "ball",
        j % 3 ? "#827866" : "#6c6a52",
        u,
        0.036,
        w,
        0.145 + r() * 0.33,
        0.041 + r() * 0.17,
        0.13 + r() * 0.192,
        r() * 0.37,
        t,
      );
      if (sin(t * 7) > 0.14)
        for (let k = 0; k < 8; k++)
          shore.add(
            "petal",
            "#67823c",
            u + 0.28 * (r() - 0.5),
            0.21,
            w + 0.28 * (r() - 0.5),
            0.026,
            r() * 0.41 + 0.23,
            0.04,
            r() * 0.56,
            k,
          );
      if (sin(t * 4) > 0.31 && j % 2 === 0) {
        const d = d0 * (0.48 + 0.41 * r()),
          X = x + d * sin(t),
          Z = z + d * cos(t);
        shore.add("rod", "#567638", X, 0.041, Z, 0.187, 0.016, 0.187);
        if (j % 3)
          for (let k = 0; k < 14; k++)
            shore.add(
              "petal",
              k < 7 ? "#ef92aa" : "#ffdfde",
              X + 0.064 * sin(k * 2.4),
              0.105,
              Z + 0.064 * cos(k * 2.4),
              0.043,
              0.087,
              0.037,
              k < 7 ? 1.1 : 0.47,
              k * 2.4,
            );
      }
    }
    group.add(shore.build());
  }
  for (const [x, z] of [
    [-3.8, 10],
    [5.65, 10],
    [-3.4, 2],
    [4.9, 6.8],
    [-6, 26],
    [30, -3],
    [-33, 3],
    [4, -34],
    [21, -28],
    [-26, 15],
    [30, 8],
  ]) {
    for (let j = 0; j < 32; j++) {
      const d = Math.sqrt(r()) * 1.74;
      blooms.push([
        j < 6 ? 3 : 8,
        x + cos(j * 2.4) * d,
        z + sin(j * 2.4) * d,
        0,
        j < 6 ? 0.87 + r() * 0.31 : 0.4 + r() * 0.32,
      ]);
    }
  }
  const mat = foliage(wind);
  for (const id of [1, 3, 8]) {
    // Partition instances spatially for frustum culling.
    const cells = new Map();
    for (const q of blooms) {
      if (q[0] !== id) continue;
      const key = Math.round(q[1] / 12) + "," + Math.round(q[2] / 12);
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(q);
    }
    for (const list of cells.values()) {
      const mesh = new T.InstancedMesh(
        specimen(flowers[id], false),
        mat,
        list.length,
      );
      list.forEach(([, x, z, y, s], i) =>
        mesh.setMatrixAt(
          i,
          new T.Matrix4()
            .makeRotationY(r() * 1.5 - 0.75)
            .scale(new T.Vector3(s, s, s))
            .setPosition(x, y, z),
        ),
      );
      mesh.receiveShadow = true;
      mesh.castShadow = true;
      group.add(mesh);
    }
  }
  return group;
}
