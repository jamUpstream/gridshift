import { random, type City } from "../gen/city";
import { lots } from "../gen/lots";
import { Graph, type Lane } from "./graph";
import { River } from "./river";
export const dt = 1 / 30;
export const types = [
  { name: "Car", length: 0.185, max: 1.16, accel: 0.92 },
  { name: "Bus", length: 0.274, max: 0.82, accel: 0.54 },
  { name: "Truck", length: 0.239, max: 0.94, accel: 0.62 },
];
export class Vehicle {
  id: number;
  type: number;
  path: number[];
  goal: number;
  t = 0;
  speed = 0;
  wait = 0;
  age = 0;
  x = 0;
  z = 0;
  angle = 0;
  blocker?: Vehicle;
  constructor(id: number, type: number, path: number[], goal: number) {
    this.id = id;
    this.type = type;
    this.path = path;
    this.goal = goal;
  }
  get lane() {
    return this.path[0];
  }
  get exit() {
    return this.path[1];
  }
  position(a: Lane, b: Lane) {
    const t = this.t,
      u = 1 - t;
    // Each turn is tangent to the two lane centerlines.
    const straight = a.dx === b.dx && a.dz === b.dz;
    const reach = straight
      ? 0.5
      : a.a === b.b
        ? 0.38
        : Math.abs((b.x - a.x) * a.dx + (b.z - a.z) * a.dz);
    const cx = a.x + a.dx * reach,
      cz = a.z + a.dz * reach;
    this.x = u * u * a.x + 2 * t * u * cx + t * t * b.x;
    this.z = u * u * a.z + 2 * t * u * cz + t * t * b.z;
    this.angle = Math.atan2(
      u * (cx - a.x) + t * (b.x - cx),
      u * (cz - a.z) + t * (b.z - cz),
    );
  }
}
export class Traffic {
  river: River;
  city: City;
  graph: Graph;
  rand: () => number;
  cars: Vehicle[] = [];
  target = 200;
  ticks = 0;
  serial = 0;
  trips = 0;
  duration = 0;
  cycles = 0;
  slots = new Map<number, Vehicle>();
  locks = new Map<number, Vehicle[]>();
  homes: number[] = [];
  work: number[] = [];
  all: number[] = [];
  constructor(city: City, target = 200) {
    this.city = city;
    this.river = new River(city);
    this.graph = new Graph(city);
    this.rand = random(city.settings.seed + "trips");
    this.target = target;
    this.addresses();
    this.populate();
  }
  get hour() {
    return (8 + (this.ticks * dt) / 30) % 24;
  }
  addresses() {
    this.homes = [];
    this.work = [];
    this.all = [...this.graph.lanes.keys()];
    for (const p of lots(this.city)) {
      if (p.front === undefined || p.zone === "occupied" || p.zone === "park")
        continue;
      if (p.zone === "residential") this.homes.push(p.front);
      else this.work.push(p.front);
    }
  }
  pick(list: number[]) {
    return list[Math.floor(this.rand() * list.length)];
  }
  trip(start: number) {
    const hour = this.hour;
    for (let k = 0; k < 6; k++) {
      const targets =
        hour >= 7 && hour < 10
          ? this.work
          : hour >= 16 && hour < 19
            ? this.homes
            : this.rand() < 0.5
              ? this.homes
              : this.work;
      const goal =
        targets.length && k < 4
          ? this.pick(targets)
          : this.graph.lane(this.pick(this.all)).b;
      if (goal === this.graph.lane(start).b) continue;
      const path = this.graph.route(start, goal);
      if (path.length > 1) return { path, goal };
    }
    const lane = this.graph.lane(start),
      next = lane.next[0];
    return { path: [start, next], goal: this.graph.lane(next).b };
  }
  populate() {
    while (this.cars.length > this.target)
      this.remove(this.cars[this.cars.length - 1]);
    if (!this.all.length || this.cars.length >= this.target) return;
    const homes = new Set(this.homes),
      room = new Map(this.graph.capacity);
    const district = (id: number) =>
      this.graph.component.get(this.graph.lane(id).a)!;
    for (const car of this.cars) {
      const root = district(car.lane);
      room.set(root, room.get(root)! - 1);
    }
    const free = this.all.filter(
      (id) => !this.slots.has(id) && !this.river.internal(this.graph.lane(id)),
    );
    const local = free.filter((id) => homes.has(this.graph.lane(id).a));
    // Leave room for vehicles to clear intersections, even on tiny edited maps.
    const limit = Math.min(
      this.target,
      Math.max(1, Math.floor(this.all.length * 0.9)),
    );
    while (this.cars.length < limit && free.length) {
      const list = local.length ? local : free;
      const k = Math.floor(this.rand() * list.length),
        id = list[k];
      list[k] = list[list.length - 1];
      list.pop();
      if (this.slots.has(id)) continue;
      const root = district(id);
      if (!room.get(root) || room.get(root)! < 0) continue;
      room.set(root, room.get(root)! - 1);
      const { path, goal } = this.trip(id),
        roll = this.rand();
      const car = new Vehicle(
        ++this.serial,
        roll < 0.8 ? 0 : roll < 0.89 ? 1 : 2,
        path,
        goal,
      );
      this.slots.set(id, car);
      this.cars.push(car);
      car.position(this.graph.lane(id), this.graph.lane(path[1]));
    }
  }
  remove(car: Vehicle) {
    this.slots.delete(car.lane);
    if (car.t) {
      this.slots.delete(car.exit);
      this.release(car);
    }
    this.cars.splice(this.cars.indexOf(car), 1);
  }
  release(car: Vehicle) {
    const tile = this.graph.lane(car.lane).b,
      group = this.locks.get(tile)!;
    group.splice(group.indexOf(car), 1);
    if (!group.length) this.locks.delete(tile);
  }
  green(tile: number, horizontal: boolean) {
    if (this.river.onDeck(tile) && this.river.phase !== "road") return false;
    const time = this.city.lights.get(tile);
    return (
      !time ||
      (Math.floor((this.ticks * dt + (tile % 13)) / time) % 2 === 0) ===
        horizontal
    );
  }
  enter(car: Vehicle, a: Lane, b: Lane) {
    car.blocker = undefined;
    if (this.river.stops(a)) return false;
    if (
      !(this.river.phase !== "road" && this.river.internal(a)) &&
      !this.green(a.b, !!a.dx)
    )
      return false;
    const other = this.slots.get(b.id);
    if (other) {
      car.blocker = other;
      return false;
    }
    const group = this.locks.get(a.b) ?? [];
    if (group.length) {
      const c = this.graph.lane(group[0].lane),
        d = this.graph.lane(group[0].exit);
      if (
        a.b - a.a !== b.b - b.a ||
        c.b - c.a !== d.b - d.a ||
        a.dx !== -c.dx ||
        a.dz !== -c.dz
      ) {
        car.blocker = group[0];
        return false;
      }
    }
    group.push(car);
    this.locks.set(a.b, group);
    this.slots.set(b.id, car);
    return true;
  }
  // Redirect one member of a wait-for cycle through a free outbound lane.
  recover() {
    const checked = new Set<Vehicle>();
    for (const start of this.cars) {
      if (start.wait < 2 || checked.has(start)) continue;
      const chain = new Set<Vehicle>();
      let v: Vehicle | undefined = start;
      while (v && v.wait >= 2 && !checked.has(v)) {
        checked.add(v);
        chain.add(v);
        v = v.blocker;
      }
      if (!v || !chain.has(v)) continue;
      const first = v;
      const candidates = new Set<Vehicle>();
      do {
        candidates.add(v);
        v = v.blocker!;
      } while (v !== first);
      // If every exit from the cycle is occupied, search outwards for
      // the nearest stopped neighbour who can open a space.
      for (const car of candidates) {
        if (this.divert(car)) {
          this.cycles++;
          break;
        }
        for (const id of this.graph.lane(car.lane).next) {
          const neighbour = this.slots.get(id);
          if (neighbour && neighbour.wait >= 2) candidates.add(neighbour);
        }
      }
    }
    for (const car of this.cars)
      if (car.wait > 18 && car.blocker) this.divert(car);
  }
  divert(car: Vehicle) {
    const lane = this.graph.lane(car.lane);
    for (const id of lane.next) {
      if (this.slots.has(id) || id === car.exit) continue;
      const path = this.graph.route(id, car.goal);
      if (!path.length) continue;
      car.path = [lane.id, ...path];
      car.blocker = undefined;
      return true;
    }
    return false;
  }
  rebuild() {
    const river = new River(this.city);
    if (river.signature !== this.river.signature) this.river = river;
    const next = new Graph(this.city);
    const room = new Map(next.capacity);
    for (const car of [...this.cars]) {
      const root = next.component.get(this.graph.lane(car.lane).a);
      if (
        !next.lanes.has(car.lane) ||
        (car.t && !next.lanes.has(car.exit)) ||
        root === undefined ||
        !room.get(root)
      )
        this.remove(car);
      else room.set(root, room.get(root)! - 1);
    }
    this.graph = next;
    this.addresses();
    for (const [id, v] of this.slots)
      next.load.set(id, 0.48 + Math.min(4, v.wait * 0.32));
    for (const car of this.cars) {
      car.blocker = undefined;
      const start = car.t ? car.exit : car.lane;
      let path = next.route(start, car.goal);
      if (!path.length || (!car.t && path.length === 1)) {
        const trip = this.trip(start);
        path = trip.path;
        car.goal = trip.goal;
        car.age = 0;
      }
      car.path = car.t ? [car.lane, ...path] : path;
    }
  }
  step() {
    this.ticks++;
    this.river.step(dt, () => {
      const mid = this.river.deck;
      for (let i = mid - 1; i <= mid + 1; i++)
        if (this.locks.has(i)) return true;
      return (
        this.slots.has((mid - 1) * 4 + 1) ||
        this.slots.has(mid * 4 + 3) ||
        this.slots.has(mid * 4 + 1) ||
        this.slots.has((mid + 1) * 4 + 3)
      );
    });
    if (this.ticks % 15 === 0) {
      this.recover();
      this.graph.load.clear();
      for (const [id, v] of this.slots)
        this.graph.load.set(id, 0.48 + Math.min(4, v.wait * 0.32));
      this.populate();
      this.cars.sort((a, b) => b.wait - a.wait || a.id - b.id);
    }
    for (const car of this.cars) {
      car.age += dt;
      const a = this.graph.lane(car.lane),
        b = this.graph.lane(car.exit);
      if (!car.t && !this.enter(car, a, b)) {
        car.wait += dt;
        car.speed = 0;
        continue;
      }
      car.wait = 0;
      const spec = types[car.type],
        distance = Math.hypot(b.x - a.x, b.z - a.z);
      car.speed = Math.min(
        spec.max * (distance > 0.99 ? 1 : 0.73),
        car.speed + spec.accel * dt,
      );
      car.t = Math.min(1, car.t + (dt * car.speed) / Math.max(0.54, distance));
      car.position(a, b);
      if (car.t === 1) {
        this.release(car);
        this.slots.delete(car.lane);
        car.path.shift();
        car.t = 0;
        if (car.path.length === 1) {
          this.duration += car.age;
          this.trips++;
          car.age = 0;
          Object.assign(car, this.trip(car.lane));
        }
      }
    }
  }
}
