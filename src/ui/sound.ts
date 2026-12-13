import { Ambience } from "../audio/ambience";
import { el, input } from "./hud";
import type { Traffic } from "../sim/traffic";

export function soundControls(notify: (s: string) => void) {
  const button = el("sound"),
    slider = input("volume");
  const key = "gridshift.ambience";
  let volume = 0,
    last = 50,
    audio: Ambience | undefined;
  try {
    const pref = JSON.parse(localStorage.getItem(key) || "null");
    if (
      pref &&
      Number.isInteger(pref.level) &&
      pref.level > 0 &&
      pref.level <= 100
    ) {
      last = pref.level;
      if (pref.enabled) volume = last;
    }
  } catch {
    /* Local preferences are optional. */
  }
  function display() {
    button.setAttribute("aria-pressed", String(volume > 0));
    slider.value = String(volume);
    el("level").textContent = volume ? volume + "%" : "Off";
  }
  function blocked() {
    volume = 0;
    display();
    notify("Audio unavailable in this browser");
  }
  function unlock() {
    if (!volume) return;
    try {
      audio ??= new Ambience();
      void audio.resume().catch(blocked);
    } catch {
      blocked();
    }
  }
  function change(v: number) {
    audio?.stopPreview();
    volume = v;
    if (v) {
      last = v;
      unlock();
    }
    display();
    try {
      localStorage.setItem(
        key,
        JSON.stringify({ enabled: volume > 0, level: last }),
      );
    } catch {
      /* Session only. */
    }
  }
  display();
  button.onclick = () => {
    change(volume ? 0 : last);
    if (volume || audio)
      notify(volume ? "Ambient sound · " + volume + "%" : "Sound off");
  };
  slider.oninput = () => change(+slider.value);
  const config = el("config") as HTMLDialogElement;
  el("testBell").onclick = () => {
    try {
      audio ??= new Ambience();
      void audio.resume().catch(blocked);
      audio.preview((volume || last) / 100);
    } catch {
      blocked();
    }
  };
  config.addEventListener("close", () => audio?.stopPreview());
  // A stored preference still needs a fresh user gesture after navigation.
  function restore(e: Event) {
    if (!audio?.running && volume && !button.contains(e.target as Node))
      unlock();
  }
  document.addEventListener("click", restore, true);
  document.addEventListener("keydown", (e) => {
    if (e.key.toLowerCase() !== "m") restore(e);
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      audio?.stopPreview();
      audio?.setVolume(0);
    }
  });
  window.addEventListener("pagehide", () => audio?.setVolume(0));
  return (
    sim: Traffic,
    view: Parameters<Ambience["update"]>[1],
    paused: boolean,
  ) => {
    if (!audio) return;
    audio.setVolume(document.hidden || paused ? 0 : volume / 100);
    audio.update(sim, view, !!document.querySelector("dialog[open]"));
  };
}
