import {
  pathX,
  pathDistance,
  pools,
  shoreRadius,
  woods,
  limit,
  inHouse,
} from "./layout.js";

// Coordinates in metres. Keep every route, pond, and tree trunk open.
export function displays(plant, r) {
  const { sin, cos, hypot, abs } = Math;
  function place(id, x, z, h) {
    if (pathDistance(x, z) < 1.65 || inHouse(x, z)) return;
    if (
      pools.some(
        ([a, b, d]) =>
          hypot(x - a, z - b) < shoreRadius(d, Math.atan2(x - a, z - b)) + 0.32,
      )
    )
      return;
    if (
      woods.some(
        ([a, b, s]) => abs(a - x) < 1 && hypot(x - a, z - b) < s * 0.59,
      )
    )
      return;
    plant(id, x, z, h * (0.89 + 0.21 * r()));
  }
  // West walk, a river of grape hyacinths lined with two colours of tulip.
  for (let j = 0; j < 96; j++) {
    const x = -24 - j * 0.19;
    const bend = 4.4 + 1.18 * sin(x * 0.51) + 0.49 * sin(x * 0.91);
    const width = 0.94 + 0.31 * sin(x * 0.72);
    for (let row = -7; row <= 7; row++) {
      const z = bend + (row * width) / 5;
      place(
        abs(row) <= 4 ? 7 : row < 0 ? 8 : 9,
        x + 0.104 * (r() - 0.5),
        z + 0.1 * (r() - 0.5),
        abs(row) <= 4 ? 0.52 : 0.81,
      );
    }
  }
  // East walk, four square parterres with concentric diamond motifs.
  for (const cx of [29, 36])
    for (const cz of [-5, 5]) {
      for (let i = -8; i <= 8; i++)
        for (let j = -8; j <= 8; j++) {
          const d = abs(i) + abs(j),
            edge = Math.max(abs(i), abs(j)) === 8;
          const id = edge
            ? 6
            : d <= 2
              ? 2
              : d <= 5
                ? 3
                : d === 6
                  ? 4
                  : cz > 0
                    ? 9
                    : 8;
          place(
            id,
            cx + i * 0.34,
            cz + j * 0.34,
            edge ? 0.5 : id === 2 ? 1 : id === 3 ? 0.69 : 0.54,
          );
        }
    }
  // Northern perennial borders, staggered drifts of increasing height.
  for (let i = 0; i < 86; i++)
    for (let row = 0; row < 7; row++) {
      const z = -20 - i * 0.267 + 0.13 * r(),
        side = row % 2 === 0 ? 1 : -1;
      for (const sign of [-1, 1]) {
        const axis = pathX(z);
        const band = Math.floor(
          i * 0.115 + 0.37 * row + sign * 1.3 + 0.45 * sin(0.17 * i),
        );
        const id = [5, 10, 4, 3, 10, 2, 5, 9][(band + 8) % 8];
        place(
          id,
          axis + sign * (1.85 + 0.37 * row + 0.16 * r()),
          z + 0.08 * side,
          0.46 + 0.115 * row,
        );
      }
    }
  // Warm accents below the taller specimens at the entrance.
  for (let i = 0; i < 38; i++) {
    const z = 13.2 - i * 0.54;
    for (const side of [-1, 1]) {
      if (side < 0 && z > 5 && z < 9) continue;
      for (let j = 0; j < 5; j++) {
        const a = j * 2.4,
          d = 0.31 * Math.sqrt(j / 5);
        place(
          [9, 4, 8, 10, 5, 7][(Math.floor(i / 4) + side + 6) % 6],
          pathX(z) + side * (1.92 + 0.22 * sin(z * 1.6) + d * cos(a)),
          z + d * sin(a),
          0.49 + 0.27 * r(),
        );
      }
    }
  }

  // Naturalistic flowering drifts in the outer meadows and corner groves.
  // Offset the planting centres and leave winding gaps between the islands.
  for (let row = -10; row <= 10; row++) {
    for (let column = -10; column <= 10; column++) {
      const x = column * 5.7 + 1.5 * sin(row * 2.61 + column);
      const z = row * 5.7 + 1.5 * cos(column * 2.13 - row);
      const radius = hypot(x, z);
      if (radius < 25 || Math.max(abs(x), abs(z)) > 62) continue;
      if (abs(z) < 9 && ((x > 24 && x < 41) || (x < -23 && x > -44))) continue;
      if (abs(x) < 5 && abs(z) > 19) continue;
      if (pathDistance(x, z) < 2.8) continue;
      const band = Math.floor((sin(x * 0.13 + z * 0.08) + 1) * 2.9);
      const palette = [
        [7, 5, 10],
        [8, 4, 10],
        [9, 3, 10],
        [5, 7, 6],
        [4, 9, 10],
        [2, 7, 6],
      ][band];
      const turn = r() * Math.PI * 2;
      const length = 1.9 + r() * 1.05;
      // Low plants on the edges, taller flowers at the backs of the drifts.
      for (let i = 0; i < 13; i++) {
        const a = i * 2.39996;
        const d = Math.sqrt((i + 0.6) / 13);
        const u = cos(a) * d * length;
        const v = sin(a) * d * (0.84 + length * 0.4);
        place(
          palette[i % 3 === 0 ? 2 : i % 5 === 0 ? 1 : 0],
          x + u * cos(turn) - v * sin(turn),
          z + u * sin(turn) + v * cos(turn),
          i % 3 === 0 ? 0.62 + 0.38 * r() : 0.48 + 0.45 * r(),
        );
      }
    }
  }
  // Bring planting inside the perimeter fence. A mixed shrub and perennial
  // border frames the lawn on both sides of each corner without closing paths.
  for (let side = 0; side < 4; side++) {
    const sign = side % 2 === 0 ? 1 : -1;
    for (let t = -limit + 2.2; t < limit - 1; t += 1.65) {
      const axis = limit - 2.1 - r() * 0.65;
      const x = side < 2 ? t : sign * axis;
      const z = side < 2 ? sign * axis : t;
      const i = Math.floor((t + limit) / 1.65);
      place([6, 2, 6, 3, 6, 5][i % 6], x, z, 0.95 + r() * 0.66);
      const front = axis - 1.55;
      place(
        [7, 4, 8, 10, 9, 5][Math.floor(i / 3) % 6],
        side < 2 ? t + r() * 0.8 : sign * front,
        side < 2 ? sign * front : t + r() * 0.8,
        0.48 + r() * 0.39,
      );
    }
  }
}
