import {
  local,
  box,
  glass,
  lamp,
  fountain,
  building,
  chimney,
  type Part,
} from "./models";
import { bridge, shore, furniture } from "./streets";
import * as T from "three";
import { scene, renderer } from "./view";
import { around, random, type City } from "../gen/city";
import { lots } from "../gen/lots";
import { populateSky, stacks, waterTile, waterMaterial } from "./motion";
import type { River } from "../sim/river";
const sun = new T.DirectionalLight(0xffefd6, 2.1),
  sky = new T.HemisphereLight(0xfffaff, 0xe0d5ff, 1.75);
scene.add(sun, sun.target, sky);
renderer.shadowMap.enabled = true;
renderer.shadowMap.autoUpdate = false;
sun.castShadow = true;
sun.shadow.mapSize.set(3072, 3072);
sun.shadow.normalBias = 0.012;
sun.shadow.bias = -0.00015;
export let darkness = 0;
export function daylight(hour: number) {
  const a = Math.max(
    0,
    Math.min(1, 0.42 + Math.sin(((hour - 6) * Math.PI) / 12) * 1.2),
  );
  darkness = 1 - a;
  glowing.emissiveIntensity = 0.32 + 1.8 * (1 - a);
  litGlass.emissiveIntensity = 0.88 * (1 - a);
  sun.intensity = 0.32 + 1.7 * a;
  sky.intensity = 0.72 + a * 1.1;
  sky.color.setRGB(0.36 + 0.64 * a, 0.56 + 0.42 * a, 1);
  sun.color.setRGB(1, 0.59 + 0.32 * a, 0.39 + 0.37 * a);
}
const glowing = new T.MeshLambertMaterial({ emissive: 0xffb249 }),
  litGlass = new T.MeshLambertMaterial({ emissive: 0xffbc64 });
const bend = (width: number) =>
  new T.RingGeometry(
    0.5 - width / 2,
    0.5 + width / 2,
    16,
    1,
    0,
    Math.PI / 2,
  ).rotateX(-Math.PI / 2);
const shoulder = bend(0.86),
  curve = bend(0.73),
  stripe = bend(0.016);
const swatch = new T.Color();
const mat = new T.MeshLambertMaterial();
const object = new T.Object3D();
export function place(
  mesh: T.InstancedMesh,
  i: number,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  b: number,
  angle = 0,
  roll = 0,
) {
  object.position.set(x, y, z);
  object.scale.set(w, h, b);
  object.rotation.set(0, angle, roll, "YXZ");
  object.updateMatrix();
  mesh.setMatrixAt(i, object.matrix);
}
let staticMeshes: T.InstancedMesh[] = [];
export function world(c: City, river: River) {
  populateSky(c);
  for (const mesh of staticMeshes) {
    scene.remove(mesh);
    mesh.dispose();
  }
  staticMeshes = [];
  const { n, roads, water, main, lights, settings } = c,
    m = n >> 1;
  sun.position.set(m - 28, 50, m + 15);
  sun.target.position.set(m, 0, m);
  const extent = n * 0.68;
  Object.assign(sun.shadow.camera, {
    left: -extent,
    right: extent,
    top: extent,
    bottom: -extent,
    far: 130,
  });
  sun.shadow.camera.updateProjectionMatrix();
  renderer.shadowMap.needsUpdate = true;
  const batches = new Map<T.BufferGeometry, number[][]>();
  const add: Part = function (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    b: number,
    color: number,
    g: T.BufferGeometry = box,
    angle = 0,
    roll = 0,
  ) {
    if (g === chimney) stacks.push(new T.Vector3(x, y + 0.02, z));
    let list = batches.get(g);
    if (!list) batches.set(g, (list = []));
    list.push([x, y, z, w, h, b, color, angle, roll]);
  };
  add(m, -0.5, m, n, 0.77, n, 0x87b7ae);
  for (const lot of lots(c)) {
    const { zone, x, z, i } = lot;
    const r = random(settings.seed + "prop" + i);
    const pick = (colors: number[]) => colors[Math.floor(r() * colors.length)];
    if (water.has(i)) {
      add(x, -0.107, z, 1, 0.08, 1, 0x4cc5d4, waterTile);
      if (!roads.has(i)) shore(add, c, i, r);
    } else
      add(
        x,
        -0.067,
        z,
        1,
        0.13,
        1,
        pick([0xa4cf80, 0xadd487, 0xafd489, 0xa5cd7c]),
      );
    if (roads.has(i)) {
      if (river.onDeck(i)) continue;
      const adj = around(i, n).map((j) => roads.has(j)),
        major = main.has(i);
      const asphalt = major ? 0x465060 : 0x596372;
      const corner = adj.findIndex((yes, d) => yes && adj[(d + 1) % 4]);
      if (corner >= 0 && adj.filter(Boolean).length === 2 && !lights.has(i)) {
        const cx = x + [0.5, 0.5, -0.5, -0.5][corner],
          cz = z + [-0.5, 0.5, 0.5, -0.5][corner];
        const angle = ((2 - corner) * Math.PI) / 2;
        add(cx, 0.016, cz, 1, 1, 1, 0xe5dac2, shoulder, angle);
        add(cx, 0.026, cz, 1, 1, 1, asphalt, curve, angle);
        add(cx, 0.029, cz, 1, 1, 1, major ? 0xffd379 : 0xeee9da, stripe, angle);
        continue;
      }
      add(x, 0.003, z, 0.86, 0.026, 0.86, 0xe5dac2);
      add(x, 0.019, z, 0.73, 0.014, 0.73, asphalt);
      adj.forEach((yes, d) => {
        if (!yes) return;
        const dx = [0, 1, 0, -1][d],
          dz = [-1, 0, 1, 0][d];
        add(
          x + dx * 0.465,
          0.003,
          z + dz * 0.465,
          dx ? 0.07 : 0.86,
          0.026,
          dx ? 0.86 : 0.07,
          0xe5dac2,
        );
        add(
          x + dx * 0.433,
          0.019,
          z + dz * 0.433,
          dx ? 0.135 : 0.73,
          0.014,
          dx ? 0.73 : 0.135,
          asphalt,
        );
        if (!adj[(d + 1) % 4] && !adj[(d + 3) % 4]) {
          add(
            x + dx * 0.25,
            0.028,
            z + dz * 0.25,
            dx ? 0.28 : 0.016,
            0.003,
            dx ? 0.016 : 0.28,
            major ? 0xffd379 : 0xeee9da,
          );
        } else if (lights.has(i)) {
          for (let j = -3; j <= 3; j++)
            add(
              x + dx * 0.435 + dz * j * 0.092,
              0.029,
              z + dz * 0.435 + dx * j * 0.092,
              dx ? 0.074 : 0.044,
              0.004,
              dx ? 0.044 : 0.074,
              0xfff5df,
            );
        }
      });

      const horizontal = adj[1] && adj[3] && !adj[0] && !adj[2];
      const vertical = adj[0] && adj[2] && !adj[1] && !adj[3];
      if (horizontal || vertical) {
        const p = local(add, x, z, vertical ? Math.PI / 2 : 0);
        for (const side of [-1, 1]) {
          p(0, 0.027, side * 0.338, 1, 0.003, 0.012, 0xe5ddc9);
          p(0, 0.025, side * 0.398, 1, 0.017, 0.06, 0xf2e5ca);
        }
        if (water.has(i)) bridge(add, c, i, horizontal);
      }
      if (lights.has(i) || (!water.has(i) && (horizontal || vertical)))
        furniture(local(add, x, z), lights.has(i), major, vertical, i);
      continue;
    }
    if (zone === "occupied") continue;
    if (i === c.ring[0] + 1 + n && c.ring.every((tile) => roads.has(tile)))
      fountain(local(add, x, z));
    else building(add, lot, n, r);
  }
  for (const [g, list] of batches) {
    const mesh = new T.InstancedMesh(
      g,
      g === waterTile
        ? waterMaterial
        : g === glass
          ? litGlass
          : g === lamp
            ? glowing
            : mat,
      list.length,
    );
    list.forEach(([x, y, z, w, h, b, color, a, roll], i) => {
      place(mesh, i, x, y, z, w, h, b, a, roll);
      mesh.setColorAt(i, swatch.set(color));
    });
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
    staticMeshes.push(mesh);
  }
}
