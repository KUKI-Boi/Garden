import { scenery } from "./scenery";
import { gateVines } from "./botany";
import { flowerBed } from "./specimens";
import { builder, random, PI, sin } from "./models";
import flowers from "./data/flowers.json";
export const sites = { picnic: [-5, 0, 7], crafting: [8, 0, 8] };

import { limit } from "./layout";
import { nature } from "./nature";

export function garden(materials, wind) {
  const [land, canopy] = nature(materials, wind);
  const r = random(),
    b = builder(),
    a = b.add,
    cream = "#e1dece";
  function fence(x, z, n, side = false) {
    for (let i = 0; i < n; i++) {
      let X = x + (side ? 0 : i * 0.48),
        Z = z + (side ? i * 0.48 : 0),
        h = i % 6 ? 1.05 : 1.34;
      a("box", cream, X, h / 2, Z, side ? 0.13 : 0.28, h, side ? 0.28 : 0.13);
      a("cone", cream, X, h + 0.085, Z, 0.18, 0.18, 0.18, 0, 0.77);
      if (i % 6 === 0 && i + 5 < n)
        for (let y of [0.33, 0.82])
          a(
            "box",
            "#edd4a8",
            X + (side ? 0 : 1.44),
            y,
            Z + (side ? 1.44 : 0),
            side ? 0.1 : 2.88,
            0.14,
            side ? 2.88 : 0.1,
          );
    }
  }
  const count = Math.round((2 * limit) / 0.48) + 1;
  for (const edge of [-limit, limit]) {
    fence(-limit, edge, count);
    fence(edge, -limit, count, true);
  }
  for (let side of [-1, 1]) {
    fence(side < 0 ? -7.96 : 3.16, 19, 11);
    if (side < 0)
      for (let y of [0.33, 0.82])
        a("box", cream, -3.87, y, 19, 1.48, 0.14, 0.1);
    let x = 3.12 * side;
    land.add(gateVines(x, wind));
    a("box", cream, x, 1.04, 19, 0.42, 2.08, 0.42);
    a("box", "#fff8da", x, 2.09, 19, 0.55, 0.14, 0.55);
    a("ball", cream, x, 2.32, 19, 0.19);
  }
  for (let i = 0; i < 540; i++)
    a(
      "petal",
      i % 2 ? "#ffd0d5" : "#fc9cae",
      -7 + r() * 9 - 4.5,
      0.013,
      4 + r() * 9 - 4.5,
      0.019,
      0.032,
      0.01,
      PI / 2,
      i,
    );
  // Conservatory
  const house = builder(),
    m = house.add,
    frame = "#70917e",
    trim = "#345947";
  for (let s of [-1, 1]) {
    let X = 8.5 + s * 3.2,
      Z = 2 + s * 3;
    m("glass", "#aac6be", X, 1.65, 2, 0.05, 3.3, 6);
    m("glass", "#c8dfdd", 8.5, 1.65, Z, 6.4, 3.3, 0.05);
    m(
      "glass",
      "#c2d6db",
      8.5 + s * 1.6,
      4.3,
      2,
      3.82,
      0.06,
      6,
      0,
      0,
      -s * 0.559,
    );
    for (let y of [0.26, 1, 3.3]) {
      m("box", trim, X, y, 2, 0.16, y === 0.26 ? 0.52 : 0.12, 6.2);
      m("box", trim, 8.5, y, Z, 6.52, y === 0.26 ? 0.52 : 0.12, 0.17);
    }
    for (let i = 0; i <= 6; i++) {
      if (i < 6) {
        for (let j = 0; j < 12; j++) {
          const pt = (k) => [
            5.3 + ((i + 0.5 + 0.48 * Math.cos((k * PI) / 12)) * 6.4) / 6,
            2.57 + 0.68 * sin((k * PI) / 12),
            Z + s * 0.055,
          ];
          house.line(trim, pt(j), pt(j + 1), 0.029);
        }
        for (let j = 0; j < 3; j++)
          m(
            "box",
            ["#998a71", "#af9f84", "#a09176"][(j + i) % 3],
            5.3 + ((i + 0.5) * 6.4) / 6,
            0.09 + 0.175 * j,
            Z,
            1.05,
            0.164,
            0.224,
          );
      }
      let u = 5.3 + (i * 6.4) / 6;
      m("box", frame, X, 1.65, i - 1, 0.1, 3.3, 0.1);
      let h = 5.3 - Math.abs(u - 8.5) * 0.625;
      m("box", frame, u, h / 2, Z, 0.105, h, 0.105);
      house.line(frame, [X, 3.3, i - 1], [8.5, 5.3, i - 1], 0.08);
      for (const high of [1.76, 2.56])
        m("box", frame, X, high, i - 1, 0.06, 0.05, 1.07);
    }
    m("box", trim, 8.5 + s * 0.87, 1.47, 5.12, 0.14, 2.94, 0.16);
    m("cone", trim, 8.5, 5.56, Z, 0.12, 0.6, 0.12);
  }
  m("box", trim, 8.5, 2.94, 5.12, 1.9, 0.14, 0.16);
  m("box", trim, 8.5, 5.34, 2, 0.17, 0.17, 6.42);
  m("ring", trim, 8.5, 4.02, 5.09, 0.49, 0.49, 0.49);
  for (const y of [1.76, 2.56]) m("box", frame, 8.5, y, 5.05, 6.4, 0.055, 0.06);
  for (let i = 0; i < 21; i++)
    m("cone", trim, 8.5, 5.55, -1 + i * 0.3, 0.072, 0.32, 0.072);
  for (const f of flowers) land.add(flowerBed(f, wind));
  return [b.build(), land, canopy, house.build(), scenery(wind)];
}
