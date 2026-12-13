import assert from "node:assert/strict";
import { chromium } from "playwright";
import { preview } from "vite";

const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || "chrome",
});
const server = process.argv[2]
  ? null
  : await preview({ preview: { host: "127.0.0.1", port: 4198, open: false } });
try {
  const page = await browser.newPage({
    viewport: { width: 372, height: 662 },
    isMobile: true,
    hasTouch: true,
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  // Measure the final signal in the browser, keeping the app's graph intact.
  await page.addInitScript(() => {
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (dest, ...args) {
      if (dest === this.context.destination) {
        const meter = this.context.createAnalyser();
        meter.fftSize = 8192;
        connect.call(this, meter);
        window.readAudio = () => {
          const samples = new Float32Array(meter.fftSize);
          meter.getFloatTimeDomainData(samples);
          // Project onto the bell's characteristic low and upper partials.
          function amplitude(hz) {
            const step = (2 * Math.PI * hz) / meter.context.sampleRate;
            let a = 0,
              b = 0;
            for (let i = 0; i < samples.length; i++) {
              a += samples[i] * Math.cos(i * step);
              b += samples[i] * Math.sin(i * step);
            }
            return (2 * Math.hypot(a, b)) / samples.length;
          }
          return {
            bell: amplitude(736),
            overtone: amplitude(1956),
            state: meter.context.state,
            rms: Math.sqrt(
              samples.reduce((sum, v) => sum + v * v, 0) / samples.length,
            ),
            peak: Math.max(...samples.map(Math.abs)),
          };
        };
      }
      return connect.call(this, dest, ...args);
    };
  });
  const tap = (id) => page.locator("#" + id).tap({ timeout: 4000 });
  const measure = async (active) => {
    await page.waitForTimeout(800);
    const reading = await page.evaluate(() => window.readAudio());
    console.log(reading);
    assert.equal(reading.state, active ? "running" : "suspended");
    assert.ok(
      active
        ? reading.rms > 0.0004 && reading.peak < 0.98
        : reading.rms < 0.001,
    );
  };
  await page.goto(process.argv[2] || server.resolvedUrls.local[0]);
  await page.waitForSelector("#sound");
  assert.equal(await page.evaluate(() => typeof window.readAudio), "undefined");
  const checkBell = async (label) => {
    const samples = await page.evaluate(async () => {
      const data = [];
      for (let i = 0; i < 40; i++) {
        data.push(window.readAudio());
        await new Promise((resolve) => setTimeout(resolve, 55));
      }
      return data;
    });
    const hits = samples.filter((s) => s.bell > 0.011 && s.overtone > 0.002);
    const peak = Math.max(...samples.map((s) => s.peak));
    console.log(label, { hits: hits.length, peak });
    assert.ok(peak < 0.98);
    assert.ok(
      hits.length >= 3,
      "Expected a clear metallic bell above the background",
    );
  };
  await tap("city");
  await tap("testBell");
  await checkBell("Muted preview");
  assert.equal(await page.locator("#volume").inputValue(), "0");
  await tap("close");
  await page.reload();
  await tap("sound");
  await measure(true);
  await page.waitForFunction(
    () => document.querySelector("#hour").textContent >= "08:06",
  );
  await checkBell("Live drawbridge");
  await tap("city");
  await page.locator("#volume").fill("24");
  await tap("close");
  await measure(true);
  await tap("pause");
  await measure(false);
  await tap("x2");
  await measure(true);
  await page.reload();
  await page.waitForSelector("#sound");
  assert.equal(await page.locator("#volume").inputValue(), "24");
  await tap("select");
  await measure(true);
  await tap("sound");
  await measure(false);
  await page.keyboard.press("m");
  await measure(true);
  await page.keyboard.press("m");
  await measure(false);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  server?.httpServer.close();
}
