const { hypot, cos, sin, abs, max, min } = Math;
export const limit = 66;
export const rings = [23, 44, 60];
export const bridgeZ = -52;
export const bridgeHeight = (z) =>
  0.84 * max(0, 1 - ((z - bridgeZ) / 7) ** 2) ** 2;
export const pathX = (z) =>
  1.65 * Math.exp(-(((z - 14.3) / 2.68) ** 2)) +
  2.35 * sin((18 - z) * 0.31) * min(1, max(0, (16 - z) / 6));
export function pathDistance(x, z) {
  const r = hypot(x, z);
  return min(
    abs(r - 23),
    abs(r - 44),
    abs(r - 60),
    abs(z) < 60 ? abs(x - (abs(z) > 44 ? 0 : pathX(z))) : Infinity,
    abs(x) > 22 && abs(x) < 60 ? abs(z) : Infinity,
  );
}
export const inHouse = (x, z) => x > 4.85 && x < 12 && z > -1.5 && z < 5.5;
export const pools = [
  [-30, 12, 5.1],
  [12, -32, 3.5],
  [29, 14, 4.7],
  [0, bridgeZ, 5.25],
];
export const shoreRadius = (r, t) =>
  r * (1 + 0.095 * sin(3 * t) + 0.058 * sin(5 * t) + 0.024 * sin(9 * t));
export const pergolas = [
  [0, -32, 0],
  [33, 0, Math.PI / 2],
  [-34, 0, Math.PI / 2],
];
export const willows = [
  [6.6, bridgeZ + 1.22, 1],
  [-6.91, bridgeZ - 2.01, 0.89],
];
export const woods = [];
for (let i = 0; i < 282; i++) {
  const a = i * 2.39996,
    d =
      i < 58
        ? 27.8 + 3.7 * sin(i * 13) ** 2
        : i < 104
          ? 36.7 + 3.4 * cos(i * 53)
          : i < 200
            ? 49 + 6 * sin(i * 3.3) ** 2
            : 64 + 4 * cos(i * 5) ** 2;
  const x = d * sin(a),
    z = d * cos(a),
    scale = 0.68 + 0.65 * cos(i * 28) ** 2;
  if (
    pathDistance(x, z) < 3 ||
    pools.some(([u, v, r]) => hypot(x - u, z - v) < r + 1.4)
  )
    continue;
  if (!willows.some(([u, v]) => hypot(x - u, z - v) < 5))
    woods.push([x, z, scale]);
}
woods.push(
  [-4.2, -3, 1.02],
  [-10, -6, 1.14],
  [4, -7, 1.18],
  [-6, -12, 1.13],
  [6, -16, 1.2],
  [2.8, -19, 1.05],
  [-3.4, -18, 1.02],
  [15, 3, 1.18],
  [-15, 11, 1.22],
  [-8, 16, 1.21],
  [11, 15, 1.14],
  [14, -8, 1.25],
  [-15, -12, 1.24],
);
// The square garden extends beyond its circular walks. Plant loose groves
// throughout those corners and along the boundary, with space between trunks.
for (let row = -8; row <= 8; row++) {
  for (let column = -8; column <= 8; column++) {
    const x = column * 7.5 + 1.25 * sin(row * 4.2 + column * 1.7);
    const z = row * 7.5 + 1.35 * cos(column * 3.6 - row * 1.2);
    if (hypot(x, z) < 63 || max(abs(x), abs(z)) > limit - 3) continue;
    if (pathDistance(x, z) < 3.8) continue;
    if (woods.some(([u, v]) => hypot(x - u, z - v) < 5.8)) continue;
    woods.push([x, z, 0.82 + 0.4 * cos(row * 2.8 + column * 4.1) ** 2]);
  }
}
const obstacles = [
  [-7, 4, 0.77],
  [-6.5, 7.3, 0.43],
  ...[...woods, ...willows].map(([x, z, s]) => [x, z, s * 0.61]),
];
for (const [x, z, t] of pergolas)
  for (const side of [-1, 1])
    for (const j of [-3, 0, 3]) {
      const u = side * 2.08 + (t === 0 ? pathX(z + j) : 0);
      obstacles.push([
        x + cos(t) * u + sin(t) * j,
        z - sin(t) * u + cos(t) * j,
        0.135,
      ]);
    }
export function clear(x, z, r = 0.24) {
  if (max(abs(x), abs(z)) + r >= limit) return false;
  if (x > 5.18 - r && x < 11.82 + r && z > -1.12 - r && z < 5.2 + r)
    return false;
  if (x > 6.5 - r && x < 9.7 + r && z > 5 - r && z < 6.18 + r) return false;
  if (abs(z - 19) < 0.25 + r && abs(x) > 2.87 - r && abs(x) < 8.14 + r)
    return false;
  if (abs(z - bridgeZ) < 6.9 + r && abs(abs(x) - 1.49) < 0.096 + r)
    return false;
  for (const [u, v, d] of pools) {
    if (v === bridgeZ && abs(x) <= 1.49 - r) continue;
    if (abs(x - u) > 1.18 * d + r || abs(z - v) > 1.18 * d + r) continue;
    if (hypot(x - u, z - v) < shoreRadius(d, Math.atan2(x - u, z - v)) + r)
      return false;
  }
  for (let i = 0; i < obstacles.length; i++) {
    const c = obstacles[i],
      dx = x - c[0],
      dz = z - c[1];
    if (dx * dx + dz * dz < (c[2] + r) ** 2) return false;
  }
  return true;
}
export function floorHeight(x, z) {
  if (abs(x) < 1.54 && abs(z - bridgeZ) <= 7) return bridgeHeight(z);
  if (abs(z) > 44) return 0;
  const side = abs(x - pathX(z));
  const weight = min(1, max(0, (1.41 - side) * 4.7));
  return weight * (0.036 + 0.005 * sin(8.42 * z + 2 * x) * cos(x * 5.6));
}
