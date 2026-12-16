"use strict";

// 小拾: says hello, gives one hint for a goal left waiting, stays out of dialogs, and can be turned off.

const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const E = require("../v3/engine.js");
const H = require("../v3/helper.js");

const playwrightPath = process.env.CODEX_PLAYWRIGHT_PATH;
assert.ok(playwrightPath, "CODEX_PLAYWRIGHT_PATH is required");
const { chromium } = require(playwrightPath);

const root = path.resolve(__dirname, "..");
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".webp": "image/webp", ".woff2": "font/woff2", ".svg": "image/svg+xml" };
const server = http.createServer((request, response) => {
  let pathname = decodeURIComponent(new URL(request.url, "http://local").pathname);
  if (pathname.endsWith("/")) pathname += "index.html";
  const file = path.resolve(root, pathname.slice(1));
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    response.writeHead(404).end();
    return;
  }
  response.writeHead(200, { "Content-Type": types[path.extname(file)] || "application/octet-stream" });
  fs.createReadStream(file).pipe(response);
});

const NOW = 1_800_000_000_000;
const SAVE_KEY = "stellarOutpostIdleSave_v3";
const D = require("../v3/data.js");

async function main() {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CODEX_CHROMIUM_PATH || undefined });
  let checks = 0;
  try {
    async function scenario(name, initial, check, viewport = { width: 1280, height: 800 }) {
      const context = await browser.newContext({ viewport });
      await require("./helpers/isolate-browser.cjs")(context, origin);
      if (initial) await context.addInitScript((items) => {
        if (sessionStorage.getItem("seeded")) return;
        sessionStorage.setItem("seeded", "1");
        for (const [key, value] of Object.entries(items)) localStorage.setItem(key, value);
      }, initial);
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
      await page.clock.install({ time: NOW });
      await page.goto(`${origin}/v3/`);
      await page.locator("#scan-control").waitFor();
      try {
        await check(page);
        assert.deepEqual(errors, [], "no page errors");
      } finally {
        await context.close();
      }
      console.log(`ok ${++checks} - ${name}`);
    }
    const bubble = (page) => page.locator("[data-helper-bubble]");
    const text = (page) => page.locator("[data-helper-text]").textContent();
    const record = (page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key) || "null"), H.KEY);

    await scenario("a new player meets 小拾 once; playing on or 收起 closes the bubble, and a poke gets a reply", null, async (page) => {
      await page.clock.runFor(1500);
      assert.equal(await bubble(page).isVisible(), true);
      assert.equal(await text(page), D.HELPER.hello.fresh);
      assert.equal(await page.locator('[data-helper-action="go"]').isVisible(), false);
      await page.locator("#scan-control").click();
      assert.equal(await bubble(page).isVisible(), false, "playing on closes the bubble");
      await page.locator(".helper-drone").click();
      assert.ok(D.HELPER.poke.includes(await text(page)));
      await page.locator('[data-helper-action="close"]').click();
      assert.equal(await bubble(page).isVisible(), false);
      await page.locator(".helper-drone").click();
      assert.equal(await page.locator("[data-helper-text]").evaluate((node) => getComputedStyle(node).pointerEvents), "none", "the words never block a click");
      await page.keyboard.press("Escape");
      assert.equal(await bubble(page).isVisible(), false, "Escape closes the bubble");
      const saved = await record(page);
      assert.equal(saved.seeded, true);
      await page.reload();
      await page.locator("#scan-control").waitFor();
      await page.clock.runFor(3000);
      assert.equal(await bubble(page).isVisible(), false, "no second hello");
      const save = await page.evaluate((key) => localStorage.getItem(key), SAVE_KEY);
      assert.ok(!save || !save.includes("helper"), "the game save holds nothing of 小拾");
    });

    const waiting = E.createState(NOW);
    waiting.dust = 20;
    waiting.lifetimeDust = 20;
    await scenario("a goal left waiting gets one hint, and 带我去 opens its page", {
      [SAVE_KEY]: JSON.stringify(waiting),
      [H.KEY]: JSON.stringify({ seeded: true }),
    }, async (page) => {
      await page.clock.runFor(60_000);
      assert.equal(await bubble(page).isVisible(), false, "no hint before the goal has waited two minutes");
      await page.clock.runFor(65_000);
      assert.equal(await bubble(page).isVisible(), true);
      assert.ok((await text(page)).includes("启动第一艘拾荒无人机"));
      const go = page.locator('[data-helper-action="go"]');
      assert.equal(await go.textContent(), D.HELPER.go);
      await go.click();
      assert.equal(await page.evaluate(() => document.documentElement.dataset.surface), "fleet");
      assert.equal(await bubble(page).isVisible(), false);
      await page.clock.runFor(300_000);
      assert.equal(await bubble(page).isVisible(), false, "the same goal is never hinted twice");
      assert.deepEqual((await record(page)).goals, ["启动第一艘拾荒无人机"]);
    });

    await scenario("dialogs come first, and 先关掉 keeps 小拾 quiet after a reload", null, async (page) => {
      await page.clock.runFor(1500);
      assert.equal(await bubble(page).isVisible(), true);
      await page.locator("#settings-button").click();
      await page.clock.runFor(1500);
      assert.equal(await bubble(page).isVisible(), false, "the bubble steps aside for a dialog");
      const off = page.locator('#dialog [data-helper-action="off"]');
      assert.equal(await page.locator('#dialog [data-helper-action="on"]').getAttribute("aria-pressed"), "true");
      await off.click();
      assert.equal(await off.getAttribute("aria-pressed"), "true");
      assert.equal(await page.locator("[data-helper]").isVisible(), false);
      assert.equal((await record(page)).off, true);
      await page.reload();
      await page.locator("#scan-control").waitFor();
      await page.clock.runFor(600_000);
      assert.equal(await page.locator("[data-helper]").isVisible(), false);
      await page.locator("#settings-button").click();
      await page.locator('#dialog [data-helper-action="on"]').click();
      assert.equal(await page.locator("[data-helper]").isVisible(), true);
      assert.equal((await record(page)).off, false);
    });

    await scenario("on a phone 小拾 sits above the bottom bar and the bubble fits the screen", null, async (page) => {
      await page.clock.runFor(1500);
      const drone = await page.locator(".helper-drone").boundingBox();
      const box = await bubble(page).boundingBox();
      const nav = await page.locator("nav").first().boundingBox();
      assert.ok(drone.y + drone.height <= nav.y, "the drone clears the bottom bar");
      assert.ok(box.x >= 0 && box.x + box.width <= 390, "the bubble fits the width");
      assert.ok(box.y >= 0, "the bubble stays on screen");
      await page.locator(".helper-drone").click();
      await page.locator(".helper-drone").click();
      assert.ok(D.HELPER.poke.includes(await text(page)), "a tap on a phone works too");
    }, { width: 390, height: 844 });
  } finally {
    await browser.close();
    server.close();
  }
  console.log(`1..${checks}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
  server.close();
});
