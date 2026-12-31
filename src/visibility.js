import * as T from "three";

// Keep the original vertices, UVs, and smooth normals. Only skip intermediate
// samples along curves when their projected sagitta is below a pixel.
const coarse = new WeakMap();
// All five scenery roots stay fixed in the world. Wind, growing plants, and
// tree LODs modify shader uniforms or instance buffers, never these object
// transforms. Cache matrices once instead of walking thousands of static
// nodes on every main render and shadow pass.
export function freezeSceneryTransforms(root) {
  root.updateWorldMatrix(true, true);
  root.traverse((object) => {
    object.matrixAutoUpdate = false;
    object.matrixWorldAutoUpdate = false;
  });
  root.updateMatrixWorld = () => {};
}
export function reducedGeometry(source) {
  return coarse.get(source) ?? source;
}

const shadowGeometry = new WeakMap();
// On a 1024px shadow map, fine petal folds and bark rings smaller than a
// shadow texel don't need their full render tessellation. Keep both index
// ranges in a single buffer so switching passes never uploads new geometry.
export function useCoarseShadow(mesh) {
  const source = mesh.geometry;
  let combined = source.userData.shadowRange
    ? source
    : shadowGeometry.get(source);
  if (!combined) {
    const reduced = coarse.get(source);
    if (
      !reduced ||
      !source.index ||
      reduced.index.count >= source.index.count * 0.8
    )
      return;
    const lowCount = reduced.index.count,
      fullCount = source.index.count;
    const IndexArray = source.index.array.constructor;
    const indices = new IndexArray(lowCount + fullCount);
    indices.set(reduced.index.array);
    indices.set(source.index.array, lowCount);
    combined = new T.BufferGeometry();
    for (const [name, attribute] of Object.entries(source.attributes))
      combined.setAttribute(name, attribute);
    combined.morphAttributes = source.morphAttributes;
    combined.morphTargetsRelative = source.morphTargetsRelative;
    combined.setIndex(new T.BufferAttribute(indices, 1));
    combined.boundingSphere = source.boundingSphere?.clone() ?? null;
    combined.boundingBox = source.boundingBox?.clone() ?? null;
    combined.userData.shadowRange = { lowCount, fullCount };
    combined.setDrawRange(lowCount, fullCount);
    coarse.set(combined, reduced);
    shadowGeometry.set(source, combined);
  }
  mesh.geometry = combined;
  mesh.onBeforeShadow = (_r, _o, _c, _s, geometry) => {
    const range = geometry.userData.shadowRange;
    if (range) geometry.setDrawRange(0, range.lowCount);
  };
  mesh.onAfterShadow = (_r, _o, _c, _s, geometry) => {
    const range = geometry.userData.shadowRange;
    if (range) geometry.setDrawRange(range.lowCount, range.fullCount);
  };
}
export function distantIndex(source, indices) {
  const geometry = new T.BufferGeometry();
  for (const [name, attr] of Object.entries(source.attributes))
    geometry.setAttribute(name, attr);
  geometry.morphAttributes = source.morphAttributes;
  geometry.morphTargetsRelative = source.morphTargetsRelative;
  geometry.setIndex(indices);
  coarse.set(source, geometry);
  return geometry;
}

function grid(source) {
  if (coarse.has(source)) return coarse.get(source);
  const { widthSegments: w, heightSegments: h } = source.parameters || {};
  if (!(w >= 6 && h >= 6)) return;
  const faces = [];
  const sx = w >= 24 ? Math.floor(w / 10) : 2;
  const sy = h >= 12 ? Math.floor(h / 7) : 3;
  for (let y = 0; y < h; y += sy)
    for (let x = 0; x < w; x += sx) {
      const a = y * (w + 1) + x,
        b = a + Math.min(sx, w - x);
      const dy = Math.min(sy, h - y) * (w + 1);
      faces.push(a, a + dy, b, b, a + dy, b + dy);
    }
  return distantIndex(source, faces);
}

export function staticDetails(roots) {
  const entries = [];
  for (const root of roots) {
    root.updateWorldMatrix(true, true);
    root.traverse((m) => {
      m.matrixAutoUpdate = false;
      if (!m.isMesh || m.frustumCulled === false || m.parent?.userData.crown)
        return;
      const source = m.geometry;
      const bound = m.isInstancedMesh ? m : source;
      if (!bound.boundingSphere) bound.computeBoundingSphere();
      const sphere = bound.boundingSphere.clone().applyMatrix4(m.matrixWorld);
      if (sphere.radius > 40 || !Number.isFinite(sphere.radius)) return;
      const reduced = m.isInstancedMesh ? grid(source) : coarse.get(source);
      const threshold =
        source.type === "SphereGeometry"
          ? 38
          : source.type === "PlaneGeometry"
            ? 11
            : 20;
      const distance = m.userData.curveDistance ?? threshold;
      entries.push({ m, source, reduced, sphere, distance });
    });
  }
  const view = new T.Vector3();
  const last = new T.Matrix4();
  let lastDensity = 0,
    lastFar = 0;
  return (camera, far, height) => {
    const density = camera.projectionMatrix.elements[5] * height;
    if (
      lastDensity === density &&
      lastFar === far &&
      last.equals(camera.matrixWorldInverse)
    )
      return;
    last.copy(camera.matrixWorldInverse);
    lastDensity = density;
    lastFar = far;
    for (const { m, source, reduced, sphere, distance } of entries) {
      const depth = -view
        .copy(sphere.center)
        .applyMatrix4(camera.matrixWorldInverse).z;
      const near = depth - sphere.radius;
      m.visible = near <= far;
      if (reduced)
        m.geometry =
          view.length() - sphere.radius > (distance * density) / 1200
            ? reduced
            : source;
    }
  };
}
