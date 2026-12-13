import * as T from "three";
export const renderer = new T.WebGLRenderer({ antialias: true }),
  scene = new T.Scene(),
  camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 300);
export const playfield = document.getElementById("playfield")!;
playfield.append(renderer.domElement);
export const screenArea = { width: 0, height: 0, left: 0, top: 0 };
renderer.domElement.style.cssText = "display:block;touch-action:none";
scene.background = new T.Color("#b8d8db");
export const view = { x: 0, z: 0, span: 16, angle: 0.62 };
export function update() {
  const { x, z, span, angle } = view,
    w = (span * screenArea.width) / screenArea.height / 2;
  Object.assign(camera, {
    left: -w,
    right: w,
    top: span / 2,
    bottom: -span / 2,
  });
  camera.position.set(x + Math.sin(angle) * 70, 85, z + Math.cos(angle) * 70);
  camera.lookAt(x, 0, z);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}
type Pose = typeof view;
let size = 0;
const velocity = { x: 0, z: 0, angle: 0, span: 0 };
const axes = ["x", "z", "angle", "span"] as const;
function distance(from: Pose, to: Pose, key: keyof Pose) {
  // Interpolate zoom in log space for a consistent perceived speed.
  return key === "span" ? Math.log(to.span / from.span) : to[key] - from[key];
}
let flight:
  | { tangent: Pose; from: Pose; to: Pose; start: number; duration: number }
  | undefined;
const reduced = matchMedia("(prefers-reduced-motion: reduce)");

function fullSpan() {
  // Fit the widest possible rotation, including clearance for the HUD.
  const { width, height } = screenArea;
  const margin = width <= 850 || height <= 560 ? 80 : 108;
  return (
    size *
    Math.SQRT2 *
    Math.max(
      (1.1 * screenArea.height) / screenArea.width,
      85 / Math.hypot(70, 85) / Math.max(0.48, 1 - (2 * margin) / height),
    )
  );
}
export function stopCamera() {
  flight = undefined;
  for (const axis of axes) velocity[axis] = 0;
}
export function moveCamera(change: Partial<Pose>, duration = 300) {
  const to = { ...(flight?.to ?? view), ...change };
  if (!duration || reduced.matches) {
    stopCamera();
    Object.assign(view, to);
    update();
    return;
  }
  // Preserve speed across taps. Limit the starting slope of each cubic
  // to prevent overshoot when reversing or approaching a zoom limit.
  const tangent = { ...velocity };
  for (const key of axes) {
    const d = distance(view, to, key);
    tangent[key] = d
      ? d * T.MathUtils.clamp((velocity[key] * duration) / d, 0, 3)
      : 0;
  }
  flight = {
    tangent,
    from: { ...view },
    to,
    start: performance.now(),
    duration,
  };
}
export function stepCamera(now: number) {
  if (!flight) return;
  const { tangent, from, to, start, duration } = flight;
  const t = Math.max(0, (now - start) / duration);
  if (t >= 1) {
    Object.assign(view, to);
    stopCamera();
    return;
  }
  const u = t * t * (3 - 2 * t);
  for (const key of axes) {
    const d = distance(from, to, key);
    const offset = d * u + tangent[key] * t * (1 - t) ** 2;
    velocity[key] =
      (6 * d * t * (1 - t) + tangent[key] * (1 - t) * (1 - 3 * t)) / duration;
    view[key] =
      key === "span" ? from.span * Math.exp(offset) : from[key] + offset;
  }
}
export function home(n: number, instant = false) {
  size = n;
  stopCamera();
  const delta = 0.62 - view.angle;
  moveCamera(
    {
      x: n * 0.531,
      z: n * 0.615,
      angle: instant
        ? 0.62
        : view.angle + Math.atan2(Math.sin(delta), Math.cos(delta)),
      span: Math.min(
        24,
        Math.max(13, (8.4 * screenArea.height) / screenArea.width),
      ),
    },
    instant ? 0 : 520,
  );
}
export function turn() {
  moveCamera({ angle: (flight?.to ?? view).angle + Math.PI / 4 }, 400);
}
export function zoomStep(scale: number) {
  const target = flight?.to ?? view;
  const span = T.MathUtils.clamp(target.span * scale, 2.4, fullSpan());
  if (span === fullSpan()) {
    const center = (size - 1) / 2;
    if (target.x !== center || target.z !== center || target.span !== span)
      moveCamera({ x: center, z: center, span }, 600);
    return true;
  }
  if (span !== target.span) moveCamera({ span });
  return false;
}
function resize() {
  const vv = window.visualViewport;
  const width = Math.floor(vv?.width || innerWidth),
    height = Math.floor(vv?.height || innerHeight);
  if (!width || !height) return;
  screenArea.left = vv?.offsetLeft ?? 0;
  screenArea.top = vv?.offsetTop ?? 0;
  const style = document.documentElement.style;
  style.setProperty("--screen-x", screenArea.left + "px");
  style.setProperty("--screen-y", screenArea.top + "px");
  if (width === screenArea.width && height === screenArea.height) return;
  const overview = size && (flight?.to ?? view).span === fullSpan();
  Object.assign(screenArea, { width, height });
  if (size) {
    const limit = fullSpan();
    if (flight)
      flight.to.span = overview ? limit : Math.min(limit, flight.to.span);
    else view.span = overview ? limit : Math.min(limit, view.span);
  }
  style.setProperty("--screen-w", width + "px");
  style.setProperty("--screen-h", height + "px");
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.setSize(width, height);
  update();
}
window.addEventListener("resize", resize);
window.visualViewport?.addEventListener("resize", resize);
window.visualViewport?.addEventListener("scroll", resize);
window.addEventListener("pageshow", resize);
resize();
const ray = new T.Raycaster(),
  plane = new T.Plane(new T.Vector3(0, 1, 0), 0);
export function ground(x: number, y: number) {
  ray.setFromCamera(
    new T.Vector2(
      ((x - screenArea.left) / screenArea.width) * 2 - 1,
      1 - ((y - screenArea.top) / screenArea.height) * 2,
    ),
    camera,
  );
  return ray.ray.intersectPlane(plane, new T.Vector3())!;
}
export function pan(dx: number, dy: number) {
  const offset = ground(0, 0).sub(ground(dx, dy));
  view.x += offset.x;
  view.z += offset.z;
  update();
}
export function zoom(
  scale: number,
  x = screenArea.left + screenArea.width / 2,
  y = screenArea.top + screenArea.height / 2,
) {
  stopCamera();
  const before = ground(x, y);
  view.span = T.MathUtils.clamp(view.span * scale, 2.4, fullSpan());
  update();
  before.sub(ground(x, y));
  view.x += before.x;
  view.z += before.z;
  update();
  return view.span === fullSpan();
}
