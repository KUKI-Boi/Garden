// Run sequentially against one or more production builds, e.g. node mobile.check.mjs dist
import { preview } from "vite";
import { chromium } from "playwright";
const browser = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader"],
});
const builds = process.argv.slice(2);
try {
  for (const [index, dir] of (builds.length ? builds : ["dist"]).entries()) {
    const name = "mobile-" + index;
    console.log(name, dir);
    const server = await preview({
      build: { outDir: dir },
      preview: { host: "127.0.0.1", port: 4187 },
    });
    const p = await browser.newPage({
      viewport: { width: 844, height: 390 },
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 3,
    });
    try {
      const errors = [];
      p.on("pageerror", (e) => errors.push(e.message));
      p.on("console", (e) => {
        if (e.type() === "error") errors.push(e.text());
      });

      const cdp = await p.context().newCDPSession(p);
      await cdp.send("Emulation.setHardwareConcurrencyOverride", {
        hardwareConcurrency: 4,
      });
      await cdp.send("Emulation.setCPUThrottlingRate", { rate: 2 });
      await p.addInitScript(() => {
        const proto = WebGL2RenderingContext.prototype;
        window.counts = {};
        for (const k of [
          "drawElements",
          "drawArrays",
          "drawElementsInstanced",
          "drawArraysInstanced",
        ]) {
          const fn = proto[k];
          proto[k] = function (...args) {
            const n =
              (k.includes("Arrays") ? args[2] : args[1]) *
              (k.includes("Instanced") ? args.at(-1) : 1);
            window.counts[n] = (window.counts[n] || 0) + 1;
            return fn.apply(this, args);
          };
        }
      });
      await p.goto(
        server.resolvedUrls.local[0] + "?quality=low&localGarden=test",
      );
      await p.getByPlaceholder("Daisy").fill("Rose", { timeout: 90000 });
      await p.getByText("Enter garden").click();
      await p.getByText("Ride Bike").tap();
      await p.getByText("Ring Bell").waitFor();
      await p.waitForTimeout(1300);
      console.log(
        await p
          .locator("canvas")
          .first()
          .evaluate((c) => ({
            width: c.width,
            height: c.height,
            devicePixelRatio,
          })),
      );
      const run = () =>
        p.evaluate(async () => {
          const stamp = () => new Promise(requestAnimationFrame);
          let last = await stamp(),
            times = [],
            tris = [],
            calls = [];
          for (let i = 0; i < 65; i++) {
            window.counts = {};
            let now = await stamp();
            times.push(now - last);
            last = now;
            let list = Object.entries(window.counts);
            let total = list.reduce((s, [n, c]) => s + (n * c) / 3, 0);
            tris.push(total);
            calls.push(list.reduce((s, [n, c]) => s + c, 0));
          }
          return {
            fps: 65000 / times.reduce((a, b) => a + b),
            tris: [Math.min(...tris), Math.max(...tris)],
            calls: [Math.min(...calls), Math.max(...calls)],
          };
        });
      console.log(await run());
      await p.screenshot({ path: name + ".jpg" });
      await p.keyboard.down("w");
      console.log(await run());
      await p.keyboard.up("w");

      if (errors.length) throw new Error(errors[0].slice(0, 700));
    } finally {
      await p.close();
      await server.close();
    }
  }
} finally {
  await browser.close();
}
