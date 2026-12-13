import { expect, test } from "vitest";
import { defaults, generate } from "../src/gen/city";
import { Editor } from "../src/sim/editor";
import { River } from "../src/sim/river";
import { dt } from "../src/sim/traffic";
test("a vessel waits for stopped traffic and releases the road after passage", () => {
  const r = new River(generate(defaults));
  const boat = r.boats.find((b) => b.start < r.row && b.end > r.row)!;
  for (let i = 0; i < 10 / dt; i++) r.step(dt, () => true);
  expect(r.phase).toBe("clearing");
  expect(boat.moving).toBe(false);
  expect(r.lift).toBe(0);
  const phases = new Set<string>();
  for (let i = 0; i < 18 / dt; i++) {
    r.step(dt, () => false);
    phases.add(r.phase);
  }
  expect([...phases]).toEqual([
    "raising",
    "passage",
    "lowering",
    "reopening",
    "road",
  ]);
  expect(r.gate).toBe(0);
  expect(r.lift).toBe(0);
});
test("editing preserves an active lift until the crossing changes", () => {
  const e = new Editor(defaults, 0);
  const r = e.sim.river;
  for (let i = 0; i < 7 / dt; i++) e.sim.step();
  expect(r.lift).toBe(1);
  e.commit([0], "road");
  expect(e.sim.river).toBe(r);
  e.sim.target = 500;
  e.sim.populate();
  expect(e.sim.cars.every((v) => !r.internal(e.sim.graph.lane(v.lane)))).toBe(
    true,
  );
  e.commit([r.deck], "erase");
  expect(e.sim.river.deck).toBe(-1);
  e.undo();
  expect(e.sim.river.deck).toBe(r.deck);
  expect(e.sim.river.phase).toBe("road");
});
test("dry cities never activate water traffic", () => {
  const r = new River(generate({ ...defaults, water: false }));
  for (let i = 0; i < 600; i++) r.step(dt, () => false);
  expect(r.boats).toHaveLength(0);
  expect(r.deck).toBe(-1);
  expect(r.phase).toBe("road");
});
