import { staticDetails, freezeSceneryTransforms } from "./visibility";
import { light, touchDevice, mobilePixelRatio } from "./quality";
export { preparePortrait } from "./portrait";
export { Viewer } from "./Viewer";
import React, { useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Sparkles, useTexture } from "@react-three/drei";
import * as T from "three";
import { contact } from "./nature";
import { garden } from "./garden";
import Optics from "./Optics";
import { GardenSky, Sunbeams } from "./Atmosphere";
import { installShadowCache } from "./shadowCache";
import { Company, useEquipment, poseFor } from "./Company";
import { PI, sin, cos, random, blade } from "./models";
import flowers from "./data/flowers.json";
import { step } from "./sound";

const { damp } = T.MathUtils;
import { pathDistance, floorHeight } from "./layout";
import { simulate, axleHeight, inHouse } from "./session";
import { Canvas } from "@react-three/fiber";
export default function Scene(props) {
  const [mobileDpr, setMobileDpr] = React.useState(() =>
    mobilePixelRatio(innerWidth, innerHeight, devicePixelRatio),
  );
  React.useEffect(() => {
    if (!touchDevice) return;
    const resize = () =>
      setMobileDpr(mobilePixelRatio(innerWidth, innerHeight, devicePixelRatio));
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  return (
    <Canvas
      frameloop={props.panel || !props.user ? "demand" : "always"}
      shadows="percentage"
      dpr={touchDevice ? mobileDpr : light ? 0.89 : [1, 1.5]}
      camera={{ fov: 49, near: 0.06, far: 340 }}
      gl={{ antialias: light || touchDevice }}
      onCreated={({ gl }) => {
        gl.toneMapping = T.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.16;
        props.setProgress(76);
      }}
    >
      <World {...props} />
      {!light && !touchDevice && <Optics />}
    </Canvas>
  );
}
function Particles({ g, ride, paused, season }) {
  const mesh = useRef(),
    obj = useMemo(() => new T.Object3D(), []);
  const petal = useMemo(() => blade("notched"), []);
  const wake = useRef({ distance: 0, index: 90 });
  const drops = useMemo(() => {
    let r = random();
    return Array.from({ length: 116 }, (_, i) => ({
      x: r() * 11 - 12,
      z: r() * 10 - 1,
      y: r() * 5,
      age: 2,
    }));
  }, []);
  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime,
      p = g.player;
    const pool = wake.current;
    if (ride && !paused && p.speed > 0.3) {
      pool.distance += Math.min(dt, 0.14) * p.speed;
      while (pool.distance > 0.23) {
        pool.distance -= 0.23;
        const offset = 0.94 + pool.distance;
        Object.assign(drops[pool.index], {
          age: 0,
          x: p.x + offset * sin(p.yaw),
          z: p.z + offset * cos(p.yaw),
        });
        pool.index = 90 + ((pool.index - 89) % 26);
      }
    }
    drops.forEach((v, i) => {
      if (i < 90) {
        obj.position.set(
          (season === 3 ? p.x + v.x * 1.6 + 10 : v.x) + sin(t + v.y),
          (v.y + 5 - ((t * 0.51) % 5)) % 5,
          (season === 3 ? p.z + v.z * 1.65 - 7 : v.z) + cos(t * 0.6 + i),
        );
        obj.scale
          .set(0.021, 0.033, 0.015)
          .multiplyScalar([1, 0.46, 1.52, 0.36][season]);
      } else {
        if (!paused) v.age += Math.min(dt, 0.14);
        obj.position.set(
          v.x + sin(i) * v.age * 0.61,
          0.086 + v.age * (1.16 + 0.32 * cos(i) - 0.52 * v.age),
          v.z + cos(i) * v.age * 0.55,
        );
        obj.scale
          .set(0.042, 0.059, 0.032)
          .multiplyScalar(Math.max(0, 1 - (v.age / 1.45) ** 2));
      }
      obj.rotation.set(t + i, t * 2, i);
      obj.updateMatrix();
      mesh.current.setMatrixAt(i, obj.matrix);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={mesh} args={[null, null, 116]} frustumCulled={false}>
      <primitive object={petal} attach="geometry" />
      <meshLambertMaterial
        color={["#ffb9c9", "#e0edae", "#e28426", "#ffffff"][season]}
        emissive={["#612436", "#41430d", "#6f330d", "#aaaec5"][season]}
        side={T.DoubleSide}
        vertexColors
      />
    </instancedMesh>
  );
}
// Batch all collection markers. Their small lights share one GPU clock.
function Fireflies({ wind }) {
  const positions = useMemo(() => {
    const r = random(312);
    return new Float32Array(
      flowers.flatMap((f) =>
        Array.from({ length: 6 }, () => [
          f.position[0] + 0.8 * (r() - 0.5),
          f.scale * (f.id === "sunflower" ? 2.1 : 1.73) + 0.68 * (r() - 0.5),
          f.position[2] + 0.8 * (r() - 0.5),
        ]).flat(),
      ),
    );
  }, []);
  return (
    <points>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <shaderMaterial
        depthWrite={false}
        transparent
        blending={T.AdditiveBlending}
        uniforms={{ time: wind }}
        vertexShader={`uniform float time; varying float alpha;
      void main(){
        vec3 p=position;
        float t=time*1.4+p.x*23.+p.z*7.;
        p+=vec3(.08*cos(t),.11*sin(t),.08*sin(t*.79));
        vec4 v=modelViewMatrix*vec4(p,1.);
        alpha=(.54+.38*cos(t*1.25))*(1.-smoothstep(12.,32.,-v.z));
        gl_PointSize=clamp(19./max(1.,-v.z),1.,9.);
        gl_Position=projectionMatrix*v;
      }`}
        fragmentShader={`varying float alpha;void main(){
      float glow=1.-smoothstep(0.,.5,length(gl_PointCoord-.5));
      gl_FragColor=vec4(1.,.88,.42,glow*alpha);
      }`}
      />
    </points>
  );
}
function World({
  g,
  eye,
  ride,
  ids,
  paused,
  onNear,
  setProgress,
  user,
  network,
  sit,
  emote,
  bouquet,
  planting,
  season = 0,
}) {
  const ground = useTexture("/ground.webp");
  const gl = useThree((state) => state.gl);
  React.useLayoutEffect(() => {
    // Retain grass, stone and bark texture detail at grazing camera angles.
    ground.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
    ground.needsUpdate = true;
  }, [ground, gl]);
  const wind = useRef({ value: 0, season: { value: season } }).current;
  React.useLayoutEffect(() => {
    wind.season.value = season;
    g.lastShadow = 0;
  }, [season, wind, g]);
  const scene = useMemo(() => garden(ground, wind), [ground, wind]),
    [person, bike] = useEquipment(user, ride, ids, bouquet);
  const updateDetails = useMemo(() => {
    const update = staticDetails([scene[0], scene[1], scene[3], scene[4]]);
    scene.forEach(freezeSceneryTransforms);
    return update;
  }, [scene]);
  // Probe the actual garden once for glass, enamel, spokes and brass.
  const probe = useMemo(() => {
    const target = new T.WebGLCubeRenderTarget(light ? 48 : 128, {
      type: T.HalfFloatType,
      generateMipmaps: true,
      minFilter: T.LinearMipmapLinearFilter,
    });
    const camera = new T.CubeCamera(0.12, 80, target);
    camera.position.set(0.32, 1.65, 14);
    return camera;
  }, []);
  React.useEffect(() => () => probe.renderTarget.dispose(), [probe]);
  const shadow = useMemo(() => contact(0.74), []);
  const sun = useRef(),
    sky = useRef(),
    target = useMemo(() => new T.Object3D(), []),
    ring = useRef(),
    dust = useRef(),
    trail = useRef();
  React.useLayoutEffect(() => {
    if (light) return installShadowCache(gl, scene, () => sun.current);
  }, [gl, scene]);
  useFrame(({ camera, clock, gl, scene: world }, delta) => {
    gl.shadowMap.autoUpdate = false;
    // During a quiet solo view the static canopy and terrain share the existing
    // shadow map. Refresh at the normal cadence when any visible actor moves
    // or the view changes the set of rendered plants.
    const activeShadow =
      Math.abs(g.player.speed) > 0.03 ||
      Math.abs(g.move.x) > 0.01 ||
      Math.abs(g.move.y) > 0.01 ||
      g.drag ||
      sit ||
      planting ||
      emote ||
      network.peers.length > 0 ||
      Math.abs(g.yaw - g.view.yaw) > 0.015 ||
      Math.abs(g.pitch - g.view.pitch) > 0.015;
    const shadowInterval = light ? (activeShadow ? 0.24 : 0.82) : 0.095;
    if (
      !g.lastShadow ||
      clock.elapsedTime - g.lastShadow > shadowInterval ||
      g.lastRide !== ride
    ) {
      gl.shadowMap.needsUpdate = true;
      g.lastShadow = clock.elapsedTime;
      g.lastRide = ride;
    }
    if (!g.loaded) {
      scene[1].userData.update(camera, camera.position, null, true);
      gl.shadowMap.needsUpdate = false;
      sky.current.position.copy(probe.position);
      probe.update(gl, world);
      world.environment = probe.renderTarget.texture;
      world.environmentIntensity = 0.31;
      gl.shadowMap.needsUpdate = true;
      g.loaded = true;
      requestAnimationFrame(() => setProgress(100));
    }
    wind.value = clock.elapsedTime;
    const dt = Math.min(0.14, delta),
      p = g.player,
      b = g.bike;
    if (!paused && !sit && !planting) simulate(g, ride, dt);
    if (ride && !g.drag && !paused) {
      g.look -= dt;
      if (g.look <= 0 && (eye || Math.abs(p.speed) > 0.01)) {
        g.chaseOffset = damp(g.chaseOffset, 0, 1.25, dt);
        const diff = p.yaw + g.chaseOffset - g.view.yaw;
        g.view.yaw +=
          Math.atan2(sin(diff), cos(diff)) *
          (1 - Math.exp(-dt * (eye ? 36 : 9)));
      }
    }
    g.yaw = damp(g.yaw, g.view.yaw, ride ? 24 : 15, dt);
    g.pitch = damp(g.pitch, g.view.pitch, 15, dt);
    const together =
      ride &&
      !eye &&
      network.peers.some(
        (friend) =>
          Math.hypot(friend.state.m[0] - p.x, friend.state.m[1] - p.z) < 5,
      );
    g.distance = damp(
      g.distance,
      g.view.distance + (together ? 0.82 : 0),
      6,
      dt,
    );
    if (!paused && Math.abs(p.speed) > 0.21 && (g.foley -= dt) <= 0) {
      if (!ride || !g.pedal) step(pathDistance(p.x, p.z) < 1.41, ride);
      g.foley = ride ? 0.09 : 0.3;
    }
    const stride = Math.min(Math.abs(p.speed) / 2, 1),
      { y, pitch } = axleHeight(b),
      floor = ride ? y : floorHeight(p.x, p.z);
    const pose = poseFor(g.social, clock.elapsedTime);
    pose.distant = g.distance > gl.domElement.height * 0.0055;
    person.body.position.set(
      p.x,
      floor +
        (ride
          ? 0.073
          : sit
            ? -0.682
            : 0.008 - 0.389 * pose.plant - 0.077 * sin(g.phase) ** 2 * stride),
      p.z,
    );
    person.body.rotation.set(ride ? pitch : 0, p.yaw, g.lean, "YXZ");
    if (!eye)
      person.animate(
        ride ? g.crank : g.phase,
        stride,
        g.steer,
        g.lean,
        g.support,
        pose,
      );
    bike.body.position.set(b.x, y + 0.003, b.z);
    bike.body.rotation.set(pitch, b.yaw, g.lean, "YXZ");
    bike.wheels[0].rotation.x = g.frontSpin;
    bike.wheels[1].rotation.x = g.spin;
    bike.stand.visible = !ride;
    bike.fork.rotation.y = g.steer;
    bike.crank.rotation.x = g.crank;
    bike.platforms.forEach((o) => (o.rotation.x = -g.crank));
    if (gl.shadowMap.needsUpdate) {
      target.position.set(Math.round(p.x / 3) * 3, 0, Math.round(p.z / 3) * 3);
      sun.current.position.set(
        target.position.x + 17,
        14,
        target.position.z - 15,
      );
    }
    const dist = ([X, , Z]) => Math.hypot(p.x - X, p.z - Z);
    const f = flowers
      .filter((v) => dist(v.position) < 2.46)
      .sort((a, b) => dist(a.position) - dist(b.position))[0];
    const nearBike = Math.hypot(p.x - b.x, p.z - b.z) < 2.85;
    const craft =
      Math.hypot(p.x - T.MathUtils.clamp(p.x, 6.5, 9.7), p.z - 5.82) < 2.14 &&
      p.z > 5;
    const picnic = Math.abs(p.x + 5) < 1.68 && Math.abs(p.z - 7.02) < 1.09;
    const gram = Math.hypot(p.x + 6.45, p.z - 7.3) < 2.25;
    const grass = !picnic && pathDistance(p.x, p.z) > 1.44;
    const spot = [craft, picnic, gram, grass].join();
    if (f !== g.flower || nearBike !== g.nearBike || spot !== g.spot) {
      g.spot = spot;
      g.flower = f;
      g.nearBike = nearBike;
      onNear({ f, nearBike, craft, grass, picnic, gram });
    }
    ring.current.visible = !!f;
    if (f) {
      ring.current.position.set(f.position[0], 0.133, f.position[2]);
      ring.current.scale.setScalar(0.86 + 0.074 * sin(clock.elapsedTime * 4));
    }
    const h = floor + (ride ? 0.948 : sit ? 0.61 : planting ? 0.82 : 1.09),
      radius = g.distance * cos(g.pitch);
    camera.position.set(
      p.x + radius * sin(g.yaw),
      h + g.distance * sin(g.pitch),
      p.z + radius * cos(g.yaw),
    );
    camera.lookAt(p.x, h, p.z);
    person.body.visible = !eye;
    person.updateBatch?.();
    bike.updateBatch?.();
    trail.current.visible = !eye;
    if (!eye && g.view.pitch < -0.13) g.view.pitch = -0.13;
    const fov = eye
      ? Math.max(43, Math.min(73, 64 + (g.distance - 5.05) * 6))
      : ride
        ? 43
        : 49;
    if (camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    if (eye) {
      const bob = ride ? 0 : 0.018 * stride * sin(g.phase * 2);
      camera.position.set(
        p.x,
        (ride ? 1.59 : sit ? 0.851 : 1.51) + floor + bob,
        p.z,
      );
      camera.rotation.set(-g.pitch, g.yaw, g.lean * 0.26, "YXZ");
    }
    // Cut away scenery between the avatar and camera
    scene[3].visible = true;
    scene[2].visible = true;
    for (let i = 0.1; !eye && i <= 1; i += 0.1) {
      let X = p.x + i * radius * sin(g.yaw),
        Z = p.z + i * radius * cos(g.yaw);
      if (inHouse(X, Z)) scene[3].visible = false;
      if (Math.hypot(X + 7, Z - 4) < 0.82) scene[2].visible = false;
    }
    camera.updateMatrixWorld();
    // Centre the atmosphere on the viewer. Follow translation
    // only, keeping the sun fixed in world space even at the garden boundary.
    sky.current.position.copy(camera.position);
    updateDetails(camera, world.fog.far, gl.domElement.height);
    if (light && gl.shadowMap.needsUpdate) {
      sun.current.updateMatrixWorld();
      target.updateMatrixWorld();
      sun.current.shadow.updateMatrices(sun.current, camera);
    }
    scene[1].userData.update(
      camera,
      p,
      light ? sun.current.shadow.getFrustum() : null,
    );
    dust.current.position.set(p.x, 2.6, p.z);
    trail.current.position.set(p.x, floor + 0.081, p.z);
  });
  return (
    <>
      <primitive object={target} />
      <GardenSky sky={sky} sun={sun} time={wind} season={season} />
      <fog
        attach="fog"
        args={[
          ["#e6d8b8", "#d5e5de", "#f2c58f", "#d9e4ef"][season],
          11,
          light ? 49 : 69,
        ]}
      />
      <hemisphereLight
        args={[
          "#d1e4fc",
          season === 3 ? "#bed5f0" : "#d8ba88",
          season === 3 ? 1.32 : 0.81,
        ]}
      />
      <directionalLight
        position={[6, 7, 13]}
        color="#fff6ef"
        intensity={0.24}
      />
      <directionalLight
        ref={sun}
        target={target}
        position={[14, 20, -12]}
        color={["#ffe1b8", "#fff2d5", "#ffc485", "#edf6ff"][season]}
        intensity={[4.13, 4.55, 3.95, 2.32][season]}
        castShadow
        shadow-mapSize={light ? [1024, 1024] : [2048, 2048]}
        shadow-camera-left={-18}
        shadow-camera-right={18}
        shadow-camera-top={18}
        shadow-camera-bottom={-18}
        shadow-camera-far={62}
        shadow-normalBias={0.012}
        shadow-bias={-0.00008}
        shadow-radius={2.3}
      />
      {scene.map((o) => (
        <primitive key={o.uuid} object={o} />
      ))}
      <primitive object={bike.body}>
        {[-0.658, 0.658].map((z) => (
          <mesh
            key={z}
            rotation-x={-PI / 2}
            position={[0, 0.016, z]}
            material={shadow}
          >
            <planeGeometry args={[0.4, 0.8]} />
          </mesh>
        ))}
      </primitive>
      <primitive object={person.body} />
      <Company {...{ person, network, sit, emote }} />
      <mesh ref={trail} rotation-x={-PI / 2} scale={[0.38, 0.28, 1]}>
        <planeGeometry args={[2.6, 2.8]} />
        <primitive object={shadow} attach="material" />
      </mesh>
      <Fireflies wind={wind} />
      <group ref={ring}>
        <mesh rotation-x={PI / 2}>
          <torusGeometry args={[0.89, 0.008, 8, 56]} />
          <meshBasicMaterial transparent opacity={0.65} color="#fff6a4" />
        </mesh>
        <pointLight
          position={[0, 1, 0]}
          intensity={0.115}
          color="#ffee80"
          distance={2}
        />
        <Sparkles
          count={24}
          position={[0, 1, 0]}
          scale={[1.5, 2, 1.5]}
          size={1.9}
          color="#fff285"
        />
      </group>
      <group ref={dust}>
        <Sparkles
          count={220}
          size={1.63}
          scale={[16, 6, 17]}
          color={season === 3 ? "#ffffff" : "#ffe574"}
          speed={0.42}
          opacity={0.68}
        />
      </group>
      <Sunbeams sun={sun} season={season} landscape={scene[1]} />
      <Particles {...{ g, ride, paused, season }} />
    </>
  );
}
