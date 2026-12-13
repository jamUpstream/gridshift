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
  : await preview({ preview: { host: "127.0.0.1", port: 4197, open: false } });
const url = process.argv[2] || server.resolvedUrls.local[0];
const failures = [];
try {
  for (const [width, height] of [
    [372, 662],
    [320, 540],
    [360, 640],
    [412, 785],
    [740, 320],
    [890, 390],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height },
      deviceScaleFactor: 3,
      isMobile: true,
      hasTouch: true,
    });
    page.on("pageerror", (e) => failures.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") failures.push(m.text());
    });
    await page.goto(url);
    const shot = (name) =>
      page.screenshot({
        path: "output/playwright/mobile-" + name + ".png",
        scale: "css",
      });
    const tap = (id) => page.locator("#" + id).tap({ timeout: 3000 });
    async function check(label) {
      await page.waitForFunction(
        () =>
          Math.abs(
            document.getElementById("playfield").clientWidth -
              visualViewport.width,
          ) < 1.1,
      );
      await page.evaluate(
        () =>
          new Promise((r) =>
            requestAnimationFrame(() => requestAnimationFrame(r)),
          ),
      );
      const issues = await page.evaluate(() => {
        const v = visualViewport;
        const issues = [];
        const bounds = document.querySelector("canvas").getBoundingClientRect();
        if (
          Math.abs(bounds.width - v.width) > 1.1 ||
          Math.abs(bounds.height - v.height) > 1.1
        )
          issues.push("canvas");
        for (const b of document.querySelectorAll(".panel button")) {
          const r = b.getBoundingClientRect();
          if (
            !r.width ||
            r.x < v.offsetLeft - 1 ||
            r.y < v.offsetTop - 1 ||
            r.right > v.offsetLeft + v.width + 1 ||
            r.bottom > v.offsetTop + v.height + 1
          )
            issues.push(b.id + " clipped");
          if (b.scrollWidth > b.clientWidth + 1) issues.push(b.id + " text");
          if (
            !b.contains(
              document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2),
            )
          )
            issues.push(b.id + " obscured");
        }
        const panels = [
          ...document.querySelectorAll("header,#time,#stats,nav,aside,#guides"),
        ];
        for (let i = 0; i < panels.length; i++)
          for (const target of panels.slice(i + 1)) {
            const a = panels[i].getBoundingClientRect(),
              b = target.getBoundingClientRect();
            if (
              Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
              Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1
            )
              issues.push(
                panels[i].tagName +
                  panels[i].id +
                  " overlaps " +
                  target.tagName +
                  target.id,
              );
          }
        return issues;
      });
      console.log(label, issues);
      if (issues.length) failures.push([label, issues]);
    }
    await check(width);
    await shot(width);
    await tap("x4");
    await tap("pause");
    await tap("collapse");
    await page.waitForSelector("#readings", { timeout: 3000 });
    await tap("collapse");
    await tap("city");
    if (width === 372) await shot("settings");
    await tap("close");
    await tap("help");
    await tap("closeKeys");
    if (width === 372) {
      await tap("bridge");
      await shot("bridge");
      await page.touchscreen.tap(155, 315);
      assert.equal(
        await page.locator("#toast").innerText(),
        "Fixed bridge restored",
      );
      await page.touchscreen.tap(155, 315);
      assert.equal(
        await page.locator("#toast").innerText(),
        "Drawbridge added",
      );
      await tap("undo");
      await tap("redo");
      await tap("select");
      await page.setViewportSize({ width, height: 742 });
      await check("bars hidden");
      await page.setViewportSize({ width: 712, height: 340 });
      await check("rotated");
      await page.setViewportSize({ width, height });
      await check("portrait");
      const cdp = await page.context().newCDPSession(page);
      await cdp.send("Emulation.setPageScaleFactor", { pageScaleFactor: 1.25 });
      await check("125%");
      await shot("zoom");
      for (const factor of [1.5, 2]) {
        await cdp.send("Emulation.setPageScaleFactor", {
          pageScaleFactor: factor,
        });
        await check(factor * 100 + "%");
      }
      await cdp.send("Emulation.setPageScaleFactor", { pageScaleFactor: 1 });
      await tap("road");
      await page.touchscreen.tap(186, 331);
      await tap("light");
      await page.touchscreen.tap(186, 331);
      await tap("apply");
      await tap("undo");
      await tap("redo");
    }
    await page.close();
  }
  assert.deepEqual(failures, []);
} finally {
  await browser.close();
  server?.httpServer.close();
}
