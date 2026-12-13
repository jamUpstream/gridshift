import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";
import { preview } from "vite";
await mkdir("output/playwright", { recursive: true });
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || "chrome",
});
const server = process.argv[2]
  ? null
  : await preview({ preview: { host: "127.0.0.1", port: 4199, open: false } });
const url = process.argv[2] || server.resolvedUrls.local[0];
try {
  for (const mobile of [false, true]) {
    const page = await browser.newPage({
      viewport: mobile
        ? { width: 372, height: 662 }
        : { width: 1280, height: 800 },
      isMobile: mobile,
      hasTouch: mobile,
      reducedMotion: "no-preference",
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    // Sample the actual projection and view sent to WebGL without adding hooks to the app.
    await page.addInitScript(() => {
      const gl = WebGL2RenderingContext.prototype;
      const lookup = gl.getUniformLocation,
        upload = gl.uniformMatrix4fv;
      const names = new WeakMap();
      window.samples = { projectionMatrix: [], viewMatrix: [] };
      gl.getUniformLocation = function (program, name) {
        const loc = lookup.call(this, program, name);
        if (loc && Object.hasOwn(window.samples, name)) names.set(loc, name);
        return loc;
      };
      gl.uniformMatrix4fv = function (loc, transpose, data, ...args) {
        const name = names.get(loc);
        if (name) {
          const list = window.samples[name];
          const val = name === "projectionMatrix" ? 2 / data[5] : data[0];
          if (val !== list.at(-1)) list.push(val);
        }
        return upload.call(this, loc, transpose, data, ...args);
      };
    });
    await page.goto(url);
    const press = (id) =>
      mobile ? page.locator("#" + id).tap() : page.locator("#" + id).click();
    await press("pause");
    const sample = async (fn, field = "projectionMatrix") => {
      await page.evaluate(
        (key) => (window.samples[key] = window.samples[key].slice(-1)),
        field,
      );
      await fn();
      await page.waitForTimeout(720);
      const a = await page.evaluate((key) => window.samples[key], field);
      assert(a.length > 3, JSON.stringify(a.slice(0, 6)));
      const direction = Math.sign(a.at(-1) - a[0]);
      assert(
        direction && a.slice(1).every((v, i) => (v - a[i]) * direction > 0),
        JSON.stringify(a.slice(0, 8)),
      );
      return a.at(-1);
    };
    const initial = await page.evaluate(() =>
      window.samples.projectionMatrix.at(-1),
    );
    const near = (x, y) => assert(Math.abs(x - y) < 0.001, x + " vs " + y);
    near(await sample(() => press("plus")), initial * 0.8);
    near(await sample(() => press("minus")), initial);
    near(
      await sample(() => press("rotate"), "viewMatrix"),
      Math.cos(0.62 + Math.PI / 4),
    );
    near(await sample(() => press("focus"), "viewMatrix"), Math.cos(0.62));
    near(
      await sample(() =>
        page.evaluate(() => {
          for (let i = 0; i < 3; i++) document.querySelector("#plus").click();
        }),
      ),
      initial * 0.8 ** 3,
    );
    const full = await sample(async () => {
      const b = await page.locator("#minus").boundingBox();
      const x = b.x + b.width / 2,
        y = b.y + b.height / 2;
      if (mobile) {
        const c = await page.context().newCDPSession(page);
        await c.send("Input.dispatchTouchEvent", {
          type: "touchStart",
          touchPoints: [{ x, y }],
        });
        await page.waitForTimeout(580);
        await c.send("Input.dispatchTouchEvent", {
          type: "touchEnd",
          touchPoints: [],
        });
      } else await page.mouse.click(x, y, { delay: 580 });
    });
    assert(full >= 53 * Math.SQRT2 * (mobile ? 662 / 372 : 0.77));
    await page.screenshot({
      path: "output/playwright/overview-" + mobile + ".png",
    });
    near(await sample(() => press("focus")), initial);
    near(
      await sample(() =>
        page.evaluate(() => {
          for (let i = 0; i < 16; i++) document.querySelector("#minus").click();
        }),
      ),
      full,
    );
    await page.emulateMedia({ reducedMotion: "reduce" });
    await press("focus");
    await page.waitForTimeout(100);
    near(
      await page.evaluate(() => window.samples.projectionMatrix.at(-1)),
      initial,
    );
    await page.keyboard.press("0");
    await page.waitForTimeout(100);
    near(
      await page.evaluate(() => window.samples.projectionMatrix.at(-1)),
      full,
    );
    assert.deepEqual(errors, []);
    console.log({ mobile, initial, full });
    await page.close();
  }
} finally {
  await browser.close();
  await server?.close();
}
