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
          return {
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
  await tap("sound");
  await measure(true);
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
