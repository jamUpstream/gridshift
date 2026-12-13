export const defaults = {
  seed: "Brookvale",
  size: "Medium",
  roads: 58,
  buildings: 72,
  water: true,
};
export type Settings = typeof defaults;
export function random(seed: string) {
  let a = 2166136261;
  for (const c of seed) a = Math.imul(a ^ c.charCodeAt(0), 16777619);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function around(i: number, n: number) {
  const x = i % n;
  return [
    i >= n ? i - n : -1,
    x < n - 1 ? i + 1 : -1,
    i < n * (n - 1) ? i + n : -1,
    x ? i - 1 : -1,
  ];
}
export function generate(settings: Settings) {
  const r = random(settings.seed),
    n = settings.size === "Small" ? 39 : settings.size === "Large" ? 69 : 53,
    m = n >> 1;
  const roads = new Set<number>(),
    water = new Set<number>(),
    main = new Set<number>(),
    lights = new Map<number, number>(),
    ring: number[] = [];
  const put = (x: number, z: number, major = false) => {
    let i = z * n + x;
    roads.add(i);
    if (major) main.add(i);
  };
  const phase = r() * 6;
  for (let z = 0; z < n; z++) {
    const center = m + Math.round(Math.sin(phase + z * 0.18) * 1.6);
    if (settings.water)
      for (let x = center - 1; x <= center + 1; x++) water.add(z * n + x);
  }
  const rows = [Math.round(n * 0.24), Math.round(n * 0.62), n - 7];
  for (const bank of [m - 5, m + 5])
    for (let z = 2; z < n - 2; z++) put(bank, z, true);
  for (const z of rows) for (let x = 1; x < n - 1; x++) put(x, z, true);
  const spacing = () => Math.round(6.5 - settings.roads * 0.035 + r() * 1.6);
  for (let side of [-1, 1]) {
    const bank = m + side * 5;
    let last = bank;
    for (
      let x = bank + spacing() * side;
      x > 1 && x < n - 2;
      x += spacing() * side
    ) {
      const top = 2 + Math.floor(r() * 5),
        end = n - 3 - Math.floor(r() * 5);
      for (let z = top; z <= end; z++) put(x, z);
      for (let z = top + 1; z <= end; z += spacing()) {
        if (r() < 0.17) continue;
        for (let j = last; j !== x; j += side) put(j, z);
      }
      last = x;
    }
    // Hooked cul-de-sac
    for (let j = 1; j <= 3; j++) put(bank + side * j, 2);
    put(bank + side * 3, 3);
  }
  // Counterclockwise traffic island on the western avenue
  const c = rows[0] * n + m - 5;
  for (const d of [-n - 1, -1, n - 1, n, n + 1, 1, 1 - n, -n]) {
    ring.push(c + d);
    roads.add(c + d);
  }
  roads.delete(c);
  main.delete(c);
  // Prune stray fragments of short side streets
  const seen = new Set([ring[0]]);
  for (const i of seen)
    for (const j of around(i, n)) if (roads.has(j)) seen.add(j);
  for (const i of roads) if (!seen.has(i)) roads.delete(i);
  for (const i of main)
    if (
      !ring.includes(i) &&
      around(i, n).filter((j) => roads.has(j)).length >= 3 &&
      r() < 0.7
    )
      lights.set(i, 7 + Math.floor(r() * 6));
  const drawbridges = new Set(settings.water ? [rows[1]] : []);
  return { settings, n, roads, water, main, lights, ring, drawbridges };
}
export type City = ReturnType<typeof generate>;
