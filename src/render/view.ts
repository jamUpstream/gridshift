import * as T from "three";
export const renderer = new T.WebGLRenderer({ antialias: true }),
  scene = new T.Scene(),
  camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 300);
document.body.append(renderer.domElement);
renderer.domElement.style.cssText = "display:block;touch-action:none";
scene.background = new T.Color("#b8d8db");
export const view = { x: 0, z: 0, span: 16, angle: 0.62 };
export function update() {
  const { x, z, span, angle } = view,
    w = (span * innerWidth) / innerHeight / 2;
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
function resize() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.setSize(innerWidth, innerHeight);
  update();
}
window.addEventListener("resize", resize);
resize();
const ray = new T.Raycaster(),
  plane = new T.Plane(new T.Vector3(0, 1, 0), 0);
export function ground(x: number, y: number) {
  ray.setFromCamera(
    new T.Vector2((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2),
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
export function zoom(scale: number, x = innerWidth / 2, y = innerHeight / 2) {
  const before = ground(x, y);
  view.span = T.MathUtils.clamp(view.span * scale, 2.4, 85);
  update();
  before.sub(ground(x, y));
  view.x += before.x;
  view.z += before.z;
  update();
}
renderer.domElement.onwheel = (e) => {
  e.preventDefault();
  zoom(Math.exp(e.deltaY * 0.001), e.clientX, e.clientY);
};
