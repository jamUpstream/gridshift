import { around, type City } from "../gen/city";
export type Lane = {
  id: number;
  a: number;
  b: number;
  x: number;
  z: number;
  dx: number;
  dz: number;
  next: number[];
};
export class Graph {
  lanes = new Map<number, Lane>();
  load = new Map<number, number>();
  component = new Map<number, number>();
  capacity = new Map<number, number>();
  n: number;
  constructor(city: City) {
    const { n, roads, ring } = city;
    this.n = n;
    const complete = ring.every((i) => roads.has(i));
    for (const a of roads)
      around(a, n).forEach((b, d) => {
        if (!roads.has(b)) return;
        const k = ring.indexOf(a);
        if (complete && k >= 0 && b === ring[(k + 7) % 8]) return;
        const dx = (b % n) - (a % n),
          dz = Math.floor(b / n) - Math.floor(a / n),
          id = 4 * a + d;
        this.lanes.set(id, {
          a,
          b,
          id,
          dx,
          dz,
          x: (a % n) + dx * 0.5 - dz * 0.18,
          z: Math.floor(a / n) + dz * 0.5 + dx * 0.18,
          next: [],
        });
      });
    for (const l of this.lanes.values())
      for (let d = 0; d < 4; d++) {
        const id = l.b * 4 + d;
        if (this.lanes.has(id)) l.next.push(id);
      }
    for (const root of roads) {
      if (this.component.has(root)) continue;
      const seen = new Set([root]);
      let count = 0;
      for (const i of seen) {
        this.component.set(i, root);
        for (let d = 0; d < 4; d++) {
          const l = this.lanes.get(4 * i + d);
          if (l) {
            seen.add(l.b);
            count++;
          }
        }
      }
      this.capacity.set(root, Math.floor(count * 0.9));
    }
  }
  lane(id: number) {
    return this.lanes.get(id)!;
  }
  // A* with a binary min heap. Each transition advances one road tile.
  route(start: number, goal: number) {
    if (
      !this.lanes.has(start) ||
      this.component.get(this.lane(start).a) !== this.component.get(goal)
    )
      return [];
    const cost = new Map([[start, 0]]),
      prev = new Map<number, number>();
    const heap = [{ id: start, f: 0, g: 0 }],
      n = this.n;
    while (heap.length) {
      const top = heap[0],
        last = heap.pop()!;
      if (heap.length) {
        let i = 0;
        while (i * 2 + 1 < heap.length) {
          let k = i * 2 + 1;
          if (heap[k + 1]?.f < heap[k].f) k++;
          if (heap[k].f >= last.f) break;
          heap[i] = heap[k];
          i = k;
        }
        heap[i] = last;
      }
      if (top.g !== cost.get(top.id)) continue;
      const from = this.lane(top.id);
      if (from.b === goal) {
        const path = [top.id];
        while (path[path.length - 1] !== start)
          path.push(prev.get(path[path.length - 1])!);
        return path.reverse();
      }
      for (const id of from.next) {
        const to = this.lane(id);
        const g =
          top.g + 1 + (this.load.get(id) ?? 0) + (from.a === to.b ? 5 : 0);
        if (g >= (cost.get(id) ?? Infinity)) continue;
        cost.set(id, g);
        prev.set(id, top.id);
        const f =
          g +
          Math.abs((to.b % n) - (goal % n)) +
          Math.abs(Math.floor(to.b / n) - Math.floor(goal / n));
        let j = heap.length;
        while (j && heap[(j - 1) >> 1].f > f) {
          heap[j] = heap[(j - 1) >> 1];
          j = (j - 1) >> 1;
        }
        heap[j] = { id, g, f };
      }
    }

    return [];
  }
}
