import { around, type City } from "../gen/city";
import { local, box, disc, lamp, rock, type Part } from "./models";

const iron = 0x334257,
  steel = 0x536178,
  ivory = 0xfff3d2,
  red = 0xd45b3c;
export function shore(add: Part, c: City, i: number, r: () => number) {
  const x = i % c.n,
    z = Math.floor(i / c.n);
  for (const [k, j] of around(i, c.n).entries()) {
    if (j < 0 || c.water.has(j) || c.roads.has(j)) continue;
    const p = local(add, x, z, ((2 - k) * Math.PI) / 2);
    p(0, -0.063, 0.469, 1, 0.122, 0.061, 0x929e87);
    p(0, 0.003, 0.466, 1, 0.026, 0.081, 0xd4c79e);
    for (let a = 0; a < 4; a++) {
      const u = r() * 0.85 - 0.425;
      const d = 0.056 + r() * 0.092;
      p(u, -0.046, 0.38 - r() * 0.062, d * 1.4, d, d, 0x91a497, rock, r() * 4);
      if (r() < 0.45)
        for (let b = -1; b <= 1; b++)
          p(
            u + 0.031 * b,
            0.011,
            0.398,
            0.019,
            0.115 + r() * 0.167,
            0.022,
            0x699f53,
            box,
            0,
            b * 0.22,
          );
    }
  }
  for (let a = 0; a < 3; a++) {
    const u = r() * 0.73 - 0.36,
      v = r() * 0.62 - 0.31;
    add(x + u, -0.064, z + v, 0.026, 0.003, 0.074 + r() * 0.22, 0x95e4e1);
  }
}
// Parabolic suspension cables between pylons on a continuous bridge run.
export function bridge(add: Part, c: City, i: number, horizontal: boolean) {
  const stride = horizontal ? 1 : c.n;
  const span = (k: number) =>
    c.water.has(k) &&
    c.roads.has(k) &&
    (!horizontal || Math.floor(k / c.n) === Math.floor(i / c.n));
  let start = i,
    end = i;
  while (span(start - stride)) start -= stride;
  while (span(end + stride)) end += stride;
  const length = 1 + (end - start) / stride,
    offset = (i - start) / stride;
  const p = local(
    add,
    i % c.n,
    Math.floor(i / c.n),
    horizontal ? 0 : Math.PI / 2,
  );
  const tall = length >= 3 && length <= 7;
  const cable = (u: number) => {
    const t = offset + u + 0.5;
    if (t < 0.5 || t > length - 0.5)
      return 0.112 + Math.min(t, length - t) * 1.526;
    return 0.242 + 0.633 * ((2 * t - length) / (length - 1)) ** 2;
  };
  for (const s of [-1, 1]) {
    const z = s * 0.405;
    p(0, -0.027, z, 1, 0.101, 0.082, steel);
    p(0, 0.103, z, 1, 0.033, 0.036, ivory);
    for (let k = -2; k <= 2; k++)
      p(k * 0.2, 0.062, z, 0.021, 0.087, 0.023, steel);
    if (!tall) continue;
    if (!offset || offset === length - 1) {
      p(!offset ? -0.46 : 0.46, 0.138, z, 0.086, 0.14, 0.073, steel);
      p(0, 0.017, z, 0.187, 0.178, 0.143, 0x768391);
      p(0, 0.488, z, 0.094, 0.826, 0.082, red);
      p(0, 0.909, z, 0.113, 0.055, 0.108, ivory);
      p(0, 0.95, z, 0.045, 0.05, 0.046, 0xff8e40, lamp);
    }
    for (let k = 0; k < 4; k++) {
      const u = k * 0.25 - 0.5,
        a = cable(u),
        b = cable(u + 0.25);
      p(
        u + 0.125,
        (a + b) / 2,
        z,
        Math.hypot(0.25, b - a) + 0.016,
        0.03,
        0.03,
        red,
        box,
        0,
        Math.atan2(b - a, 0.25),
      );
      if (u || (offset && offset < length - 1))
        p(u, (a + 0.101) / 2, z, 0.012, a - 0.101, 0.012, ivory);
    }
  }
  if (tall && (!offset || offset === length - 1)) {
    p(0, 0.804, 0, 0.084, 0.074, 0.848, red);
    p(0, 0.662, 0, 0.065, 0.048, 0.83, red);
  }
}
export function furniture(
  p: Part,
  lit: boolean,
  major: boolean,
  vertical: boolean,
  index: number,
) {
  if (lit) {
    for (const s of [-1, 1]) {
      const x = s * 0.399;
      p(x, 0.046, x, 0.072, 0.074, 0.072, steel);
      p(x, 0.162, x, 0.026, 0.27, 0.026, iron);
      p(x, 0.307, x, 0.103, 0.171, 0.097, iron);
      p(x, 0.399, x, 0.125, 0.021, 0.121, steel);
    }
  } else if (index % (major ? 3 : 7) === 0) {
    const s = index % 2 ? 1 : -1;
    const a = local(
      p,
      vertical ? s * 0.405 : 0,
      vertical ? 0 : s * 0.405,
      vertical ? 0 : Math.PI / 2,
    );
    a(0, 0.049, 0, 0.054, 0.072, 0.054, steel, disc);
    a(0, 0.207, 0, 0.021, 0.369, 0.021, iron);
    const dir = vertical ? -s : s;
    a(dir * 0.047, 0.386, 0, 0.122, 0.019, 0.023, steel);
    a(dir * 0.113, 0.374, 0, 0.086, 0.029, 0.057, 0xffebad, lamp);
  }
}
