import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { types } from "../sim/traffic";

// Bake a painted shell and fixed-colour details once per type.
// The local +Z axis points forward. All parts stay inside the lane footprint.
export function vehicleModel(type: number) {
  const l = types[type].length;
  const shell: T.BufferGeometry[] = [],
    trim: T.BufferGeometry[] = [];
  const tyre = new T.CylinderGeometry(0.5, 0.5, 1, 10).rotateZ(Math.PI / 2);
  const cube = new T.BoxGeometry();
  const dark = 0x232f3d,
    glass = 0x284558,
    alloy = 0xb5c5c9,
    ivory = 0xfff6df;
  function part(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    b: number,
    color?: number,
    shape: T.BufferGeometry = cube,
  ) {
    const g = shape.clone().scale(w, h, b).translate(x, y, z);
    if (color === undefined) {
      shell.push(g);
      return;
    }
    const c = new T.Color(color);
    const values = new T.BufferAttribute(
      new Float32Array(g.attributes.position.count * 3),
      3,
    );
    for (let i = 0; i < values.count; i++) values.setXYZ(i, c.r, c.g, c.b);
    g.setAttribute("color", values);
    trim.push(g);
  }
  const radius = type === 0 ? 0.018 : 0.021;
  part(0, 0.026, 0, 0.084, 0.021, l * 0.92, dark);
  for (const s of [-1, 1]) {
    for (const axle of type === 2 ? [-0.34, -0.155, 0.315] : [-0.314, 0.314]) {
      part(
        s * 0.045,
        radius,
        axle * l,
        0.012,
        radius * 2,
        radius * 2,
        0x18202b,
        tyre,
      );
      part(s * 0.051, radius, axle * l, 0.002, radius, radius, alloy, tyre);
    }
    part(s * 0.032, 0.046, l / 2 - 0.002, 0.022, 0.014, 0.004, 0xfff7b9);
    part(s * 0.032, 0.046, -l / 2 + 0.002, 0.018, 0.014, 0.004, 0xff4234);
  }
  part(0, 0.03, l / 2 - 0.003, 0.088, 0.009, 0.006, alloy);
  part(0, 0.043, l / 2 - 0.002, 0.035, 0.012, 0.004, dark);
  part(0, 0.032, -l / 2 + 0.001, 0.08, 0.009, 0.002, alloy);
  if (type === 0) {
    part(0, 0.041, 0, 0.095, 0.037, l - 0.008);
    const cabin = cube.clone(),
      p = cabin.attributes.position;
    for (let i = 0; i < p.count; i++)
      if (p.getY(i) > 0) {
        p.setX(i, p.getX(i) * 0.83);
        p.setZ(i, p.getZ(i) * 0.63 - 0.042);
      }
    cabin.computeVertexNormals();
    part(0, 0.074, -0.008, 0.088, 0.035, 0.125, glass, cabin);
    part(0, 0.093, -0.013, 0.075, 0.009, 0.08);
    for (const s of [-1, 1])
      part(s * 0.04, 0.074, -0.012, 0.009, 0.036, 0.009, dark);
    part(0, 0.059, 0.058, 0.081, 0.006, 0.041);
  } else if (type === 1) {
    part(0, 0.047, 0, 0.098, 0.052, l - 0.008);
    part(0, 0.089, 0, 0.098, 0.042, l - 0.009, glass);
    part(0, 0.113, 0, 0.1, 0.014, l - 0.009);
    part(0, 0.122, 0, 0.084, 0.007, l - 0.028, ivory);
    for (const s of [-1, 1]) {
      part(s * 0.049, 0.061, 0, 0.003, 0.012, l - 0.013, ivory);
      for (let k = -2; k <= 2; k++)
        part(s * 0.049, 0.09, k * 0.047, 0.004, 0.043, 0.006, dark);
      part(0, 0.13, s * 0.064, 0.064, 0.013, 0.052, alloy);
    }
    part(0.049, 0.071, 0.079, 0.004, 0.079, 0.036, dark);
    part(0, 0.105, l / 2 - 0.004, 0.059, 0.009, 0.005, 0xffd45b);
  } else {
    part(0, 0.05, 0.079, 0.096, 0.057, 0.073);
    part(0, 0.092, 0.079, 0.092, 0.034, 0.073, glass);
    part(0, 0.113, 0.079, 0.098, 0.012, 0.076);
    part(0, 0.084, -0.04, 0.099, 0.097, 0.15, ivory);
    for (const s of [-1, 1]) {
      part(s * 0.05, 0.062, -0.04, 0.003, 0.016, 0.149);
      for (let j = -2; j <= 2; j++)
        part(s * 0.05, 0.1, -0.04 + j * 0.026, 0.002, 0.059, 0.005, alloy);
    }
    part(0, 0.085, -0.116, 0.084, 0.079, 0.003, alloy);
    part(0, 0.085, -0.118, 0.005, 0.079, 0.002, dark);
  }
  const paint = new T.InstancedMesh(
    mergeGeometries(shell),
    new T.MeshLambertMaterial(),
    500,
  );
  const detail = new T.InstancedMesh(
    mergeGeometries(trim),
    new T.MeshLambertMaterial({ vertexColors: true }),
    500,
  );
  for (const g of [cube, tyre, ...shell, ...trim]) g.dispose();
  for (const mesh of [paint, detail]) {
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.receiveShadow = true;
  }
  return { paint, detail, count: 0 };
}
