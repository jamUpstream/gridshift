# Gridshift

A seeded, low-poly traffic sandbox. Open the **Gridshift** button in the upper left to change the city, copy its seed, or save and load the current layout.

## Run

Use Node 22.12+ or a newer compatible release, npm, and a browser with WebGL 2. Development and verification used Node 25.8.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. To serve the production version, run `npm run build` followed by `npm run preview`. The static output is in `dist/`. All geometry and UI assets are local. The running production page continues offline after loading. A fresh navigation or reload needs the static host. No backend, external APIs, account, remote fonts or service worker.

## Controls

| Action     | Input                                                                                                                      |
| ---------- | -------------------------------------------------------------------------------------------------------------------------- |
| Pan        | Drag in Select, middle drag, WASD, or drag with a finger in Select                                                         |
| Zoom       | Wheel at pointer, pinch or + / − buttons                                                                                   |
| Rotate     | Right drag, Q / E or rotate button                                                                                         |
| Recenter   | F or focus button                                                                                                          |
| Follow     | In Select, click a vehicle for its remaining route. Drag to release or press Esc                                           |
| Tools      | 1 Select, 2 Road, 3 Erase, 4 Signal, 5 Drawbridge. Esc returns to Select                                                   |
| Build      | Tap or drag to paint a connected stroke. Building over water creates a bridge                                              |
| Signals    | Tap a road with Signal, choose 2–30 simulated seconds per direction and apply. Tap an existing signal to edit or remove it |
| History    | Ctrl or Cmd Z, Shift Z with the same modifier to redo, or Ctrl Y. Each stroke is one edit                                  |
| Time       | Space toggles pause. Choose 1×, 2× or 4× to resume at that rate                                                            |
| Congestion | H or Heatmap. Green means light use and red means queues                                                                   |
| Fleet      | Expand Traffic and change Spawn target from 0 to 500                                                                       |
| City       | New city picks a fresh seed. Regenerate uses the text and settings shown. Both discard unsaved edits                       |

## Design choices

- **Maps.** Small, medium and large are 39, 53 and 69 tiles square. The default is Brookvale, medium, 58% road density, 72% building density, water on, 200 vehicles. The road slider controls street spacing. The building slider sets a probability on eligible lots outside dedicated parks. River maps have three crossings. Each city includes an eight-tile one-way roundabout. Breaking its ring restores two-way travel around the remaining pieces.
- **Reproducibility.** A string hash initializes deterministic integer random streams for roads, districts, individual lots, props and demand. New city uses Web Crypto solely to choose the next seed. Share the settings along with the seed to reproduce the base city.
- **Editing.** Roads can deliberately be disconnected. Only the generated map must start connected. Lots and road frontage are recomputed after road changes. The graph and routes update synchronously, including while paused. A car keeps its current turn when both lanes survive. A destroyed occupied lane retires the vehicle. Unreachable destinations are replaced locally. Each component leaves spare capacity for movement, capped at 90% of its directed lane slots. Cutting off a saturated piece can retire excess cars. The simulator refills toward the target every half simulated second. An isolated single tile cannot carry traffic.
- **Driving.** One tile represents 20 m. Each directed lane has a right-offset stop point on a tile boundary. A* minimizes tile length plus current occupancy, waiting costs and a U-turn penalty. Traffic prefers residential departures, jobs from 07:00 to 10:00 and homes from 16:00 to 19:00. It uses available roads when a zone is missing. Trips restart from the arrival lane. A full day takes 12 simulated minutes, starting at 08:00.
- **Flow.** Physics runs at 30 fixed steps per second. The renderer caps catch-up at a quarter of a real second per frame. Each crossing holds both the entry and exit slots. Conflicting movements yield to longer waits. Opposing straight movements can run together. Signals alternate east–west and north–south with a tile-dependent phase offset. The wait-for graph is checked twice per simulated second. A cycle sends a participant or nearby blocker through an available exit and replans to the goal. Long waits also trigger detours. Cars stay on their lanes throughout recovery.
- **Stats.** Average speed includes stopped vehicles. Trip time averages completed trips in simulation seconds since generation or load. The heatmap combines lane occupancy and waiting time. FPS counts rendered frames, independently of simulation speed. Settings, help and signal dialogs temporarily suspend traffic.
- **Persistence.** One localStorage slot per browser origin stores the active seed, generation settings, fleet target, final road set, drawbridge choices and signal timings. Save uses the active city even if fields contain unapplied changes. Load starts a fresh fleet and clock. Undo keeps 100 layout changes in memory. Vehicle state, camera, trip history and undo history are transient.
- **Rendering.** Three.js draws procedural instanced geometry and cached directional shadows. Sky and sun colors and intensity follow the clock. The shadow direction stays fixed. Vehicles use a conservative slot model with instantaneous stops and simplified turns. Queue gaps can be large, especially on small maps. Heavy traffic or user-created bottlenecks can still produce long waits. Buildings can obscure cars at some angles. Rotate or zoom for a clearer view.

## Verification

```sh
npm run typecheck
npm test
npm run build
npm run smoke
```

The browser smoke command expects installed Google Chrome. Alternatively run `npx playwright install chromium` and set the environment variable `BROWSER_CHANNEL` to `chromium`. It starts a temporary Vite preview, measures five seconds of animation frames at 1440 × 900, exercises the UI including offline edits and emulated touch placement, and checks console and page errors. Screenshots go to `output/playwright/`. This benchmark describes the current machine only.

Run `npx vitest run tests/soak.test.ts --disableConsoleIntercept` for the five-seed headless check. Each run advances 200 vehicles for 18,000 ticks (600 simulated seconds). At every tick a spatial grid checks conservative circumscribed vehicle disks for overlap. The test requires every vehicle to move in every 120-second window, no continuous stop of 120 seconds, and more than 200 completed trips per seed. This checks the sampled runs and does not prove every possible edit safe. The separate 500-vehicle stress test checks fleet size, trip progress and end-of-run waits on all map sizes.

## Source

- `src/gen` contains the seed streams, map construction and zoning.
- `src/sim` contains the lane graph, A*, traffic, editing and save format. Both core folders are pure TypeScript.
- `src/render` contains the camera, world batches and dynamic overlays.
- `src/ui` contains the HTML HUD and responsive styling. `src/main.ts` connects input and the frame loop.
- `tests` contains the logic, soak, stress and browser checks.

## Model detail

Scroll or pinch down to a 2.4-tile vertical view to inspect the street. Roof profiles, storefronts, terraces, factory equipment, trees, shorelines, bridge pylons and park furniture are procedural. At night windows and lamps glow. Vehicle headlights use a fading strip on the road and vehicle shadows use contact patches. These effects avoid a dynamic light or a shadow map for each vehicle. Each vehicle type combines a paintable shell and a shared trim mesh, including the wheels. The wheels are fixed. The model tests check both meshes against the simulation footprint.

## River and ambient animation

On a fresh Brookvale map, watch the center bridge for the first 15 seconds. Warning lamps flash, cars clear the deck, barriers lower and the two leaves lift for the boat. Traffic resumes once the boat passes, the deck returns and the gates rise. If the deck stays occupied for 14 simulated seconds, traffic gets a six-second release before the boat requests another opening. The two outer crossings start as fixed bridges.

### Make a drawbridge

1. Select **Road** and draw a straight road across all three water tiles, including a road tile on each bank. You can also use a fixed bridge that already exists.
2. Choose **Drawbridge** (called **Bridge** on phones) or press **5**. Pan by dragging. Leave three clear river rows on both sides for boat turns and keep the span free of junctions.
3. Tap any of the three tiles inside a **green** outline to enable automatic lifting. Tap an **amber** outline to restore a fixed bridge. Use Undo or Redo to reverse the edit. Select **Save city** to retain the layout.

Multiple drawbridges can operate independently. A boat follows the connected stretch between fixed crossings, so it can take time to reach a new bridge. Changes that remove clearance temporarily disable lifting until the crossing is eligible again. Older saves retain the original middle bridge by default.

Boats travel in loops on unobstructed reaches of river. Editing the channel or its crossings resets the boat routes. A junction on the moving span or removal of its approaches converts the crossing to ordinary road pieces. Restoring the straight crossing restores automatic operation. Water-off maps omit boats and bridges.

The river surface, wakes, bobbing hulls, birds, chimney plumes and fountain jets share the traffic clock. Pause freezes them and the speed controls accelerate them. Flow and smoke are visual effects. The underlying simulation checks bridge clearance at each fixed step. The five-seed soak test checks both traffic and vessel clearance.

## Mobile layout

Gridshift uses the visual viewport for the canvas, camera, touch picking and HUD. Chrome toolbar changes, rotation, browser zoom and display cutouts can change the usable area. Phones start with a wider view of the river. The chart button opens live statistics and the vehicle slider. Tap outside the panel to collapse it. Use one finger in Select to pan, two fingers to move the camera while editing, or pinch to zoom.

After building, run `node tests/mobile.mjs` for fresh Chrome mobile emulation sessions. The checks cover portrait, landscape, changes in viewport height, browser zoom, toolbar hit targets, settings and road edits. These tests simulate a phone and do not measure physical device performance.

## Ambient sound

Tap the speaker beside Help or press M. Use the Ambient volume slider in City settings for finer control. The first visit starts muted. The browser remembers the last level and mute state independently of saved cities. After reloading with sound enabled, tap the page or press a key to start playback. Pausing or hiding the tab fades the mix to silence.

Web Audio generates stereo wind, traffic, passing engines, river sounds, bridge warning bells, bird calls and nighttime insects locally. The camera position, orientation and zoom affect the mix. The audio clock runs at normal pitch even at 4× simulation speed. After building, run `node tests/audio.mjs` to measure playback, volume, suspension and preference restoration in Chrome.

City settings includes **Test bell**. It plays three strikes at the current level, or the last nonzero level when muted, without enabling ambient playback. [Listen to the isolated sample](public/drawbridge-bell.wav). The simulator generates the metallic strike locally, repeats it during bridge movement, and briefly lowers the background to keep nearby warnings audible. Reminders are spaced farther apart while a boat passes or the bridge waits for traffic. The audio browser test checks both the preview and live output at 736 Hz and 1956 Hz.

### Camera controls

Tap + or − to zoom, the curved arrow to rotate 45°, or the corners to return to the starting view. Hold − for half a second or press 0 to frame the entire city and stop following a vehicle. The overview adapts to the screen and leaves room for rotation. Repeated taps accumulate while the camera moves. Dragging, pinching and wheel input take over immediately. Button transitions work while paused and respect the system reduced motion preference.

After building, run `node tests/camera.mjs` to check the rendered camera transitions and full-city framing in desktop and mobile Chrome emulation.
