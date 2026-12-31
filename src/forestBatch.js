import * as T from "three";
import { useCoarseShadow } from "./visibility";

// The same six tree archetypes appear hundreds of times. Submit a shared
// geometry once per visible material and detail level. A separate suffix
// holds offscreen casters that still intersect the sunlight frustum, so the
// main camera never draws them just to preserve their shadows.
export function batchForest(forest, trees) {
  const batches = new Map();
  const mainFrustum = new T.Frustum();
  const projection = new T.Matrix4();
  forest.updateWorldMatrix(true, true);

  function getBatch(part, castShadow) {
    const key = [part.geometry.uuid, part.material.uuid, castShadow].join(":");
    if (batches.has(key)) return batches.get(key);
    const mesh = new T.InstancedMesh(
      part.geometry,
      part.material,
      trees.length,
    );
    mesh.frustumCulled = false;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = part.receiveShadow;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.count = 0;
    if (castShadow) useCoarseShadow(mesh);
    const batch = {
      mesh,
      resident: [],
      main: [],
      shadowOnly: [],
      mainCount: 0,
      shadowCount: 0,
    };
    const before = mesh.onBeforeShadow,
      after = mesh.onAfterShadow;
    mesh.onBeforeShadow = (...args) => {
      mesh.count = batch.shadowCount;
      before.apply(mesh, args);
    };
    mesh.onAfterShadow = (...args) => {
      after.apply(mesh, args);
      mesh.count = batch.mainCount;
    };
    forest.add(mesh);
    // A batch's object transform is identity in the fixed woodland root.
    mesh.updateWorldMatrix(true,false);
    mesh.matrixAutoUpdate = false;
    mesh.matrixWorldAutoUpdate = false;
    batches.set(key, batch);
    return batch;
  }

  return function update(camera, shadowFrustum, captureAll = false) {
    if (!captureAll) {
      projection.multiplyMatrices(
        camera.projectionMatrix,
        camera.matrixWorldInverse,
      );
      mainFrustum.setFromProjectionMatrix(projection);
    }
    for (const batch of batches.values()) {
      batch.main.length = 0;
      batch.shadowOnly.length = 0;
    }
    for (const tree of trees) {
      if (tree.visible) {
        for (const part of tree.children) {
          if (!part.visible) continue;
          const visible = captureAll || mainFrustum.intersectsObject(part);
          const caster =
            part.castShadow &&
            (!shadowFrustum || shadowFrustum.intersectsObject(part));
          if (!visible && !caster) continue;
          const batch = getBatch(part, caster);
          if (visible) batch.main.push(part);
          else batch.shadowOnly.push(part);
        }
      }
      // Original meshes retain their geometry, dimensions and transforms for
      // collision/visibility calculations. Only the batches enter render lists.
      tree.visible = false;
    }
    for (const batch of batches.values()) {
      const { mesh, main, shadowOnly, resident } = batch;
      const total = main.length + shadowOnly.length;
      let first = Infinity,
        last = -1;
      for (let i = 0; i < total; i++) {
        const part = i < main.length ? main[i] : shadowOnly[i - main.length];
        if (resident[i] === part) continue;
        resident[i] = part;
        mesh.setMatrixAt(i, part.matrixWorld);
        first = Math.min(first, i);
        last = i;
      }
      batch.mainCount = main.length;
      batch.shadowCount = total;
      mesh.count = main.length;
      mesh.visible = total > 0;
      if (last >= 0) {
        mesh.instanceMatrix.clearUpdateRanges();
        mesh.instanceMatrix.addUpdateRange(first * 16, (last - first + 1) * 16);
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
  };
}
