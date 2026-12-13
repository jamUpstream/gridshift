import "./ui/style.css";
import { el, input, hud } from "./ui/hud";
import { defaults } from "./gen/city";
import { Editor } from "./sim/editor";
import { dt, types, type Vehicle } from "./sim/traffic";
import {
  scene,
  camera,
  renderer,
  screenArea,
  playfield,
  view,
  update,
  pan,
  ground,
  zoom,
  home,
  turn,
  stopCamera,
  stepCamera,
  zoomStep,
  moveCamera,
} from "./render/view";
import { world, daylight } from "./render/world";
import { animate } from "./render/motion";
import { fleet, heatmap, highlight, highlightBridges } from "./render/fleet";
import { Vector3 } from "three";
import { soundControls } from "./ui/sound";

hud();
let editor = new Editor(defaults),
  sim = editor.sim,
  n = sim.city.n;
let tool = "select",
  follow: Vehicle | undefined,
  heat = false,
  speed = 1,
  paused = false,
  signal = 0;
const canvas = renderer.domElement,
  stroke = new Set<number>();
const click = (id: string, f: () => void) => (el(id).onclick = f);
const dialog = (id: string) => el(id) as HTMLDialogElement;
const show = (id: string, s: string) => {
  const node = el(id);
  if (node.textContent !== s) node.textContent = s;
  if (node.hidden !== !s) node.hidden = !s;
};
let timer = 0;
const updateSound = soundControls(toast);
function toast(s: string) {
  show("toast", s);
  clearTimeout(timer);
  timer = window.setTimeout(() => show("toast", ""), 2200);
}
function reset() {
  follow = undefined;
  home(n);
}
function refresh() {
  world(sim.city, sim.river);
  heatmap(sim, heat);
  stroke.clear();
  clearPreview();
  input("undo").disabled = !editor.back.length;
  input("redo").disabled = !editor.forward.length;
}
const tools = ["select", "road", "erase", "light", "bridge"];
function clearPreview() {
  if (tool === "bridge") highlightBridges(sim);
  else highlight([], n, false);
}
const touch = matchMedia("(pointer:coarse)");
function choose(id: string) {
  tool = id;
  follow = undefined;
  stroke.clear();
  clearPreview();
  for (const k of tools) el(k).classList.toggle("active", id === k);
  canvas.style.cursor = tool === "select" ? "grab" : "crosshair";
  show(
    "hint",
    (
      {
        road: touch.matches
          ? "Tap or drag to draw roads"
          : "Drag to draw roads · Esc to finish",
        erase: touch.matches
          ? "Tap or drag to erase roads"
          : "Drag to remove roads · Esc to finish",
        light: "Tap a road to place or edit a signal",
        bridge: !sim.city.water.size
          ? "Enable River & bridges in City settings"
          : "Tap a span · Green adds a drawbridge · Amber restores a fixed bridge",
      } as Record<string, string>
    )[tool] || "",
  );
}
function start(e: Editor) {
  editor = e;
  sim = e.sim;
  n = sim.city.n;
  show("name", sim.city.settings.seed);
  input("spawn").value = String(sim.target);
  show("count", String(sim.target));
  home(n, true);
  choose("select");
  refresh();
}
start(editor);
for (const id of tools) click(id, () => choose(id));
function history(redo = false) {
  editor.undo(redo);
  refresh();
}
click("undo", () => history());
click("redo", () => history(true));
click("heat", () => {
  heat = !heat;
  el("heat").classList.toggle("active", heat);
  heatmap(sim, heat);
  toast(heat ? "Congestion · Green is clear, red is queued" : "Congestion off");
});
click("pause", () => {
  paused = !paused;
  el("pause").classList.toggle("active", paused);
  for (const k of [1, 2, 4])
    el("x" + k).classList.toggle("active", !paused && speed === k);
});
for (const k of [1, 2, 4])
  click("x" + k, () => {
    speed = k;
    paused = true;
    el("pause").click();
  });
function zoomBy(scale: number) {
  if (zoomStep(scale)) follow = undefined;
}
click("plus", () => zoomBy(0.8));
click("minus", () => zoomBy(1.25));
click("focus", reset);
click("rotate", turn);
const minus = el("minus");
let hold = 0;
minus.oncontextmenu = (e) => e.preventDefault();
minus.onpointerdown = (e) => {
  if (e.button !== 0 || !e.isPrimary) return;
  clearTimeout(hold);
  hold = window.setTimeout(() => zoomBy(Infinity), 500);
};
minus.onpointerup =
  minus.onpointerleave =
  minus.onpointercancel =
    () => clearTimeout(hold);
canvas.onwheel = (e) => {
  e.preventDefault();
  if (zoom(Math.exp(e.deltaY * 0.001), e.clientX, e.clientY)) zoomBy(Infinity);
};
input("spawn").oninput = () => {
  sim.target = +input("spawn").value;
  sim.populate();
  show("count", String(sim.target));
};
function compactStats(compact: boolean) {
  el("stats").classList.toggle("compact", compact);
  el("collapse").setAttribute("aria-expanded", String(!compact));
}
let smallScreen = false;
function sizeStats() {
  const small = screenArea.width <= 850 || screenArea.height <= 560;
  if (small !== smallScreen) compactStats(small);
  smallScreen = small;
}
sizeStats();
new ResizeObserver(sizeStats).observe(playfield);
click("collapse", () =>
  compactStats(!el("stats").classList.contains("compact")),
);
playfield.addEventListener("pointerdown", (e) => {
  if (smallScreen && !el("stats").contains(e.target as Node))
    compactStats(true);
});
click("help", () => dialog("keys").showModal());
for (const [id, key] of [
  ["keys", "closeKeys"],
  ["signal", "closeSignal"],
  ["config", "close"],
]) {
  click(key, () => dialog(id).close());
}
function ranges() {
  for (const key of ["roads", "buildings"])
    show(key + "Value", input(key).value + "%");
  show("seconds", input("timing").value + " s");
}
for (const id of ["roads", "buildings", "timing"]) input(id).oninput = ranges;
click("city", () => {
  const s = sim.city.settings;
  for (const key of ["seed", "size", "roads", "buildings"] as const)
    input(key).value = String(s[key]);
  input("water").checked = s.water;
  ranges();
  dialog("config").showModal();
});
click("copy", async () => {
  try {
    await navigator.clipboard.writeText(input("seed").value);
    show("status", "Seed copied.");
  } catch {
    input("seed").select();
    show("status", "Press Ctrl C to copy the selected seed.");
  }
});
for (const id of ["new", "regen"])
  click(id, () => {
    const seed =
      id === "new"
        ? crypto
            .getRandomValues(new Uint32Array(1))[0]
            .toString(36)
            .toUpperCase()
        : input("seed").value.trim() || defaults.seed;
    start(
      new Editor(
        {
          seed,
          size: input("size").value,
          roads: +input("roads").value,
          buildings: +input("buildings").value,
          water: input("water").checked,
        },
        sim.target,
      ),
    );
    dialog("config").close();
    toast("Generated " + seed);
  });
const storage = "gridshift.city.v1";
click("save", () => {
  try {
    localStorage.setItem(storage, JSON.stringify(editor.save()));
    show("status", "Saved " + sim.city.settings.seed + " with current edits.");
  } catch {
    show("status", "This browser blocked local storage.");
  }
});
click("load", () => {
  try {
    const data = localStorage.getItem(storage);
    if (!data) {
      show("status", "No saved city yet.");
      return;
    }
    start(Editor.load(JSON.parse(data)));
    dialog("config").close();
    toast("Saved city loaded");
  } catch {
    show("status", "Could not read the saved city.");
  }
});
for (const key of ["apply", "remove"])
  click(key, () => {
    editor.commit(
      [signal],
      "light",
      key === "apply" ? +input("timing").value : 0,
    );
    refresh();
    dialog("signal").close();
  });

const points = new Map<number, { x: number; z: number }>();
let gesture = "",
  lastTile = -1,
  dragged = false,
  startX = 0,
  startY = 0;
function tile(x: number, y: number) {
  const p = ground(x, y),
    a = Math.round(p.x),
    b = Math.round(p.z);
  return a < 0 || b < 0 || a >= n || b >= n ? -1 : b * n + a;
}
function draw(i: number) {
  if (i < 0) {
    lastTile = -1;
    return;
  }
  if (lastTile >= 0) {
    let x = lastTile % n,
      z = Math.floor(lastTile / n);
    const a = i % n,
      b = Math.floor(i / n);
    while (x !== a || z !== b) {
      if (Math.abs(a - x) > Math.abs(b - z)) x += Math.sign(a - x);
      else z += Math.sign(b - z);
      stroke.add(z * n + x);
    }
  }
  lastTile = i;
  stroke.add(i);
  highlight(stroke, n, tool === "erase");
}
canvas.oncontextmenu = (e) => e.preventDefault();
canvas.onpointerdown = (e) => {
  stopCamera();
  const x = e.clientX,
    z = e.clientY;
  points.set(e.pointerId, { x, z });
  canvas.setPointerCapture(e.pointerId);
  if (points.size > 1) {
    gesture = "pinch";
    stroke.clear();
    clearPreview();
    return;
  }
  startX = x;
  startY = z;
  dragged = false;
  lastTile = -1;
  gesture = e.button === 2 ? "rotate" : e.button === 1 ? "pan" : tool;
  if (gesture === "road" || gesture === "erase") draw(tile(x, z));
};
canvas.onpointermove = (e) => {
  const x = e.clientX,
    z = e.clientY,
    prev = points.get(e.pointerId);
  if (!prev) {
    if (tool !== "select" && !points.size) {
      const i = tile(x, z);
      if (tool === "bridge") highlightBridges(sim, i);
      else highlight(i >= 0 ? [i] : [], n, tool === "erase");
    }
    return;
  }
  const dx = x - prev.x,
    dy = z - prev.z;
  if (Math.hypot(x - startX, z - startY) > (e.pointerType === "touch" ? 8 : 4))
    dragged = true;
  if (gesture === "pinch") {
    const other = [...points.values()].find((p) => p !== prev);
    if (other) {
      zoom(
        Math.hypot(prev.x - other.x, prev.z - other.z) /
          Math.max(1, Math.hypot(x - other.x, z - other.z)),
        (x + other.x) / 2,
        (z + other.z) / 2,
      );
      pan(dx / 2, dy / 2);
    }
  } else if (gesture === "rotate") {
    view.angle -= dx * 0.009;
    update();
  } else if (
    gesture === "select" ||
    gesture === "pan" ||
    gesture === "bridge"
  ) {
    if (dragged) {
      follow = undefined;
      pan(dx, dy);
    }
  } else if (gesture === "road" || gesture === "erase") draw(tile(x, z));
  prev.x = x;
  prev.z = z;
};
canvas.onpointerleave = () => {
  if (!points.size) clearPreview();
};
canvas.onpointercancel = () => {
  points.clear();
  stroke.clear();
  gesture = "";
  clearPreview();
};
canvas.onpointerup = (e) => {
  points.delete(e.pointerId);
  if (gesture === "pinch" && !points.size) zoomBy(1);
  const x = e.clientX,
    y = e.clientY,
    i = tile(x, y);
  if (gesture === "select" && !dragged) {
    let closest = 17;
    follow = undefined;
    for (const v of sim.cars) {
      const p = new Vector3(v.x, 0.11, v.z).project(camera);
      const d = Math.hypot(
        ((p.x + 1) * screenArea.width) / 2 + screenArea.left - x,
        ((1 - p.y) * screenArea.height) / 2 + screenArea.top - y,
      );
      if (d < closest) {
        closest = d;
        follow = v;
      }
    }
    if (follow && view.span > 10) moveCamera({ span: 10 }, 450);
  } else if (gesture === "bridge" && !dragged) {
    if (editor.commit([i], "bridge")) {
      refresh();
      toast(sim.river.onDeck(i) ? "Drawbridge added" : "Fixed bridge restored");
    } else if (sim.city.water.size) {
      toast(
        sim.city.water.has(i) && sim.city.roads.has(i)
          ? "Use a straight crossing with 3 clear river rows on each side"
          : "Draw a road across the river, then tap its highlighted span",
      );
    }
  } else if (gesture === "light" && i >= 0) {
    if (sim.city.roads.has(i)) {
      signal = i;
      input("timing").value = String(sim.city.lights.get(i) ?? 9);
      input("remove").hidden = !sim.city.lights.has(i);
      ranges();
      dialog("signal").showModal();
    } else toast("Choose a road tile");
  } else if (stroke.size) {
    editor.commit(stroke, gesture);
    refresh();
  }
  if (!points.size) gesture = "";
};
const keys = new Set<string>();
window.onblur = () => keys.clear();
window.onkeyup = (e) => keys.delete(e.key.toLowerCase());
window.onkeydown = (e) => {
  if (document.querySelector("dialog[open]")) return;
  const key = e.key.toLowerCase();
  if (e.ctrlKey || e.metaKey) {
    if (key === "z" || key === "y") {
      e.preventDefault();
      history(e.shiftKey || key === "y");
    }
    return;
  }
  keys.add(key);
  if (e.repeat) return;
  if (key === " ") {
    e.preventDefault();
    el("pause").click();
  }
  if (key === "escape") choose("select");
  if (tools[+key - 1]) choose(tools[+key - 1]);
  if (key === "h") el("heat").click();
  if (key === "m") el("sound").click();
  if (key === "f") reset();
  if (key === "0") zoomBy(Infinity);
};
let last = performance.now(),
  acc = 0,
  frames = 0,
  since = last;
function stats(now: number) {
  const count = sim.cars.length;
  show("fps", Math.round((frames * 1000) / (now - since)) + " FPS");
  show("mobileFps", el("fps").textContent!);
  show("carStat", String(count));
  show(
    "speedStat",
    Math.round(
      (sim.cars.reduce((s, v) => s + v.speed, 0) * 72) / (count || 1),
    ) + " km/h",
  );
  show(
    "clockStat",
    sim.trips ? Math.round(sim.duration / sim.trips) + " s" : "—",
  );
  show("stopStat", String(sim.cars.filter((v) => !v.speed).length));
  frames = 0;
  since = now;
  heatmap(sim, heat);
}
renderer.setAnimationLoop((now) => {
  const elapsed = Math.min(0.25, (now - last) / 1000);
  last = now;
  if (!paused && !document.querySelector("dialog[open]"))
    acc += elapsed * speed;
  while (acc >= dt) {
    sim.step();
    acc -= dt;
  }
  const axis = (a: string, b: string) =>
    Number(keys.has(a)) - Number(keys.has(b));
  const rotation = axis("e", "q");
  if (rotation) stopCamera();
  stepCamera(now);
  view.angle += rotation * elapsed * 1.6;
  const dx = axis("a", "d"),
    dy = axis("w", "s");
  if (dx || dy) {
    stopCamera();
    follow = undefined;
    pan(dx * elapsed * 500, dy * elapsed * 500);
  }
  if (follow && !sim.cars.includes(follow)) follow = undefined;
  if (follow) {
    view.x = follow.x;
    view.z = follow.z;
  }
  if (tool === "select")
    show(
      "hint",
      follow
        ? types[follow.type].name +
            " #" +
            follow.id +
            " · " +
            Math.round(follow.speed * 72) +
            (touch.matches ? " km/h · Drag to exit" : " km/h · Esc to exit")
        : "",
    );
  view.x = Math.max(0, Math.min(n - 1, view.x));
  view.z = Math.max(0, Math.min(n - 1, view.z));
  const minutes = Math.floor(sim.hour * 60);
  show(
    "hour",
    [Math.floor(minutes / 60), minutes % 60]
      .map((x) => String(x).padStart(2, "0"))
      .join(":"),
  );
  update();
  daylight(sim.hour);
  animate(sim, sim.ticks * dt + acc);
  updateSound(sim, view, paused);
  fleet(sim, follow);
  renderer.render(scene, camera);
  frames++;
  if (now - since >= 500) stats(now);
});
