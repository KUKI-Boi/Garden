import { clear, pathDistance, floorHeight } from './layout.js'
export { inHouse } from './layout.js'
const { PI, sin, cos, abs, max, min, atan2, hypot } = Math
export const wheelBase = 1.316,
  wheelRadius = 0.407
const half = wheelBase / 2
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt))
export function createSession() {
  return {
    player: { x: 0, z: 18.61, yaw: 0, speed: 0 },
    bike: { x: -1.23, z: 16.14, yaw: -0.115 },
    move: { x: 0, y: 0 },
    view: { yaw: 0, pitch: 0.13, distance: 5.05 },
    yaw: 0,
    pitch: 0.13,
    distance: 5.05,
    lean: 0,
    steer: 0,
    phase: 0,
    crank: 0,
    spin: 0,
    frontSpin: 0,
    foley: 0,
    accumulator: 0,
    chaseOffset: 0,
    support: 1,
    pedal: false,
    brake: false,
    backTime: 0,
    velocity: { x: 0, z: 0 },
    look: 0,
  }
}
export function mount(g) {
  const p = g.player
  Object.assign(p, g.bike)
  p.speed = 0
  g.velocity = { x: 0, z: 0 }
  g.steer = g.lean = g.look = g.backTime = 0
  g.savedView = { ...g.view }
  g.support = 1
  g.chaseOffset = -0.18
  g.view = { yaw: p.yaw - 0.18, pitch: 0.14, distance: 3.7 }
  g.yaw = g.view.yaw
  g.distance = g.view.distance
  g.pitch = g.view.pitch
}
export function dismount(g) {
  const p = g.player
  for (let i = 0; i < 8; i++) {
    const t = p.yaw + (i * PI) / 4,
      x = p.x + 0.98 * cos(t),
      z = p.z - 0.98 * sin(t)
    if (clear(x, z) && abs(cos(t - p.yaw)) > 0.55) {
      p.x = x
      p.z = z
      break
    }
  }
  g.lean = g.steer = p.speed = g.chaseOffset = 0
  g.view = { ...g.savedView, yaw: g.yaw }
  g.pedal = false
}
export function bikeFits(x, z, yaw) {
  // Sweep the tires, the rider and the front basket, including overhang.
  for (const d of [-0.92, -0.5, 0, 0.52, 0.93]) {
    if (!clear(x - d * sin(yaw), z - d * cos(yaw), d < -0.5 ? 0.14 : 0.29)) return false
  }
  return true
}
function rideTick(g, h) {
  const p = g.player,
    m = g.move
  const onGrass = pathDistance(p.x, p.z) > 1.41
  const left = -m.x,
    throttle = max(0, m.y),
    back = m.y < -0.08
  const braking = back || g.brake
  if (!back || p.speed > 0.02) g.backTime = 0
  else g.backTime += h
  const walkingBack = back && g.backTime > 0.33 && !g.brake
  const steerLimit = 0.87 / (1 + 0.066 * p.speed * p.speed)
  g.steer = damp(g.steer, left * steerLimit, 8, h)
  let speed = p.speed
  if (walkingBack) speed = max(-0.98, speed - 1.65 * h)
  else if (braking || speed < 0)
    speed = Math.sign(speed) * max(0, abs(speed) - h * (g.brake ? 5.8 : 4.3))
  else if (throttle > 0.04) {
    const peak = onGrass ? 3.45 : 4
    speed += h * max(-1.25, min(onGrass ? 1.62 : 2.18, (peak * throttle - speed) * 2.2))
  } else speed = max(0, speed - h * ((onGrass ? 1.18 : 0.49) + 0.038 * speed * speed))
  // Integrate the no-slip rear axle arc, then reconstruct frame centre.
  const travel = (speed + p.speed) * 0.5 * h,
    curvature = Math.tan(g.steer) / wheelBase
  const next = p.yaw + travel * curvature,
    mid = (p.yaw + next) / 2
  const x = p.x + half * (sin(p.yaw) - sin(next)) - travel * sin(mid)
  const z = p.z + half * (cos(p.yaw) - cos(next)) - travel * cos(mid)
  g.pedal = throttle > 0.04 && !braking && speed > 0
  if (bikeFits(x, z, next)) {
    Object.assign(p, { x, z, yaw: next, speed })
    Object.assign(g.bike, { x, z, yaw: next })
    g.spin -= travel / wheelRadius
    g.frontSpin -= travel / (wheelRadius * cos(g.steer))
    if (g.pedal) g.crank -= travel * 1.58
  } else {
    p.speed = 0
    g.pedal = false
  }
  g.support = damp(g.support, abs(p.speed) < 0.18 && !g.pedal ? 1 : 0, 12, h)
  const bank = 0.065 * g.support + Math.atan((p.speed * p.speed * curvature) / 9.81)
  g.lean = damp(g.lean, max(-0.4, min(0.4, bank)), 6.5, h)
}
function walkTick(g, h) {
  const m = g.move,
    p = g.player,
    v = g.velocity
  const x = m.x * cos(g.yaw) - m.y * sin(g.yaw),
    z = -m.y * cos(g.yaw) - m.x * sin(g.yaw)
  v.x = damp(v.x, 2 * x, 14, h)
  v.z = damp(v.z, 2 * z, 14, h)
  const nx = p.x + h * v.x,
    nz = p.z + h * v.z
  function open(x, z) {
    const dx = x - g.bike.x,
      dz = z - g.bike.z,
      u = dx * cos(g.bike.yaw) - dz * sin(g.bike.yaw),
      w = dx * sin(g.bike.yaw) + dz * cos(g.bike.yaw)
    return clear(x, z) && hypot(u, max(0, abs(w) - 0.7)) > 0.37
  }
  if (open(nx, p.z)) p.x = nx
  else v.x = 0
  if (open(p.x, nz)) p.z = nz
  else v.z = 0
  p.speed = hypot(v.x, v.z)
  if (p.speed > 0.06) {
    const error = atan2(-v.x, -v.z) - p.yaw
    p.yaw += atan2(sin(error), cos(error)) * (1 - Math.exp(-13 * h))
    g.phase += p.speed * h * 4.52
  }
}
export function simulate(g, ride, dt) {
  const h = 1 / 120
  g.accumulator += min(dt, 0.16)
  while (g.accumulator + 1e-10 >= h) {
    if (ride) rideTick(g, h)
    else walkTick(g, h)
    g.accumulator -= h
  }
}
export function axleHeight(b) {
  const dx = half * sin(b.yaw),
    dz = half * cos(b.yaw)
  const rear = floorHeight(b.x + dx, b.z + dz),
    front = floorHeight(b.x - dx, b.z - dz)
  return { y: (rear + front) / 2, pitch: atan2(front - rear, wheelBase) }
}
