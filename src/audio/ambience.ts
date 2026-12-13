import { random } from "../gen/city";
import type { Traffic } from "../sim/traffic";

type Listener = { x: number; z: number; span: number; angle: number };
const clamp = (x: number) => Math.max(0, Math.min(1, x));

// Audio runs on its own clock. Simulation speed changes the scene, never pitch.
export class Ambience {
  private ctx = new AudioContext();
  private master = this.ctx.createGain();
  private noise: AudioBuffer;
  private rand = random("Gridshift soundscape");
  private last = -1;
  private nextCall = 0;
  private nextCar = 0;
  private ringing = new WeakSet<object>();
  private volume = -1;
  private idleTimer = 0;
  private wind;
  private water;
  private road;
  private tyres;
  constructor() {
    const c = this.ctx;
    this.master.gain.value = 0;
    const compressor = c.createDynamicsCompressor();
    compressor.threshold.value = -14;
    compressor.ratio.value = 6;
    compressor.attack.value = 0.006;
    this.master.connect(compressor).connect(c.destination);
    this.noise = c.createBuffer(2, c.sampleRate * 6, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = this.noise.getChannelData(ch);
      for (let i = 0; i < data.length; i++) data[i] = this.rand() * 2 - 1;
    }
    this.wind = this.layer(415, 0.75, 0.88);
    this.road = this.layer(165, 0.83, 0.94);
    this.tyres = this.layer(880, 0.75, 1.13);
    this.water = this.layer(1650, 0.66, 1.04);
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
    source.connect(filter).connect(level).connect(pan).connect(this.master);
    source.start(0, this.rand() * 5);
    return (gain: number, balance = 0) => {
      const now = c.currentTime;
      level.gain.setTargetAtTime(gain, now, 0.32);
      pan.pan.setTargetAtTime(balance, now, 0.28);
    };
  }
  // Short sine sweeps with smooth attacks and tails for calls, engines and bells.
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
    osc.connect(env).connect(stereo).connect(this.master);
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
      this.idleTimer = window.setTimeout(() => {
        if (!this.volume) void c.suspend();
      }, 450);
    else if (c.state === "suspended") void this.resume();
  }
  update(sim: Traffic, view: Listener) {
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
    this.wind((0.22 + 0.07 * day) * gust);
    let density = 0,
      motion = 0,
      side = 0,
      nearest = 4,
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
    this.road(0.78 * (1 - Math.exp(-density / 5)) * (0.64 + 0.36 * close), pan);
    this.tyres(0.17 * (1 - Math.exp(-motion / 5)) * (0.55 + 0.45 * close), pan);
    if (pass && t > this.nextCar) {
      const pitch = (pass.type === 0 ? 106 : 70) + pass.speed * 42;
      const pos = balance(pass.x - view.x, pass.z - view.z);
      const gain = (0.043 * close) / (1 + nearest);
      this.note(pitch, pitch * 0.81, gain, 1.95, pos, 0, 0.51);
      this.note(pitch * 2, pitch * 1.66, gain * 0.38, 1.65, pos, 0, 0.39);
      this.nextCar = t + 2.4 + this.rand() * 3;
    }
    const river = sim.river;
    const dx = river.centers.length
      ? river.center(Math.min(sim.city.n - 1.01, view.z)) - view.x
      : 0;
    const proximity = river.centers.length ? 1 / (1 + (dx / 3.3) ** 2) : 0;
    this.water(
      0.2 *
        proximity *
        close *
        (0.85 + 0.12 * Math.sin(t * 0.97) + 0.07 * Math.sin(t * 2.36)),
      balance(dx, 0),
    );
    for (const bridge of river.bridges) {
      if (bridge.phase !== "clearing") {
        this.ringing.delete(bridge);
        continue;
      }
      if (this.ringing.has(bridge)) continue;
      this.ringing.add(bridge);
      const x = river.centers[bridge.row] - view.x,
        z = bridge.row - view.z;
      const gain = (0.046 * close) / (1 + (x * x + z * z) / 44);
      for (const delay of [0, 0.52]) {
        this.note(744, 742, gain, 1.32, balance(x, z), delay, 0.006);
        this.note(1670, 1666, gain * 0.3, 0.65, balance(x, z), delay, 0.006);
      }
    }
    if (t >= this.nextCall) {
      const pos = this.rand() * 1.6 - 0.8;
      if (this.rand() < day) {
        const f = 1630 + this.rand() * 750;
        this.note(f, f * 1.46, 0.024, 0.19, pos);
        this.note(f * 1.29, f * 0.93, 0.017, 0.25, pos, 0.22);
        if (this.rand() < 0.6) this.note(f, f * 1.19, 0.015, 0.14, pos, 0.53);
        this.nextCall = t + 4 + this.rand() * 9;
      } else {
        const f = 3280 + this.rand() * 520;
        for (let i = 0; i < 5; i++)
          this.note(f, f * 1.04, 0.008, 0.071, pos, i * 0.091, 0.012);
        this.nextCall = t + 1.4 + this.rand() * 3.5;
      }
    }
  }
}
