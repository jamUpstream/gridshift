const icons: Record<string, string> = {
  sound: "M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8M19 5q6 7 0 14",
  silent: "M3 9h4l5-5v16l-5-5H3zM16 9l6 6m0-6-6 6",
  select: "M4 3l16 9-7 2-3 7z",
  bridge: "M2 16h4l5-6M22 16h-4l-5-6M5 16v4m14-4v4M12 7V2m-3 3 3-3 3 3M2 21h20",
  road: "M7 3 3 21M17 3l4 18M12 4v3m0 4v3m0 4v2",
  erase: "M3 14 14 3q1-1 2 0l5 5q1 1 0 2L11 20H8l-5-4q-1-1 0-2M8 9l8 7m-5 4h10",
  light:
    "M9 2h6q2 0 2 2v16q0 2-2 2H9q-2 0-2-2V4q0-2 2-2M12 6.5h.01M12 12h.01M12 17.5h.01M4 6l3 3m13-3-3 3M4 13l3 3m13-3-3 3",
  heat: "M13 2c1 7-5 6-4 12-2-1-3-3-3-5C-2 22 19 28 20 14q0-5-4-8l-1 5q1-5-2-9Z",
  undo: "M9 5 3 11l6 6M4 11h10q7 0 7 8",
  redo: "M15 5l6 6-6 6m5-6H10q-7 0-7 8",
  plus: "M5 12h14M12 5v14",
  minus: "M5 12h14",
  rotate: "M4 11a8.5 8.5 0 1 1 2 7M4 4v7h7",
  focus: "M3 8V4h5m8 0h5v4M3 16v4h5m8 0h5v-4M9 12h6m-3-3v6",
  sun: "M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1",
  pause: "M9 5v14m6-14v14",
  down: "M6 9l6 6 6-6",
  car: "M4 17v2m16-2v2M3 16v-5l3-6h12l3 6v6H3zm1-6h16M7 14h1m8 0h1",
  speed: "M3 18a10 10 0 1 1 18 0H3M12 14l5-6",
  clock: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v6l4 2",
  stop: "M7 3h10l4 4v10l-4 4H7l-4-4V7zM9 12h6",
  close: "M5 5l14 14M5 19 19 5",
  help: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M9 9q0-3 3-3c4 0 4 4 1 5q-1 1-1 2m0 4h.01",
  copy: "M9 8h11v13H9zM5 16H3V3h11v2",
  chart: "M5 19v-5m7 5V4m7 15V9",
};
function icon(id: string) {
  return (
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' +
    icons[id] +
    '"/></svg>'
  );
}
function btn(id: string, title: string, label = "") {
  return (
    '<button id="' +
    id +
    '" title="' +
    title +
    '" aria-label="' +
    title +
    '">' +
    icon(id.startsWith("close") ? "close" : id) +
    label +
    "</button>"
  );
}
export const el = (id: string) => document.getElementById(id)!;
export const input = (id: string) => el(id) as HTMLInputElement;
export function hud() {
  el("playfield").insertAdjacentHTML(
    "beforeend",
    `
 <header class="panel"><button id="city" title="City settings"><svg class="logo" viewBox="0 0 32 32"><path d="M3 4h11v10H3zM18 4h11v6H18zM3 18h11v10H3zM18 14h11v14H18z"/></svg><span class="brand">Gridshift</span><span id="name"></span>${icon("down")}</button></header>
 <section id="time" class="panel"><b>${icon("sun")}<span id="hour"></span></b>${btn("pause", "Pause or resume (Space)")}<button id="x1" class="active">1×</button><button id="x2">2×</button><button id="x4">4×</button></section>
 <section id="stats" class="panel"><button id="collapse" title="Toggle traffic statistics">${icon("chart")}<span class="caption">Traffic</span><span id="fps"></span>${icon("down")}</button>
 <div id="readings">${[
   ["car", "Vehicles"],
   ["speed", "Avg. speed"],
   ["clock", "Avg. trip"],
   ["stop", "Stopped"],
 ]
   .map(
     ([id, s]) =>
       "<div>" + icon(id) + s + '<strong id="' + id + 'Stat"></strong></div>',
   )
   .join("")}
 <div class="mobileFps">${icon("chart")}Frame rate<strong id="mobileFps"></strong></div><label>Spawn target<output id="count"></output></label><input id="spawn" type="range" aria-label="Spawn target" min="0" max="500"></div></section>
 <nav class="panel">${btn("select", "Select & pan (1)", "Select")}${btn("road", "Draw road (2)", "Road")}${btn("erase", "Delete road (3)", "Erase")}${btn("light", "Place or edit signal (4)", "Signal")}${btn("bridge", "Drawbridge (5)", '<span class="full">Drawbridge</span><span class="short">Bridge</span>')}<i></i>${btn("heat", "Congestion heatmap (H)", '<span class="full">Heatmap</span><span class="short">Heat</span>')}<i></i>${btn("undo", "Undo (Ctrl Z)", '<span class="short">Undo</span>')}${btn("redo", "Redo (Ctrl Shift Z)", '<span class="short">Redo</span>')}</nav>
 <aside class="panel">${btn("rotate", "Rotate (Q / E)")}${btn("focus", "Reset camera (F)")}<i></i>${btn("plus", "Zoom in")}${btn("minus", "Zoom out (hold for full city)")}</aside>
 <div class="panel" id="guides"><button id="sound" aria-label="Ambient sound" aria-pressed="false" title="Ambient sound (M)">${icon("silent")}${icon("sound")}</button>${btn("help", "Controls", "Controls")}</div>
 <div id="hint" class="panel" hidden></div><div id="toast" class="panel" hidden></div>
 <dialog id="config"><h2>City settings ${btn("close", "Close")}</h2>
 <div class="volumeRow"><label for="volume">Ambient volume <output id="level"></output></label><button id="testBell" type="button" aria-label="Test drawbridge warning bell">Test bell</button></div><input id="volume" type="range" min="0" max="100">
 <label for="seed">Seed</label><div class="row"><input type="text" maxlength="50" id="seed">${btn("copy", "Copy seed", "Copy seed")}</div>
 <label for="size">Map size<select id="size"><option>Small</option><option>Medium</option><option>Large</option></select></label>
 <label for="roads">Road density<output id="roadsValue"></output></label><input type="range" id="roads">
 <label for="buildings">Building density<output id="buildingsValue"></output></label><input type="range" id="buildings">
 <label for="water">River & bridges<input id="water" type="checkbox"></label>
 <button id="new" class="primary">New city</button><button id="regen">Regenerate with this seed</button>
 <div class="row"><button id="save">Save city</button><button id="load">Load city</button></div><small id="status">Save stores the current layout in this browser.</small></dialog>
 <dialog id="signal"><h2>Traffic signal ${btn("closeSignal", "Close")}</h2><label>Seconds per direction <output id="seconds"></output></label><input id="timing" aria-label="Seconds per direction" type="range" min="2" max="30"><button class="primary" id="apply">Apply timing</button><button id="remove">Remove signal</button></dialog>
 <dialog id="keys"><h2>Controls ${btn("closeKeys", "Close")}</h2>
 <p class="mobileHelp">Drag in Select to pan. Pinch or use + and − to zoom. Hold − for the full city. Use the curved arrow to rotate and the corners to reset the view. Tap a vehicle to follow it and drag to stop following.</p><p class="mobileHelp">Tap or drag with Road and Erase to edit. Use two fingers to pan without drawing. Tap a road with Signal to set its timing. Tap Select when finished.</p><p class="mobileHelp">Tap the chart to adjust traffic and the flame to see congestion.</p><p class="desktopHelp">Drag in Select mode or use WASD to pan. Right-drag or press Q / E to rotate. Scroll or pinch to zoom. Hold − or press 0 for the full city. F resets the view.</p>
 <p class="desktopHelp">Click a vehicle to follow its route. Drag or tap a tile to edit. Select a signal to adjust or remove it using the Signal tool.</p>
 <p class="desktopHelp">1–5 switch tools. H toggles congestion. Space pauses. Ctrl Z undoes, Ctrl Shift Z redoes. Esc returns to Select.</p>
 <p>Use Road to draw a straight crossing from bank to bank. Leave three open river rows on both sides. In Bridge mode, tap green to make a drawbridge or amber to restore a fixed bridge.</p><p>Use the speaker button or M to toggle ambient sound. Open Gridshift to adjust volume, generate, save or load a city.</p></dialog>`,
  );
}
