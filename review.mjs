import { chromium } from "playwright";
import { createServer } from "vite";
const app = await createServer({
  server: { host: "127.0.0.1", port: 5194, hmr: false },
});
await app.listen();
const browser = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  p.on("pageerror", (e) => console.log(e.message));
  p.on("console", (e) => {
    if (e.type() === "error") console.log(e.text().slice(0, 560));
  });
  await p.route("**/src/World.jsx*", async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace(
      "camera.updateMatrixWorld();",
      "window.pose=g;if(window.aim){camera.position.set(...window.aim.slice(0,3));camera.lookAt(...window.aim.slice(3));}camera.updateMatrixWorld();",
    );
    await route.fulfill({ response, body });
  });
  await p.goto(app.resolvedUrls.local[0] + "?localGarden=review&quality=high");
  await p.getByPlaceholder("Daisy").fill("Rose", { timeout: 60000 });
  await p.getByText("Enter garden").click();
  await p.getByText("Ride Bike").click({ timeout: 50000 });
  await p.getByText("Ring Bell").waitFor();
  await p.addStyleTag({
    content:
      "body *:not(:has(canvas)):not(canvas){visibility:hidden!important}",
  });
  await p.waitForFunction(() => !!window.pose);
  for (const [name, aim] of Object.entries({
    "garden-sun": null,
    "rider-detail": [-1.91, 1.62, 15.28, -1.23, 1.42, 16.14],
    "blue-walk": [-32.25, 2.2, 1.85, -28, 0.45, 4.2],
    "rose-court": [36, 5.1, 0.1, 36, 0.14, 5],
    "grass-walk": [1, 1.42, -22, 0, 1, -31],
    "willow-pond": [-4, 2.8, -44, 1, 1, -53],
  })) {
    await p.evaluate((a) => (window.aim = a), aim);
    await p.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          ),
        ),
    );
    await p.screenshot({ path: name + ".jpg", quality: 94, timeout: 30000 });
    console.log(name);
  }
} finally {
  await browser.close();
  await app.close();
}
