import type { City } from "../gen/city";
import type { Lane } from "./graph";

const radius = 0.33,
  turn = radius * Math.PI;
export class Boat {
  moving = true;
  start: number;
  end: number;
  distance: number;
  length: number;
  constructor(start: number, end: number, initial: number) {
    this.start = start;
    this.end = end;
    this.distance = initial - start;
    this.length = end - start;
  }
  // Two straight sections joined by semicircles. The channel bends with the banks.
  point(d = this.distance) {
    const s = this.length + turn;
    const t = ((d % (s * 2)) + s * 2) % (s * 2),
      side = t < s ? 1 : -1,
      u = t % s;
    const a = Math.max(0, (u - this.length) / radius);
    return {
      z:
        (side > 0 ? this.start : this.end) +
        side * (Math.min(this.length, u) + radius * Math.sin(a)),
      offset: side * radius * Math.cos(a),
    };
  }
}

export class River {
  centers: number[] = [];
  boats: Boat[] = [];
  deck = -1;
  row: number;
  signature = "";
  phase:
    "road" | "clearing" | "raising" | "passage" | "lowering" | "reopening" =
    "road";
  elapsed = 0;
  lift = 0;
  gate = 0;
  cooldown = 0;
  constructor(city: City) {
    const { water, roads, n } = city;
    this.row = Math.round(n * 0.62);
    if (!water.size) return;
    for (const i of water)
      if (water.has(i - 1) && water.has(i + 1))
        this.centers[Math.floor(i / n)] = i % n;
    const mid = this.row * n + this.centers[this.row];
    if (
      [-1, 0, 1].every(
        (d) =>
          roads.has(mid + d) &&
          !roads.has(mid + d - n) &&
          !roads.has(mid + d + n),
      ) &&
      roads.has(mid - 2) &&
      roads.has(mid + 2)
    )
      this.deck = mid;
    const blocked = new Set<number>();
    for (const i of water)
      if (roads.has(i) && !this.onDeck(i)) blocked.add(Math.floor(i / n));
    this.signature = [this.deck, ...blocked].join(",");
    let start = 0;
    for (const end of [...blocked, n]) {
      const a = start + 1.22,
        b = end - 1.83;
      if (b - a > 1.7) {
        const crossing = this.deck >= 0 && a < this.row - 2 && b > this.row + 2;
        if (crossing || this.deck < 0 || this.row < start || this.row >= end) {
          this.boats.push(
            new Boat(
              a,
              b,
              crossing ? Math.max(a, this.row - 5.1) : (a + b) / 2,
            ),
          );
        }
      }
      start = end + 1;
    }
  }
  center(z: number) {
    const lo = Math.floor(z),
      t = z - lo;
    const smooth = t * t * (3 - 2 * t);
    const x =
      this.centers[lo] + (this.centers[lo + 1] - this.centers[lo]) * smooth;
    if (this.deck < 0) return x;
    // Straighten the approach so the vessel doesn't turn between the leaves.
    const u = Math.max(0, Math.min(1, (Math.abs(z - this.row) - 0.5) * 1.45));
    return (
      this.centers[this.row] +
      (x - this.centers[this.row]) * u * u * (3 - 2 * u)
    );
  }
  onDeck(tile: number) {
    return this.deck >= 0 && Math.abs(tile - this.deck) <= 1;
  }
  internal(lane: Lane) {
    return this.onDeck(lane.a) && this.onDeck(lane.b);
  }
  stops(lane: Lane) {
    return this.phase !== "road" && this.onDeck(lane.b) && !this.onDeck(lane.a);
  }
  switchTo(phase: River["phase"]) {
    this.phase = phase;
    this.elapsed = 0;
  }
  step(dt: number, occupied: () => boolean) {
    this.elapsed += dt;
    this.cooldown = Math.max(0, this.cooldown - dt);
    let approaching = false,
      near = false;
    for (const boat of this.boats) {
      boat.moving = true;
      const here = Math.abs(boat.point().z - this.row);
      const next = boat.distance + 0.66 * dt;
      const distance = Math.abs(boat.point(next).z - this.row);
      if (this.deck >= 0 && boat.start < this.row && boat.end > this.row) {
        const inbound = distance < here;
        if (inbound && distance < 4.2) approaching = true;
        if (distance < 1.32) near = true;
        if (inbound && distance < 1.55 && this.phase !== "passage") {
          boat.moving = false;
          continue;
        }
      }
      boat.distance = next;
    }
    if (this.deck < 0) return;
    switch (this.phase) {
      case "road":
        if (approaching && !this.cooldown) this.switchTo("clearing");
        break;
      case "clearing":
        if (this.elapsed > 1.3 && !occupied()) this.switchTo("raising");
        else if (this.elapsed > 14) {
          this.cooldown = 6;
          this.switchTo("road");
        }
        break;
      case "raising":
        this.gate = Math.min(1, this.elapsed / 0.8);
        this.lift = Math.max(0, Math.min(1, (this.elapsed - 0.8) / 2.35));
        if (this.lift === 1) this.switchTo("passage");
        break;
      case "passage":
        if (!near && !approaching) this.switchTo("lowering");
        break;
      case "lowering":
        this.lift = Math.max(0, 1 - this.elapsed / 2.35);
        if (!this.lift) this.switchTo("reopening");
        break;
      case "reopening":
        this.gate = Math.max(0, 1 - this.elapsed / 0.8);
        if (!this.gate) {
          this.cooldown = 7;
          this.switchTo("road");
        }
    }
  }
}
