// Upgrade checks: hero models on every player, shot-intent toggle (physical difference), celebrations, bowling feedback.
// usage: npm run build && node scripts/upgrade-test.mjs
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import path from "node:path";
mkdirSync("shots/upgrade", { recursive: true });
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.setDefaultTimeout(150000);
const errors = [];
page.on("console", (m) => m.type() === "error" && errors.push(m.text().slice(0, 600)));
page.on("pageerror", (e) => errors.push(String(e)));
await page.goto("file://" + path.resolve("dist/index.html") + "?harness");
await page.waitForFunction(() => window.__game, null, { timeout: 120000 });
const g = (f, a) => page.evaluate(f, a);
const shot = (n) => page.screenshot({ path: `shots/upgrade/${n}.png` });
const start = (bats = true) => g((b) => { window.__game.debug.match(b, { time: "afternoon", pitch: "flat", overs: 2 }); window.__game.debug.step(0.6); }, bats);
const hud = (on) => g((on) => { document.querySelector("main > div.pointer-events-none").style.display = on ? "" : "none"; }, on);

await start();
console.log("cast", await g(() => { const e = window.__game; const all = [e.striker, e.nonStriker, e.bowler, e.keeper, ...e.fielders.map((f) => f.ath)]; return { players: all.length, heroModels: all.filter((a) => a.body).length, heroes: [...new Set(all.map((a) => a.body?.hero.id))].join(",") }; }));
await shot("t_hud");

// the on-screen toggle and 4 key, then the same ball played both ways
await page.click("text=LOFTED");
const clicked = await g(() => window.__game.ui.shotStyle);
await page.keyboard.press("Digit4");
console.log("toggle: click ->", clicked, "| 4 ->", await g(() => window.__game.ui.shotStyle));
for (const style of ["ground", "loft"]) {
  await start();
  const r = await g((style) => {
    const e = window.__game;
    e.setShotStyle(style);
    e.debug.ball("seam", 0.25, 4.3);
    e.debug.shot("coverdrive", style, 0);
    e.debug.until("hit");
    const v = e.ball.v;
    return { hit: !!e.swing?.hit, speed: +v.length().toFixed(1), elevationDeg: Math.round((Math.atan2(v.y, Math.hypot(v.x, v.z)) * 180) / Math.PI), zone: e.ui.timing?.zone };
  }, style);
  console.log(style, JSON.stringify(r));
  await hud(false);
  await g(() => window.__game.debug.cam([3.6, 1.5, 7.4], [0, 1, 8.8], 34));
  await shot("t_contact_" + style);
  await g(() => { window.__game.debug.cam(null); window.__game.debug.step(0.3); window.__game.debug.cam([3.6, 1.5, 7.4], [0, 1, 8.8], 34); });
  await shot("t_follow_" + style);
  await g(() => window.__game.debug.cam(null));
  await hud(true);
}

// celebrations: football clips on fielders
await start();
await hud(false);
await g(() => {
  const e = window.__game;
  e.fielders.slice(0, 4).forEach((f, i) => { f.pos.set(-7.5 + i * 1.3, 0, 3); f.yaw = 0; f.ath.group.position.copy(f.pos); f.ath.group.rotation.y = 0; e.setFielderState(f, "emote"); f.emote = "cheer"; });
  e.debug.step(0.9);
  e.debug.cam([-5.5, 1.5, 8.6], [-5.5, 1.0, 3], 40);
});
await shot("t_celebrate");

// bowling: new delivery types and execution feedback
await start(false);
console.log("bowling", await g(() => {
  const e = window.__game, out = [];
  for (const type of ["medium", "full", "short"]) {
    e.debug.match(false, { time: "afternoon", pitch: "flat", overs: 2 }); e.debug.step(0.6);
    e.setDelivery({ type }); e.startRunUp(); e.debug.step(1.2); e.release();
    for (let i = 0; i < 90 && e.ui.phase === "runup"; i++) e.debug.step(0.05);
    const bounce = e.plan?.samples.find((s) => s.bounces > 0);
    out.push({ type: e.ui.bowl.delivery.type, kmh: e.ui.speed, pitchedShortOfStumps: bounce ? +(10.06 - bounce.p.z).toFixed(1) : null, feedback: e.ui.callouts.at(-1)?.text });
  }
  return JSON.stringify(out);
}));
// developer view and its inspection cameras, plus the unchanged ramp (T) and paddle (N) keys
await start();
await page.keyboard.press("Backquote");
await page.keyboard.press("Period");
await page.keyboard.press("Period");
await g(() => window.__game.debug.step(0.3));
await shot("t_debug");
await page.keyboard.press("Backquote");
for (const key of ["KeyT", "KeyN"]) {
  await start();
  await g(() => window.__game.debug.ball("seam", 0.05, 5));
  await page.keyboard.press(key);
  console.log(key, "plays:", await g(() => { const e = window.__game; for (let i = 0; i < 80 && !e.ui.timing; i++) e.debug.step(0.02); return e.ui.timing?.shot; }), "| intent style", await g(() => window.__game.ui.shotStyle));
}
console.log("errors", errors.slice(0, 5));
await browser.close();
