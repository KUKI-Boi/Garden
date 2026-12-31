import * as T from "three";

// Cache only genuinely static depth casters. Dynamic foliage buffers,
// articulated models and interactive objects are still rendered in the usual
// shadow pass. The cached depth is bit-for-bit copied into the actual shadow
// target before drawing those moving casters, preserving the existing PCF
// resolution, light, bias and shadow blending.
export function installShadowCache(renderer, roots, getSun) {
  const map = renderer.shadowMap;
  const original = map.render;
  const staticCasters = new Set();
  for (let i = 0; i < roots.length; i++) {
    // The cherry changes its instance detail with the view.
    if (i === 2) continue;
    roots[i].traverse((object) => {
      if (
        !object.isMesh ||
        !object.castShadow ||
        object.instanceMatrix?.usage === T.DynamicDrawUsage
      )
        return;
      for (let parent = object.parent; parent; parent = parent.parent)
        if (parent.userData.crown) return;
      staticCasters.add(object);
    });
  }
  let cache = null,
    previousKey = "",
    disabled = false,
    checkedCopies = 0;
  const staticLayer = 1,
    dynamicLayer = 2;
  const originalClear = renderer.clear;
  function call(lights, scene, camera) {
    return original.call(map, lights, scene, camera);
  }
  function copyDepth(source, destination) {
    renderer.copyTextureToTexture(
      source.depthTexture,
      destination.depthTexture,
    );
  }
  function ensureCache(shadow) {
    if (
      cache &&
      cache.width === shadow.map.width &&
      cache.height === shadow.map.height
    )
      return;
    cache?.dispose();
    const { width, height, depthTexture } = shadow.map;
    const depth = new T.DepthTexture(width, height, depthTexture.type);
    depth.format = depthTexture.format;
    depth.compareFunction = depthTexture.compareFunction;
    depth.minFilter = depthTexture.minFilter;
    depth.magFilter = depthTexture.magFilter;
    cache = new T.WebGLRenderTarget(width, height, {
      depthTexture: depth,
      depthBuffer: true,
      stencilBuffer: false,
    });
    renderer.initRenderTarget(cache);
    previousKey = "";
  }
  function visible(object) {
    for (let parent = object; parent; parent = parent.parent)
      if (!parent.visible) return false;
    return true;
  }
  map.render = function (lights, scene, camera) {
    const sun = getSun();
    if (
      disabled ||
      !sun ||
      lights.length !== 1 ||
      lights[0] !== sun ||
      map.type !== T.PCFShadowMap ||
      !map.enabled ||
      (!map.needsUpdate && !map.autoUpdate)
    ) {
      return call(lights, scene, camera);
    }
    const shadow = sun.shadow,
      layers = shadow.camera.layers;
    const oldMask = layers.mask;
    try {
      // Classify every current caster, including newly planted flowers and
      // remote riders. The ordinary camera layer is kept intact.
      scene.traverseVisible((object) => {
        if (!object.isMesh || !object.castShadow) return;
        const fixed = staticCasters.has(object);
        object.layers.enable(fixed ? staticLayer : dynamicLayer);
        object.layers.disable(fixed ? dynamicLayer : staticLayer);
      });
      // A geometry/visibility change invalidates the cache even when the
      // light has not moved. Static objects never change their transform.
      const key = [
        sun.position.x,
        sun.position.y,
        sun.position.z,
        sun.target.position.x,
        sun.target.position.y,
        sun.target.position.z,
        shadow.mapSize.x,
        shadow.mapSize.y,
      ];
      for (const object of staticCasters) {
        if (visible(object))
          key.push(
            object.id,
            object.geometry.id,
            object.count ?? 1,
            object.instanceMatrix?.version ?? 0,
          );
      }
      const signature = key.join(":");
      if (!cache || !shadow.map || signature !== previousKey) {
        layers.set(staticLayer);
        map.needsUpdate = true;
        shadow.needsUpdate = true;
        call(lights, scene, camera);
        ensureCache(shadow);
        copyDepth(shadow.map, cache);
        previousKey = signature;
      } else {
        copyDepth(cache, shadow.map);
      }

      // The stock shadow renderer clears its framebuffer before rendering
      // casters. This one pass must retain the cached static depth.
      layers.set(dynamicLayer);
      map.needsUpdate = true;
      shadow.needsUpdate = true;
      renderer.clear = function (...args) {
        if (renderer.getRenderTarget() === shadow.map) return;
        return originalClear.apply(renderer, args);
      };
      call(lights, scene, camera);
      renderer.clear = originalClear;
      // Validate both copy directions once. Repeated getError() calls can
      // synchronize the driver and stall an otherwise asynchronous frame.
      if (checkedCopies < 2) {
        checkedCopies++;
        if (renderer.getContext().getError() !== renderer.getContext().NO_ERROR)
          throw new Error(
            "Depth cache unsupported by this WebGL implementation",
          );
      }
    } catch (error) {
      // Keep the standard shadow path on drivers without compatible
      // depth-framebuffer copying.
      disabled = true;
      previousKey = "";
      renderer.clear = originalClear;
      layers.mask = oldMask;
      map.needsUpdate = true;
      shadow.needsUpdate = true;
      call(lights, scene, camera);
      console.warn("Using normal garden shadows:", error.message);
    } finally {
      renderer.clear = originalClear;
      layers.mask = oldMask;
    }
  };
  const reset = () => {
    cache?.dispose();
    cache?.depthTexture?.dispose();
    cache = null;
    previousKey = "";
    checkedCopies = 0;
    disabled = false;
  };
  renderer.domElement.addEventListener("webglcontextrestored", reset);
  return () => {
    map.render = original;
    renderer.domElement.removeEventListener("webglcontextrestored", reset);
    reset();
  };
}
