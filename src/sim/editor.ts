import { generate, type Settings } from "../gen/city";
import { Traffic } from "./traffic";
export type Layout = {
  roads: number[];
  lights: [number, number][];
  drawbridges?: number[];
};
export type Save = { settings: Settings; target: number; layout: Layout };
export class Editor {
  sim: Traffic;
  back: Layout[] = [];
  forward: Layout[] = [];
  constructor(settings: Settings, target = 200) {
    this.sim = new Traffic(generate(settings), target);
  }
  snapshot(): Layout {
    const c = this.sim.city;
    return {
      roads: [...c.roads],
      lights: [...c.lights],
      drawbridges: [...c.drawbridges],
    };
  }
  restore(layout: Layout) {
    const c = this.sim.city;
    c.roads = new Set(layout.roads);
    c.lights = new Map(layout.lights);
    if (layout.drawbridges) c.drawbridges = new Set(layout.drawbridges);
    this.sim.rebuild();
  }
  undo(redo = false) {
    const list = redo ? this.forward : this.back,
      layout = list.pop();
    if (!layout) return;
    (redo ? this.back : this.forward).push(this.snapshot());
    this.restore(layout);
  }
  commit(ids: Iterable<number>, tool: string, time = 9) {
    const c = this.sim.city,
      old = this.snapshot();
    const toggled = new Set<number>();
    for (const i of ids) {
      if (!Number.isInteger(i) || i < 0 || i >= c.n * c.n) continue;
      if (tool === "road") c.roads.add(i);
      if (tool === "bridge" && this.sim.river.eligible.has(i)) {
        const row = Math.floor(i / c.n);
        if (toggled.has(row)) continue;
        toggled.add(row);
        if (c.drawbridges.has(row)) c.drawbridges.delete(row);
        else c.drawbridges.add(row);
      }
      if (tool === "erase") {
        c.roads.delete(i);
        c.lights.delete(i);
      }
      if (tool === "light" && c.roads.has(i)) {
        if (time) c.lights.set(i, time);
        else c.lights.delete(i);
      }
    }
    if (JSON.stringify(old) === JSON.stringify(this.snapshot())) return false;
    this.back.push(old);
    if (this.back.length > 100) this.back.shift();
    this.forward = [];
    if (tool !== "light") this.sim.rebuild();
    return true;
  }
  save(): Save {
    return {
      settings: this.sim.city.settings,
      target: this.sim.target,
      layout: this.snapshot(),
    };
  }
  static load(data: Save) {
    const e = new Editor(data.settings, 0);
    e.restore(data.layout);
    e.sim.target = data.target;
    e.sim.populate();
    return e;
  }
}
