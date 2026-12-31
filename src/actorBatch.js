import * as T from "three";

// Combine identical opaque primitives from articulated groups into one
// instanced draw. The original per-part object transforms remain available to
// the animation and attachment code, and every primitive keeps its own matrix
// and color. The batch lives in actor-local space, so walking or cycling
// doesn't require uploading the stationary parts of the model.
export function batchActor(root) {
  const groups = new Map();
  root.traverse((mesh) => {
    if (
      !mesh.isInstancedMesh ||
      !mesh.userData.builderShape ||
      mesh.material.transparent
    )
      return;
    const m = mesh.material;
    // Builder materials differ by shape, shader, finish and shadow behavior.
    const key = [
      mesh.geometry.uuid,
      mesh.userData.builderShape,
      m.customProgramCacheKey(),
      m.color.getHex(),
      m.metalness,
      m.roughness,
      m.side,
      m.vertexColors,
      mesh.castShadow,
      mesh.receiveShadow,
    ].join(":");
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(mesh);
  });
  const batches = [];
  for (const sources of groups.values()) {
    if (sources.length < 2) continue;
    const first = sources[0];
    const capacity = sources.reduce((n, m) => n + m.count, 0);
    const mesh = new T.InstancedMesh(first.geometry, first.material, capacity);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.castShadow = first.castShadow;
    mesh.receiveShadow = first.receiveShadow;
    mesh.frustumCulled = false;
    mesh.count = 0;
    const entries = sources.map((source) => {
      // The object graph is retained for animation and disposal.
      source.visible = false;
      return { source, last: new T.Matrix4(), offset: -1, active: false };
    });
    root.add(mesh);
    batches.push({ mesh, entries });
  }
  if (!batches.length) return () => {};
  const relative = new T.Matrix4(),
    local = new T.Matrix4(),
    matrix = new T.Matrix4();
  const color = new T.Color();
  function update() {
    if (!root.visible) return;
    for (const { mesh, entries } of batches) {
      let count = 0,
        firstChanged = Infinity,
        lastChanged = -1,
        colorsDirty = false;
      for (const entry of entries) {
        const source = entry.source;
        let active = true;
        // Source meshes are hidden only to avoid a duplicate draw. Parent
        // visibility still controls optional items such as the tea cup.
        for (
          let parent = source.parent;
          parent && parent !== root;
          parent = parent.parent
        ) {
          if (!parent.visible) {
            active = false;
            break;
          }
        }
        if (!active) {
          entry.active = false;
          continue;
        }
        relative.identity();
        for (let node = source; node !== root; node = node.parent) {
          if (node.matrixAutoUpdate) node.updateMatrix();
          relative.premultiply(node.matrix);
        }
        const moved =
          !entry.active ||
          entry.offset !== count ||
          !entry.last.equals(relative);
        if (moved) {
          for (let i = 0; i < source.count; i++) {
            source.getMatrixAt(i, local);
            matrix.multiplyMatrices(relative, local);
            mesh.setMatrixAt(count + i, matrix);
            if (entry.offset !== count || !entry.active) {
              source.getColorAt(i, color);
              mesh.setColorAt(count + i, color);
              colorsDirty = true;
            }
          }
          firstChanged = Math.min(firstChanged, count);
          lastChanged = Math.max(lastChanged, count + source.count - 1);
          entry.last.copy(relative);
        }
        entry.offset = count;
        entry.active = true;
        count += source.count;
      }
      mesh.count = count;
      if (lastChanged >= 0) {
        mesh.instanceMatrix.clearUpdateRanges();
        mesh.instanceMatrix.addUpdateRange(
          firstChanged * 16,
          (lastChanged - firstChanged + 1) * 16,
        );
        mesh.instanceMatrix.needsUpdate = true;
      }
      if (colorsDirty && mesh.instanceColor)
        mesh.instanceColor.needsUpdate = true;
    }
  }
  update();
  return update;
}
