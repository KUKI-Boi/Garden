import React, { useEffect, useRef } from 'react'
import * as T from 'three'
import { bouquet, disposeInstances } from './bouquet'
import { gardener } from './actors'
import { specimen } from './specimens'

// A single small renderer serves both the journal thumbnails and the
// draggable specimen. Never allocate a WebGL context per journal entry.
let studio
function makeStudio() {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true })
  let resolution = 0
  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 20)
  const light = new T.DirectionalLight('#fff0d2', 2.38)
  light.position.set(-3, 4, 4)
  const rim = new T.DirectionalLight('#ffeeec', 2.35)
  rim.position.set(3, 2, -4)
  scene.add(light, rim, new T.HemisphereLight('#fffaff', '#ecd6b7', 1.71))
  const material = new T.MeshStandardMaterial({
    side: T.DoubleSide,
    vertexColors: true,
    roughness: 0.8,
  })
  const mesh = new T.Mesh(undefined, material)
  scene.add(mesh)
  return (canvas, flower, yaw, pitch) => {
    // Journal tiles do not need the full rotary viewer's drawing buffer.
    const requested = Math.min(840, Math.max(192, canvas.width * 2))
    if (resolution !== requested) {
      renderer.setSize(requested, requested, false)
      resolution = requested
    }
    if (flower.model) {
      mesh.visible = false
      scene.add(flower.model)
      const center = flower.user ? 1.385 : 0.53
      const half = flower.user ? 0.355 : 0.84
      camera.left = camera.bottom = -half
      camera.right = camera.top = half
      camera.position
        .setFromSphericalCoords(4, Math.PI / 2 - pitch, yaw)
        .add(new T.Vector3(0, center, 0))
      camera.lookAt(0, center, 0)
      camera.updateProjectionMatrix()
      renderer.render(scene, camera)
      const c = canvas.getContext('2d')
      c.clearRect(0, 0, canvas.width, canvas.height)
      c.drawImage(renderer.domElement, 0, 0, canvas.width, canvas.height)
      scene.remove(flower.model)
      mesh.visible = true
      return
    }
    const geo = specimen(flower)
    mesh.geometry = geo
    if (!geo.boundingBox) geo.computeBoundingBox()
    const box = geo.boundingBox
    const { x, y, z } = box.getCenter(new T.Vector3())
    const size = box.getSize(new T.Vector3())
    const target = new T.Vector3(x, y + size.y * 0.22, z)
    const half = Math.max(size.y * 0.346, size.x * 0.52, size.z * 0.55)
    camera.left = camera.bottom = -half
    camera.right = camera.top = half
    camera.position.setFromSphericalCoords(3, Math.PI / 2 - pitch, yaw).add(target)
    camera.lookAt(target)
    camera.updateProjectionMatrix()
    renderer.render(scene, camera)
    const ctx = canvas.getContext('2d')
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(renderer.domElement, 0, 0, canvas.width, canvas.height)
  }
}
export function Viewer({ flower, size = 48, interactive = false }) {
  const ref = useRef()
  useEffect(() => {
    const draw = (studio ??= makeStudio())
    const canvas = ref.current
    let model, gardenerPose, timer
    if (flower.user) {
      const actor = gardener(false, flower.user)
      gardenerPose = actor.animate
      actor.animate(0, 0)
      model = actor.body
      model.rotation.y = 2.86
    }
    if (flower.ids) model = bouquet(flower)
    const obj = model ? { ...flower, model } : flower
    let yaw = 0,
      pitch = flower.user ? 0.06 : flower.ids ? 0.33 : 0.2,
      drag = null
    function render() {
      draw(canvas, obj, yaw, pitch)
    }
    render()
    if (!interactive)
      return () => {
        if (model) disposeInstances(model)
      }
    if (gardenerPose && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const tick = () => {
        if (!document.hidden) {
          gardenerPose(0, 0, 0, 0, 0, { time: performance.now() / 1000 })
          render()
        }
        timer = setTimeout(tick, 54)
      }
      timer = setTimeout(tick, 90)
    }
    canvas.onpointerdown = (e) => {
      drag = { x: e.clientX, y: e.clientY }
      canvas.setPointerCapture(e.pointerId)
    }
    canvas.onpointermove = (e) => {
      if (!drag) return
      yaw -= (e.clientX - drag.x) * 0.019
      pitch = Math.max(-1.29, Math.min(1.29, pitch + (e.clientY - drag.y) * 0.017))
      drag = { x: e.clientX, y: e.clientY }
      render()
    }
    canvas.onlostpointercapture = () => (drag = null)
    canvas.onkeydown = (e) => {
      if (!e.key.startsWith('Arrow')) return
      e.preventDefault()
      yaw += e.key === 'ArrowLeft' ? 0.2 : e.key === 'ArrowRight' ? -0.2 : 0
      pitch = Math.max(
        -1.29,
        Math.min(1.29, pitch + (e.key === 'ArrowUp' ? 0.18 : e.key === 'ArrowDown' ? -0.18 : 0)),
      )
      render()
    }
    return () => {
      if (model) disposeInstances(model)
      clearTimeout(timer)
      canvas.onpointerdown =
        canvas.onpointermove =
        canvas.onlostpointercapture =
        canvas.onkeydown =
          null
    }
  }, [flower, interactive])
  return (
    <canvas
      ref={ref}
      width={size * 2}
      height={size * 2}
      tabIndex={interactive ? 0 : undefined}
      aria-label={interactive ? 'Drag to rotate ' + flower.name : flower.name}
      style={{
        width: size,
        height: size,
        touchAction: interactive ? 'none' : 'auto',
        cursor: interactive ? 'grab' : 'inherit',
      }}
    />
  )
}
