import * as T from "three";
import { scene } from "./view";
import { box, rock, disc } from "./models";
import type { River, Boat, Drawbridge } from "../sim/river";
import type { Traffic } from "../sim/traffic";
import { random, type City } from "../gen/city";

const clock = { value: 0 };
export const waterTile = box.clone(),
  waterMaterial = new T.MeshLambertMaterial();
waterMaterial.onBeforeCompile = (shader) => {
  shader.uniforms.flowTime = clock;
  shader.vertexShader =
    "varying vec2 stream;\n" +
    shader.vertexShader.replace(
      "#include <begin_vertex>",
      `
 #include <begin_vertex>
 stream=(instanceMatrix*vec4(position,1.)).xz;`,
    );
  shader.fragmentShader =
    "varying vec2 stream; uniform float flowTime;\n" +
    shader.fragmentShader.replace(
      "#include <color_fragment>",
      `
 #include <color_fragment>
 vec2 p=stream;
 p.y-=flowTime*.57;
 p.x+=.045*sin(p.y*2.7+flowTime*.92)+.028*sin(p.y*4.1+p.x*6.);
 float ripples=sin(p.x*16.+sin(p.y*4.))*sin(p.y*6.+p.x*8.);
 float drift=sin(p.y*2.1+p.x*4.)+cos(p.x*8.-p.y*.8);
 float crests=sin(p.x*22.+drift)*sin(p.y*5.+sin(p.x*7.)+flowTime*.42);
 diffuseColor.rgb*=1.+.057*ripples+.036*crests+.06*sin(p.x*6.+p.y*2.);
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.83,1.,1.),.52*smoothstep(.874,.999,crests)*smoothstep(-1.1,.65,drift));`,
    );
};
const white = 0xfff7e7,
  orange = 0xe85629,
  steel = 0x344861,
  yellow = 0xffbd31;
const mat = new T.MeshLambertMaterial(),
  unlit = new T.MeshBasicMaterial();
const tmp = new T.Object3D(),
  root = new T.Object3D(),
  color = new T.Color();
const batches: T.InstancedMesh[] = [];
function batch(g: T.BufferGeometry, count: number, m: T.Material = mat) {
  const mesh = new T.InstancedMesh(g, m, count);
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.receiveShadow = m === mat;
  batches.push(mesh);
  scene.add(mesh);
  return mesh;
}
function frame(x: number, y: number, z: number, yaw = 0, roll = 0, pitch = 0) {
  root.position.set(x, y, z);
  root.rotation.set(pitch, yaw, roll, "YXZ");
  root.updateMatrix();
}
function part(
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  b: number,
  tint: number,
  mesh = blocks,
  roll = 0,
  yaw = 0,
  pitch = 0,
) {
  tmp.position.set(x, y, z);
  tmp.rotation.set(pitch, yaw, roll, "YXZ");
  tmp.scale.set(w, h, b);
  tmp.updateMatrix();
  tmp.matrix.premultiply(root.matrix);
  const k = mesh.count++;
  mesh.setMatrixAt(k, tmp.matrix);
  mesh.setColorAt(k, color.set(tint));
}
const hull = box.clone(),
  pos = hull.attributes.position;
for (let i = 0; i < pos.count; i++) {
  const narrow = pos.getZ(i) > 0 ? 0.55 : 1;
  pos.setX(i, pos.getX(i) * narrow * (pos.getY(i) < 0 ? 0.68 : 1));
}
hull.computeVertexNormals();
const blocks = batch(box, 3200),
  cylinders = batch(disc, 400),
  bulbs = batch(rock, 320, unlit),
  hulls = batch(hull, 64),
  foam = batch(box, 1500),
  feathers = batch(rock, 560);
const smoke = batch(
  rock,
  12000,
  new T.MeshLambertMaterial({
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  }),
);
const ease = (s: number) => s * s * (3 - 2 * s);
const sides = [-1, 1];
function drawbridge(sim: Traffic, t: number, r: Drawbridge) {
  const z = r.row,
    x = sim.river.centers[z];
  const closed = r.phase !== "road";
  const red = Math.floor(t * 4) % 2 ? 0xff3520 : 0xffb520;
  for (const s of sides) {
    // Fixed aprons, pivot housings and the striped barrier on each approach.
    frame(x, 0, z);
    part(s * 1.32, -0.012, 0, 0.36, 0.075, 0.852, steel);
    part(s * 1.32, 0.019, 0, 0.36, 0.014, 0.731, 0x465060);
    part(s * 1.32, 0.028, 0, 0.228, 0.005, 0.017, yellow);
    part(s * 1.434, 0.029, -s * 0.18, 0.028, 0.005, 0.308, white);
    for (const k of sides) {
      part(s * 1.31, 0.038, k * 0.403, 0.38, 0.055, 0.074, 0xd5c9af);
      part(s * 1.16, 0.035, k * 0.424, 0.165, 0.207, 0.112, orange);
      part(
        s * 1.16,
        0.072,
        k * 0.485,
        0.1,
        0.026,
        0.1,
        steel,
        cylinders,
        0,
        0,
        Math.PI / 2,
      );
      part(
        s * 1.16,
        0.172,
        k * 0.425,
        0.066,
        0.079,
        0.066,
        closed ? red : 0x52ffa9,
        bulbs,
      );
    }
    part(s * 1.337, 0.154, -s * 0.401, 0.092, 0.26, 0.086, yellow);
    part(s * 1.337, 0.296, -s * 0.401, 0.103, 0.09, 0.1, steel);
    part(
      s * 1.337,
      0.361,
      -s * 0.401,
      0.082,
      0.08,
      0.082,
      closed ? red : 0x38ff87,
      bulbs,
    );
    frame(
      x + s * 1.337,
      0.223,
      z - s * 0.401,
      (s * Math.PI) / 2,
      (ease(r.gate) - 1) * 1.51,
    );
    part(-0.189, 0, 0, 0.382, 0.033, 0.032, white);
    for (let j = 0; j < 4; j++)
      part(-0.04 - j * 0.093, 0, 0, 0.049, 0.036, 0.035, orange);
    // Leaves rotate around their bank-side hinge, including paint and railings.
    frame(x + s * 1.14, 0, z, 0, -s * ease(r.lift) * 1.28);
    for (let d = -1; d <= 1; d++)
      if (sim.city.lights.has(r.deck + d)) {
        for (const k of sides) {
          if (Math.sign(d + k * 0.39) !== s) continue;
          const u = d + k * 0.39 - s * 1.14;
          part(u, 0.167, k * 0.393, 0.026, 0.274, 0.026, steel);
          part(u, 0.298, k * 0.393, 0.108, 0.152, 0.11, steel);
          part(
            u,
            0.378,
            k * 0.393,
            0.11,
            0.081,
            0.11,
            sim.green(r.deck + d, k === 1) ? 0x19ff97 : 0xff3526,
            bulbs,
          );
        }
      }
    part(-s * 0.57, -0.015, 0, 1.14, 0.067, 0.848, steel);
    part(-s * 0.57, 0.022, 0, 1.14, 0.008, 0.731, 0x465060);
    for (let j = 0; j < 3; j++)
      part(-s * (0.19 + j * 0.38), 0.028, 0, 0.215, 0.004, 0.017, yellow);
    for (const k of sides) {
      part(-s * 0.57, 0.029, k * 0.34, 1.135, 0.004, 0.011, white);
      part(-s * 0.57, 0.03, k * 0.4, 1.14, 0.031, 0.068, 0xe0d3ba);
      part(-s * 0.57, 0.152, k * 0.415, 1.139, 0.039, 0.037, orange);
      part(-s * 0.57, 0.065, k * 0.415, 1.139, 0.031, 0.035, orange);
      for (let j = 0; j < 8; j++)
        part(
          -s * (j + 0.5) * 0.142,
          0.102,
          k * 0.415,
          0.021,
          0.164,
          0.022,
          orange,
          blocks,
          (j % 2 ? 1 : -1) * 0.99,
        );
      part(
        -s * 1.117,
        0.169,
        k * 0.415,
        0.054,
        0.058,
        0.054,
        closed ? red : white,
        bulbs,
      );
    }
  }
}
function vessel(r: River, boat: Boat, index: number, t: number) {
  const here = boat.point(),
    next = boat.point(boat.distance + 0.07);
  const x = r.center(here.z) + here.offset;
  const yaw = Math.atan2(r.center(next.z) + next.offset - x, next.z - here.z);
  const paint = [0x287cab, 0xe14e2b, 0x188578][index % 3];
  frame(
    x,
    -0.065 + Math.sin(t * 3 + index) * 0.009,
    here.z,
    yaw,
    0.035 * Math.sin(t * 2 + index),
    0.024 * Math.sin(t * 2.6),
  );
  part(0, 0.023, 0, 0.358, 0.134, 0.768, paint, hulls);
  part(0, 0.09, 0, 0.366, 0.029, 0.778, white, hulls);
  part(0, 0.111, 0, 0.322, 0.024, 0.723, 0xba8656, hulls);
  part(0, 0.182, 0.061, 0.246, 0.128, 0.301, white);
  part(0, 0.284, 0.079, 0.22, 0.101, 0.223, 0x28495c);
  part(0, 0.343, 0.078, 0.27, 0.028, 0.261, paint);
  part(0, 0.428, 0.045, 0.018, 0.16, 0.018, steel);
  part(0, 0.51, 0.045, 0.044, 0.04, 0.044, yellow, bulbs);
  for (const s of sides) {
    part(0.109 * s, 0.28, 0.082, 0.014, 0.106, 0.023, white);
    part(0.109 * s, 0.28, 0.176, 0.014, 0.106, 0.015, white);
    part(
      0.102 * s,
      0.36,
      0.143,
      0.04,
      0.032,
      0.038,
      s > 0 ? 0x49ff8a : 0xff4222,
      bulbs,
    );
    for (let k = 0; k < 3; k++)
      part(
        (0.17 - k * 0.018) * s,
        0.089,
        k * 0.164 - 0.257,
        0.087,
        0.035,
        0.087,
        steel,
        cylinders,
        0,
        0,
        Math.PI / 2,
      );
  }
  if (index % 2) {
    part(0, 0.217, -0.172, 0.115, 0.207, 0.115, yellow, cylinders);
    part(0, 0.325, -0.172, 0.127, 0.052, 0.127, steel, cylinders);
    part(0, 0.159, -0.296, 0.249, 0.081, 0.091, paint);
  } else
    for (const s of sides)
      part(s * 0.068, 0.18, -0.21, 0.126, 0.121, 0.22, s > 0 ? orange : yellow);
  if (boat.moving) {
    frame(x, -0.054, here.z, yaw);
    for (const s of sides)
      for (let j = 0; j < 7; j++) {
        const d = (t * 0.92 + j / 7) % 1;
        part(
          s * (0.125 + d * 0.182),
          0,
          0.11 - d * 0.94,
          0.034 * (1 - d * 0.84),
          0.008,
          0.105,
          0xc8fff9,
          foam,
          0,
          -s * 0.21,
        );
      }
  }
}
export const stacks: T.Vector3[] = [];
let flocks: { x: number; z: number; phase: number; size: number }[] = [];
let spring: T.Vector3 | undefined;
export function populateSky(c: City) {
  stacks.length = 0;
  const island = c.ring[0] + 1 + c.n;
  spring =
    !c.roads.has(island) && c.ring.every((i) => c.roads.has(i))
      ? new T.Vector3(island % c.n, 0, Math.floor(island / c.n))
      : undefined;
  const r = random(c.settings.seed + "gulls");
  flocks = Array.from({ length: Math.ceil(c.n / 5) }, (_, i) => ({
    x: i ? 4 + r() * (c.n - 8) : c.n * 0.53,
    z: i ? 4 + r() * (c.n - 8) : c.n * 0.63,
    phase: i ? r() * 6 : 1.3,
    size: 3 + Math.floor(r() * 4),
  }));
}
function sky(t: number) {
  for (let k = 0; k < stacks.length; k++) {
    const stack = stacks[k];
    frame(stack.x, stack.y, stack.z);
    for (let j = 0; j < 7; j++) {
      const f = (t * 0.278 + k * 0.314 + j / 7) % 1;
      const d = 0.46 * Math.sin(Math.PI * f) ** 0.7 * (0.42 + f);
      part(
        f * f * 0.89 + 0.04 * Math.sin(9 * f + k),
        f * 1.55,
        0.18 * f + 0.072 * Math.sin(t * 1.9 - 6 * f + k),
        d,
        d * 0.9,
        d,
        0xe1e6ed,
        smoke,
        f * 3,
        k + f,
      );
    }
  }
  for (const [k, flock] of flocks.entries()) {
    const a = t * (0.29 + 0.025 * (k % 4)) + flock.phase;
    const x = flock.x + Math.cos(a) * 4.4,
      z = flock.z + Math.sin(a) * 3.7;
    const yaw = Math.atan2(-4.4 * Math.sin(a), 3.7 * Math.cos(a));
    for (let j = 0; j < flock.size; j++) {
      const m = Math.ceil(j / 2),
        side = j % 2 ? 1 : -1;
      const flap =
        0.18 +
        Math.sin(t * 11 + j * 1.4 + k) *
          0.62 *
          Math.max(0, Math.min(1, Math.sin(t * 1.74 + j * 0.21) + 0.68));
      frame(
        x + side * m * 0.51 * Math.cos(yaw) - m * 0.42 * Math.sin(yaw),
        3.72 + 0.32 * Math.sin(a + j * 0.47) + 0.054 * Math.sin(t * 4 + j),
        z - side * m * 0.51 * Math.sin(yaw) - m * 0.42 * Math.cos(yaw),
        yaw,
        0.19 * Math.cos(a),
      );
      part(0, 0, 0, 0.064, 0.061, 0.224, white, feathers);
      part(0, 0.006, 0.109, 0.032, 0.024, 0.071, yellow, feathers);
      for (const s of sides) {
        const u = Math.cos(flap) * 0.118,
          v = Math.sin(flap) * 0.118;
        part(
          (s * u) / 2,
          v / 2,
          0,
          0.174,
          0.035,
          0.102,
          white,
          feathers,
          s * flap,
        );
        const tip = flap - 0.56;
        part(
          s * (u + 0.067 * Math.cos(tip)),
          v + 0.067 * Math.sin(tip),
          -0.038,
          0.184,
          0.029,
          0.073,
          0x45516a,
          feathers,
          s * tip,
          s * 0.37,
        );
      }
    }
  }
}
export function animate(sim: Traffic, t: number) {
  const r = sim.river;
  clock.value = t;
  for (const mesh of batches) mesh.count = 0;
  if (spring) {
    frame(spring.x, 0, spring.z);
    for (let i = 0; i < 8; i++)
      for (let j = 0; j < 4; j++) {
        const f = (t * 1.68 + i * 0.156 + j / 4) % 1;
        const a = (i * Math.PI) / 4;
        part(
          0.3 * f * Math.cos(a),
          0.57 + 0.66 * f - 1.095 * f * f,
          0.3 * f * Math.sin(a),
          0.035,
          0.048,
          0.035,
          0xc2faff,
          bulbs,
        );
      }
  }
  for (const bridge of r.bridges) drawbridge(sim, t, bridge);
  r.boats.forEach((boat, index) => vessel(r, boat, index, t));
  sky(t);
  for (const mesh of batches)
    if (mesh.count) {
      for (const attr of [mesh.instanceColor, mesh.instanceMatrix])
        if (attr) {
          attr.clearUpdateRanges();
          attr.addUpdateRange(0, attr.itemSize * mesh.count);
          attr.needsUpdate = true;
        }
    }
}
