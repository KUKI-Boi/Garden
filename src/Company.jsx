import React, { useMemo, useRef, useEffect } from 'react'
import { useFrame, createPortal } from '@react-three/fiber'
import * as T from 'three'
import { gardener, bicycle } from './actors'
import { bouquet, disposeInstances } from './bouquet'
import { specimen } from './specimens'
import { floorHeight } from './layout'
import { axleHeight } from './session'
import flowers from './data/flowers.json'
import { batchActor } from './actorBatch'
import { light } from './quality'

export function poseFor(s, t) {
  const age = (Date.now() - (s.emote?.at || 0)) / 1000
  return {
    time: t,
    sit: s.sit,
    held: s.bouquet?.place === 'hand',
    plant: s.planting
      ? Math.sin(Math.PI * T.MathUtils.clamp((Date.now() - s.planting) / 1250, 0, 1))
      : 0,
    wave:
      s.emote?.kind === 'Wave' && age >= 0 && age < 2.15
        ? Math.min(1, age * 5, (2.15 - age) * 5)
        : 0,
  }
}
export function useEquipment(user, ride, ids, design) {
  const onBike = design && (ride || design.place === 'basket')
  const actor = useMemo(() => {
    const model = gardener(ride, user)
    if (light) model.updateBatch = batchActor(model.body)
    return model
  }, [ride, user?.outfit, user?.crown])
  const key = onBike ? '' : ids.join(',')
  const bike = useMemo(() => {
    const model = bicycle(onBike ? [] : ids, user?.outfit === '#f6ebd6' ? null : user?.outfit)
    if (light) model.updateBatch = batchActor(model.body)
    return model
  }, [key, user?.outfit])
  const recipe = JSON.stringify(design)
  const bunch = useMemo(() => (design ? bouquet(design) : null), [recipe])
  useEffect(() => () => disposeInstances(actor.body), [actor])
  useEffect(
    () => () => {
      disposeInstances(bike.body)
      bike.frontBasket.traverse((m) => {
        if (m.material?.vertexColors && !m.isInstancedMesh && m.parent === bike.frontBasket)
          m.material.dispose()
      })
    },
    [bike],
  )
  useEffect(() => {
    if (!bunch) return
    const carrier = onBike ? bike.frontBasket : actor.hand
    bunch.scale.setScalar(onBike ? 0.53 : 0.58)
    bunch.position.set(0, onBike ? 1.012 : 0, onBike ? -0.845 : 0)
    bunch.rotation.set(onBike ? 0 : -0.42, Math.PI, onBike ? 0 : 0.28)
    carrier.add(bunch)
    return () => carrier.remove(bunch)
  }, [onBike, bunch, bike, actor])
  useEffect(
    () => () => {
      if (bunch) disposeInstances(bunch)
    },
    [bunch],
  )
  return [actor, bike]
}
function Label({ text, wood = false, large = false }) {
  const texture = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = 512
    c.height = 128
    const d = c.getContext('2d')
    if (wood) {
      d.fillStyle = '#d9ab73'
      d.fillRect(0, 0, 512, 128)
      for (let i = 0; i < 80; i++) {
        d.fillStyle = 'rgba(105,54,23,.084)'
        d.fillRect(Math.random() * 512, i * 1.6, Math.random() * 293, 1.6)
      }
      d.fillStyle = '#5a301d'
      d.fillRect(11, 55, 7, 7)
      d.fillRect(494, 55, 7, 7)
    } else if (!large) {
      d.fillStyle = '#234635e3'
      d.beginPath()
      d.roundRect(0, 10, 512, 108, 52)
      d.fill()
    }
    d.font = large ? '100px sans-serif' : '800 48px Nunito, sans-serif'
    d.textAlign = 'center'
    d.textBaseline = 'middle'
    d.fillStyle = wood ? '#492a1e' : '#fff9db'
    d.fillText(text, 256, 66, 448)
    const map = new T.CanvasTexture(c)
    map.colorSpace = T.SRGBColorSpace
    return map
  }, [text, wood, large])
  useEffect(() => () => texture.dispose(), [texture])
  if (wood)
    return (
      <mesh position={[0, 0.405, 0.028]}>
        <planeGeometry args={[0.79, 0.194]} />
        <meshBasicMaterial map={texture} />
      </mesh>
    )
  return (
    <sprite scale={large ? [1.7, 0.425, 1] : [0.83, 0.2075, 1]}>
      <spriteMaterial map={texture} transparent depthWrite={false} />
    </sprite>
  )
}
function Signal({ actor, emote, sit, name }) {
  const signal = useRef(),
    label = useRef(),
    mist = useRef()
  useFrame(({ clock }) => {
    const y = 1.897
    if (label.current) label.current.position.y = y
    if (signal.current) {
      const age = Math.max(0.01, (Date.now() - emote.at) / 1000)
      signal.current.visible = age < 2.3
      signal.current.position.set(-0.33 - 0.025 * Math.sin(age * 6), 1.44 + age * 0.189, 0)
      signal.current.scale.setScalar(Math.max(0, Math.min(1, age * 6, (2.3 - age) * 3)))
    }
    if (mist.current)
      mist.current.children.forEach((p, i) => {
        const age = (i / 9 + clock.elapsedTime * 0.8) % 1
        p.position.set(
          -0.07 + 0.022 * Math.sin(i + age * 6),
          0.05 + 0.205 * age,
          0.012 * Math.cos(i + age * 4),
        )
        p.scale.setScalar(0.009 + 0.018 * age)
        p.material.opacity = 0.23 * (1 - age)
      })
  })
  return (
    <>
      {createPortal(
        <>
          {name && (
            <group ref={label}>
              <Label text={name} />
            </group>
          )}
          {emote && (
            <group ref={signal}>
              <Label
                large
                text={{ Wave: '👋', Heart: '💗', Sparkle: '✨', 'Bell Ring': '🔔' }[emote.kind]}
              />
            </group>
          )}
        </>,
        actor.body,
      )}
      {sit &&
        createPortal(
          <group ref={mist}>
            {Array.from({ length: 9 }, (_, i) => (
              <mesh key={i}>
                <sphereGeometry args={[1, 10, 8]} />
                <meshBasicMaterial transparent depthWrite={false} color="#fff8eb" />
              </mesh>
            ))}
          </group>,
          actor.cupAnchor,
        )}
    </>
  )
}
function Friend({ peer }) {
  const s = peer.state
  const [person, bike] = useEquipment(s.user, s.ride, s.basket, s.bouquet)
  const smoothed = useRef([...s.m])
  useFrame(({ clock, camera, gl }, delta) => {
    const data = peer.state
    const m = smoothed.current
    for (let i = 0; i < m.length; i++) {
      const diff = data.m[i] - m[i],
        angle = i === 2 || i === 6
      m[i] +=
        (angle ? Math.atan2(Math.sin(diff), Math.cos(diff)) : diff) * (1 - Math.exp(-delta * 14))
    }
    const [x, z, yaw, speed, bx, bz, byaw, steer, lean, spin, crank, phase, support, front] = m
    const pose = poseFor(data, clock.elapsedTime),
      ride = data.ride
    const { y, pitch } = axleHeight({ x: bx, z: bz, yaw: byaw })
    const stride = Math.min(1, Math.abs(speed) / 2)
    person.body.position.set(
      x,
      ride
        ? y + 0.073
        : floorHeight(x, z) +
            (data.sit
              ? -0.682
              : 0.008 - 0.389 * pose.plant - 0.077 * Math.sin(phase) ** 2 * stride),
      z,
    )
    person.body.rotation.set(ride ? pitch : 0, yaw, lean, 'YXZ')
    pose.distant = person.body.position.distanceTo(camera.position) > gl.domElement.height * 0.0055
    person.animate(ride ? crank : phase, stride, steer, lean, support, pose)
    bike.body.position.set(bx, y + 0.003, bz)
    bike.body.rotation.set(pitch, byaw, lean, 'YXZ')
    bike.wheels[0].rotation.x = front
    bike.wheels[1].rotation.x = spin
    bike.fork.rotation.y = steer
    bike.stand.visible = !ride
    bike.crank.rotation.x = crank
    bike.platforms.forEach((o) => (o.rotation.x = -crank))
    person.updateBatch?.()
    bike.updateBatch?.()
  })
  return (
    <>
      <primitive object={person.body} />
      <primitive object={bike.body} />
      <Signal actor={person} name={s.user.name} {...s} />
    </>
  )
}
function Sprout({ seed }) {
  const root = useRef(),
    sign = useRef()
  const geo = specimen(
    flowers.find((f) => f.id === seed.flower),
    false,
  )
  useFrame(({ camera }) => {
    const v = T.MathUtils.smoothstep((Date.now() - seed.at) / 1000, 0, 1.6)
    root.current.scale.set(v ** 2, v, v ** 2)
    sign.current.rotation.y = Math.atan2(
      camera.position.x - seed.x - 0.68,
      camera.position.z - seed.z,
    )
  })
  return (
    <group ref={root} position={[seed.x, 0, seed.z]}>
      <mesh geometry={geo} scale={0.79} castShadow dispose={null}>
        <meshLambertMaterial side={T.DoubleSide} vertexColors />
      </mesh>
      <group ref={sign} position={[0.68, 0, 0]}>
        {/* The post overlaps the back of the board, never its printed face. */}
        <mesh position={[0, 0.21, -0.041]} castShadow>
          <boxGeometry args={[0.049, 0.48, 0.048]} />
          <meshStandardMaterial color="#835737" />
        </mesh>
        <mesh position={[0, 0.405, 0]} castShadow>
          <boxGeometry args={[0.818, 0.22, 0.046]} />
          <meshStandardMaterial color="#885339" />
        </mesh>
        <Label wood text={'Planted by ' + seed.name} />
      </group>
    </group>
  )
}
function Music({ music }) {
  const notes = useRef()
  useFrame(() => {
    const time = (Date.now() - music.at) / 1000
    notes.current.children.forEach((note, i) => {
      const a = (time / [1, 3.88, 3.28, 2.64][music.track] + i / 4) % 1
      note.position.set(a * 0.56 + 0.13 * Math.sin(i + a * 6), a * 1.58, 0.14 * Math.cos(a * 5 + i))
      note.scale.setScalar(0.74 * Math.sin(a * Math.PI))
    })
  })
  return (
    <group ref={notes} position={[-6.29, 1, 7.08]}>
      {['♪', '♫', '♩', '♪'].map((n, i) => (
        <group key={i}>
          <Label text={n} large />
        </group>
      ))}
    </group>
  )
}
export function Company({ person, network, sit, emote }) {
  return (
    <>
      <Signal actor={person} sit={sit} emote={emote} />
      {network.peers.map((p) => (
        <Friend key={p.id} peer={p} />
      ))}
      {network.plants.map((seed) => (
        <Sprout key={seed.id} seed={seed} />
      ))}
      {!!network.music.track && <Music music={network.music} />}
    </>
  )
}
