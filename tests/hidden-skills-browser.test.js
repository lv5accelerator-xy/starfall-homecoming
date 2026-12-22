'use strict';
// Standalone personal archive: no game state or external requests.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { chromium } = require(process.env.CODEX_PLAYWRIGHT_PATH || 'playwright');
const html = fs.readFileSync(path.resolve(__dirname, '../assets/hidden-skills.html'), 'utf8');
const server = http.createServer((req, res) => {
  if (req.url !== '/assets/hidden-skills.html') { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(html);
});
(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = 'http://127.0.0.1:' + server.address().port + '/assets/hidden-skills.html';
  let browser;
  try {
    browser = await chromium.launch({ executablePath: process.env.CODEX_CHROMIUM_PATH });
    for (const width of [1280, 768, 390, 320]) {
      const context = await browser.newContext({ viewport: { width, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] });
      try {
        const page = await context.newPage(), errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.route('**/*', route => route.request().url() === url ? route.continue() : route.abort());
        await page.goto(url);
        assert.match(await page.locator('h1').innerText(), /Jeff 的\s*技术档案/);
        assert.match(await page.locator('.unlock-strip').innerText(), /STATUS: UNLOCKED\s*\/ 03 MODULES/);
        assert.equal(await page.locator('#panel-repair').isVisible(), true);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
        assert.equal(await page.locator('h1').evaluate(el => getComputedStyle(el).fontWeight), '400');
        assert.equal(await page.locator('.skill-content').evaluate(el => getComputedStyle(el).borderTopWidth), '1px');
        assert.equal(await page.locator('.skill-content').evaluate(el => getComputedStyle(el).borderLeftWidth), '0px');
        assert.equal(await page.locator('.instrument').evaluate(el => getComputedStyle(el).transform), 'none');
        assert.equal(await page.locator('#tab-code').evaluate(el => getComputedStyle(el).transitionDuration), '0.2s, 0.2s');
        assert.equal(await page.locator('#quiz-result').innerText(), '');
        for (const id of ['tab-code', 'tab-game', 'tab-repair']) {
          await page.locator('#'+id).click();
          assert.equal(await page.locator('#'+id).getAttribute('aria-selected'), 'true');
          assert.equal(await page.locator('#panel-'+id.slice(4)).isVisible(), true);
          assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
          // Small labels stay readable on phones and still fit their own box.
          assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('body *')].filter(el => el.getClientRects().length
            && [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(el).fontSize) < 10).map(el => el.textContent.trim())), []);
          assert.deepEqual(await page.locator('.tab-main > span').evaluateAll(els => els.filter(el => el.scrollWidth > el.clientWidth || el.offsetHeight > 20).map(el => el.textContent)), []);
        }
        await page.locator('#tab-repair').press('ArrowRight');
        assert.equal(await page.locator('#panel-code').isVisible(), true);
        await page.locator('#tab-code').press('Home');
        assert.equal(await page.locator('#panel-repair').isVisible(), true);
        for (const answer of ['color','vibe','sn']) {
          const choice = page.locator('[data-answer="'+answer+'"]');
          await choice.click();
          assert.equal(await choice.getAttribute('aria-pressed'), 'true');
          assert.equal(await page.locator('[aria-pressed="true"]').count(), 1);
        }
        assert.match(await page.locator('#quiz-result').innerText(), /识别成功/);
        await page.locator('#nameplate').click();
        assert.equal(await page.locator('dialog').isVisible(), true);
        await page.keyboard.press('Escape');
        assert.equal(await page.locator('dialog').isVisible(), false);
        await page.locator('#nameplate').click();
        await page.locator('#finish-dialog').click();
        assert.equal(await page.locator('dialog').isVisible(), false);
        await page.locator('#share-link').click();
        await page.locator('#toast.visible').waitFor();
        assert.match(await page.locator('#toast').innerText(), /本页链接已复制/);
        assert.equal(await page.evaluate(() => navigator.clipboard.readText()), url);
        assert.equal(await page.locator('#game-link').getAttribute('href'), 'https://lv5accelerator-xy.github.io/starfall-homecoming/');
        await page.emulateMedia({ reducedMotion: 'reduce' });
        assert.equal(await page.locator('#tab-code').evaluate(el => getComputedStyle(el).transitionDuration), '0s');
        assert.deepEqual(errors, []);
        console.log('ok hidden skills archive: '+width+'px, modules, keyboard, quiz, dialog, clipboard, reduced motion');
      } finally { await context.close(); }
    }
  } finally {
    if (browser) await browser.close();
    server.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
