// Smoke test: opens the game on an emulated iPad (landscape and portrait),
// taps Play, taps the screen a few times and checks for page errors. Saves
// screenshots to tests/screenshots/ so a reviewer can see the change.
// Exits non-zero on failure.
//
// Games can add their own checks to tests/game.mjs: export
// `async function check(page, failures)`; it runs after the taps.
import { chromium, devices } from "playwright";
import { mkdir, access } from "node:fs/promises";
import { serve } from "./serve.mjs";
import { checkDesktop } from "./desktop.mjs";
import { checkOffline } from "./offline.mjs";

const port = 4174;
const server = await serve(port);
const browser = await chromium.launch();
const failures = [];
const shots = new URL("./screenshots/", import.meta.url).pathname;
await mkdir(shots, { recursive: true });

const gameCheckPath = new URL("./game.mjs", import.meta.url);
const gameCheck = await access(gameCheckPath).then(() => import(gameCheckPath.href), () => null);

async function play(deviceName, file) {
  const context = await browser.newContext({ ...devices[deviceName] });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));

  await page.goto(`http://localhost:${port}/`);
  await page.waitForSelector('#forms canvas');
  await page.screenshot({ path: `${shots}${file}-start.png`, scale: 'css' });
  await gameCheck.beforePlay(page);
  await page.tap('#play');
  await page.waitForFunction(() => window.__game?.running);

  const { width, height } = page.viewportSize();
  for (let i = 1; i <= 4; i++) await page.touchscreen.tap((width * i) / 5, height * 0.4);
  await page.waitForTimeout(150);
  await page.screenshot({ path: `${shots}${file}-playing.png` });

  if (gameCheck) await gameCheck.check(page, failures, deviceName);
  if (errors.length) failures.push(`${deviceName}: page errors: ${errors.join("; ")}`);
  console.log(`${deviceName}: ok`);
  await context.close();
}

try {
  if (process.env.ONLY_DESKTOP) { await checkDesktop(browser, port, shots); process.exit(0); }
  await play("iPad (gen 7) landscape", "ipad-landscape");
  await play("iPad (gen 7)", "ipad-portrait");
  await checkDesktop(browser, port, shots).catch(error => failures.push(`desktop: ${error.stack}`));
  await checkOffline(shots).catch(error => failures.push(`offline: ${error.stack}`));
} finally {
  await browser.close();
  server.close();
}

if (failures.length) {
  console.error("FAIL\n" + failures.join("\n"));
  process.exit(1);
}
console.log(`PASS. Screenshots in ${shots}`);
