import { random } from "../gen/city";
import type { Traffic } from "../sim/traffic";
import { bellStrike, strikeInterval } from "./bell";

type Listener = { x: number; z: number; span: number; angle: number };
const clamp = (x: number) => Math.max(0, Math.min(1, x));

// Audio runs on its own clock. Simulation speed changes the scene, never pitch.
export class Ambience {
  private ctx = new AudioContext();
  private master = this.ctx.createGain();
  private bed = this.ctx.createGain();
  private compressor = this.ctx.createDynamicsCompressor();
  private bell: AudioBuffer;
  private nextBell = 0;
  private duckLevel = 1;
  private nextRipple = 0;
  private duckUntil = 0;
  private previewEnd = 0;
  private previews = new Set<AudioBufferSourceNode>();
  private noise: AudioBuffer;
  private rand = random("Gridshift soundscape");
  private last = -1;
  private nextCall = 0;
  private nextCar = 0;
  private volume = -1;
  private idleTimer = 0;
  private wind;
  private road;
  private tyres;
  constructor() {
    const c = this.ctx;
    this.master.gain.value = 0;
    const compressor = this.compressor;
    compressor.threshold.value = -14;
    compressor.ratio.value = 6;
    compressor.attack.value = 0.006;
    this.bed.connect(this.master).connect(compressor).connect(c.destination);
    const hit = bellStrike(c.sampleRate);
    this.bell = c.createBuffer(1, hit.length, c.sampleRate);
    this.bell.copyToChannel(hit, 0);
    this.noise = c.createBuffer(2, c.sampleRate * 6, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = this.noise.getChannelData(ch);
      for (let i = 0; i < data.length; i++) data[i] = this.rand() * 2 - 1;
    }
    this.wind = this.layer(320, 1.1, 0.88);
    this.road = this.layer(145, 1.2, 0.94);
    this.tyres = this.layer(690, 1.05, 1.13);
  }
  private layer(frequency: number, q: number, rate: number) {
    const c = this.ctx,
      source = c.createBufferSource(),
      filter = c.createBiquadFilter(),
      level = c.createGain(),
      pan = c.createStereoPanner();
    source.buffer = this.noise;
    source.loop = true;
    source.playbackRate.value = rate;
    filter.type = "bandpass";
    filter.Q.value = q;
    filter.frequency.value = frequency;
    level.gain.value = 0;
    source.connect(filter).connect(level).connect(pan).connect(this.bed);
    source.start(0, this.rand() * 5);
    return (gain: number, balance = 0) => {
      const now = c.currentTime;
      level.gain.setTargetAtTime(gain, now, 0.32);
      pan.pan.setTargetAtTime(balance, now, 0.28);
    };
  }
  private strike(t: number, amplitude: number, pan: number, preview = false) {
    const c = this.ctx,
      source = c.createBufferSource(),
      gain = c.createGain(),
      stereo = c.createStereoPanner();
    source.buffer = this.bell;
    gain.gain.value = amplitude;
    stereo.pan.value = pan;
    source
      .connect(gain)
      .connect(stereo)
      .connect(preview ? this.compressor : this.master);
    if (preview) {
      this.previews.add(source);
      source.onended = () => this.previews.delete(source);
    }
    source.start(t);
    this.duckLevel = preview ? 0.14 : 1 - 0.78 * amplitude;
    this.duckUntil = t + 0.76;
  }
  stopPreview() {
    for (const source of this.previews) source.stop();
    this.previews.clear();
    this.previewEnd = 0;
    this.duckUntil = 0;
  }
  preview(level: number) {
    this.stopPreview();
    const now = this.ctx.currentTime;
    for (let i = 0; i < 3; i++)
      this.strike(now + i * strikeInterval, level, 0, true);
    this.previewEnd = now + strikeInterval * 2 + this.bell.duration;
    this.bed.gain.setTargetAtTime(0.14, now, 0.035);
    this.volume = -1;
  }
  // Short sine sweeps with smooth attacks and tails for calls and engines.
  private note(
    start: number,
    end: number,
    amplitude: number,
    length: number,
    pan: number,
    delay = 0,
    attack = 0.018,
  ) {
    const c = this.ctx,
      t = c.currentTime + delay;
    const osc = c.createOscillator(),
      env = c.createGain(),
      stereo = c.createStereoPanner();
    stereo.pan.value = pan;
    osc.frequency.setValueAtTime(start, t);
    osc.frequency.exponentialRampToValueAtTime(end, t + length);
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(amplitude, t + attack);
    env.gain.exponentialRampToValueAtTime(0.00001, t + length);
    osc.connect(env).connect(stereo).connect(this.bed);
    osc.start(t);
    osc.stop(t + length + 0.01);
  }
  get running() {
    return this.ctx.state === "running";
  }
  resume() {
    if (this.volume === 0) this.volume = -1;
    return this.ctx.resume();
  }
  setVolume(value: number) {
    if (this.volume === value) return;
    this.volume = value;
    clearTimeout(this.idleTimer);
    const c = this.ctx;
    this.master.gain.setTargetAtTime(value, c.currentTime, 0.055);
    if (value === 0)
      this.idleTimer = window.setTimeout(
        () => {
          if (!this.volume) void c.suspend();
        },
        Math.max(450, (this.previewEnd - c.currentTime) * 1000 + 80),
      );
    else if (c.state === "suspended") void this.resume();
  }
  update(sim: Traffic, view: Listener, settingsOpen: boolean) {
    const t = this.ctx.currentTime;
    if (this.volume <= 0 || t - this.last < 0.1) return;
    this.last = t;
    const day = clamp(0.5 + Math.sin(((sim.hour - 6) * Math.PI) / 12) * 1.75);
    const range = 3 + view.span * 0.34;
    const close = clamp(14 / view.span);
    const cos = Math.cos(view.angle),
      sin = Math.sin(view.angle);
    const balance = (dx: number, dz: number) =>
      Math.tanh((dx * cos - dz * sin) / range) * 0.82;
    const gust = 0.83 + 0.11 * Math.sin(t * 0.53) + 0.06 * Math.sin(t * 1.27);
    this.wind((0.045 + 0.018 * day) * gust);
    let density = 0,
      motion = 0,
      side = 0,
      nearest = 10,
      pass;
    for (const car of sim.cars) {
      const x = car.x - view.x,
        z = car.z - view.z,
        d = x * x + z * z;
      const weight = 1 / (1 + d / (range * range)) ** 2;
      density += weight;
      motion += weight * car.speed;
      side += weight * (x * cos - z * sin);
      if (d < nearest && car.speed > 0.38) {
        nearest = d;
        pass = car;
      }
    }
    const pan = 0.65 * Math.tanh(side / ((density || 1) * range));
    this.road(0.17 * (1 - Math.exp(-density / 5)) * (0.64 + 0.36 * close), pan);
    this.tyres(
      0.034 * (1 - Math.exp(-motion / 5)) * (0.55 + 0.45 * close),
      pan,
    );
    if (pass && t > this.nextCar) {
      const pitch = (pass.type === 0 ? 106 : 70) + pass.speed * 42;
      const pos = balance(pass.x - view.x, pass.z - view.z);
      const gain = (0.074 * close) / (1 + nearest * 0.32);
      this.note(pitch, pitch * 0.81, gain, 1.95, pos, 0, 0.51);
      this.note(pitch * 2, pitch * 1.66, gain * 0.65, 1.85, pos, 0, 0.45);
      this.note(pitch * 3, pitch * 2.43, gain * 0.27, 1.55, pos, 0, 0.41);
      this.note(pitch * 4, pitch * 3.24, gain * 0.12, 1.4, pos, 0, 0.39);
      this.nextCar = t + 2.4 + this.rand() * 3;
    }
    const river = sim.river;
    const dx = river.centers.length
      ? river.center(Math.min(sim.city.n - 1.01, view.z)) - view.x
      : 0;
    const proximity = river.centers.length ? 1 / (1 + (dx / 3.3) ** 2) : 0;

    // Separate small water sounds instead of a steady high-frequency hiss.
    if (t >= this.nextRipple && proximity > 0.07) {
      const f = 490 + this.rand() * 680;
      const gain = 0.019 * proximity * close;
      const pan = balance(dx, 0);
      this.note(f, f * 1.38, gain, 0.105, pan, 0, 0.009);
      this.note(f * 0.65, f * 0.91, gain * 0.72, 0.14, pan, 0.075, 0.015);
      this.nextRipple = t + 0.23 + this.rand() * 0.78;
    }
    // Hear a bridge even if sound was enabled after the initial warning.
    // Use only the nearest active span to avoid stacked bells on busy maps.
    if (!settingsOpen && t >= this.nextBell && t >= this.previewEnd) {
      let best = 0,
        side = 0,
        interval = strikeInterval;
      for (const bridge of river.bridges) {
        if (bridge.phase === "road" || bridge.phase === "reopening") continue;
        const x = river.centers[bridge.row] - view.x,
          z = bridge.row - view.z;
        const gain = 1 / (1 + (x * x + z * z) / (range * range * 1.65));
        if (gain > best) {
          best = gain;
          side = balance(x, z);
          // Space out reminders when cars are slow to clear or the deck is stationary.
          interval =
            bridge.phase === "passage" ||
            (bridge.phase === "clearing" && bridge.elapsed > 3)
              ? 2.3
              : strikeInterval;
        }
      }
      if (best > 0.095) {
        this.strike(t, best, side * 0.68);
        this.nextBell = t + interval;
      }
    }
    const duck = t < this.duckUntil;
    this.bed.gain.setTargetAtTime(
      duck ? this.duckLevel : 1,
      t,
      duck ? 0.036 : 0.26,
    );
    if (t >= this.nextCall) {
      const pos = this.rand() * 1.6 - 0.8;
      if (this.rand() < day) {
        const f = 1630 + this.rand() * 750;
        this.note(f, f * 1.46, 0.036, 0.19, pos);
        this.note(f * 1.29, f * 0.93, 0.026, 0.25, pos, 0.22);
        if (this.rand() < 0.6) this.note(f, f * 1.19, 0.021, 0.14, pos, 0.53);
        this.nextCall = t + 3 + this.rand() * 5;
      } else {
        const f = 3280 + this.rand() * 520;
        for (let i = 0; i < 5; i++)
          this.note(f, f * 1.04, 0.014, 0.071, pos, i * 0.091, 0.012);
        this.nextCall = t + 1.4 + this.rand() * 3.5;
      }
    }
  }
}
