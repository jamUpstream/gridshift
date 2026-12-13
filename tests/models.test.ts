import { expect, test } from "vitest";
import { Box3, Vector3 } from "three";
import { vehicleModel } from "../src/render/vehicles";
import { types } from "../src/sim/traffic";
import { defaults, generate, random } from "../src/gen/city";
import { lots } from "../src/gen/lots";
import { building, type Part } from "../src/render/models";

for (const [i, spec] of types.entries()) {
  test(
    spec.name + " model fits the clearance envelope used by the soak test",
    () => {
      const model = vehicleModel(i);
      const bounds = new Box3();
      for (const mesh of [model.paint, model.detail]) {
        mesh.geometry.computeBoundingBox();
        bounds.union(mesh.geometry.boundingBox!);
        mesh.geometry.dispose();
        mesh.material.dispose();
        mesh.dispose();
      }
      const size = bounds.getSize(new Vector3());
      expect(Math.max(-bounds.min.x, bounds.max.x)).toBeLessThanOrEqual(
        0.052001,
      );
      expect(Math.max(-bounds.min.z, bounds.max.z)).toBeLessThanOrEqual(
        spec.length / 2 + 0.000001,
      );
      expect(bounds.min.y).toBeGreaterThanOrEqual(-0.000001);
      expect(size.z).toBeCloseTo(spec.length, 4);
    },
  );
}
test("all building and park variants have valid transforms", () => {
  const zones = new Set<string>();
  for (const seed of ["Brookvale", "Fern", "Cobalt"]) {
    const c = generate({ ...defaults, seed });
    for (const lot of lots(c)) {
      if (lot.zone === "occupied") continue;
      const part: Part = (
        x,
        y,
        z,
        w,
        h,
        b,
        color,
        _geometry,
        a = 0,
        roll = 0,
      ) => {
        if (
          ![x, y, z, w, h, b, color, a, roll].every(Number.isFinite) ||
          Math.min(w, h, b) <= 0
        )
          throw new Error("Invalid part " + lot.i);
        zones.add(lot.zone);
      };
      building(part, lot, c.n, random(seed + "prop" + lot.i));
    }
  }
  expect(zones).toEqual(
    new Set(["industrial", "commercial", "residential", "park"]),
  );
});
