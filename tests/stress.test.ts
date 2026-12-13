import { expect, test } from "vitest";
import { generate, defaults } from "../src/gen/city";
import { Traffic, dt } from "../src/sim/traffic";
test("500 vehicles across all three sizes", () => {
  for (const size of ["Small", "Medium", "Large"]) {
    const s = new Traffic(generate({ ...defaults, size }), 500);
    for (let i = 0; i < 600 / dt; i++) s.step();
    expect(s.cars.length).toBe(500);
    expect(s.trips).toBeGreaterThan(0);
    expect(Math.max(...s.cars.map((v) => v.wait))).toBeLessThan(120);
  }
}, 120000);
