import React, { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Sky } from "@react-three/drei";
import * as T from "three";
import { random } from "./models";

// Periodic fractal noise, baked once into a small mipmapped texture. Sampling
// it in the atmosphere costs much less than evaluating noise for every pixel.
function cloudTexture() {
  const size = 256,
    data = new Uint8Array(size * size * 4);
  const rng = random(782);
  const fields = [4, 8, 16, 32, 64].map((n) => ({
    n,
    values: Float32Array.from({ length: n * n }, () => rng()),
  }));
  function sample({ n, values }, u, v) {
    const x = u * n,
      y = v * n;
    const ix = Math.floor(x),
      iy = Math.floor(y);
    let a = x - ix,
      b = y - iy;
    a = a * a * (3 - 2 * a);
    b = b * b * (3 - 2 * b);
    const at = (i, j) => values[(j % n) * n + (i % n)];
    return T.MathUtils.lerp(
      T.MathUtils.lerp(at(ix, iy), at(ix + 1, iy), a),
      T.MathUtils.lerp(at(ix, iy + 1), at(ix + 1, iy + 1), a),
      b,
    );
  }
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let value = 0,
        weight = 0.48;
      for (const field of fields) {
        value += weight * sample(field, x / size, y / size);
        weight *= 0.52;
      }
      const i = (y * size + x) * 4;
      data[i] = Math.round(value * 255);
      data[i + 1] = Math.round(sample(fields[2], y / size, x / size) * 255);
      data[i + 2] = 0;
      data[i + 3] = 255;
    }
  const tex = new T.DataTexture(data, size, size);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.magFilter = T.LinearFilter;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

export function GardenSky({ sky, sun, time, season }) {
  const texture = useMemo(cloudTexture, []);
  useFrame(({ camera }) => {
    if (!sun.current) return;
    // The cloud layer also attenuates direct sunlight when a cloud crosses
    // the solar disc. Keep the diffuse sky illumination throughout.
    const u =
      (17 / 14) * 0.36 + camera.position.x * 0.00045 - time.value * 0.0038;
    const v =
      (-15 / 14) * 0.36 + camera.position.z * 0.00045 + time.value * 0.0014;
    const read = (x, y, channel) => {
      const ix = ((x % 256) + 256) % 256;
      const iy = ((y % 256) + 256) % 256;
      return texture.image.data[(iy * 256 + ix) * 4 + channel] / 255;
    };
    const sample = (x, y, channel) => {
      const px = x * 256 - 0.5,
        py = y * 256 - 0.5;
      const ix = Math.floor(px),
        iy = Math.floor(py);
      return T.MathUtils.lerp(
        T.MathUtils.lerp(
          read(ix, iy, channel),
          read(ix + 1, iy, channel),
          px - ix,
        ),
        T.MathUtils.lerp(
          read(ix, iy + 1, channel),
          read(ix + 1, iy + 1, channel),
          px - ix,
        ),
        py - iy,
      );
    };
    const density =
      sample(u, v, 0) +
      0.13 * (sample(u * 2.08 + 0.34, v * 2.08 + 0.12, 1) - 0.5);
    const threshold = season === 3 ? 0.38 : season === 2 ? 0.44 : 0.46;
    const cover = T.MathUtils.smoothstep(density, threshold, threshold + 0.095);
    sun.current.intensity =
      [4.13, 4.55, 3.95, 2.32][season] * (1 - 0.4 * cover);
  });
  useLayoutEffect(() => {
    const material = sky.current.material;
    const original = material.fragmentShader;
    material.uniforms.cloudNoise = { value: texture };
    material.uniforms.cloudTime = time;
    material.uniforms.cloudSeason = time.season;
    material.fragmentShader =
      `
      uniform sampler2D cloudNoise;
      uniform float cloudTime, cloudSeason;
    ` +
      original
        .replace(
          "vWorldPosition - cameraPos",
          "vWorldPosition - cameraPosition",
        )
        .replace(
          "gl_FragColor = vec4( retColor, 1.0 );",
          `
        // Two cloud layers in world space. Their projected speed naturally
        // decreases toward the horizon, with soft extinction in the haze.
        float elevation=max(direction.y,.035);
        vec2 p=(direction.xz/elevation)*.36 + cameraPosition.xz*.00045;
        p+=vec2(-.0038,.0014)*cloudTime;
        float density=texture2D(cloudNoise,p).r;
        float detail=texture2D(cloudNoise,p*2.08+vec2(.34,.12)).g;
        density+=.13*(detail-.5);
        float threshold=cloudSeason>2.5?.38:cloudSeason>1.5?.44:.46;
        float cloud=smoothstep(threshold,threshold+.095,density);
        vec2 sunStep=normalize(vSunDirection.xz)*.025;
        float sunDensity=texture2D(cloudNoise,p+sunStep).r;
        float rim=clamp(.5+3.4*(density-sunDensity),0.,1.);
        vec3 shade=mix(vec3(.55,.64,.76),vec3(1.16,1.21,1.27),rim);
        vec3 cream=cloudSeason>1.5 && cloudSeason<2.5?vec3(1.,.81,.59):vec3(1.,.97,.91);
        vec3 cloudColor=shade*cream*(.92+.2*pow(max(0.,cosTheta),6.));
        float veil=smoothstep(.49,.67,texture2D(cloudNoise,p*.55+vec2(.21,cloudTime*.00028)).r)*.23;
        float horizon=smoothstep(.045,.22,direction.y);
        retColor=mix(retColor,vec3(.20,.47,.83),smoothstep(.09,.85,direction.y)*(.68-.25*pow(max(0.,cosTheta),3.)));
        retColor=mix(retColor,vec3(.79,.86,.94),veil*horizon*(1.-cloud));
        retColor=mix(retColor,cloudColor,cloud*horizon*.96);
        gl_FragColor = vec4(retColor,1.);
      `,
        );
    material.needsUpdate = true;
    return () => {
      material.fragmentShader = original;
      material.needsUpdate = true;
      texture.dispose();
    };
  }, [sky, texture, time]);
  return (
    <Sky
      ref={sky}
      distance={114}
      sunPosition={[17, 14, -15]}
      turbidity={[3.8, 2.6, 5.1, 6][season]}
      rayleigh={1.95}
      mieCoefficient={0.009}
    />
  );
}

// Sunlit mist sheets follow the light vector. Each fragment tests the very
// same directional shadow map that shades the grass, so branches interrupt
// the beams and only illuminated gaps in the canopy glow.
export function Sunbeams({ sun, season, landscape }) {
  const mesh = useRef();
  const locations = useMemo(() => {
    const points = [
      [-3, 9],
      [-1.9, 9.6],
      [1, 14],
      [2.5, 14.7],
      [4, 2],
      [-10, -3],
    ];
    landscape.traverse((o) => {
      if (o.userData.crown) points.push([o.position.x - 3, o.position.z + 2.6]);
    });
    return points;
  }, [landscape]);
  const uniforms = useMemo(
    () => ({
      shadowDepth: { value: null },
      shadowTransform: { value: new T.Matrix4() },
      strength: { value: 0 },
    }),
    [],
  );
  const temp = useMemo(
    () => ({
      obj: new T.Object3D(),
      axis: new T.Vector3(17, 14, -15).normalize(),
      view: new T.Vector3(),
      side: new T.Vector3(),
      normal: new T.Vector3(),
      basis: new T.Matrix4(),
    }),
    [],
  );
  useFrame(({ camera }) => {
    const shadow = sun.current?.shadow;
    mesh.current.visible = Boolean(shadow?.map?.depthTexture) && season !== 3;
    if (!mesh.current.visible) return;
    uniforms.shadowDepth.value = shadow.map.depthTexture;
    uniforms.shadowTransform.value = shadow.matrix;
    uniforms.strength.value =
      ((season === 2 ? 0.1 : 0.075) * sun.current.intensity) /
      [4.13, 4.55, 3.95, 2.32][season];
    let count = 0;
    for (const [x, z] of locations) {
      if ((x - camera.position.x) ** 2 + (z - camera.position.z) ** 2 > 19 ** 2)
        continue;
      const { obj, axis, view, side, normal, basis } = temp;
      obj.position.set(x + 3.1, 3.1, z - 2.7);
      view.copy(camera.position).sub(obj.position).normalize();
      side.crossVectors(axis, view).normalize();
      normal.crossVectors(side, axis);
      basis.makeBasis(side, axis, normal);
      obj.quaternion.setFromRotationMatrix(basis);
      obj.scale.set(2.3, 8.8, 1);
      obj.updateMatrix();
      mesh.current.setMatrixAt(count++, obj.matrix);
    }
    mesh.current.count = count;
    mesh.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh
      ref={mesh}
      args={[null, null, locations.length]}
      visible={false}
      frustumCulled={false}
      renderOrder={2}
    >
      <planeGeometry args={[1, 1]} />
      <shaderMaterial
        uniforms={uniforms}
        transparent
        depthWrite={false}
        side={T.DoubleSide}
        blending={T.AdditiveBlending}
        vertexShader={`
        varying vec2 st; varying vec4 shadowCoord;
        uniform mat4 shadowTransform;
        void main(){
          st=uv;
          vec4 world=modelMatrix*instanceMatrix*vec4(position,1.);
          shadowCoord=shadowTransform*world;
          gl_Position=projectionMatrix*viewMatrix*world;
        }
      `}
        fragmentShader={`
        precision highp sampler2DShadow;
        uniform sampler2DShadow shadowDepth;
        uniform float strength;
        varying vec2 st; varying vec4 shadowCoord;
        void main(){
          vec3 uv=shadowCoord.xyz/shadowCoord.w;
          if(any(lessThan(uv,vec3(0.)))||any(greaterThan(uv,vec3(1.)))) discard;
          float sun=texture(shadowDepth,vec3(uv.xy,uv.z-.0011));
          float edge=1.-smoothstep(.04,.5,abs(st.x-.5));
          float fade=smoothstep(0.,.23,st.y)*(1.-smoothstep(.55,1.,st.y));
          gl_FragColor=vec4(1.,.87,.59,strength*sun*edge*fade);
          #include <colorspace_fragment>
        }
      `}
      />
    </instancedMesh>
  );
}
