import { test, expect } from "vitest";
import { defaults, generate } from "../src/gen/city";
import { Traffic, dt, types, type Vehicle } from "../src/sim/traffic";
for (const seed of ["Brookvale", "Sierra", "Cobalt", "Fern", "18394"]) {
  test(
    "600 seconds at 200 vehicles / " + seed,
    () => {
      const sim = new Traffic(generate({ ...defaults, seed }));
      const cells = new Map<number, Vehicle[]>();
      let worst = 0,
        min = Infinity;
      const moving = new Set<number>();
      const r = sim.river.bridges[0];
      let passages = 0;
      for (let tick = 1; tick <= 600 / dt; tick++) {
        const phase = r.phase;
        sim.step();
        if (phase === "passage" && r.phase === "lowering") passages++;
        if (r.lift > 0 && r.gate !== 1)
          throw Error("Deck moved with barriers up");
        for (const boat of sim.river.boats) {
          if (Math.abs(boat.point().z - r.row) < 1.1 && r.lift !== 1)
            throw Error("Boat entered before deck clearance");
        }
        if (sim.cars.length !== 200) throw Error("fleet changed");
        cells.clear();
        for (const v of sim.cars) {
          if (
            r.lift > 0 &&
            Math.abs(v.z - r.row) < 0.49 &&
            Math.abs(v.x - sim.river.centers[r.row]) < 1.3
          )
            throw Error("Vehicle on lifted bridge");
          if (v.speed > 0) moving.add(v.id);
          worst = Math.max(worst, v.wait);
          const key = Math.floor(v.x * 3) + Math.floor(v.z * 3) * 256;
          for (let dz = -256; dz <= 256; dz += 256)
            for (let j = key + dz - 1; j <= key + dz + 1; j++) {
              const near = cells.get(j);
              if (near)
                for (const other of near) {
                  const distance = Math.hypot(v.x - other.x, v.z - other.z);
                  const bound =
                    (Math.hypot(types[v.type].length, 0.104) +
                      Math.hypot(types[other.type].length, 0.104)) /
                    2;
                  min = Math.min(min, distance - bound);
                  if (!(distance >= bound))
                    throw Error(
                      "Overlap at " +
                        tick +
                        " " +
                        v.id +
                        " / " +
                        other.id +
                        " " +
                        distance,
                    );
                }
            }
          const list = cells.get(key);
          if (list) list.push(v);
          else cells.set(key, [v]);
        }
        if (tick % (120 / dt) === 0) {
          expect(moving.size).toBe(200);
          moving.clear();
        }
      }
      console.log({
        seed,
        worst,
        min,
        trips: sim.trips,
        cycles: sim.cycles,
        passages,
      });
      expect(passages).toBeGreaterThan(5);
      expect(worst).toBeLessThan(120);
      expect(sim.trips).toBeGreaterThan(200);
    },
    120000,
  );
}
