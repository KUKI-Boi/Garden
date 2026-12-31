import { light } from "./quality";
import { batchForest } from "./forestBatch";
import { displays } from "./displays";
import { beds, cherry, woodland, pondTrees } from "./botany";
import * as T from "three";
import { random, sin, cos, tau, PI } from "./models";
import {
  rings,
  limit,
  pathX,
  pathDistance,
  pools,
  shoreRadius,
} from "./layout";
import { sites } from "./garden";
import { inHouse } from "./session";
import flowers from "./data/flowers.json";

function instances(geometry, material, placements, shadow = true) {
  const mesh = new T.InstancedMesh(geometry, material, placements.length);
  const object = new T.Object3D();
  placements.forEach(
    ([x, y, z, w, h, d, turn, tint = 0xffffff, tilt = 0], i) => {
      object.position.set(x, y, z);
      object.rotation.set(tilt, turn, 0, "YXZ");
      object.scale.set(w, h, d);
      object.updateMatrix();
      mesh.setMatrixAt(i, object.matrix);
      mesh.setColorAt(i, new T.Color(tint));
    },
  );
  mesh.receiveShadow = true;
  mesh.castShadow = shadow;
  return mesh;
}

function ground(atlas, r, wind) {
  const g = new T.Group();
  // Sample mirrored tiles inside the texture atlas to avoid bleeding at UV seams.
  function surface(kind) {
    const grass = kind === 0;
    const mat = new T.MeshStandardMaterial({ map: atlas, roughness: 0.98 });
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader =
        "varying vec3 vGround;\n" +
        shader.vertexShader.replace(
          "#include <project_vertex>",
          `
   vec4 coord = vec4(transformed,1.);
   #ifdef USE_INSTANCING
   coord = instanceMatrix*coord;
   #endif
   vGround = (modelMatrix*coord).xyz;
   #include <project_vertex>`,
        );
      shader.uniforms.season = wind.season;
      shader.fragmentShader =
        "uniform float season; varying vec3 vGround;\n" +
        shader.fragmentShader.replace(
          "#include <map_fragment>",
          `
   vec2 p=vGround.xz;
   vec2 uv1=abs(fract(p*.32)*2.-1.)*.478+.011;
   vec2 uv2=abs(fract(mat2(.88,.45,-.45,.88)*p*.144)*2.-1.)*.478+.011;
   vec3 base=texture2D(map,uv1+vec2(${grass ? "0." : "0.5"},.5)).rgb;
   vec3 detail=texture2D(map,uv2+vec2(${grass ? "0." : "0.5"},.5)).rgb;
   vec3 albedo=mix(base,detail,.24);
   ${
     grass
       ? `
   float curve=1.65*exp(-pow(abs(p.y-14.3)/2.68,2.))+2.35*sin((18.-p.y)*.31)*clamp((16.-p.y)/6.,0.,1.);
   float side=min(abs(length(p)-23.),abs(length(p)-44.));
   side=min(side,abs(length(p)-60.));
   if(abs(p.y)<60.)side=min(side,abs(p.x-(abs(p.y)>44.?0.:curve)));
   if(abs(p.x)>22.&&abs(p.x)<60.)side=min(side,abs(p.y));
   float edge=side+.09*sin(p.y*4.)+.11*sin(p.x*8.)+.14*sin(p.y*11.);
   albedo*=vec3(.79,.81,.89)*(.93+.16*sin(.7*p.x+cos(p.y))*cos(.94*p.y));
   albedo=mix(texture2D(map,uv1).rgb*.82,albedo,smoothstep(1.17,1.7,edge+base.g*.35));`
       : `float height=smoothstep(.019,.043,vGround.y);
          vec3 grassSample=texture2D(map,uv2+vec2(0.,.5)).rgb;
          float stain=.46*smoothstep(.09,.21,grassSample.g)*smoothstep(.38,.73,.55+.45*sin(p.y*2.2+p.x));
          albedo=mix(albedo,grassSample*.81,clamp(stain+.5*(1.-height),0.,.72));
          albedo*=.69+.31*height;`
   }
   float variationMask = .5+.25*sin(dot(p,vec2(1.12,.71))+sin(p.y*2.))+.25*cos(p.y*1.56-p.x*.38);
   albedo*=mix(vec3(.65,.69,.51),vec3(1.04,1.,.9),variationMask);
   if(season>2.5){
      float drift=smoothstep(.01,.31,base.g+.065*variationMask);
      albedo=mix(albedo,vec3(.8,.87,.99)*(.75+.39*detail.g+.17*variationMask),${grass ? "(.73+.26*drift)*smoothstep(.6,1.68,edge)" : "(.02+.28*(1.-height))*drift"});
   } else if(season>1.5) albedo*=vec3(1.35,.87,.63);
   else if(season>.5) albedo*=vec3(.86,1.08,.87);
   diffuseColor.rgb*=albedo;
   `,
        );
    };
    const original = mat.onBeforeCompile;
    mat.onBeforeCompile = (shader) => {
      original(shader);
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
      vec3 grain=texture2D(map,uv1+vec2(${grass ? "0." : ".5"},.5)+.001).rgb;
      normal=normalize(normal+mat3(viewMatrix)*vec3(clamp((base.g-grain.g)*1.15,-.22,.22),0.,clamp((base.r-grain.r)*.9,-.17,.17)));`,
      );
    };
    mat.customProgramCacheKey = () => String(kind);
    return mat;
  }
  let lawn = new T.Mesh(new T.PlaneGeometry(152, 152), surface(0));
  lawn.rotation.x = -PI / 2;
  lawn.receiveShadow = true;
  g.add(lawn);
  const stone = surface(1);
  for (let i = 0; i < 7; i++) {
    const outline = new T.Shape();
    for (let k = 0; k < 14; k++) {
      let a = (tau * k) / 14,
        d = 0.84 + r() * 0.15;
      const x = Math.sign(cos(a)) * Math.abs(cos(a)) ** 0.72 * d,
        z = Math.sign(sin(a)) * Math.abs(sin(a)) ** 0.72 * d;
      if (k === 0) outline.moveTo(x, z);
      else outline.lineTo(x, z);
    }
    outline.closePath();
    const slab = new T.ExtrudeGeometry(outline, {
      depth: 0.043,
      bevelThickness: 0.023,
      bevelSize: 0.044,
      bevelSegments: 3,
    });
    slab.rotateX(-PI / 2);
    const placements = [];
    for (let j = i; j < 357; j += 7) {
      let z = 44 - 0.745 * Math.floor(j / 3) + 0.05 * r(),
        x = pathX(z) + ((j % 3) - 1) * 0.867 + 0.1 * (r() - 0.5);
      placements.push([
        x,
        0,
        z,
        0.374 + 0.107 * r(),
        0.52 + r() * 0.27,
        0.341 + r() * 0.064,
        r() * 0.32 - 0.16,
        new T.Color().setScalar(0.49 + r() * 0.52),
      ]);
    }
    // Narrow worn border stones follow each tangent of the main path.
    const edge = random(91 + i);
    for (let j = i; j < 168; j += 7) {
      const z = 43.8 - j * 0.52,
        tangent = (pathX(z + 0.08) - pathX(z - 0.08)) / 0.16;
      for (const side of [-1, 1])
        placements.push([
          pathX(z) + side * (1.453 + 0.035 * edge()),
          -0.007,
          z,
          0.133 + 0.035 * edge(),
          0.79 + 0.14 * edge(),
          0.254 * Math.hypot(1, tangent),
          Math.atan(tangent) + 0.1 * (edge() - 0.5),
          new T.Color().setScalar(0.49 + 0.26 * edge()),
        ]);
    }
    // Long instanced paths span the entire garden. Three sections keep
    // off-camera cobbles out of the vertex pass while preserving every stone.
    for (const section of [
      placements.filter((p) => p[2] < -14),
      placements.filter((p) => p[2] >= -14 && p[2] < 14),
      placements.filter((p) => p[2] >= 14),
    ]) {
      if (section.length) g.add(instances(slab, stone, section, false));
    }
  }
  return g;
}

function meadow(r, wind) {
  const geo = new T.BufferGeometry(),
    vertices = [],
    indices = [],
    colors = [];
  for (let i = 0; i < (light ? 18000 : 41500); i++) {
    const span = i < 15000 ? 38 : limit * 2;
    let x = (r() - 0.5) * span,
      z = (r() - 0.5) * span;
    if (i >= 36500) {
      z = (r() - 0.5) * 86;
      x = pathX(z) + (i % 2 ? -1 : 1) * (1.56 + r() * 0.38);
    }
    if (
      pathDistance(x, z) < 1.32 ||
      (Math.abs(z) < 44 && Math.abs(x - pathX(z)) < 1.64) ||
      pools.some(
        ([u, v, d]) =>
          Math.hypot(x - u, z - v) < shoreRadius(d, Math.atan2(x - u, z - v)),
      ) ||
      (Math.abs(x + 5) < 1.78 && Math.abs(z - 7) < 1.12)
    )
      continue;
    for (let j = 0; j < 5; j++) {
      let a = r() * tau,
        u = x + r() * 0.17,
        v = z + r() * 0.17,
        h = 0.03 + r() * 0.093,
        w = 0.006 + r() * 0.009;
      let dx = w * cos(a),
        dz = w * sin(a),
        bend = 0.6 * h;
      let n = vertices.length / 3;
      vertices.push(
        u - dx,
        0,
        v - dz,
        u + dx,
        0,
        v + dz,
        u + sin(a) * bend,
        h,
        v - cos(a) * bend,
      );
      indices.push(n, n + 1, n + 2);
      const c = 0.4 + 0.6 * r();
      colors.push(
        0.034,
        0.069,
        0.011,
        0.034,
        0.069,
        0.011,
        0.26 * c,
        0.43 * c,
        0.075 * c,
      );
    }
  }
  geo.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
  geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  const mat = new T.MeshLambertMaterial({
    side: T.DoubleSide,
    vertexColors: true,
  });
  mat.onBeforeCompile = (s) => {
    s.uniforms.time = wind;
    s.uniforms.season = wind.season;
    s.fragmentShader = s.fragmentShader.replace(
      "#include <normal_fragment_begin>",
      "#include <normal_fragment_begin>\n normal *= faceDirection;",
    );
    s.vertexShader =
      "uniform float time,season;\n" +
      s.vertexShader.replace(
        "#include <begin_vertex>",
        `
  #include <begin_vertex>
  if(season>2.5)vColor.rgb=mix(vec3(.28,.36,.45),vec3(.94,.96,1.),smoothstep(0.,.084,position.y));
  else if(season>1.5)vColor.rgb*=vec3(1.74,.88,.59);
  transformed.x+=position.y*.19*sin(position.x+position.z*1.56+time*1.64);
  `,
      );
  };
  geo.computeVertexNormals();
  // Shade the clustered blades as a soft grass surface with upturned tips.
  const normals = geo.attributes.normal;
  for (let i = 0; i < normals.count; i++) {
    normals.setXYZ(i, normals.getX(i) * 0.41, 0.91, normals.getZ(i) * 0.41);
  }
  mat.shadowSide = T.DoubleSide;
  const blades = new T.Mesh(geo, mat);
  blades.receiveShadow = true;
  return blades;
}

export function contact(opacity) {
  const mat = new T.MeshBasicMaterial({
    transparent: true,
    opacity,
    color: "#15220a",
    depthWrite: false,
  });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      "varying vec2 coord;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n coord=uv;",
      );
    shader.fragmentShader =
      "varying vec2 coord;\n" +
      shader.fragmentShader.replace(
        "#include <opaque_fragment>",
        "diffuseColor.a*=1.-smoothstep(0.,.5,length(coord-.5));\n#include <opaque_fragment>",
      );
  };
  return mat;
}
export function nature(materials, wind) {
  const r = random(617);
  for (const texture of [materials]) {
    texture.colorSpace = T.SRGBColorSpace;
    texture.anisotropy = 4;
    texture.needsUpdate = true;
  }
  const land = ground(materials, r, wind),
    canopy = cherry(materials, wind);
  // A continuous undulating ridgeline closes the view beyond the orchard.
  const ridge = new T.PlaneGeometry(158, 158, 170, 170);
  ridge.rotateX(-PI / 2);
  const coords = ridge.attributes.position,
    tones = [];
  for (let i = 0; i < coords.count; i++) {
    const x = coords.getX(i),
      z = coords.getZ(i),
      d = Math.max(Math.abs(x), Math.abs(z));
    const y =
      T.MathUtils.smoothstep(d, limit, limit + 13) *
      (6.2 +
        1.9 * sin(0.13 * x + 0.09 * z) +
        1.15 * cos(z * 0.23 + x * 0.18) +
        0.72 * sin(x * 0.31 - z * 0.24));
    const crest = T.MathUtils.smoothstep(d, limit + 9, limit + 13);
    coords.setY(
      i,
      y -
        0.117 +
        crest * (0.18 * sin(0.84 * x + 0.67 * z) + 0.12 * cos(z * 1.04)),
    );
    const shade =
      0.65 +
      0.12 * sin(x * 0.36 - z * 0.29) +
      0.13 * Math.abs(sin(x * 0.6 + z * 0.73));
    tones.push(0.13 * shade, 0.235 * shade, 0.08 * shade);
  }
  const uv = ridge.attributes.uv;
  for (let i = 0; i < uv.count; i++)
    uv.setXY(
      i,
      0.01 + 0.48 * Math.abs(2 * ((uv.getX(i) * 18) % 1) - 1),
      0.51 + 0.48 * Math.abs(2 * ((uv.getY(i) * 18) % 1) - 1),
    );
  // The lawn completely covers the flat centre of the terrain.
  const outer = [];
  for (let i = 0; i < ridge.index.count; i += 3) {
    const a = ridge.index.getX(i);
    if (
      Math.max(Math.abs(coords.getX(a)), Math.abs(coords.getZ(a))) >
      limit - 2
    )
      outer.push(a, ridge.index.getX(i + 1), ridge.index.getX(i + 2));
  }
  ridge.setIndex(outer);
  ridge.computeVertexNormals();
  ridge.setAttribute("color", new T.Float32BufferAttribute(tones, 3));
  const hills = new T.Mesh(
    ridge,
    new T.MeshLambertMaterial({ vertexColors: true, map: materials }),
  );
  // The distant ridge sits above most of the valley haze. Keep a little
  // contrast on its upper slopes instead of flattening it to the fog colour.
  hills.material.onBeforeCompile = (s) => {
    s.vertexShader =
      "varying float elevation;\n" +
      s.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nelevation=position.y;",
      );
    s.fragmentShader =
      "varying float elevation;\n" +
      s.fragmentShader.replace(
        "#include <fog_fragment>",
        `
      #ifdef USE_FOG
        float haze=smoothstep(fogNear,fogFar,vFogDepth);
        float crest=smoothstep(.15,9.,elevation);
        vec3 mist=mix(fogColor,vec3(.66,.728,.746),.57*crest);
        gl_FragColor.rgb=mix(gl_FragColor.rgb,mist,haze*(1.-.14*crest));
      #endif`,
      );
  };
  hills.receiveShadow = true;
  land.add(hills);
  const shade = [];
  const groups = Array.from({ length: 13 }, () => []);
  function bush(id, x, z, h, y = 0) {
    if (z >= 19 && Math.abs(x) < 4.8) return;
    if (z > 13.1 && Math.abs(x + 1.56) < 1.26 && h > 0.4) return;
    if (id === 2 && z > 12 && Math.abs(x) < 1.5) id = 3;
    if (h > 0.32 && id < 11)
      shade.push([x, 0.012, z, h * 1.44, h * 1.4, 1, 0, 0xffffff, -PI / 2]);
    groups[id].push([
      x,
      z,
      h,
      y - 0.012,
      r() * tau,
      new T.Color().setScalar(0.78 + 0.38 * r()),
    ]);
  }
  for (let i = 0; i < 4; i++)
    for (let j = -limit; j < limit; j += 2.24) {
      const d = limit + 0.58 + r();
      bush(
        r() < 0.21 ? 3 : 6,
        [j, d, j, -d][i],
        [d, j, -d, j][i],
        1.05 + r() * 0.55,
        0,
        (i * PI) / 2,
        2,
      );
    }
  for (let i = 0; i < 88; i++) {
    let z = i < 51 ? 18.75 - i * 0.71 : r() * 32 - 16;
    for (let side of [-1, 1]) {
      let x =
        i < 51
          ? pathX(z) + side * (2.35 + r() * 0.41 + (z > 15 ? 1.12 : 0))
          : side * (3 + r() * 14);
      if (
        inHouse(x, z) ||
        Object.values(sites).some(([u, , v]) => Math.hypot(x - u, z - v) < 2.15)
      )
        continue;
      const id = [3, 4, 5, 2, 3, 5, 4, 3][
        (Math.floor(i / 4) + (side < 0 ? 2 : 0)) % 8
      ];
      for (let j = 0; j < 3; j++) {
        let X = x + side * (r() * 1.53 - 0.4),
          Z = z + r() * 0.98 - 0.49;
        if (
          flowers.some(
            (f) => Math.hypot(X - f.position[0], Z - f.position[2]) < 0.88,
          )
        )
          continue;
        const height =
          (id === 2 ? 0.94 : id === 3 ? 0.88 : 0.72) * (0.64 + r() * 0.7);
        bush(j === 2 ? 4 : id, X, Z, height * 1.16);
      }
    }
  }
  for (const f of flowers) {
    for (let i = 0; i < 4; i++) {
      const t = i * 2.4,
        offset = 0.25 + r() * 0.46;
      bush(
        4,
        f.position[0] + sin(t) * offset,
        f.position[2] + cos(t) * offset,
        0.19 + r() * 0.22,
        0,
        t,
        2,
      );
    }
  }
  for (let i = 0; i < 85; i++) {
    const z = r() * 36 - 18,
      x = r() * 36 - 18;
    if (Math.abs(x - pathX(z)) > 1.7)
      bush(4, x, z, 0.18 + r() * 0.32, 0, r() * PI, 2);
  }
  for (let s of [-1, 1]) {
    for (let i = 0; i < 6; i++)
      bush(i % 2 ? 3 : 2, 8.5 + 2.28 * s, i - 0.64, 1.45 + r() * 0.93);
    bush(3, s * 3.97, 18.46, 1.51);
  }
  function border(x, z, i) {
    if (
      (x > 25 && x < 40 && Math.abs(z) < 8.4) ||
      (x < -23 && x > -43 && z > 1 && z < 7) ||
      pathDistance(x, z) < 1.66 ||
      pools.some(([u, v, d]) => Math.hypot(x - u, z - v) < d + 0.2)
    )
      return;
    bush([2, 4, 5, 3, 4, 5, 3][Math.floor(i / 9) % 7], x, z, 0.56 + r() * 0.77);
  }
  for (const side of [-1, 1]) {
    for (const radius of rings)
      for (let j = 0; j < radius * 6; j++) {
        const t = (j * tau) / (radius * 6),
          d = radius + side * (2.09 + r() * 0.93);
        if (sin(t * 13 + side) > 0.64) continue;
        border(sin(t) * d, cos(t) * d, j + side + 5);
      }
    for (let j = 0; j < 26; j++) {
      const d = 45 + j * 0.54;
      border(side * (2.1 + r()), d, j);
      border(side * d, 2.2 + r(), j);
      border(side * d, -2.2 - r(), j + 13);
    }
    for (let j = 0; j < 84; j++) {
      const z = j - 42;
      if (z > 17 || z < -43) border(pathX(z) + side * (2 + r()), z, j);
      if (Math.abs(z) > 23 && !(z > 24 && z < 41) && !(side > 0 && z < -23))
        border(z, side * (2 + r()), j + 14);
    }
  }
  // Uneven understory at the edge of the woods keeps the distant tree bases grounded.
  for (let i = 0; i < 224; i++) {
    const t = i * 2.4,
      d = 13 + 6 * r(),
      x = d * sin(t),
      z = d * cos(t);
    if (
      z > 10 ||
      pathDistance(x, z) < 2.85 ||
      inHouse(x, z) ||
      flowers.some(
        (f) => Math.hypot(f.position[0] - x, f.position[2] - z) < 1.55,
      )
    )
      continue;
    bush(i % 7 === 0 ? 2 : 6, x, z, 0.78 + r() * 1.65);
  }
  // Broad, irregular drifts at the pond edge, repeated in pockets down the avenue.
  for (let i = 0; i < 310; i++) {
    const a = i * 2.4,
      d = 6.45 + r() * 2.5;
    const x = d * sin(a),
      z = -52 + d * cos(a);
    if (pathDistance(x, z) > 1.8 && Math.abs(x) > 2.25)
      bush(
        [3, 5, 4, 5, 3, 4][Math.floor((sin(a * 3) + 1) * 2.99)],
        x,
        z,
        0.38 + r() * 0.75,
      );
  }
  displays(bush, random(343));
  // Low meadow cover between the large drifts. All blades and little flowers
  // are instanced 3D meshes, with the same distance culling as the borders.
  const cover = random(614);
  for (let iz = -43; iz <= 43; iz++) {
    for (let ix = -43; ix <= 43; ix++) {
      const x = ix * 1.48 + (cover() - 0.5) * 1.12;
      const z = iz * 1.48 + (cover() - 0.5) * 1.12;
      if (Math.hypot(x, z) < 24 || pathDistance(x, z) < 1.85) continue;
      if (Math.abs(z) < 9 && ((x > 24 && x < 41) || (x < -23 && x > -44)))
        continue;
      if (pools.some(([u, v, d]) => Math.hypot(x - u, z - v) < d * 1.19 + 0.45))
        continue;
      const density = 0.5 + 0.5 * sin(x * 0.23 + z * 0.13) * cos(z * 0.27);
      if (cover() > 0.5 + density * 0.38) continue;
      bush(cover() < 0.38 ? 11 : 12, x, z, 0.4 + 0.33 * cover());
    }
  }
  const forest = woodland(materials, wind);
  const trees = [...forest.children];
  const updateForest = light ? batchForest(forest, trees) : null;
  const plantings = beds(groups, wind);
  const lastCamera = new T.Matrix4(),
    lastProjection = new T.Matrix4(),
    lastPlayer = new T.Vector2();
  let lastSeason = -1;
  land.userData.update = (
    camera,
    player = camera.position,
    shadowFrustum = null,
    captureAll = false,
  ) => {
    if (
      !captureAll &&
      lastSeason === wind.season.value &&
      lastCamera.equals(camera.matrixWorld) &&
      lastProjection.equals(camera.projectionMatrix) &&
      lastPlayer.x === player.x &&
      lastPlayer.y === player.z
    )
      return;
    lastCamera.copy(camera.matrixWorld);
    lastProjection.copy(camera.projectionMatrix);
    lastPlayer.set(player.x, player.z);
    lastSeason = wind.season.value;
    const dx = player.x - camera.position.x,
      dz = player.z - camera.position.z;
    const distance = dx * dx + dz * dz;
    for (const o of trees) {
      const d = o.position.distanceToSquared(camera.position);
      const x = o.position.x - camera.position.x,
        z = o.position.z - camera.position.z;
      const t = distance
        ? T.MathUtils.clamp((x * dx + z * dz) / distance, 0, 1)
        : 0;
      const blocked =
        distance > 0.01 &&
        (x - t * dx) ** 2 + (z - t * dz) ** 2 < (0.66 * o.scale.x) ** 2;
      o.visible = d < (light ? 32 : 48) ** 2 && !blocked;
      o.children[1].visible = wind.season.value !== 3 || !o.userData.deciduous;
      if (o.children[2]) o.children[2].visible = wind.season.value === 0;
      o.children[1].castShadow = d < 22 ** 2;
      // Use the smooth leaf silhouette wherever the outline is large enough
      // to resolve. Distant twigs also share a smaller index buffer.
      const scale = Math.max(0.7, o.scale.x);
      const detailDistance = d / (scale * scale);
      o.children[1].geometry =
        o.userData.crown[
          detailDistance < 6 ** 2
            ? 2
            : detailDistance < (light ? 15 : 21) ** 2
              ? 1
              : 0
        ];
      o.children[0].geometry =
        o.userData.wood[detailDistance < 17 ** 2 ? 1 : 0];
      if (o.children[2])
        o.children[2].geometry =
          o.userData.blooms[detailDistance < 12 ** 2 ? 1 : 0];
    }
    updateForest?.(camera, shadowFrustum, captureAll);
    plantings.userData.update(camera);
    canopy.userData.update(camera);
  };
  land.add(plantings, forest, pondTrees(materials, wind));
  land.add(meadow(r, wind));
  for (const tree of trees)
    shade.push([
      tree.position.x,
      0.012,
      tree.position.z,
      3.16 * tree.scale.x,
      3.16 * tree.scale.x,
      1,
      0,
      0xffffff,
      -PI / 2,
    ]);
  shade.push([-7, 0.018, 4, 8, 7, 1, 0, 0xffffff, -PI / 2]);
  land.add(instances(new T.PlaneGeometry(), contact(0.48), shade, false));
  return [land, canopy];
}
