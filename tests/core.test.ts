import { test, expect } from "vitest";
import { around, defaults, generate, random } from "../src/gen/city";
import { lots } from "../src/gen/lots";
import { Graph } from "../src/sim/graph";
import { Editor } from "../src/sim/editor";
import { Traffic } from "../src/sim/traffic";

test("settings reproduce roads, river, lights, lots and demand", () => {
  const a = generate(defaults),
    b = generate({ ...defaults });
  expect(a).toEqual(b);
  expect(lots(a)).toEqual(lots(b));
  const one = new Traffic(a, 20),
    two = new Traffic(b, 20);
  for (let i = 0; i < 90; i++) {
    one.step();
    two.step();
  }
  expect(one.cars).toEqual(two.cars);
  expect(generate({ ...defaults, seed: "Other" }).roads).not.toEqual(a.roads);
});
test("100 random seeds have connected streets, road frontage and river crossings", () => {
  const rand = random("connectivity suite");
  for (let k = 0; k < 100; k++) {
    const c = generate({
      ...defaults,
      size: ["Small", "Medium", "Large"][k % 3],
      seed: String(rand()),
      roads: Math.floor(rand() * 101),
      water: k % 4 !== 0,
    });
    const seen = new Set([c.ring[0]]);
    for (const i of seen)
      for (const j of around(i, c.n)) if (c.roads.has(j)) seen.add(j);
    expect(seen).toEqual(c.roads);
    const bridges = new Set(
      [...c.water]
        .filter((i) => c.roads.has(i))
        .map((i) => Math.floor(i / c.n)),
    );
    expect(bridges.size).toBe(c.settings.water ? 3 : 0);
    expect(
      lots(c).every(
        (p) =>
          p.zone === "occupied" ||
          p.zone === "park" ||
          around(p.i, c.n).some((i) => c.roads.has(i)),
      ),
    ).toBe(true);
  }
}, 30000);
test("directed A* reaches destinations and obeys the one-way ring", () => {
  const c = generate(defaults),
    g = new Graph(c);
  const lanes = [...g.lanes.keys()];
  for (let j = 0; j < 100; j++) {
    const start = lanes[j],
      goal = g.lane(lanes[lanes.length - 1 - j]).b;
    const path = g.route(start, goal);
    expect(path[0]).toBe(start);
    expect(g.lane(path.at(-1)!).b).toBe(goal);
    expect(
      path.slice(1).every((id, k) => g.lane(path[k]).next.includes(id)),
    ).toBe(true);
  }
  for (let i = 0; i < 8; i++)
    expect(
      [...g.lanes.values()].some(
        (l) => l.a === c.ring[i] && l.b === c.ring[(i + 7) % 8],
      ),
    ).toBe(false);
});
test("deletion immediately detours a moving vehicle, with undo, redo and save round trip", () => {
  const e = new Editor(defaults, 30),
    s = e.sim;
  s.step();
  const v = s.cars.find((v) => v.t > 0 && v.path.length > 12)!;
  const old = [...v.path],
    tile = s.graph.lane(old[5]).b,
    goal = v.goal;
  const before = performance.now();
  e.commit([tile], "erase");
  expect(performance.now() - before).toBeLessThan(1000);
  expect(s.cars).toContain(v);
  expect(v.path).not.toEqual(old);
  expect(v.goal).toBe(goal);
  expect(v.path.slice(0, 2)).toEqual(old.slice(0, 2));
  expect(v.path.every((id) => s.graph.lane(id).b !== tile)).toBe(true);
  e.undo();
  expect(s.city.roads.has(tile)).toBe(true);
  e.undo(true);
  expect(s.city.roads.has(tile)).toBe(false);
  e.commit([v.lane >> 2], "light", 13);
  expect(Editor.load(JSON.parse(JSON.stringify(e.save()))).save()).toEqual(
    e.save(),
  );
  e.commit([s.graph.lane(v.lane).b], "erase");
  expect(s.cars.includes(v)).toBe(false);
  e.commit([...s.city.roads], "erase");
  for (let j = 0; j < 30; j++) s.step();
  expect(s.cars).toHaveLength(0);
});
test("red holds vehicle until green and fleet scales down to zero", () => {
  const s = new Traffic(generate(defaults), 1),
    v = s.cars[0],
    a = s.graph.lane(v.lane);
  s.city.lights.set(a.b, 3);
  while (s.green(a.b, !!a.dx)) s.ticks++;
  while (!s.green(a.b, !!a.dx)) s.ticks++;
  while (s.green(a.b, !!a.dx)) s.ticks++;
  s.step();
  expect(s.green(a.b, !!a.dx)).toBe(false);
  expect(v.t).toBe(0);
  for (let i = 0; i < 100; i++) s.step();
  expect(v.lane !== a.id || v.t > 0).toBe(true);
  s.target = 0;
  s.populate();
  expect(s.slots.size).toBe(0);
});
test("A* changes lanes when the short corridor is expensive", () => {
  const c = generate(defaults);
  c.roads = new Set([0, 1, 2, 3, c.n + 1, c.n + 2, c.n + 3]);
  const g = new Graph(c),
    start = 1;
  expect(g.route(start, 3)).toEqual([1, 5, 9]);
  g.load.set(5, 10);
  const detour = g.route(start, 3);
  expect(detour).not.toContain(5);
  expect(g.lane(detour.at(-1)!).b).toBe(3);
});
test("edits leave room on tiny disconnected islands", () => {
  const e = new Editor(defaults, 0);
  e.restore({ roads: [0, 1, 5, 6], lights: [] });
  const s = e.sim;
  s.target = 500;
  s.populate();
  expect(s.cars).toHaveLength(2);
  for (let k = 0; k < 180; k++) s.step();
  expect(s.trips).toBeGreaterThan(2);
});
