import assert from "node:assert/strict";
import sharp from "sharp";
import { chromium } from "playwright";
import { createServer } from "vite";
const app = await createServer({
  server: { port: 5186, host: "127.0.0.1", hmr: false },
});
await app.listen();
const base = app.resolvedUrls.local[0];
const browser = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader"],
});
const errors = [];
const press = (p, label) =>
  p.getByText(label, { exact: true }).first().click({ timeout: 15000 });
async function snap(p, name) {
  if (!process.env.SNAPSHOTS) return;
  await p.waitForTimeout(1150);
  await p.screenshot({ path: name + ".jpg", quality: 91 });
}
async function visitor(link, name, x, z) {
  const p = await browser.newPage({
    permissions: ["clipboard-read", "clipboard-write"],
    viewport: process.env.FULL_ROOM
      ? { width: 720, height: 405 }
      : { width: 1200, height: 720 },
  });
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.log(e.message);
  });
  p.on("console", (e) => {
    if (e.type() === "error") errors.push(e.text().slice(0, 240));
  });
  // Start by an activity without adding production teleport controls.
  if (x != null)
    await p.route("**/src/session.js*", async (route) => {
      const response = await route.fetch();
      const body = (await response.text()).replace(
        "x: 0, z: 18.61",
        "x:" + x + ",z:" + z,
      );
      await route.fulfill({ response, body });
    });
  await p.addInitScript(() =>
    localStorage.setItem(
      "vijaylakshmi.collection.v1",
      JSON.stringify([
        "peony",
        "bluebell",
        "lavender",
        "sunflower",
        "marigold",
      ]),
    ),
  );
  // Keep the full scene on two clients. The other four run real room
  // connections and HUDs without allocating four more WebGL worlds.
  if (process.env.FULL_ROOM && x == null) {
    await p.route("**/src/World.jsx*", (route) =>
      route.fulfill({
        contentType: "text/javascript",
        body: "let ready=false; export function preparePortrait(){} export function Viewer(){return null} export default function Scene({setProgress}){if(!ready){ready=true;setTimeout(()=>setProgress(100),0)};return null}",
      }),
    );
  }
  await p.goto(link);
  await p.getByPlaceholder("Daisy").fill(name, { timeout: 60000 });
  await p.getByLabel("Outfit " + (name === "Rosie" ? 3 : 2)).click();
  await press(p, "Enter garden");
  await p.getByText("Copy Invite Link").waitFor({ timeout: 45000 });
  return p;
}
try {
  const p = await visitor(base, "Rosie", 8, 7.5);
  await press(p, "Copy Invite Link");
  const link = await p.evaluate(() => navigator.clipboard.readText());
  assert.ok(new URL(link).searchParams.get("garden"));
  await press(p, "Craft Bouquet");
  await p.getByLabel("Ribbon 3").click();
  await press(p, "Blush");
  await p
    .getByPlaceholder("Picked just for you")
    .fill("A handful of sunshine for you");
  const pending = p.waitForEvent("download");
  await press(p, "Save Postcard");
  const file = await pending;
  assert.equal(file.suggestedFilename(), "garden-postcard.png");
  const png = sharp(await file.path());
  const { width, height } = await png.metadata();
  assert.deepEqual([width, height], [1200, 1500]);
  const ink = await png
    .extract({ left: 240, top: 1120, width: 720, height: 125 })
    .greyscale()
    .raw()
    .toBuffer();
  assert.ok(
    ink.some((v) => v < 100),
    "Dedication should be centered below the bouquet",
  );
  if (process.env.SNAPSHOTS) await file.saveAs("postcard.png");
  await snap(p, "florist");
  await press(p, "Hold bouquet");
  await press(p, "Plant Seed");
  await p.waitForTimeout(1750);
  await snap(p, "planting");
  await press(p, "Craft Bouquet");
  await press(p, "Place in bike basket");
  console.log("Bouquet, download, planting passed");
  const q = await visitor(link, "Iris", -5, 7);
  await q.locator(".invite b").waitFor();
  await p.locator(".invite b").waitFor();
  assert.equal(await q.locator(".invite b").textContent(), "2");
  await press(q, "Sit & Relax");
  for (const title of [
    "Ambient breeze",
    "Lo-fi piano",
    "Music box",
    "Acoustic guitar",
  ]) {
    await q.getByText(title).click();
    if (title === "Ambient breeze") await snap(q, "picnic");
  }
  await press(q, "Stand Up");
  for (const label of ["Wave", "Heart", "Sparkle", "Bell Ring"])
    await q.getByRole("button", { name: label, exact: true }).click();
  if (process.env.FULL_ROOM) {
    const guests = [p, q];
    for (const name of ["Lily", "Violet", "Jasmine", "Hazel"]) {
      guests.push(await visitor(link, name));
    }
    await Promise.all(
      guests.map((page) =>
        page.waitForFunction(
          () => document.querySelector(".invite b")?.textContent === "6",
          null,
          { timeout: 45000 },
        ),
      ),
    );
    console.log("All six independent visitors see six in the same live room");
    for (const guest of guests.slice(2)) await guest.close();
  }
  await p.close();
  await q.locator(".invite b").waitFor({ state: "detached" });
  console.log(
    "Playroom invitation, join, picnic, records, emotes, disconnect passed",
  );
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  await app.close();
}
