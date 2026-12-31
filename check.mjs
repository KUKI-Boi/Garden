import assert from "node:assert/strict";
import { preview } from "vite";
import { chromium } from "playwright";
const browser = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader"],
});
const server = await preview({ preview: { host: "127.0.0.1", port: 4173 } });
try {
  for (const touch of [false, true]) {
    const errors = [];
    const p = await browser.newPage({
      viewport: touch
        ? { width: 844, height: 390 }
        : { width: 1280, height: 720 },
      hasTouch: touch,
      isMobile: touch,
      deviceScaleFactor: touch ? 3 : 1,
    });
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (e) => {
      if (e.type() === "error") errors.push(e.text().slice(0, 350));
      if (e.type() !== "debug") console.log(e.text().slice(0, 350));
    });
    if (touch) {
      const cdp = await p.context().newCDPSession(p);
      await cdp.send("Emulation.setHardwareConcurrencyOverride", {
        hardwareConcurrency: 4,
      });
      await cdp.send("Emulation.setCPUThrottlingRate", { rate: 2 });
    }
    await p.goto(
      server.resolvedUrls.local[0] +
        "?localGarden=test&quality=" +
        (touch ? "low" : "high"),
    );
    const enter = async () => {
      await p.getByPlaceholder("Daisy").fill("Camellia");
      await p.getByRole("button", { name: "Flower crown 2" }).click();
      await p.getByText("Enter garden").click();
    };
    await enter();
    await p.waitForSelector(".journal", { timeout: 45000 });
    if (touch) {
      const buffer = await p
        .locator("canvas")
        .first()
        .evaluate((canvas) => ({
          width: canvas.width,
          height: canvas.height,
          ratio: canvas.width / canvas.clientWidth,
        }));
      assert.ok(
        buffer.ratio >= 2.4,
        "High-DPI phones should render a sharp world",
      );
      assert.ok(
        buffer.width * buffer.height <= 2_500_000,
        "Mobile render buffer stays bounded",
      );
    }
    const snap = async (name) => {
      if (!process.env.SNAPSHOTS) return;
      await p.waitForTimeout(400);
      await p.screenshot({ path: name + ".jpg", quality: 89, timeout: 16000 });
    };
    await snap(touch ? "phone" : "view");
    if (touch) {
      await p.getByText("Ride Bike").tap();
      await p.getByText("Ring Bell").tap();
      const timing = await p.evaluate(async () => {
        const frames = [];
        for (let i = 0; i < 16; i++)
          frames.push(await new Promise(requestAnimationFrame));
        return 15000 / (frames[15] - frames[0]);
      });
      console.log(
        "Emulated touch, 2x CPU slowdown, average FPS",
        timing.toFixed(1),
      );
      await snap("touchBike");
      await p.getByText("Dismount").tap();
      for (const name of ["Summer", "Autumn", "Winter"]) {
        await p.getByLabel(/Choose season/).tap();
        await p.getByRole("button", { name: new RegExp(name) }).tap();
        await p.getByLabel("Choose season, " + name).waitFor();
        await snap(name);
      }
      await p.reload();
      await enter();
      await p.waitForSelector(".journal");
      await p.getByLabel("Choose season, Winter").tap();
      await p.getByRole("button", { name: /Spring/ }).tap();
    }
    if (!touch) {
      await p.keyboard.press("v");
      await p.getByLabel("First-person view").waitFor();
      await snap("orbit");
      await p.keyboard.press("v");
      await p.getByLabel("Third-person view").waitFor();
      await p.keyboard.press("e");
      await p.getByText("Ring Bell").waitFor();
      await p.keyboard.press("b");
      await snap("bike");
      await p.keyboard.down("w");
      await p.waitForTimeout(850);
      await p.keyboard.down("a");
      await p.waitForTimeout(280);
      await p.keyboard.up("a");
      await p.keyboard.up("w");
      await snap("cycling");
      await p.keyboard.down("Space");
      await p.waitForTimeout(800);
      await p.keyboard.up("Space");
      await p.keyboard.press("e");
      await p.getByText("Ride Bike").waitFor();
      await p.reload();
      await enter();
      await p.waitForSelector(".journal");
    }
    {
      if (touch) {
        const dev = await p.context().newCDPSession(p);
        const send = (type, touchPoints) =>
          dev.send("Input.dispatchTouchEvent", { type, touchPoints });
        await send("touchStart", [{ x: 83, y: 312 }]);
        await send("touchMove", [{ x: 83, y: 258 }]);
        await p
          .getByText("Inspect", { exact: false })
          .waitFor({ timeout: 12000 });
        await send("touchEnd", []);
      } else {
        await p.keyboard.down("w");
        await p
          .getByText("Inspect", { exact: false })
          .waitFor({ timeout: 12000 });
        await p.keyboard.up("w");
      }
      await snap("near");
      await p.locator(".action").last().click();
      await snap("card");
      await p.getByText("Woodland Bluebell").waitFor();
      const preview = p.locator(".illustration canvas");
      const before = await preview.evaluate((c) => c.toDataURL());
      const box = await preview.boundingBox();
      if (touch) {
        const dev = await p.context().newCDPSession(p);
        const move = (type, x) =>
          dev.send("Input.dispatchTouchEvent", {
            type,
            touchPoints: x ? [{ x: box.x + x, y: box.y + 80 }] : [],
          });
        await move("touchStart", 38);
        await move("touchMove", 122);
        await move("touchEnd");
      } else {
        await p.mouse.move(box.x + 35, box.y + 86);
        await p.mouse.down();
        await p.mouse.move(box.x + 115, box.y + 90);
        await p.mouse.up();
      }
      await p.waitForFunction(
        (prev) =>
          document.querySelector(".illustration canvas").toDataURL() !== prev,
        before,
        { timeout: 5000 },
      );
      await p.locator(".close").click();
      await p.locator(".journal").click();
      await snap("journal");
      await p.getByText("1 of 24 collected").waitFor();
      assert.equal(await p.locator(".grid canvas").count(), 24);
      const thumbs = await p
        .locator(".grid canvas")
        .evaluateAll((list) => list.map((canvas) => canvas.toDataURL()));
      assert.equal(new Set(thumbs).size, 24);
      assert.equal(
        await p.evaluate(() =>
          performance
            .getEntriesByType("resource")
            .some((entry) => /flora.webp|specimens.webp/.test(entry.name)),
        ),
        false,
      );
      if (touch) {
        await p.setViewportSize({ width: 390, height: 844 });
        assert.ok(await p.locator(".rotate").isVisible());
      }
    }
    assert.deepEqual(errors, []);
    console.log(touch ? "Touch passed" : "Desktop passed");
    await p.close();
  }
} finally {
  await browser.close();
  server.httpServer.close();
}
