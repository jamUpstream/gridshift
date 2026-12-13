import { expect, test } from "vitest";
import { defaults, generate } from "../src/gen/city";
import { Editor } from "../src/sim/editor";
import { River } from "../src/sim/river";
import { dt } from "../src/sim/traffic";
test("a vessel waits for stopped traffic and releases the road after passage", () => {
  const r = new River(generate(defaults));
  const bridge = r.bridges[0];
  const boat = r.boats.find((b) => b.start < bridge.row && b.end > bridge.row)!;
  for (let i = 0; i < 10 / dt; i++) r.step(dt, () => true);
  expect(bridge.phase).toBe("clearing");
  expect(boat.moving).toBe(false);
  expect(bridge.lift).toBe(0);
  const phases = new Set<string>();
  for (let i = 0; i < 18 / dt; i++) {
    r.step(dt, () => false);
    phases.add(bridge.phase);
  }
  expect([...phases]).toEqual([
    "raising",
    "passage",
    "lowering",
    "reopening",
    "road",
  ]);
  expect(bridge.gate).toBe(0);
  expect(bridge.lift).toBe(0);
});
test("editing preserves an active lift until the crossing changes", () => {
  const e = new Editor(defaults, 0);
  const r = e.sim.river,
    bridge = r.bridges[0];
  for (let i = 0; i < 7 / dt; i++) e.sim.step();
  expect(bridge.lift).toBe(1);
  e.commit([0], "road");
  expect(e.sim.river).toBe(r);
  e.sim.target = 500;
  e.sim.populate();
  expect(e.sim.cars.every((v) => !r.internal(e.sim.graph.lane(v.lane)))).toBe(
    true,
  );
  e.commit([bridge.deck], "erase");
  expect(e.sim.river.bridges).toHaveLength(0);
  e.undo();
  expect(e.sim.river.bridges[0].deck).toBe(bridge.deck);
  expect(e.sim.river.bridges[0].phase).toBe("road");
});
test("dry cities never activate water traffic", () => {
  const r = new River(generate({ ...defaults, water: false }));
  for (let i = 0; i < 600; i++) r.step(dt, () => false);
  expect(r.boats).toHaveLength(0);
  expect(r.bridges).toHaveLength(0);
});

test("drawbridge conversion persists, toggles from every tile and supports legacy layouts", () => {
  const editor = new Editor(defaults, 0),
    sim = editor.sim;
  const legacy = editor.save();
  delete legacy.layout.drawbridges;
  const [mid] = sim.river.eligible.values();
  expect(sim.river.eligible.size).toBe(9);
  expect(sim.river.onDeck(mid)).toBe(false);
  expect(editor.commit([mid - 1, mid, mid + 1], "bridge")).toBe(true);
  expect(sim.river.onDeck(mid)).toBe(true);
  const restored = Editor.load(JSON.parse(JSON.stringify(editor.save())));
  expect(restored.sim.river.bridges).toHaveLength(2);
  editor.undo();
  expect(sim.river.onDeck(mid)).toBe(false);
  editor.undo(true);
  expect(sim.river.onDeck(mid)).toBe(true);
  editor.commit([mid + 1], "bridge");
  expect(sim.river.onDeck(mid)).toBe(false);
  editor.commit([sim.river.bridges[0].deck], "bridge");
  expect(Editor.load(editor.save()).sim.river.bridges).toHaveLength(0);
  expect(Editor.load(legacy).sim.river.bridges).toHaveLength(1);
});
test("new straight span converts and ineligible taps leave history alone", () => {
  const e = new Editor(defaults, 0),
    s = e.sim;
  const row = 22,
    mid = row * s.city.n + s.river.centers[row];
  expect(e.commit([mid], "bridge")).toBe(false);
  expect(e.back).toHaveLength(0);
  e.commit(
    [-2, -1, 0, 1, 2].map((i) => mid + i),
    "road",
  );
  expect(e.commit([mid], "bridge")).toBe(true);
  expect(s.river.onDeck(mid)).toBe(true);
  e.commit([mid + s.city.n], "road");
  expect(s.river.onDeck(mid)).toBe(false);
  expect(e.commit([mid], "bridge")).toBe(false);
  e.undo();
  expect(s.river.onDeck(mid)).toBe(true);
});
test("a boat crosses three independent moving spans safely in both directions", () => {
  const e = new Editor(defaults, 200),
    s = e.sim;
  for (const mid of new Set(s.river.eligible.values()))
    if (!s.river.onDeck(mid)) e.commit([mid], "bridge");
  const r = s.river;
  expect(r.bridges).toHaveLength(3);
  const counts = new Map<number, number>();
  for (let tick = 0; tick < 600 / dt; tick++) {
    s.step();
    for (const b of r.bridges) {
      if (b.phase === "lowering" && b.elapsed === 0)
        counts.set(b.deck, (counts.get(b.deck) ?? 0) + 1);
      if (b.lift > 0) {
        if (
          b.gate !== 1 ||
          s.cars.some(
            (v) =>
              Math.abs(v.z - b.row) < 0.49 &&
              Math.abs(v.x - r.centers[b.row]) < 1.3,
          )
        )
          throw Error("Unsafe opening");
      }
      for (const boat of r.boats)
        if (Math.abs(boat.point().z - b.row) < 1.1 && b.lift !== 1)
          throw Error("Boat hit closed crossing");
    }
  }
  for (const b of r.bridges)
    expect(counts.get(b.deck) ?? 0).toBeGreaterThanOrEqual(2);
  expect(Math.max(...s.cars.map((v) => v.wait))).toBeLessThan(120);
}, 30000);
