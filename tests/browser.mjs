import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { preview } from "vite";
import { chromium } from "playwright";

await mkdir("output/playwright", { recursive: true });
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || "chrome",
});
const server = await preview({
  preview: { host: "127.0.0.1", port: 4195, open: false },
});
try {
  const errors = [];
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    hasTouch: true,
  });
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await page.goto(server.resolvedUrls.local[0]);
  const click = (id) => page.locator("#" + id).click({ timeout: 4000 });
  const text = (id) => page.locator("#" + id).innerText();
  const shot = (name) =>
    page.screenshot({ path: "output/playwright/" + name + ".png" });
  await page.waitForFunction(
    () => document.getElementById("carStat")?.textContent === "200",
  );
  assert.equal(await text("x1"), "1×");
  console.log(
    await page.evaluate(async () => {
      const gl = document.querySelector("canvas").getContext("webgl2");
      const ext = gl.getExtension("WEBGL_debug_renderer_info");
      const gpu = ext
        ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)
        : "unknown";
      const start = performance.now();
      let frames = 0;
      do {
        await new Promise(requestAnimationFrame);
        frames++;
      } while (performance.now() - start < 5000);
      return {
        gpu,
        frames,
        fps: (frames * 1000) / (performance.now() - start),
      };
    }),
  );
  await shot("desktop");
  await click("pause");
  const hour = await text("hour");
  await page.context().setOffline(true);
  // Sample the central corridors with the same pointer events a player uses.
  let followed = false;
  for (const shift of [-12, 12]) {
    for (let y = 120; y < 680; y += 14) {
      const x = 861 - (y - 550) * 0.92 + shift;
      await page.mouse.click(x, y);
      await page.evaluate(() => new Promise(requestAnimationFrame));
      if ((await text("hint")).includes("#")) {
        followed = true;
        break;
      }
    }
    if (followed) break;
  }
  assert.equal(followed, true);
  await click("focus");
  await page.waitForTimeout(600);
  await click("road");
  await page.mouse.move(680, 450);
  await page.mouse.down();
  await page.mouse.move(775, 450, { steps: 9 });
  await page.mouse.up();
  await click("light");
  await page.mouse.click(720, 450);
  await page.locator("#timing").press("End", { timeout: 3000 });
  await click("apply");
  await click("city");
  await click("save");
  await click("close");
  await click("erase");
  await page.mouse.click(720, 450);
  await click("undo");
  await click("redo");
  assert.equal(hour, await text("hour"));
  await click("city");
  await click("new");
  assert.notEqual(await text("name"), "Brookvale");
  await click("city");
  await click("load");
  assert.equal(await text("name"), "Brookvale");
  await click("light");
  await page.mouse.click(720, 450);
  assert.equal(await text("seconds"), "30 s");
  await click("remove");
  await click("heat");
  await click("x4");
  await page.waitForFunction(
    () => document.getElementById("hour").textContent !== "08:00",
  );
  await click("select");
  await click("plus");
  await click("rotate");
  await click("focus");
  await page.waitForTimeout(600);
  await click("heat");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator("#road").tap();
  await page.touchscreen.tap(195, 422);
  await page.locator("#light").tap();
  await page.touchscreen.tap(195, 422);
  await click("apply");
  await click("select");
  await page.waitForSelector("#toast", { state: "hidden" });
  await page.waitForSelector("#readings", { state: "hidden" });
  await shot("touch");
  assert.deepEqual(errors, []);
  console.log("Browser interactions passed. No page or console errors.");
} finally {
  await browser.close();
  server.httpServer.close();
}
