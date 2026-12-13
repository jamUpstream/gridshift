import * as T from "three";
import type { lots } from "../gen/lots";
type Lot = ReturnType<typeof lots>[number];
export type Part = (
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  b: number,
  color: number,
  g?: T.BufferGeometry,
  yaw?: number,
  roll?: number,
) => void;
export const box = new T.BoxGeometry(),
  glass = box.clone(),
  lamp = box.clone(),
  disc = new T.CylinderGeometry(0.5, 0.5, 1, 12),
  cone = new T.ConeGeometry(0.5, 1, 7),
  crown = new T.DodecahedronGeometry(0.5),
  rock = new T.IcosahedronGeometry(0.5);
const hip = new T.CylinderGeometry(0.05, 0.707, 1, 4).rotateY(Math.PI / 4);
const gable = new T.BoxGeometry();
const pos = gable.attributes.position;
for (let i = 0; i < pos.count; i++)
  if (pos.getY(i) > 0) pos.setZ(i, pos.getZ(i) * 0.035);
gable.computeVertexNormals();
const white = 0xfff3d9,
  iron = 0x39495a,
  cream = 0xe4d8bc,
  teal = 0x356a7a;
const sides = [-1, 1];
export function local(add: Part, x: number, z: number, angle = 0): Part {
  const c = Math.cos(angle),
    s = Math.sin(angle);
  return (u, y, v, w, h, b, color, g, yaw = 0, roll = 0) =>
    add(
      x + c * u + s * v,
      y,
      z - s * u + c * v,
      w,
      h,
      b,
      color,
      g,
      angle + yaw,
      roll,
    );
}
function tree(p: Part, x: number, z: number, h: number, r: () => number) {
  const style = r(),
    a = r() * 6;
  const trunk = h * 0.12;
  p(x, h * 0.26, z, trunk, h * 0.52, trunk, 0x815439);
  if (style < 0.26) {
    for (let i = 0; i < 3; i++)
      p(
        x,
        h * (0.5 + i * 0.235),
        z,
        h * (0.8 - i * 0.13),
        h * 0.65,
        h * (0.8 - i * 0.13),
        [0x247259, 0x329167, 0x53ab71][i],
        cone,
        a + i,
      );
  } else if (style < 0.43) {
    p(x, h * 0.84, z, h * 0.44, h * 1.25, h * 0.44, 0x679f44, crown, a);
    p(x, h * 1.13, z, h * 0.38, h * 0.76, h * 0.38, 0x92bd4d, rock, a);
  } else {
    const [dark, light] =
      style > 0.95
        ? [0xe58668, 0xffba8f]
        : style > 0.76
          ? [0x4b954a, 0x87bf46]
          : style > 0.6
            ? [0x228059, 0x4ca862]
            : [0x76ae40, 0xb2cf50];
    p(x, h * 0.65, z, h * 0.89, h * 0.8, h * 0.82, dark, crown, a);
    p(
      x + h * 0.105,
      h * 0.88,
      z - h * 0.07,
      h * 0.71,
      h * 0.61,
      h * 0.69,
      light,
      crown,
      a + 1,
    );
    p(
      x - h * 0.22,
      h * 0.69,
      z + h * 0.15,
      h * 0.53,
      h * 0.52,
      h * 0.53,
      light,
      rock,
      a,
    );
  }
}
function park(p: Part, lot: Lot, r: () => number) {
  const { trees, tint, front } = lot;
  if (front !== undefined && tint < 0.16) {
    p(0, 0.004, 0.32, 0.91, 0.014, 0.29, 0xe6cfa5);
    for (const s of sides) {
      p(s * 0.132, 0.052, 0.26, 0.029, 0.103, 0.132, iron);
      p(s * 0.132, 0.113, 0.197, 0.022, 0.162, 0.022, iron);
    }
    for (let k = 0; k < 3; k++)
      p(0, 0.112, 0.21 + k * 0.046, 0.39, 0.026, 0.04, 0xc97a42);
    p(0, 0.181, 0.193, 0.39, 0.071, 0.026, 0xc97a42);
    p(0.34, 0.09, 0.28, 0.098, 0.17, 0.098, 0x42746d, disc);
    p(0.34, 0.18, 0.28, 0.11, 0.028, 0.11, iron, disc);
    tree(p, -0.18, -0.167, 0.61, r);
  } else {
    for (let j = 0; j < trees; j++) {
      const a = (j * 2 * Math.PI) / trees + tint * 6;
      const d = trees === 1 ? 0.12 : 0.27;
      tree(p, Math.sin(a) * d, Math.cos(a) * d, 0.32 + r() * 0.42, r);
    }
    if (tint > 0.78 || !trees) {
      for (let j = 0; j < 3; j++) {
        const d = 0.065 + r() * 0.09;
        p(
          -0.29 + j * 0.145,
          0.042,
          0.28 + r() * 0.09,
          d,
          d * 0.92,
          d,
          0x629d46,
          rock,
          r() * 5,
        );
        if (tint > 0.49)
          p(
            -0.29 + j * 0.145,
            0.113,
            0.33,
            0.051,
            0.055,
            0.051,
            tint > 0.8 ? 0xffcd49 : 0xff866b,
            rock,
          );
      }
    }
  }
}
export function fountain(p: Part) {
  p(0, 0.033, 0, 1, 0.072, 1, cream, disc);
  p(0, 0.09, 0, 0.82, 0.06, 0.82, 0xfef1db, disc);
  p(0, 0.121, 0, 0.71, 0.014, 0.71, 0x45badd, disc);
  p(0, 0.24, 0, 0.148, 0.25, 0.148, cream, disc);
  p(0, 0.365, 0, 0.396, 0.064, 0.396, white, disc);
  p(0, 0.405, 0, 0.35, 0.025, 0.35, 0x73dce5, disc);
  p(0, 0.5, 0, 0.067, 0.21, 0.067, 0xd9ffff, disc);
  for (let i = 0; i < 8; i++)
    p(
      Math.sin(i * 0.785) * 0.187,
      0.23,
      Math.cos(i * 0.785) * 0.187,
      0.02,
      0.226,
      0.02,
      0xa4f2ff,
      disc,
    );
}
export const chimney = disc.clone();
export function building(add: Part, lot: Lot, n: number, r: () => number) {
  const { x, z, zone, front, h, tint } = lot;
  const angle =
    front === undefined
      ? 0
      : Math.atan2((front % n) - x, Math.floor(front / n) - z);
  const p = local(add, x, z, angle);
  if (zone === "park") {
    park(p, lot, r);
    return;
  }
  const w = lot.w * 0.9,
    b = lot.b * 0.89;
  const pick = (colors: number[]) => colors[Math.floor(r() * colors.length)];
  const wall = pick([
    0xffe7bc, 0xfff2db, 0xffd292, 0xe2e7dc, 0xffd4bd, 0xaed3ce,
  ]);
  const pane = pick([0x416b7d, 0x476880, 0x5194a0]);
  const accent = pick([0xcb5540, 0xff9963, 0x368e92, 0x52759c, 0xeeac39]);
  if (zone === "residential") {
    p(0, 0.006, 0, 0.94, 0.015, 0.94, 0x93bf65);
    p(0, 0.017, 0.41, 0.154, 0.02, 0.31, cream);
    p(0, 0.045, 0, w + 0.04, 0.06, b + 0.04, 0xb2a899);
    p(0, h * 0.5 + 0.046, 0, w, h, b, wall);
    const paint = pick([
      0xd75b39, 0xd88145, 0xb44636, 0x477590, 0x2d8279, 0x595e78,
    ]);
    const height = 0.18 + tint * 0.1;
    const shape = tint < 0.4 ? hip : gable;
    const a = tint > 0.74 ? Math.PI / 2 : 0;
    p(0, h + 0.045, 0, w + 0.066, 0.046, b + 0.066, white);
    p(
      0,
      h + 0.068 + height / 2,
      0,
      (a ? b : w) + 0.09,
      height,
      (a ? w : b) + 0.09,
      paint,
      shape,
      a,
    );
    if (tint > 0.4 && tint < 0.58) {
      const tilt = Math.atan2(height, (b + 0.09) * 0.4825);
      for (const s of [-1, 0, 1]) {
        p(
          s * w * 0.215,
          h + 0.092 + height * 0.5,
          (b + 0.09) * 0.253,
          b * 0.275,
          0.014,
          w * 0.195,
          0x344f72,
          box,
          Math.PI / 2,
          tilt,
        );
      }
    } else if (tint >= 0.58 && tint < 0.74) {
      const u = -w * 0.19,
        v = 0.297 * b;
      p(u, h + 0.138, v, 0.151, 0.164, 0.222, wall);
      p(u, h + 0.22, v, 0.192, 0.074, 0.253, paint, gable, Math.PI / 2);
      p(u, h + 0.163, v + 0.111, 0.087, 0.071, 0.012, teal, glass);
    }
    if (shape === gable)
      p(
        0,
        h + 0.07 + height,
        0,
        (a ? b : w) + 0.09,
        0.027,
        0.046,
        paint,
        box,
        a,
      );
    if (tint < 0.84) {
      p(w * 0.25, h + 0.18, -0.083, 0.087, 0.311, 0.093, 0x994936);
      p(w * 0.25, h + 0.337, -0.083, 0.11, 0.038, 0.116, cream);
    }
    for (const s of sides) {
      for (const side of sides) {
        p(
          w * 0.267 * s,
          h * 0.59 + 0.038,
          (side * b) / 2,
          0.114,
          0.124,
          0.022,
          pane,
          glass,
        );
        p(
          w * 0.267 * s,
          h * 0.59 - 0.029,
          (side * b) / 2,
          0.14,
          0.018,
          0.041,
          white,
        );
      }
      p((s * w) / 2, h * 0.59 + 0.038, 0, 0.016, 0.113, b * 0.48, pane, glass);
      p((s * w) / 2, h * 0.59 + 0.038, 0, 0.024, 0.12, 0.025, white);
    }
    p(0, 0.15, b / 2, 0.106, 0.215, 0.023, accent);
    p(0, 0.064, b / 2 + 0.048, 0.202, 0.051, 0.11, cream);
    p(0, 0.278, b / 2 + 0.039, 0.21, 0.031, 0.132, paint);
    for (const s of sides)
      p(s * 0.263, 0.077, 0.444, 0.328, 0.132, 0.072, 0x458953);
    tree(p, tint > 0.5 ? 0.376 : -0.376, 0.292, 0.28 + r() * 0.17, r);
    return;
  }
  p(
    0,
    0.009,
    0,
    0.978,
    0.023,
    0.978,
    zone === "industrial" ? 0xb6b8ac : 0xe2d9c9,
  );
  if (zone === "industrial") {
    const factory = local(p, -0.062, -0.035);
    factory(0, h * 0.5 + 0.025, 0, w, h, b, 0xd4c4a1);
    factory(0, 0.105, 0, w + 0.016, 0.158, b + 0.012, 0x837b74);
    for (const s of sides) {
      factory((s * w) / 2, h * 0.72, 0, 0.017, 0.117, b * 0.89, teal, glass);
      factory(s * w * 0.247, 0.17, b / 2, w * 0.39, 0.293, 0.021, 0x5e7381);
      for (let j = 0; j < 3; j++)
        factory(
          s * w * 0.247,
          0.115 + 0.067 * j,
          b / 2 + 0.014,
          w * 0.36,
          0.012,
          0.018,
          0x93a7a9,
        );
    }
    factory(0, 0.34, b / 2 + 0.044, w, 0.034, 0.118, accent);
    for (let j = -1; j <= 1; j++) {
      factory(
        (j * w) / 3,
        h + 0.087,
        0,
        b + 0.05,
        0.132,
        w * 0.35,
        0x647789,
        gable,
        Math.PI / 2,
      );
      factory((j * w) / 3, h + 0.14, 0, 0.055, 0.018, b * 0.88, 0xafddd9);
    }
    if (tint < 0.55) {
      const top = h + 0.36;
      p(0.343, top / 2, -0.194, 0.119, top, 0.119, 0xc45237, disc);
      for (let j = 0; j < 2; j++)
        p(
          0.343,
          top - 0.074 - j * 0.156,
          -0.194,
          0.121,
          0.076,
          0.121,
          white,
          disc,
        );
      p(0.343, top, -0.194, 0.14, 0.037, 0.14, iron, chimney);
    } else
      for (const s of sides) {
        p(0.345, 0.306, s * 0.134, 0.207, 0.57, 0.207, 0xc7d3d6, disc);
        p(0.345, 0.6, s * 0.134, 0.213, 0.107, 0.213, teal, cone);
        p(0.345, 0.42, s * 0.134, 0.212, 0.048, 0.212, accent, disc);
      }
    p(-0.164, 0.087, 0.392, 0.298, 0.131, 0.141, accent);
    return;
  }
  // Storefront podium and either a terraced office, ribbed tower or corner hotel.
  p(0, 0.179, 0, w + 0.103, 0.303, b + 0.091, iron);
  p(0, 0.189, 0, w + 0.116, 0.193, b + 0.103, pane, glass);
  p(0, 0.347, 0, w + 0.152, 0.046, b + 0.132, cream);
  for (const s of sides)
    for (const t of sides)
      p(
        s * (w / 2 + 0.046),
        0.18,
        t * (b / 2 + 0.041),
        0.052,
        0.321,
        0.052,
        white,
      );
  p(0, 0.263, b / 2 + 0.091, w * 0.69, 0.054, 0.149, accent);
  p(0, 0.142, b / 2 + 0.062, 0.129, 0.23, 0.02, iron);
  const floors = Math.max(2, Math.round((h - 0.36) / 0.206));
  const step = (h - 0.36) / floors;
  const finish = pick([0x307486, 0x508fa4, 0x416581, 0x448e92, 0x54799a]);
  let a = w,
    d = b;
  for (let j = 0; j < floors; j++) {
    if (tint < 0.38 && j === Math.ceil(floors * 0.57)) {
      a *= 0.76;
      d *= 0.77;
    }
    const y = 0.36 + j * step;
    p(0, y + step * 0.5, 0, a, step, d, finish, j % 3 === 1 ? glass : box);
    p(0, y + step - 0.018, 0, a + 0.043, 0.042, d + 0.043, wall);
    if (tint > 0.74 && j % 2 === 0) {
      p(0, y + 0.016, d / 2 + 0.024, a * 0.79, 0.033, 0.102, white);
      p(0, y + 0.058, d / 2 + 0.067, a * 0.79, 0.076, 0.014, teal);
    }
  }
  if (tint >= 0.38 && tint <= 0.74)
    for (const s of sides)
      for (const m of [-1, 0, 1]) {
        p(s * a * 0.5, h / 2 + 0.18, m * d * 0.4, 0.059, h - 0.36, 0.032, wall);
        p(m * a * 0.4, h / 2 + 0.18, s * d * 0.5, 0.032, h - 0.36, 0.059, wall);
      }
  p(0, h + 0.02, 0, a + 0.063, 0.052, d + 0.063, white);
  p(0, h + 0.051, 0, a - 0.025, 0.014, d - 0.025, 0x84939d);
  p(-a * 0.17, h + 0.12, -d * 0.12, a * 0.42, 0.156, d * 0.52, cream);
  for (const s of sides)
    p(a * 0.24, h + 0.096, s * d * 0.216, 0.114, 0.083, 0.114, 0x495968, disc);
  if (tint > 0.64) {
    p(-a * 0.19, h + 0.344, 0, 0.024, 0.396, 0.024, iron);
    p(-a * 0.19, h + 0.547, 0, 0.04, 0.039, 0.04, 0xff6443, lamp);
  }
}
