import { vehicleModel } from "./vehicles";
import * as T from "three";
import { scene } from "./view";
import { place, darkness } from "./world";
import { types, type Traffic, type Vehicle } from "../sim/traffic";
const body = new T.BoxGeometry(),
  flat = new T.MeshBasicMaterial();
function batch(
  max: number,
  mat: T.Material = flat,
  geometry: T.BufferGeometry = body,
) {
  const mesh = new T.InstancedMesh(geometry, mat, max);
  mesh.frustumCulled = false;
  mesh.count = 0;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  scene.add(mesh);
  return mesh;
}
const models = types.map((_, i) => vehicleModel(i));
for (const m of models) scene.add(m.paint, m.detail);
// One fading patch per moving light pair, avoiding hundreds of shadow passes.
const beam = new T.BufferGeometry();
beam.setAttribute(
  "position",
  new T.Float32BufferAttribute(
    [-0.046, 0, 0, 0.046, 0, 0, -0.112, 0, 0.27, 0.112, 0, 0.27],
    3,
  ),
);
beam.setAttribute(
  "color",
  new T.Float32BufferAttribute(
    [1, 0.86, 0.48, 1, 0.86, 0.48, 0, 0, 0, 0, 0, 0],
    3,
  ),
);
beam.setIndex([0, 2, 1, 1, 2, 3]);
const beamLight = new T.MeshBasicMaterial({
  vertexColors: true,
  transparent: true,
  depthWrite: false,
  blending: T.AdditiveBlending,
});
const headlights = batch(500, beamLight, beam);
const signals = batch(20000, flat, new T.CylinderGeometry(0.5, 0.5, 1, 10)),
  shadows = batch(
    500,
    new T.MeshBasicMaterial({
      color: 0x162034,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
    }),
    new T.CircleGeometry(0.5, 12).rotateX(-Math.PI / 2),
  ),
  heat = batch(5000),
  route = batch(20000),
  preview = batch(5000);
const palette = [
  0xff6344, 0xffcc33, 0xf7f3e5, 0x16c3cd, 0x4381eb, 0xf5f6fb, 0xe54939,
  0x9a74dc, 0xff9035,
];
const color = new T.Color();
function finish(mesh: T.InstancedMesh, count: number) {
  mesh.count = count;
  if (!count) return;
  for (const attr of [mesh.instanceMatrix, mesh.instanceColor]) {
    if (!attr) continue;
    attr.clearUpdateRanges();
    attr.addUpdateRange(0, count * attr.itemSize);
    attr.needsUpdate = true;
  }
}
export function highlight(ids: Iterable<number>, n: number, erase: boolean) {
  let j = 0;
  for (const i of ids) {
    place(preview, j, i % n, 0.047, Math.floor(i / n), 0.89, 0.012, 0.89);
    preview.setColorAt(j++, color.set(erase ? 0xff6548 : 0xbbff57));
  }
  finish(preview, j);
}
export function highlightBridges(sim: Traffic, hover = -1) {
  const {
    river,
    city: { n },
  } = sim;
  let j = 0;
  for (const [tile, mid] of river.eligible) {
    if (tile !== mid) continue;
    const x = mid % n,
      z = Math.floor(mid / n),
      active = river.onDeck(mid);
    const tint = active ? 0xffac22 : 0xbaff36;
    const width = river.eligible.get(hover) === mid ? 0.115 : 0.061;
    for (const side of [-1, 1]) {
      place(preview, j, x, 0.06, z + side * 0.44, 3, 0.01, width);
      preview.setColorAt(j++, color.set(tint));
      place(preview, j, x + side * 1.47, 0.06, z, width, 0.01, 0.93);
      preview.setColorAt(j++, color.set(tint));
    }
  }
  finish(preview, j);
}
preview.material = new T.MeshBasicMaterial({
  transparent: true,
  opacity: 0.67,
  depthTest: false,
});
preview.renderOrder = 5;
export function fleet(sim: Traffic, follow?: Vehicle) {
  let j = 0;
  beamLight.opacity = 0.42 * darkness;

  for (const m of models) m.count = 0;
  for (const v of sim.cars) {
    const m = models[v.type],
      k = m.count++;
    const paint =
      v === follow
        ? 0xbaff29
        : v.type === 1
          ? 0xffac11
          : palette[v.id % palette.length];
    place(m.paint, k, v.x, 0.027, v.z, 1, 1, 1, v.angle);
    if (darkness > 0) {
      const nose = types[v.type].length / 2;
      place(
        headlights,
        j,
        v.x + Math.sin(v.angle) * nose,
        0.035,
        v.z + Math.cos(v.angle) * nose,
        1,
        1,
        1,
        v.angle,
      );
    }
    place(
      shadows,
      j++,
      v.x + 0.016,
      0.032,
      v.z - 0.009,
      0.153,
      1,
      types[v.type].length + 0.049,
      v.angle,
    );
    m.paint.setColorAt(k, color.set(paint));
  }
  finish(shadows, j);
  finish(headlights, darkness > 0 ? j : 0);
  j = 0;
  for (const m of models) {
    m.detail.instanceMatrix.array.set(
      m.paint.instanceMatrix.array.subarray(0, m.count * 16),
    );
    finish(m.paint, m.count);
    finish(m.detail, m.count);
  }
  const n = sim.city.n;
  for (const [i] of sim.city.lights)
    for (const s of [-1, 1]) {
      if (sim.river.onDeck(i)) continue;
      const green = sim.green(i, s === 1);
      const x = (i % n) + s * 0.399,
        z = Math.floor(i / n) + s * 0.399;
      place(signals, j, x, green ? 0.275 : 0.345, z, 0.129, 0.046, 0.129);
      signals.setColorAt(j++, color.set(green ? 0x19ff97 : 0xff3526));
      place(signals, j, x, 0.414, z, 0.088, 0.017, 0.088);
      signals.setColorAt(j++, color.set(green ? 0x19ff97 : 0xff3526));
    }
  finish(signals, j);
  j = 0;
  if (follow) {
    let x = follow.x,
      z = follow.z;
    for (const id of follow.path.slice(follow.t ? 1 : 0)) {
      const p = sim.graph.lane(id),
        dx = p.x - x,
        dz = p.z - z;
      place(
        route,
        j,
        (x + p.x) / 2,
        0.057,
        (z + p.z) / 2,
        0.066,
        0.019,
        Math.hypot(dx, dz) + 0.04,
        Math.atan2(dx, dz),
      );
      route.setColorAt(j++, color.set(0xc1ff32));
      x = p.x;
      z = p.z;
    }
  }
  finish(route, j);
}
export function heatmap(sim: Traffic, on: boolean) {
  let j = 0;
  if (on) {
    const load = new Map<number, number>(),
      n = sim.city.n;
    for (const v of sim.cars) {
      const i = sim.graph.lane(v.lane).b;
      load.set(i, (load.get(i) ?? 0) + 0.22 + Math.min(0.8, v.wait * 0.16));
    }
    for (const i of sim.city.roads) {
      if (sim.river.closed(i)) continue;
      place(heat, j, i % n, 0.034, Math.floor(i / n), 0.76, 0.007, 0.76);
      heat.setColorAt(
        j++,
        color.setHSL(0.4 * (1 - Math.min(1, load.get(i) ?? 0)), 0.82, 0.49),
      );
    }
  }
  finish(heat, j);
}
heat.material = new T.MeshBasicMaterial({ transparent: true, opacity: 0.74 });
