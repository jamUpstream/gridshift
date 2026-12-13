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

export class Drawbridge {
  deck: number;
  row: number;
  constructor(deck: number, n: number) {
    this.deck = deck;
    this.row = Math.floor(deck / n);
  }
  phase:
    "road" | "clearing" | "raising" | "passage" | "lowering" | "reopening" =
    "road";
  elapsed = 0;
  lift = 0;
  gate = 0;
  cooldown = 0;
  switchTo(phase: Drawbridge["phase"]) {
    this.phase = phase;
    this.elapsed = 0;
  }

  step(
    dt: number,
    approaching: boolean,
    near: boolean,
    occupied: (deck: number) => boolean,
  ) {
    this.elapsed += dt;
    this.cooldown = Math.max(0, this.cooldown - dt);
    switch (this.phase) {
      case "road":
        if (approaching && !this.cooldown) this.switchTo("clearing");
        break;
      case "clearing":
        if (this.elapsed > 1.3 && !occupied(this.deck))
          this.switchTo("raising");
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

export class River {
  centers: number[] = [];
  boats: Boat[] = [];
  bridges: Drawbridge[] = [];
  eligible = new Map<number, number>();
  private decks = new Map<number, Drawbridge>();
  signature = "";
  constructor(city: City) {
    const { water, roads, n, drawbridges } = city;
    if (!water.size) return;
    const blocked = new Set<number>();
    for (const i of water) {
      if (water.has(i - 1) && water.has(i + 1))
        this.centers[Math.floor(i / n)] = i % n;
      if (roads.has(i)) blocked.add(Math.floor(i / n));
    }
    // Three open rows on either side leave space for a waiting boat and its turn.
    for (const row of blocked) {
      const mid = row * n + this.centers[row];
      if (![-2, -1, 0, 1, 2].every((d) => roads.has(mid + d))) continue;
      if (
        ![-1, 0, 1].every(
          (d) => !roads.has(mid + d - n) && !roads.has(mid + d + n),
        )
      )
        continue;
      if (
        row < 4 ||
        row >= n - 4 ||
        [1, 2, 3].some((d) => blocked.has(row - d) || blocked.has(row + d))
      )
        continue;
      const bridge = drawbridges.has(row) ? new Drawbridge(mid, n) : undefined;
      if (bridge) this.bridges.push(bridge);
      for (let d = -1; d <= 1; d++) {
        this.eligible.set(mid + d, mid);
        if (bridge) this.decks.set(mid + d, bridge);
      }
    }
    const fixed = [...blocked].filter(
      (row) => !this.onDeck(row * n + this.centers[row]),
    );
    this.signature = JSON.stringify([this.bridges.map((b) => b.row), fixed]);
    let start = 0;
    for (const end of [...fixed, n]) {
      const a = start + 1.22,
        b = end - 1.83;
      if (b - a > 1.7) {
        const first = this.bridges.find(
          (bridge) => bridge.row > a && bridge.row < b,
        );
        this.boats.push(
          new Boat(a, b, first ? Math.max(a, first.row - 5.1) : (a + b) / 2),
        );
      }
      start = end + 1;
    }
  }
  center(z: number) {
    const lo = Math.floor(z),
      t = z - lo;
    const x =
      this.centers[lo] +
      (this.centers[lo + 1] - this.centers[lo]) * t * t * (3 - 2 * t);
    for (const { row } of this.bridges) {
      const dist = Math.abs(z - row);
      if (dist > 1.2) continue;
      const u = Math.max(0, Math.min(1, (dist - 0.5) * 1.45));
      return this.centers[row] + (x - this.centers[row]) * u * u * (3 - 2 * u);
    }
    return x;
  }
  onDeck(tile: number) {
    return this.decks.has(tile);
  }
  closed(tile: number) {
    const bridge = this.decks.get(tile);
    return !!bridge && bridge.phase !== "road";
  }
  internal(lane: Lane) {
    return this.onDeck(lane.a) && this.onDeck(lane.b);
  }
  stops(lane: Lane) {
    return this.closed(lane.b) && !this.onDeck(lane.a);
  }
  step(dt: number, occupied: (deck: number) => boolean) {
    for (const boat of this.boats) {
      boat.moving = true;
      const z = boat.point().z,
        next = boat.distance + 0.66 * dt,
        nextZ = boat.point(next).z;
      // Each uninterrupted stretch has one vessel. Every crossing along it
      // reacts independently, including when the vessel waits for another span.
      for (const bridge of this.bridges) {
        const row = bridge.row;
        if (row <= boat.start || row >= boat.end) continue;
        const distance = Math.abs(nextZ - row);
        const inbound = distance < Math.abs(z - row);
        if (inbound && distance < 1.55 && bridge.phase !== "passage")
          boat.moving = false;
        bridge.step(dt, inbound && distance < 4.2, distance < 1.32, occupied);
      }
      if (boat.moving) boat.distance = next;
    }
  }
}
