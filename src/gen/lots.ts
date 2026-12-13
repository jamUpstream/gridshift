import { around, random, type City } from "./city";
export function lots(c: City) {
  const { n, roads, water, settings } = c,
    r = random(settings.seed + "district");
  const districts = Array.from({ length: 40 }, () => ({
    x: r() * n,
    z: r() * n,
    k: r(),
  }));
  return Array.from({ length: n * n }, (_, i) => {
    const x = i % n,
      z = Math.floor(i / n),
      rand = random(settings.seed + "lot" + i);
    let d = Infinity,
      k = 0;
    for (const p of districts) {
      const dist = (p.x - x) ** 2 + (p.z - z) ** 2;
      if (dist < d) {
        d = dist;
        k = p.k;
      }
    }
    const front = around(i, n).find((j) => roads.has(j)),
      open = !water.has(i) && !roads.has(i);
    const island =
      i === c.ring[0] + 1 + n && c.ring.every((tile) => roads.has(tile));
    const zone = !open
      ? "occupied"
      : island ||
          front === undefined ||
          k < 0.13 ||
          rand() * 100 >= settings.buildings
        ? "park"
        : Math.hypot(x - n * 0.39, z - n * 0.48) < 5 || k > 0.83
          ? "commercial"
          : k < 0.3
            ? "industrial"
            : "residential";
    const h =
      zone === "commercial"
        ? 0.85 + rand() ** 2 * 1.85
        : zone === "industrial"
          ? 0.43 + rand() * 0.29
          : 0.29 + rand() * 0.29;
    return {
      zone,
      x,
      z,
      i,
      front,
      h,
      w: 0.52 + rand() * 0.26,
      b: 0.5 + rand() * 0.27,
      tint: rand(),
      trees: Math.floor(rand() * 3.4),
    };
  });
}
