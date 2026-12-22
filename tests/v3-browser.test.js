"use strict";
const { showExploreSection, revealSection } = require('./helpers/explore-tabs.cjs');
const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  http = require("node:http"),
  path = require("node:path");
const E = require("../v3/engine.js"),
  S = require("../v3/storage.js"),
  D = require("../v3/data.js");
const { chromium, webkit } = require(process.env.CODEX_PLAYWRIGHT_PATH || "playwright");
const root = path.resolve(__dirname, ".."),
  TIME = Date.UTC(2026, 9, 5, 12);
const server = http.createServer((request, response) => {
  const pathname = decodeURIComponent(
    new URL(request.url, "http://localhost").pathname,
  );
  const file = path.resolve(
    root,
    `.${pathname.endsWith("/") ? pathname + "index.html" : pathname}`,
  );
  if (
    !file.startsWith(root + path.sep) ||
    !fs.existsSync(file) ||
    !fs.statSync(file).isFile()
  ) {
    response.writeHead(404).end();
    return;
  }
  response.setHeader(
    "Content-Type",
    {
      ".html": "text/html; charset=utf-8",
      ".js": "text/javascript; charset=utf-8",
      ".css": "text/css; charset=utf-8",
      ".webp": "image/webp",
    }[path.extname(file)] || "application/octet-stream",
  );
  response.end(fs.readFileSync(file));
});
function ready() {
  const s = E.createState(TIME, 42);
  s.buildings = { drone: 10, sail: 3, forge: 0, relay: 0 };
  s.run.dust = 10000;
  s.dust = 10000;
  s.run.routeChosen = true;
  return s;
}
async function run() {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const url = process.env.V3_TEST_URL || `http://127.0.0.1:${server.address().port}/v3/`;
  const browser = await (process.env.V3_BROWSER_ENGINE === "webkit" ? webkit : chromium).launch({
    headless: true,
    executablePath: process.env.V3_BROWSER_ENGINE === "webkit" ? undefined : process.env.CODEX_CHROMIUM_PATH || undefined,
  });
  const screenshotDir = process.env.V3_SCREENSHOT_DIR;
  if (screenshotDir) fs.mkdirSync(screenshotDir, { recursive: true });
  let checks = 0, declaredFlows = 0;
  const shardMatch = /^(\d+)\/(\d+)$/.exec(process.env.V3_SHARD || "");
  const shard = shardMatch ? { index: Number(shardMatch[1]), count: Number(shardMatch[2]) } : null;
  if (process.env.V3_SHARD && (!shard || shard.count < 1 || shard.index >= shard.count)) throw new Error(`Invalid V3_SHARD ${process.env.V3_SHARD}`);
  async function scenario(name, initial, check, options = {}) {
    // V3_SHARD=i/n runs every n-th declared flow (0-based i); scripts/check.cjs runs all
    // shards in parallel and verifies every declared flow ran exactly once.
    const index = declaredFlows++;
    if (process.env.V3_TEST_FILTER && !name.includes(process.env.V3_TEST_FILTER)) return;
    if (shard && index % shard.count !== shard.index) return;
    const context = await browser.newContext({
      viewport: { width: 1280, height: 900 },
      acceptDownloads: true,
      ...options,
    });
    await require("./helpers/isolate-browser.cjs")(context, url);
    const page = await context.newPage();
    const errors = [],
      badResponses = [],
      logs = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error" || m.type() === "warning") logs.push(m.text());
    });
    page.on("response", (r) => {
      if (r.status() >= 400) badResponses.push(`${r.status()} ${r.url()}`);
    });
    // Start before the target so the advancing clock never pauses in the past.
    await page.clock.install({ time: TIME - 60_000 });
    await page.clock.pauseAt(TIME);
    if (initial)
      await context.addInitScript((items) => {
        for (const [key, value] of Object.entries(items))
          if (localStorage.getItem(key) === null)
            localStorage.setItem(key, value);
      }, initial);
    await page.goto(url);
    await page.locator("#next-goal-title").waitFor();
    try {
      assert.match(await page.title(), /拾荒航线/);
      assert.equal(page.url(), url);
      assert.equal(await page.evaluate(() => SalvageData.GAME_VERSION), D.GAME_VERSION);
      assert.ok(await page.locator("#main").innerText());
      await check(page, context);
      assert.deepEqual(errors, [], "runtime errors");
      assert.deepEqual(badResponses, [], "asset failures");
      assert.deepEqual(logs, [], "console warnings/errors");
      checks++;
      console.log(`ok ${checks} - ${name}`);
    } finally {
      await context.close();
    }
  }
  const read = (page) =>
    page.evaluate((key) => JSON.parse(localStorage.getItem(key)), S.KEY);
  const reportText = async (page) => {
    const discovery = page.locator("#report .report-discovery");
    if (await discovery.count() && !(await discovery.evaluate((node) => node.open)))
      await discovery.locator("summary").click();
    return page.locator("#report").innerText();
  };
  const openArchiveRecord = async (page, selector) => {
    await openDetails(page, "#route-archive");
    const chapter = await page.locator(selector).evaluate((node) => node.closest(".archive-chapter").id);
    await (await revealSection(page.locator(`#route-archive .archive-nav [data-goal-focus="${chapter}"]`))).click();
  };
  // 原生 <dialog> 按 Esc 关闭后，close 事件排队触发（WebKit 下明显晚于按键返回），
  // 游戏在该事件里归还焦点。先等它完成再读取焦点；断言本身不变，只是不在事件之前读取。
  const focusAfterClose = async (page, id) => {
    await page.waitForFunction((want) => document.activeElement?.id === want, id, { timeout: 5000 }).catch(() => {});
    return page.evaluate(() => document.activeElement.id);
  };
  const openDetails = async (page, selector) => {
    if (!(await page.locator(selector).evaluate(node => node.open)))
      await (await revealSection(page.locator(`${selector} > summary`))).click();
  };
  try {
    await require("./helpers/quality-browser.cjs")({scenario,read,E,D,S,TIME,openDetails,fs,path,screenshotDir});
    await require("./helpers/continuation-browser.cjs")({scenario,read,E,D,S,TIME,openDetails,fs,path,screenshotDir});
    for(let routeIndex=0;routeIndex<D.VOYAGES.length;routeIndex++) {
      const def=D.VOYAGES[routeIndex],ending=D.ENDINGS[routeIndex];
      const fixture=E.sanitize(structuredClone(require('./fixtures/v316-earned.json')[ending.id]),TIME);
      E.configure(fixture,{enabled:false,research:false,dispatch:false});
      for(const c of D.SECTORS) while(E.surveyCount(fixture,c.id)<3) {E.startSurvey(fixture,c.id,'safe',E.surveyCount(fixture,c.id));E.advance(fixture,fixture.lastAt+fixture.atlas.active.seconds*1000);E.claimSurvey(fixture,fixture.atlas.active.token);}
      for(const id of [...fixture.equipped]) E.equip(fixture,id);E.equip(fixture,'medbay');E.saveLoadout(fixture,'production');E.equip(fixture,'medbay');E.equip(fixture,'nav');E.equip(fixture,'scanner');E.saveLoadout(fixture,'voyage');fixture.lastAt=TIME;
      await scenario(`v3.20 ${def.name}/${ending.title}: full earned voyage, formation switch, eight-hour absence, import and repeat`,{[S.KEY]:JSON.stringify(fixture)},async page=>{
        const closeBrief=async()=>{if(await page.locator('#dialog[open]').count()) await page.locator('#dialog-close').click();};
        const applyPreset=async id=>{
          const target=page.locator(`#loadouts [data-action="loadout-apply"][data-id="${id}"]`);
          if(await target.isDisabled()) {
            const current=await read(page);assert.deepEqual([...current.equipped].sort(),[...current.loadouts[id]].sort(),'disabled preset is already active');
            await page.locator(`#loadouts [data-action="loadout-apply"][data-id="${id==='production'?'voyage':'production'}"]`).click();
          }
          await target.click();const current=await read(page);assert.deepEqual(current.equipped,current.loadouts[id]);
        };
        await page.locator('#navigation [data-id="explore"]').click();
        assert.match(await page.locator(`#deep-route-${def.id}`).innerText(),/对比/);
        await (await revealSection(page.locator(`[data-action="deep-start"][data-id="${def.id}"]`))).click();
        for(let stage=0;stage<4;stage++) {
          await applyPreset(stage===2&&def.module==='medbay'?'production':'voyage');
          const choice=['secure','recover','investigate','secure'][stage],before=await read(page),preview=E.voyagePreview(before,def.id,choice);
          await page.locator(`[data-action="deep-dispatch"][data-id="${choice}"]`).click();
          const snapshot=(await read(page)).expeditions.active.leg;assert.equal(snapshot.seconds,preview.seconds);assert.equal(snapshot.dust,preview.dust);
          assert.equal((await read(page)).dust,before.dust-preview.dustCost);
          await applyPreset('production');
          assert.deepEqual((await read(page)).expeditions.active.leg,snapshot);
          await page.clock.runFor(1000);await page.reload();
          assert.deepEqual((await read(page)).expeditions.active.leg,snapshot);
          await page.locator('#navigation [data-id="explore"]').click();
          assert.ok(await page.locator('#mission-belt [data-action="mission"]').isDisabled());
          if(stage===1) {
            const beforeAbsence=await read(page);
            await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'));window.dispatchEvent(new Event('pagehide'));});
            await page.clock.fastForward(8*3600000);
            await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>false});window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));document.dispatchEvent(new Event('visibilitychange'));});
            const after=await read(page),expected=E.sanitize(beforeAbsence,beforeAbsence.lastAt);E.advance(expected,expected.lastAt+8*3600000,{offline:true});
            assert.equal(after.dust,expected.dust);assert.equal(after.clock-beforeAbsence.clock,28800);assert.equal(after.expeditions.active.stage,stage);assert.deepEqual(after.expeditions.active.leg,snapshot);
            assert.match(await page.locator('#dialog-body .return-ready').innerText(),/远航阶段报告已到达/);
          } else await page.clock.fastForward(snapshot.seconds*1000+1000);
          await closeBrief();
          await (await revealSection(page.locator('[data-action="deep-claim"]'))).click();assert.equal((await read(page)).expeditions.active.stage,stage+1);
          if(stage===0) {
            const checkpoint=await read(page);await page.locator('#settings-button').click();
            const [download]=await Promise.all([page.waitForEvent('download'),page.locator('[data-action="export"]').click()]);const text=fs.readFileSync(await download.path(),'utf8');
            await page.locator('#import-file').setInputFiles({name:'voyage.json',mimeType:'application/json',buffer:Buffer.from(text)});await page.locator('#confirm-import').click();
            assert.deepEqual((await read(page)).expeditions,checkpoint.expeditions);assert.equal((await read(page)).epilogue.ending,ending.id);
            await page.locator('#navigation [data-id="explore"]').click();
          }
        }
        for(const width of [1280,375]) {
          await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
          if(screenshotDir) await page.locator('#long-voyages').screenshot({path:path.join(screenshotDir,`v320-${def.id}-${width}.png`)});
        }
        const before=await read(page),reward=before.expeditions.active;
        await page.locator('[data-action="deep-finish"]').click();const done=await read(page);
        assert.equal(done.samples,before.samples+reward.samples+6);assert.equal(done.expeditions.completed[def.id],1);assert.equal(done.expeditions.records[0].legs.length,4);
        await page.reload();assert.deepEqual((await read(page)).expeditions,done.expeditions);
        await page.locator('#navigation [data-id="explore"]').click();
        await (await revealSection(page.locator(`[data-action="deep-start"][data-id="${def.id}"]`))).click();
        for(let stage=0;stage<4;stage++) {
          await page.locator('[data-action="deep-dispatch"][data-id="recover"]').click();const leg=(await read(page)).expeditions.active.leg;
          await page.clock.fastForward(leg.seconds*1000+1000);await closeBrief();await page.locator('[data-action="deep-claim"]').click();
        }
        const repeat=await read(page);await page.locator('[data-action="deep-finish"]').click();const twice=await read(page);
        assert.equal(twice.samples,repeat.samples+repeat.expeditions.active.samples);assert.equal(twice.expeditions.completed[def.id],2);assert.equal(twice.expeditions.records[0].firstBonus,0);
        assert.equal(twice.epilogue.ending,ending.id);assert.deepEqual(twice.lore,fixture.lore);assert.equal(new Set(twice.expeditions.collections).size,twice.expeditions.collections.length);
      });
    }
    for(const ending of D.ENDINGS) {
      const fixture=E.sanitize(structuredClone(require('./fixtures/v316-earned.json')[ending.id]),TIME);
      E.configure(fixture,{enabled:false,dispatch:false});fixture.lastAt=TIME;
      await scenario(`v3.19 ${ending.title}: live scheduling, real escrow, construction credit, alternate voyage and locked terms`,{[S.KEY]:JSON.stringify(fixture)},async page=>{
        await page.locator('#navigation [data-id="explore"]').click();
        for(const focus of D.HARBOR_FOCUSES) {
          await (await revealSection(page.locator(`[data-action="harbor-focus"][data-id="${focus.id}"]`))).click();
          await page.locator('[data-action="harbor-accept"]').first().click();
          const t=(await read(page)).management.active;
          await page.locator(`[data-action="harbor-focus"][data-id="${focus.id==='production'?'reception':'production'}"]`).click();
          assert.deepEqual((await read(page)).management.active,t);
          if(focus.id==='production') {
            await page.locator('[data-action="harbor-reserve"]').click();
            assert.ok((await read(page)).automation.reserve>=t.dustCost);
            await page.locator('#navigation [data-id="fleet"]').click();
            const s=await read(page),cost=E.buildingCost(s,'drone');
            if(cost>s.dust) await page.clock.runFor((E.incomeEta(s,cost-s.dust)+1)*1000);
            await page.locator('[data-buy-id="drone"]').click();
            assert.ok((await read(page)).management.active.plan.credit>0);
            await page.locator('#navigation [data-id="explore"]').click();
          } else if(focus.id==='reception') {
            await page.locator('[data-action="harbor-pack"]').click();
            const packed=(await read(page)).management.active;assert.equal(packed.plan.packedDust,t.dustCost);assert.equal(packed.plan.packedSamples,t.samplesCost);
            await page.reload();await page.locator('#navigation [data-id="explore"]').click();
            assert.deepEqual((await read(page)).management.active.plan,packed.plan);
          } else {
            await (await revealSection(page.locator('#mission-belt [data-action="mission"]'))).click();
            const m=(await read(page)).mission;assert.equal(m.harborOrder,t.serial);
            await page.clock.runFor(m.seconds*1000+1000);
            await page.locator('#report [data-action="claim"]').click();
            assert.equal((await read(page)).management.active.trips,1);
          }
          await page.clock.runFor((t.workSeconds+1)*1000);
          assert.match(await page.locator('#harbor-schedule').innerText(),/当前可用生产/);
          await (await revealSection(page.locator('[data-action="harbor-deliver"]'))).click();
          assert.equal((await read(page)).management.active,null);
        }
        for(const width of [1280,375]) {
          await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
          if(screenshotDir && ending.id==='city') await page.locator('#harbor-management').screenshot({path:path.join(screenshotDir,`v319-schedule-${width}.png`)});
        }
        const done=await read(page);assert.equal(done.management.stats.deliveries,3);assert.equal(done.epilogue.ending,ending.id);assert.deepEqual(done.lore,fixture.lore);
      });
    }
    for(const chain of D.SECTORS) {
      const fixture=structuredClone(require('./fixtures/v316-earned.json').city);
      E.configure(fixture,{enabled:false,dispatch:false}); fixture.lastAt=TIME;
      await scenario(`v3.18 ${chain.name}: three real investigations, phone map keyboard, in-transit refresh and export`,{[S.KEY]:JSON.stringify(fixture)},async page=>{
        await page.locator('#navigation [data-id="explore"]').click();
        await page.setViewportSize({width:375,height:900});
        const node=page.locator(`g[data-action="sector-select"][data-id="${chain.id}"]`).first();
        await node.focus();await page.keyboard.press('Enter');
        assert.equal((await read(page)).atlas.priority,chain.id);
        for(let i=0;i<3;i++) {
          await page.locator('[data-action="survey-start"][data-id="safe"]').click();
          const lock=(await read(page)).atlas.active;
          assert.equal(lock.node,i);
          await page.clock.runFor(1000);await page.reload();
          assert.deepEqual((await read(page)).atlas.active,lock);
          await page.locator('#navigation [data-id="explore"]').click();
          await page.clock.runFor(lock.seconds*1000);
          await page.locator('[data-action="survey-claim"]').click();
          assert.equal((await read(page)).atlas.nodes.filter(n=>n.chain===chain.id).length,i+1);
          assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
        }
        assert.match(await page.locator('#sector-atlas').innerText(),new RegExp(chain.collection));
        const before=await read(page);await page.reload();assert.deepEqual((await read(page)).atlas,before.atlas);
        assert.equal((await read(page)).epilogue.ending,'city');
        await page.locator('#settings-button').click();
        const [download]=await Promise.all([page.waitForEvent('download'),page.locator('[data-action="export"]').click()]);
        const exported=JSON.parse(fs.readFileSync(await download.path(),'utf8'));
        assert.deepEqual(exported.atlas,before.atlas);
        await page.locator('#dialog-close').click();
        await page.locator('#navigation [data-id="explore"]').click();
        if(screenshotDir && chain.id==='quiet') await page.locator('#sector-atlas').screenshot({path:path.join(screenshotDir,'v318-atlas-phone.png')});
      });
    }
    {
      const fixture = require('./helpers/v3-fixtures.cjs').completed('city', TIME);
      const event = require('./helpers/v3-fixtures.cjs').encounterReady('crate', TIME);
      fixture.encounters = event.encounters; fixture.lastAt = TIME - 3600000;
      await scenario('v3.17 arrival decisions, accurate next target, keyboard focus and quiet phone atlas', {[S.KEY]: JSON.stringify(fixture)}, async page => {
        assert.match(await page.locator('#dialog-body .return-ready').innerText(), /等待手动决定/);
        await page.locator('[data-action="return-next"]').click();
        assert.ok(await page.locator('#encounter-panel').isVisible());
        assert.equal(await page.evaluate(() => document.activeElement.id), 'encounter-panel');
        await page.locator('#encounter-panel [data-action="encounter"]').first().click();
        await page.clock.runFor(60000);
        assert.equal((await read(page)).encounters.pending, null);
        await page.locator('#navigation [data-id="home"]').click();
        await page.setViewportSize({width:375,height:900});
        assert.equal(await page.locator('.atlas-node.is-built circle').first().evaluate(n=>getComputedStyle(n).animationName), 'none');
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
        if(screenshotDir) await page.screenshot({path:path.join(screenshotDir,'v317-arrival-phone.png')});
        await page.reload();
        assert.equal((await read(page)).encounters.pending,null);
      });
    }

    {
      const fixture = require("./helpers/v3-fixtures.cjs").completed("city", TIME);
      fixture.equipped = ["battery", "solar"]; E.saveLoadout(fixture, "production");
      fixture.equipped = ["nav", "scanner"]; E.saveLoadout(fixture, "voyage"); fixture.lastAt = TIME;
      await scenario("v3.14 dispatch comparison and real quick loadout switch preserve the locked voyage", { [S.KEY]: JSON.stringify(fixture) }, async page => {
        await page.locator('#navigation [data-id="explore"]').click();
        const row = page.locator('#mission-supply-run');
        assert.match(await row.locator('.voyage-comparison').innerText(), /当前装备.*惯性导航仪/s);
        await row.locator('[data-action="loadout-quick"]').click();
        assert.deepEqual((await read(page)).equipped, ['battery', 'solar']);
        for (const width of [1280, 375]) {
          await page.setViewportSize({ width, height: 900 });
          assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
        }
        await row.locator('[data-action="mission"]').click();
        const snapshot = (await read(page)).mission;
        await (await revealSection(page.locator('#loadouts [data-action="loadout-apply"][data-id="voyage"]'))).click();
        assert.deepEqual((await read(page)).mission, snapshot);
        await page.reload(); assert.deepEqual((await read(page)).mission, snapshot);
      });
    }
    {
      const fixture = require("./helpers/v3-fixtures.cjs").completed("voyage", TIME); fixture.lastAt = TIME;
      await scenario("v3.15 live SVG facilities, keyboard details, resident arrivals and reduced motion", { [S.KEY]: JSON.stringify(fixture) }, async page => {
        for (const width of [1280, 375]) {
          await page.setViewportSize({ width, height: 900 });
          assert.equal(await page.locator('[data-facility="docking"]').getAttribute('data-built'), 'true');
          assert.equal(await page.locator('.atlas-regular-arrival path').count(), 1);
          assert.equal(await page.locator('.atlas-arrivals path').count(), 3);
          await page.locator('[data-port-node="relay"]').focus(); await page.keyboard.press('Enter');
          assert.match(await page.locator('#dialog-body').innerText(), /全舰队产量 ×1.05/);
          await page.locator('#dialog-close').click();
          assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
          if (screenshotDir) await page.locator('#starport-overview').screenshot({path:path.join(screenshotDir, `v3.15-port-${width}.png`)});
        }
        await page.emulateMedia({ reducedMotion: 'reduce' });
        assert.equal(await page.locator('[data-port-node="relay"] circle').evaluate(el => getComputedStyle(el).animationName), 'none');
        await page.reload(); assert.equal(await page.locator('.atlas-arrivals path').count(), 3);
      });
    }
    for (const ending of D.ENDINGS) {
      const fixture = require("./helpers/v3-fixtures.cjs").completed(ending.id, TIME);
      fixture.lastAt = TIME; fixture.run.dust = D.PRESTIGE_DUST;
      await scenario(`v3.16 ${ending.title}: four deliveries, both preparation paths, strategy, construction, atlas, export/import and jump`, { [S.KEY]: JSON.stringify(fixture) }, async page => {
        await page.locator('#navigation [data-id="explore"]').click();
        await (await revealSection(page.locator('#harbor-management [data-action="harbor-accept"][data-id="food"]'))).click();
        let state = await read(page); const task = structuredClone(state.management.active);
        assert.equal(task.id, 'food');
        await page.locator('#harbor-management [data-action="harbor-focus"][data-id="reception"]').click();
        assert.deepEqual((await read(page)).management.active, task);
        await (await revealSection(page.locator('#mission-garden [data-action="mission"]'))).click();
        state = await read(page); const seconds = state.mission.seconds;
        assert.equal(state.mission.harborOrder, task.serial);
        await page.clock.runFor(seconds * 1000);
        await page.reload();
        if (await page.locator('#dialog[open]').count()) await page.locator('#dialog-close').click();
        await page.locator('#navigation [data-id="explore"]').click();
        await page.locator('#report [data-action="claim"]').click();
        state = await read(page); assert.equal(state.management.active.trips, 1);
        const before = state.dust;
        await (await revealSection(page.locator('#harbor-management [data-action="harbor-deliver"]'))).click();
        state = await read(page); assert.equal(state.management.stats.deliveries, 1);
        assert.equal(state.dust, before - task.dustCost);
        assert.ok(state.management.collections.includes('need-food'));
        // Return to production terms for a second request and prepare it with passive production.
        await page.locator('#harbor-management [data-action="harbor-focus"][data-id="production"]').click();
        await page.locator('#harbor-management [data-action="harbor-accept"][data-id="repair"]').click();
        state = await read(page); const production = structuredClone(state.management.active);
        await page.clock.runFor((Math.max(production.workSeconds, Math.ceil(production.productionGoal / E.rawRate(state))) + 2) * 1000);
        await page.locator('#harbor-management [data-action="harbor-deliver"]').click();
        state = await read(page); assert.equal(state.management.stats.deliveries, 2);
        for (let extra = 0; extra < 2; extra++) {
          await page.locator('#harbor-management [data-action="harbor-accept"]').first().click();
          const current = await read(page), order = current.management.active;
          await page.clock.runFor((Math.max(order.workSeconds, Math.ceil(order.productionGoal / E.rawRate(current))) + 2) * 1000);
          await page.locator('#harbor-management [data-action="harbor-deliver"]').click();
        }
        assert.equal((await read(page)).management.stats.deliveries, 4);
        await openDetails(page,'.harbor-projects');
        await page.locator('#harbor-project-repair-dock [data-action="harbor-build"]').click();
        state = await read(page); assert.equal(state.management.projects['repair-dock'], 1);
        const progress = structuredClone(state.management);
        for (const width of [1280, 375]) {
          await page.setViewportSize({ width, height: 900 });
          await page.locator('#harbor-management').scrollIntoViewIfNeeded();
          assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
          if (screenshotDir && ending.id === 'city') await page.screenshot({path:path.join(screenshotDir,`v3.16-management-${width}.png`)});
        }
        await page.locator('#navigation [data-id="home"]').click();
        assert.equal(await page.locator('[data-facility="repair-dock"]').getAttribute('data-built'), 'true');
        if (screenshotDir && ending.id === 'city') {
          for (const width of [1280,375]) {
            await page.setViewportSize({width,height:900});
            await page.locator('#starport-overview').screenshot({path:path.join(screenshotDir,`v3.16-port-${width}.png`)});
          }
        }
        await page.reload(); assert.deepEqual((await read(page)).management, progress);
        await page.locator('#settings-button').click();
        const [download] = await Promise.all([page.waitForEvent('download'), page.locator('[data-action="export"]').click()]);
        const text = fs.readFileSync(await download.path(), 'utf8');
        await page.locator('#import-file').setInputFiles({ name:'harbor.json', mimeType:'application/json', buffer:Buffer.from(text) });
        assert.match(await page.locator('.restore-preview').innerText(), /经营交付/);
        await page.locator('#confirm-import').click();
        assert.deepEqual((await read(page)).management, progress);
        await page.locator('#navigation [data-id="jump"]').click();
        await page.locator('#main [data-action="jump"]').click(); await page.locator('[data-action="confirm-jump"]').click();
        state = await read(page); assert.deepEqual(state.management, progress);
        assert.equal(state.epilogue.ending, ending.id);
      });
    }
    await scenario("v3.16 fresh player completes the first scan, fleet, route, story and jump loop using only real controls", null, async page => {
      for (let i=0;i<30;i++) { await page.locator('[data-action="scan"]').click(); await page.clock.runFor(1000); }
      await page.locator('#main [data-action="nav"][data-id="fleet"]').click();
      await page.locator('[data-action="buy"][data-id="drone"]').click();
      await page.locator('[data-action="route"][data-id="explore"]').click();
      await page.locator('[data-action="mode"][data-id="10"]').click();
      let jumped = false;
      for(let step=0;step<144;step++) {
        await page.clock.runFor(15000);
        if(await page.locator('#dialog[open]').count()) await page.locator('#dialog-close').click();
        let state=await read(page);
        if(state.beacon.expiresAt > state.clock) {
          if(!(await page.locator('#navigation [data-id="home"]').isDisabled())) await page.locator('#navigation [data-id="home"]').click();
          if(await page.locator('[data-action="beacon"]').isVisible()) await page.locator('[data-action="beacon"]').click();
        }
        if(!(await page.locator('#navigation [data-id="fleet"]').isDisabled())) await page.locator('#navigation [data-id="fleet"]').click();
        state=await read(page);
        const research=D.RESEARCH.find(r=>!state.research.includes(r.id)&&state.run.dust>=r.unlock&&state.dust>=r.cost);
        if(research) await page.locator(`[data-action="research"][data-id="${research.id}"]`).click();
        else { const b=E.affordableBest(state); if(b) await page.locator(`[data-buy-id="${b.id}"]`).click(); }
        state=await read(page);
        if(state.result || (!state.mission && !state.lore.length && state.run.dust>=600)) {
          await page.locator('#navigation [data-id="explore"]').click();
          if(state.result) await page.locator('#report [data-action="claim"][data-id="repair"]').click();
          else await page.locator('#mission-wreck [data-action="mission"]').click();
        }
        state=await read(page);
        if(E.prestigeGain(state)&&!state.mission&&!state.result) {
          await page.locator('#navigation [data-id="jump"]').click();
          await page.locator('#main [data-action="jump"]').click(); await page.locator('[data-action="confirm-jump"]').click();
          jumped=true; break;
        }
      }
      assert.ok(jumped,'First loop reaches an actual confirmed jump within the player-model budget');
      const done=await read(page); assert.equal(done.rebirths,1); assert.ok(done.lore.length>0);
      assert.equal(done.automation.enabled,true);
      assert.ok(done.timing.events.report); assert.ok(done.timing.events.prestige);
    });
    {
      const fixture = require("./helpers/v3-fixtures.cjs").completed("city", TIME); fixture.lastAt=TIME;
      const lore=structuredClone(fixture.lore);
      fixture.equipped=['constructor','__proto__','battery'];
      fixture.lore.push({story:'constructor',choice:'x'},{story:'__proto__',choice:'x'});
      await scenario("v3.16 damaged identifier restore retains real equipment/story and renders exploration safely", { [S.KEY]: JSON.stringify(fixture) }, async page => {
        assert.equal(await page.locator('#dialog[open]').count(),0);
        await page.locator('#navigation [data-id="explore"]').click();
        await (await revealSection(page.locator('#harbor-management [data-action="harbor-focus"][data-id="reception"]'))).click();
        const clean=await read(page); assert.deepEqual(clean.equipped,['battery']); assert.deepEqual(clean.lore,lore);
        assert.deepEqual(clean.modules,fixture.modules); assert.equal(clean.epilogue.ending,'city');
        await page.reload(); assert.deepEqual((await read(page)).equipped,['battery']);
        await page.locator('#navigation [data-id="explore"]').click();
        await showExploreSection(page,'#harbor-management');
        assert.ok(await page.locator('#harbor-management').isVisible());
      });
    }
    for (const def of D.ENCOUNTERS) {
      const fixture = require("./helpers/v3-fixtures.cjs").encounterReady(def.id, TIME);
      fixture.lastAt = TIME; fixture.samples = 10;
      await scenario(`v3.13 ${def.name}: real choice, countdown, reload and immutable discovery record`, { [S.KEY]: JSON.stringify(fixture) }, async page => {
        await page.setViewportSize({ width: 375, height: 900 });
        await page.locator('#main [data-action="nav"][data-id="explore"]').first().click();
        const token = fixture.encounters.pending.token, choice = fixture.encounters.pending.choices[0];
        await page.locator('#encounter-panel [data-action="encounter"]').first().click();
        assert.equal((await read(page)).encounters.serial, token);
        await page.clock.runFor(choice.seconds * 1000 + 1000);
        await page.reload();
        const saved = await read(page);
        assert.equal(saved.encounters.pending, null);
        assert.equal(saved.encounters.history.length, 1);
        assert.equal(saved.encounters.history[0].choice, choice.id);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      });
    }
    await scenario("v3.12 automation retains live buttons, drafts and focus at desktop and phone widths", { [S.KEY]: JSON.stringify({ ...ready(), rebirths: 4, automation: { enabled: true, policy: "balanced", reserve: 0, research: false, dispatch: false } }) }, async page => {
      await page.locator('#navigation [data-id="fleet"]').click();
      for (const width of [1280, 375]) {
        await page.setViewportSize({ width, height: 900 });
        await page.locator('[data-config="reserve"]').fill("123");
        await page.evaluate(() => { window.retainedInput = document.activeElement; window.retainedBuy = document.querySelector('[data-buy-id="drone"]'); window.retainedLabel = window.retainedBuy.firstChild; });
        await page.clock.runFor(1500);
        assert.ok(await page.evaluate(() => retainedInput === document.activeElement && retainedInput.isConnected && retainedBuy.isConnected && retainedBuy === document.querySelector('[data-buy-id="drone"]')));
        assert.ok(await page.evaluate(() => retainedLabel.isConnected && retainedBuy.firstChild === retainedLabel), "automation keeps the live button label node");
        assert.equal(await page.locator('[data-config="reserve"]').inputValue(), "123");
        assert.equal(await page.locator('.current-goal').count(), 1);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      }
      const beforePurchase = Number.parseInt(await page.locator("#building-drone .building-stats > strong").innerText(), 10); // Live auto-buys may precede the five-second save.
      await page.locator('[data-buy-id="drone"]').click();
      assert.equal((await read(page)).buildings.drone, beforePurchase + 1);
      assert.ok(await page.evaluate(() => retainedLabel.isConnected && retainedBuy.firstChild === retainedLabel));
      assert.match(await page.locator('#toast').innerText(), /建造/);
    });
    await scenario("native dialog close keeps the newer keyboard reading focus", { [S.KEY]: JSON.stringify(ready()) }, async (page) => {
      const before = await read(page);
      await page.locator("#settings-button").click();
      const retained = await page.evaluate(() => new Promise((resolve) => {
        const dialog = document.querySelector("#dialog");
        const summary = document.querySelector('[data-details-key="home-awakening"] > summary');
        dialog.addEventListener("close", () => resolve(document.activeElement === summary), { once: true });
        dialog.close();
        summary.focus();
      }));
      assert.equal(retained, true);
      await page.keyboard.press("Enter");
      assert.ok(await page.locator('[data-details-key="home-awakening"] .scene-transcript').isVisible());
      assert.deepEqual(await read(page), before);
    });
    await scenario("settings shows this version's update notes, folded, as plain text", { [S.KEY]: JSON.stringify(ready()) }, async (page) => {
      const before = await read(page);
      await page.locator("#settings-button").click();
      const notes = page.locator("#dialog details.release-notes");
      assert.equal(await notes.count(), 1);
      assert.equal(await notes.evaluate((el) => el.open), false, "folded until opened");
      const summary = notes.locator("summary");
      assert.match(await summary.innerText(), new RegExp(`^${D.GAME_VERSION.replace(/\./g, "\\.")} 更新内容`));
      await summary.click();
      const items = await notes.locator("li").allInnerTexts();
      assert.deepEqual(items, [...D.RELEASE_NOTES.items]);
      assert.equal(await notes.locator("li *").count(), 0, "notes are text, not markup");
      assert.deepEqual(await read(page), before, "reading the notes never touches the save");
    });
    await scenario(
      "new save: readable goal, three initial controls, 1280/375 layout, scans and passive production",
      null,
      async (page) => {
        for (const width of [1280, 375]) {
          await page.setViewportSize({ width, height: 900 });
          const screen = await page.evaluate(() => {
            const title = document.querySelector("#next-goal-title");
            const controls = [
              ...document.querySelectorAll(
                "button:not(:disabled),a,input,select",
              ),
            ].filter((el) => {
              const r = el.getBoundingClientRect();
              return (
                r.width && r.height && r.top >= 0 && r.bottom <= innerHeight
              );
            });
            // 小拾 floats beside the game; it is counted on its own below.
            const helper = controls.filter((el) => el.closest("[data-helper]"));
            controls.splice(0, controls.length, ...controls.filter((el) => !helper.includes(el)));
            return {
              helper: helper.length,
              title: title.textContent.trim(),
              hidden: Boolean(title.closest("[hidden]")),
              laidOut: title.offsetParent !== null,
              overflow: document.documentElement.scrollWidth > innerWidth,
              controls: controls.length,
              tabs: document.querySelectorAll("#navigation button").length,
            };
          });
          assert.ok(screen.title);
          assert.equal(screen.hidden, false);
          assert.equal(screen.laidOut, true);
          assert.equal(screen.overflow, false);
          assert.ok(screen.controls <= 3, JSON.stringify(screen));
          assert.ok(screen.helper <= 2, `小拾 adds at most its drone and 收起: ${JSON.stringify(screen)}`);
          assert.equal(screen.tabs, 2);
          if (screenshotDir)
            await page.screenshot({
              path: path.join(
                screenshotDir,
                width === 1280 ? "desktop.png" : "mobile.png",
              ),
              fullPage: true,
            });
        }
        await page.setViewportSize({ width: 1280, height: 900 });
        await page.locator('#main [data-action="nav"][data-id="home"]').click();
        assert.equal(await page.evaluate(() => document.activeElement.id), 'scan-control');
        assert.equal(await page.locator('#main [data-buy-id="drone"]').count(), 0);
        for (let i = 0; i < 6; i++) {
          await page.locator('[data-action="scan"]').click();
          await page.clock.fastForward(1000);
        }
        assert.equal(await page.locator("#dust-value").innerText(), "12");
        await page
          .locator('#main [data-action="nav"][data-id="fleet"]')
          .click();
        await page.locator('[data-buy-id="drone"]').click();
        assert.equal((await read(page)).buildings.drone, 1);
        await page.locator('[data-action="route"][data-id="explore"]').click();
        assert.equal((await read(page)).run.route, "explore");
        await page.clock.fastForward(10000);
        assert.ok((await read(page)).dust > 0);
        await page.locator('#navigation [data-id="home"]').click();
        await page.clock.fastForward(29000);
        assert.ok(await page.locator('[data-action="beacon"]').isVisible());
        const beforeBeacon = (await read(page)).dust;
        await page.locator('[data-action="beacon"]').click();
        assert.ok((await read(page)).dust > beforeBeacon);
        assert.equal((await read(page)).beacon.expiresAt, 0);
        await page.locator("#settings-button").click();
        assert.ok(await page.locator("#dialog").isVisible());
        await page.keyboard.press("Escape");
        // WebKit can finish closing the native dialog a frame after Escape; wait for it, then check.
        await page.locator("#dialog").waitFor({ state: "hidden", timeout: 3000 }).catch(() => {});
        assert.equal(await page.locator("#dialog").isVisible(), false);
        assert.equal(await focusAfterClose(page, "settings-button"), "settings-button");
      },
    );
    await scenario(
      "safe exploration: report, story choice, permanent equipment, equipment slots and starport repair",
      { [S.KEY]: JSON.stringify(ready()) },
      async (page) => {
        await page.locator('#navigation [data-id="explore"]').click();
        await page.locator('[data-action="mission"][data-id="wreck"]').click();
        assert.equal((await read(page)).mission.id, "wreck");
        await page.clock.fastForward(90000);
        await page.locator('#dialog [data-action="return-next"]').click();
        assert.equal(
          await page.evaluate(() => document.activeElement.id),
          "report",
        );
        await page.locator('[data-action="claim"][data-id="repair"]').click();
        const saved = await read(page);
        assert.equal(saved.modules.medbay, 1);
        assert.equal(saved.lore[0].story, "hospital");
        assert.equal(saved.result, null);
        assert.ok(
          await page
            .locator("#main")
            .getByText("医疗舱电源", { exact: true })
            .isVisible(),
        );
        await page.locator('[data-action="equip"][data-id="medbay"]').click();
        assert.deepEqual((await read(page)).equipped, []);
        await page.locator('[data-action="equip"][data-id="medbay"]').click();
        assert.deepEqual((await read(page)).equipped, ["medbay"]);
        await page.locator('[data-action="mission"][data-id="echo"]').click();
        assert.equal((await read(page)).mission, null);
        await page.locator('#dialog [data-action="cancel"]').click();
        assert.equal((await read(page)).mission, null);
        await page.locator('[data-action="mission"][data-id="echo"]').click();
        await page.locator('[data-action="risk"]').click();
        assert.equal((await read(page)).mission.id, "echo");
        await page.clock.fastForward(30000);
        const beforeReload = (await read(page)).mission;
        await page.reload();
        assert.deepEqual((await read(page)).mission, beforeReload);
        await page.locator('#navigation [data-id="explore"]').click();
        await page.clock.fastForward(120000);
        await page.locator('#dialog [data-action="cancel"]').click();
        await page.locator('[data-action="claim"]').click();
        assert.equal((await read(page)).result, null);
        if (screenshotDir)
          await page.screenshot({
            path: path.join(screenshotDir, "exploration.png"),
            fullPage: true,
          });
      },
    );
    const veteran = ready();
    veteran.run.dust = D.PRESTIGE_DUST;
    veteran.modules.medbay = 2;
    veteran.equipped = ["medbay"];
    veteran.samples = 5;
    veteran.lore = [{ story: "hospital", choice: "repair" }];
    await scenario(
      "jump: preserved collection, first automation unlock and actual automatic purchases",
      { [S.KEY]: JSON.stringify(veteran) },
      async (page) => {
        await page.locator('#navigation [data-id="jump"]').click();
        await page.locator('[data-action="jump"]').click();
        await page.locator('[data-action="confirm-jump"]').click();
        const before = await read(page);
        assert.equal(before.rebirths, 1);
        assert.equal(before.cores, 4);
        assert.equal(before.buildings.drone, 1);
        assert.equal(before.modules.medbay, 2);
        assert.equal(before.lore.length, 1);
        assert.equal(before.samples, 5);
        assert.ok(await page.locator('[data-config="enabled"]').isChecked());
        await page.clock.fastForward(10000);
        assert.ok((await read(page)).buildings.drone > 1);
      },
    );
    const planner = ready();
    planner.rebirths = 3;
    planner.cores = planner.totalCores = 20;
    planner.samples = 20;
    planner.research = ["navigation"];
    await scenario(
      "budget, auto research controls, starport repair and new exploration unlock",
      { [S.KEY]: JSON.stringify(planner) },
      async (page) => {
        await page.locator('#navigation [data-id="fleet"]').click();
        await page.locator('[data-config="reserve"]').fill("20000");
        await page.locator('[data-config="reserve"]').press("Tab");
        await page.locator('[data-config="enabled"]').check();
        await page.locator('[data-config="research"]').check();
        const before = await read(page);
        await page.clock.fastForward(10000);
        const after = await read(page);
        assert.equal(after.automation.reserve, 20000);
        assert.deepEqual(after.buildings, before.buildings);
        assert.deepEqual(after.research, before.research);
        await page.locator('#navigation [data-id="explore"]').click();
        await page.locator('[data-action="port"]').click();
        assert.equal((await read(page)).starport, 1);
        assert.equal((await read(page)).cores, 20 - D.PORT[0].cores);
        assert.equal((await read(page)).samples, 20 - D.PORT[0].samples);
        assert.ok(
          await page
            .locator('[data-action="mission"][data-id="garden"]')
            .isVisible(),
        );
        await page.setViewportSize({ width: 375, height: 900 });
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth > innerWidth,
          ),
          false,
        );
      },
    );
    const old = {
      version: 31,
      dust: 12345.6,
      lifetimeDust: 80000,
      runDust: 20000,
      cores: 7,
      totalCores: 30,
      rebirths: 2,
      buildings: { drone: 13, sail: 4, lab: 20 },
      upgrades: ["gloves", "edge-case"],
      expedition: { active: { stage: 3 } },
      season: { unclaimed: [4] },
    };
    const oldText = JSON.stringify(old, null, 2);
    await scenario(
      "old record: migration retains source, unrecognized research, active expedition and unclaimed rewards",
      { [S.LEGACY_KEY]: oldText },
      async (page) => {
        await page.locator('#dialog [data-action="legacy"]').click();
        await page.locator("#confirm-legacy").click();
        const saved = await read(page);
        assert.equal(saved.dust, old.dust);
        assert.equal(saved.cores, old.cores);
        assert.equal(saved.buildings.drone, old.buildings.drone);
        assert.deepEqual(saved.legacyArchive, old);
        assert.equal(
          await page.evaluate((key) => localStorage.getItem(key), S.LEGACY_KEY),
          oldText,
        );
        assert.equal(
          await page.evaluate(
            (key) => localStorage.getItem(key),
            S.LEGACY_BACKUP,
          ),
          oldText,
        );
        const downloading = page.waitForEvent("download");
        await page.locator("#settings-button").click();
        await page.locator('[data-action="export"]').click();
        const download = await downloading;
        const exported = JSON.parse(
          fs.readFileSync(await download.path(), "utf8"),
        );
        assert.deepEqual(exported.legacyArchive, old);
      },
    );
    await scenario(
      "corrupt source: original survives autosave interval",
      { [S.KEY]: "{corrupt" },
      async (page) => {
        assert.ok(
          await page
            .locator("#dialog-title")
            .getByText("记录暂未能接续")
            .isVisible(),
        );
        await page.clock.fastForward(10000);
        assert.equal(
          await page.evaluate((key) => localStorage.getItem(key), S.KEY),
          "{corrupt",
        );
      },
    );
    const hostile = ready();
    hostile.journal = [
      { clock: 0, text: '<img src=x onerror="window.injected=true">' },
    ];
    await scenario(
      "imported narrative is text; full keyboard access to settings",
      { [S.KEY]: JSON.stringify(hostile) },
      async (page) => {
        assert.ok(
          (await page.locator(".journal").innerText()).includes("<img"),
        );
        assert.equal(await page.locator(".journal img").count(), 0);
        assert.equal(await page.evaluate(() => window.injected), undefined);
        await page.locator("#settings-button").focus();
        await page.keyboard.press("Enter");
        for (let i = 0; i < 12; i++) {
          await page.keyboard.press("Tab");
          assert.equal(
            await page.evaluate(() =>
              Boolean(document.activeElement.closest("dialog")),
            ),
            true,
          );
        }
        await page.keyboard.press("Escape");
        assert.equal(await focusAfterClose(page, "settings-button"), "settings-button");
      },
    );
    const extreme = ready();
    extreme.dust =
      extreme.lifetimeDust =
      extreme.totalCores =
      extreme.cores =
        1e100;
    await scenario(
      "large legacy-scale numbers remain readable without horizontal scroll",
      { [S.KEY]: JSON.stringify(extreme) },
      async (page) => {
        for (const width of [1280, 375]) {
          await page.setViewportSize({ width, height: 900 });
          assert.equal(
            await page.evaluate(
              () => document.documentElement.scrollWidth > innerWidth,
            ),
            false,
          );
        }
      },
    );
    const workshopSave = ready();
    delete workshopSave.timing; // An actual v3.0 record has no timing field.
    workshopSave.modules = { battery: 1, scanner: 1 };
    workshopSave.equipped = ["battery", "scanner"];
    workshopSave.samples = 60;
    workshopSave.lore = [
      { story: "hospital", choice: "preserve" },
      { story: "garden", choice: "scrap" },
    ];
    await scenario(
      "v3.0 workshop: craft missing story gear, upgrade both to level three, preserve choices and replace full equipment slots",
      { [S.KEY]: JSON.stringify(workshopSave) },
      async (page) => {
        await page.locator('#navigation [data-id="explore"]').click();
        await page.locator(".workshop summary").focus();
        await page.keyboard.press("Space");
        for (const id of ["medbay", "solar"]) {
          await page.locator(`[data-action="module"][data-id="${id}"]`).click();
          assert.equal((await read(page)).modules[id], 1);
          assert.deepEqual((await read(page)).equipped, ["battery", "scanner"]);
          assert.ok(
            await page.locator(".workshop").evaluate((el) => el.open),
            "crafting keeps the workshop open",
          );
          await page.locator(`[data-action="module"][data-id="${id}"]`).click();
          await page.locator(`[data-action="module"][data-id="${id}"]`).click();
          assert.equal((await read(page)).modules[id], 3);
          assert.equal(
            await page
              .locator(`[data-action="module"][data-id="${id}"]`)
              .count(),
            0,
          );
        }
        const saved = await read(page);
        assert.equal(saved.samples, 14);
        assert.deepEqual(saved.lore, workshopSave.lore);
        const before = E.productionRate(saved);
        await page.locator('[data-action="equip"][data-id="battery"]').click();
        await page.locator('[data-action="equip"][data-id="medbay"]').click();
        assert.ok(E.productionRate(await read(page)) > before);
        for (const width of [1280, 375]) {
          await page.setViewportSize({ width, height: 900 });
          assert.equal(
            await page.evaluate(
              () => document.documentElement.scrollWidth > innerWidth,
            ),
            false,
          );
          if (screenshotDir)
            await page.screenshot({
              path: path.join(screenshotDir, `workshop-${width}.png`),
              fullPage: true,
            });
        }
        await page.reload();
        assert.equal((await read(page)).modules.medbay, 3);
        assert.equal((await read(page)).modules.solar, 3);
        await page.locator("#settings-button").click();
        await page.locator(".timing-panel summary").click();
        assert.match(
          await page.locator(".timing-panel").innerText(),
          /历史用时不补写/,
        );
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth > innerWidth,
          ),
          false,
        );
      },
    );
    const forecast = ready();
    forecast.buildings = { drone: 9, sail: 24, forge: 2, relay: 0 };
    forecast.dust = 1000000;
    forecast.research = D.RESEARCH.map((r) => r.id);
    forecast.modules = { medbay: 3, solar: 2 };
    forecast.equipped = ["medbay", "solar"];
    forecast.totalCores = forecast.cores = 16;
    await scenario(
      "fleet forecasts: selected batch updates gains and payback; actual purchase crosses a milestone with the predicted production",
      { [S.KEY]: JSON.stringify(forecast) },
      async (page) => {
        await page.locator('#navigation [data-id="fleet"]').click();
        const gain = page.locator('[data-buy-effect="drone"]');
        const single = await gain.innerText();
        assert.match(single, /^增产 \+/);
        assert.match(
          await page.locator('[data-buy-payback="drone"]').innerText(),
          /^回本约 /,
        );
        await page.locator('[data-action="mode"][data-id="10"]').click();
        assert.notEqual(await gain.innerText(), single);
        assert.match(
          await page.locator('[data-buy-id="drone"]').innerText(),
          /×10/,
        );
        if (screenshotDir)
          await page.screenshot({
            path: path.join(screenshotDir, "fleet-forecast.png"),
            fullPage: true,
          });
        await page.locator('[data-action="mode"][data-id="1"]').click();
        assert.equal(await gain.innerText(), single);
        const expected = structuredClone(forecast);
        E.buy(expected, "drone");
        await page.locator('[data-buy-id="drone"]').click();
        const saved = await read(page);
        assert.equal(saved.buildings.drone, 10);
        assert.equal(E.productionRate(saved), E.productionRate(expected));
        for (const width of [1280, 375]) {
          await page.setViewportSize({ width, height: 900 });
          assert.equal(
            await page.evaluate(
              () => document.documentElement.scrollWidth > innerWidth,
            ),
            false,
          );
        }
      },
    );
    const reportFirst = ready();
    reportFirst.buildings.drone = 1;
    reportFirst.run.routeChosen = false;
    reportFirst.run.dust = 0;
    reportFirst.result = {
      id: "wreck",
      story: "hospital",
      succeeded: true,
      dust: 10,
      samples: 2,
      module: null,
    };
    await scenario(
      "report goal: outranks early construction and route choice; keyboard activation focuses the reachable report",
      { [S.KEY]: JSON.stringify(reportFirst) },
      async (page) => {
        assert.equal(
          await page.locator("#next-goal-title").innerText(),
          D.STORIES.hospital.title,
        );
        const button = page.locator('#main [data-goal-focus="report"]');
        await button.focus();
        await page.keyboard.press("Enter");
        assert.equal(
          await page.evaluate(() => document.activeElement.id),
          "report",
        );
        assert.ok(await page.locator("#report").isVisible());
        await page.locator('[data-action="claim"][data-id="preserve"]').click();
        assert.equal((await read(page)).result, null);
        assert.equal((await read(page)).lore[0].choice, "preserve");
        assert.equal(
          await page
            .locator('#navigation [data-id="home"]')
            .getAttribute("aria-current"),
          "page",
        );
        assert.match(
          await page.locator("#next-goal-title").innerText(),
          /航次的方向/,
        );
      },
    );
    const waiting = ready();
    waiting.dust = 0;
    waiting.research = ["laser"];
    waiting.lore = [{ story: "hospital", choice: "preserve" }];
    await scenario(
      "live ETA and local timing: income enables a purchase, research is recorded, and exported timing distinguishes offline from foreground",
      { [S.KEY]: JSON.stringify(waiting) },
      async (page) => {
        assert.match(await page.locator("[data-goal-eta]").innerText(), /约 /);
        await page.locator('#main [data-goal-focus="research-panels"]').click();
        assert.equal(
          await page.evaluate(() => document.activeElement.id),
          "research-panels",
        );
        assert.match(
          await page.locator('[data-buy-wait="drone"]').innerText(),
          /还需约 /,
        );
        await page.clock.runFor(5000);
        assert.equal(
          await page.locator('[data-buy-wait="drone"]').innerText(),
          "",
        );
        assert.equal(
          await page.locator('[data-buy-id="drone"]').isEnabled(),
          true,
        );
        await page
          .locator('[data-action="research"][data-id="panels"]')
          .click();
        const active = (await read(page)).timing;
        assert.equal(active.events.research.foregroundSeconds, 5);
        assert.equal(active.offlineSeconds, 0);
        await page.clock.fastForward(60000);
        assert.equal(
          await page.locator("#dialog-title").innerText(),
          "归航简报",
        );
        await page.locator('#dialog [data-action="cancel"]').click();
        await page.locator("#settings-button").click();
        await page.locator(".timing-panel summary").click();
        assert.equal(
          await page.locator('[data-timing-active="research"]').innerText(),
          "5 秒",
        );
        assert.match(
          await page.locator("[data-timing-total]").innerText(),
          /离线 1 分 0 秒/,
        );
        const downloading = page.waitForEvent("download");
        await page.locator('[data-action="export"]').click();
        const download = await downloading;
        const exported = JSON.parse(
          fs.readFileSync(await download.path(), "utf8"),
        );
        assert.equal(exported.timing.events.research.foregroundSeconds, 5);
        assert.equal(exported.timing.offlineSeconds, 60);
        await page.setViewportSize({ width: 375, height: 900 });
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth > innerWidth,
          ),
          false,
        );
        if (screenshotDir)
          await page.screenshot({
            path: path.join(screenshotDir, "local-timing.png"),
            fullPage: true,
          });
      },
    );
    const editing = ready();
    editing.rebirths = 2;
    editing.automation.enabled = true;
    await scenario(
      "automatic construction preserves an unfinished reserve input and its keyboard focus",
      { [S.KEY]: JSON.stringify(editing) },
      async (page) => {
        await page.locator('#navigation [data-id="fleet"]').click();
        const reserve = page.locator('[data-config="reserve"]');
        await reserve.fill("200");
        const before = Object.values((await read(page)).buildings).reduce(
          (a, b) => a + b,
          0,
        );
        await page.clock.runFor(2000);
        assert.equal(await reserve.inputValue(), "200");
        assert.equal(
          await page.evaluate(() => document.activeElement.dataset.config),
          "reserve",
        );
        await page.keyboard.type("00");
        await page.keyboard.press("Tab");
        const saved = await read(page);
        assert.equal(saved.automation.reserve, 20000);
        assert.ok(
          Object.values(saved.buildings).reduce((a, b) => a + b, 0) > before,
        );
      },
    );
    const returning = ready();
    returning.lastAt = TIME - 600000;
    returning.rebirths = 4;
    E.configure(returning, { enabled: true, research: true, dispatch: true });
    E.startMission(returning, "wreck");
    const expectedReturn = structuredClone(returning);
    E.advance(expectedReturn, TIME, { offline: true, report: true });
    await scenario(
      "return briefing: actual automation summary, mobile layout, direct report link and immediate reload without duplicate rewards",
      { [S.KEY]: JSON.stringify(returning) },
      async (page) => {
        assert.equal(
          await page.locator("#dialog-title").innerText(),
          "归航简报",
        );
        const body = await page.locator("#dialog-body").innerText();
        assert.match(body, /自动建造与研究支出/);
        assert.match(body, /星尘净变化/);
        assert.match(body, /聚焦扫描/);
        assert.match(body, /最后一盏手术灯/);
        const story = await page.locator("#dialog-body .return-story").innerText();
        assert.match(story, /\d+ (?:分|秒|小时)/);
        assert.doesNotMatch(story, /\{time\}|undefined|NaN/);
        assert.deepEqual(await read(page), expectedReturn);
        await page.setViewportSize({ width: 375, height: 900 });
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth > innerWidth,
          ),
          false,
        );
        if (screenshotDir)
          await page.screenshot({
            path: path.join(screenshotDir, "return-briefing.png"),
          });
        await page.locator('#dialog [data-action="return-next"]').click();
        assert.equal(
          await page.evaluate(() => document.activeElement.id),
          "report",
        );
        assert.deepEqual((await read(page)).lore, []);
        await page.locator('[data-action="claim"][data-id="repair"]').click();
        const claimed = await read(page);
        await page.reload();
        assert.equal(await page.locator("#dialog").isVisible(), false);
        assert.deepEqual(await read(page), claimed);
        assert.equal(claimed.lore.length, 1);
      },
    );
    const farVoyage = ready();
    farVoyage.starport = 3;
    farVoyage.rebirths = 4;
    farVoyage.cores = 12;
    farVoyage.totalCores = 28;
    farVoyage.samples = 100;
    farVoyage.modules = { medbay: 1 };
    farVoyage.equipped = ["medbay"];
    farVoyage.research = ["navigation"];
    farVoyage.lore = [
      { story: "hospital", choice: "repair" },
      { story: "garden", choice: "scrap" },
    ];
    farVoyage.run.choices = 2;
    farVoyage.run.dust = D.PRESTIGE_DUST;
    farVoyage.lifetimeDust = D.PRESTIGE_DUST;
    await scenario(
      "chapter two: three real voyages, old-choice follow-ups, prerequisite gear, long-voyage reload, permanent construction and jump preservation on desktop and phone",
      { [S.KEY]: JSON.stringify(farVoyage) },
      async (page) => {
        await page.locator('#main [data-goal-focus="mission-message"]').click();
        assert.equal(
          await page.evaluate(() => document.activeElement.id),
          "mission-message",
        );
        assert.equal(
          await page
            .locator('[data-action="mission"][data-id="seedbank"]')
            .isDisabled(),
          true,
        );
        assert.equal(
          await page
            .locator('[data-action="project"][data-id="relay"]')
            .isDisabled(),
          true,
        );
        if (screenshotDir)
          await page
            .locator(".chapter-map")
            .screenshot({ path: path.join(screenshotDir, "chapter-map.png") });
        const voyage = async (id, choice, text) => {
          await page
            .locator(`[data-action="mission"][data-id="${id}"]`)
            .click();
          const s = await read(page);
          assert.equal(s.mission.id, id);
          await page.clock.fastForward((s.mission.end - s.clock) * 1000);
          await page.locator('#dialog [data-action="return-next"]').click();
          assert.match(await reportText(page), text);
          await page
            .locator(`[data-action="claim"][data-id="${choice}"]`)
            .click();
        };
        await voyage("message", "public", /备用电源播出完整离港日志/);
        await page.locator('[data-action="project"][data-id="relay"]').click();
        assert.deepEqual((await read(page)).chapter, ["relay"]);
        await page.locator('#navigation [data-id="home"]').click();
        await page.locator('#main [data-goal-focus="module-nav"]').click();
        assert.equal(await page.locator(".workshop").getAttribute("open"), "");
        assert.equal(
          await page.evaluate(() => document.activeElement.id),
          "module-nav",
        );
        await page.locator('[data-action="module"][data-id="nav"]').click();
        await page.locator('[data-action="module"][data-id="nav"]').click();
        assert.equal((await read(page)).modules.nav, 2);
        assert.ok((await read(page)).equipped.includes("nav"));
        await page.setViewportSize({ width: 375, height: 900 });
        await voyage("seedbank", "seeds", /回收光照设备时留下的序号/);
        await page
          .locator('[data-action="project"][data-id="nursery"]')
          .click();
        assert.deepEqual((await read(page)).chapter, ["relay", "nursery"]);
        await page.locator('#navigation [data-id="home"]').click();
        await page.locator('#main [data-goal-focus="module-scanner"]').click();
        await page.locator('[data-action="module"][data-id="scanner"]').click();
        await page.locator('[data-action="module"][data-id="scanner"]').click();
        assert.equal(
          await page
            .locator('[data-action="equip"][data-id="scanner"]')
            .isDisabled(),
          true,
        );
        await page.locator('[data-action="equip"][data-id="medbay"]').click();
        await page.locator('[data-action="equip"][data-id="scanner"]').click();
        await page
          .locator('[data-action="mission"][data-id="horizon"]')
          .click();
        await page.clock.fastForward(5000);
        const underway = (await read(page)).mission;
        assert.ok(underway.seconds > 180);
        await page.reload();
        assert.deepEqual((await read(page)).mission, underway);
        await page.locator('#main [data-goal-focus="active-mission"]').click();
        const returning = await read(page);
        await page.clock.fastForward(
          (returning.mission.end - returning.clock) * 1000,
        );
        await page.locator('#dialog [data-action="return-next"]').click();
        assert.match(
          await reportText(page),
          /阿遥站在观测窗前/,
        );
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth > innerWidth,
          ),
          false,
        );
        await page.locator('[data-action="claim"][data-id="welcome"]').click();
        await page
          .locator('[data-action="project"][data-id="lighthouse"]')
          .click();
        const completed = await read(page);
        assert.deepEqual(completed.chapter, ["relay", "nursery", "lighthouse"]);
        assert.equal(completed.cores, 3);
        assert.equal(completed.totalCores, 28);
        assert.equal(completed.run.choices, 2);
        assert.equal(completed.lore.length, 5);
        assert.deepEqual(completed.lore.slice(0, 2), farVoyage.lore);
        assert.match(
          await page.locator(".chapter-complete").innerText(),
          /第二章「远航星图」完成/,
        );
        for (const width of [1280, 375]) {
          await page.setViewportSize({ width, height: 900 });
          assert.equal(
            await page.evaluate(
              () => document.documentElement.scrollWidth > innerWidth,
            ),
            false,
          );
          if (screenshotDir)
            await page.locator(".chapter-map").screenshot({
              path: path.join(screenshotDir, `chapter-complete-${width}.png`),
            });
        }
        await page.locator('#navigation [data-id="jump"]').click();
        await page.locator('[data-action="jump"]').click();
        await page.locator('[data-action="confirm-jump"]').click();
        const next = await read(page);
        assert.equal(next.rebirths, 5);
        assert.deepEqual(next.chapter, completed.chapter);
        assert.deepEqual(next.lore, completed.lore);
        assert.deepEqual(next.modules, completed.modules);
        await page.reload();
        assert.deepEqual((await read(page)).chapter, completed.chapter);
      },
    );
    const autoVoyage = ready();
    autoVoyage.rebirths = 4;
    autoVoyage.automation.dispatch = true;
    E.startMission(autoVoyage, "belt");
    await scenario(
      "automatic voyages can pause after the current return without cancelling it or losing its reward",
      { [S.KEY]: JSON.stringify(autoVoyage) },
      async (page) => {
        await page.locator('#navigation [data-id="explore"]').click();
        await page.locator('[data-action="dispatch-stop"]').click();
        const s = await read(page);
        assert.equal(s.automation.dispatch, false);
        assert.equal(s.mission.id, "belt");
        await page.clock.fastForward(120000);
        await page.locator('#dialog [data-action="return-next"]').click();
        assert.equal((await read(page)).result.id, "belt");
        await page.locator('[data-action="claim"]').click();
        await page.clock.runFor(1000);
        assert.equal((await read(page)).mission, null);
        assert.equal((await read(page)).samples, 2);
      },
    );
    const chapterThree = ready();
    chapterThree.rebirths = 4;
    chapterThree.starport = 3;
    chapterThree.chapter = ["relay", "nursery", "lighthouse"];
    chapterThree.modules = { nav: 2, scanner: 2 };
    chapterThree.equipped = ["nav", "scanner"];
    chapterThree.research = ["navigation"];
    chapterThree.samples = 30;
    chapterThree.run.choices = 2;
    chapterThree.lore = [
      { story: "hospital", choice: "preserve" },
      { story: "garden", choice: "repair" },
      { story: "relay", choice: "public" },
      { story: "nursery", choice: "seeds" },
      { story: "horizon", choice: "archive" },
    ];
    await scenario(
      "chapter three: actual preparation previews, saved plans, voyage reload, offline manual decisions, mobile convoy handoff, letters, archive rereading and persistent supply route",
      { [S.KEY]: JSON.stringify(chapterThree) },
      async (page) => {
        await page
          .locator('#main [data-goal-focus="mission-white-noise"]')
          .click();
        assert.equal(
          await page.evaluate(() => document.activeElement.id),
          "mission-white-noise",
        );
        assert.equal(
          await page.locator(".completed-sectors").getAttribute("open"),
          null,
        );
        assert.equal(
          await page
            .locator('[data-action="mission"][data-id="white-noise"]')
            .isDisabled(),
          true,
        );
        for (const plan of D.EXPEDITION_PLANS) {
          const p = E.missionPreview(chapterThree, "white-noise", plan.id);
          const option = page.locator(
            `[data-action="prepare"][data-id="${plan.id}"]`,
          );
          assert.match(
            await option.innerText(),
            new RegExp(`${p.samples} 样本`),
          );
          await option.click();
          assert.equal(await option.getAttribute("aria-pressed"), "true");
          assert.deepEqual((await read(page)).campaign.preparation, {
            id: "white-noise",
            plan: plan.id,
          });
        }
        if (screenshotDir)
          await page.locator(".campaign-panel").screenshot({
            path: path.join(screenshotDir, "white-noise-plans-desktop.png"),
          });
        await page.locator('[data-action="prepare"][data-id="supply"]').click();
        await page.reload();
        assert.equal((await read(page)).campaign.preparation.plan, "supply");
        await page
          .locator('#main [data-goal-focus="mission-white-noise"]')
          .click();
        assert.equal(
          await page
            .locator('[data-action="prepare"][data-id="supply"]')
            .getAttribute("aria-pressed"),
          "true",
        );
        await page
          .locator('[data-action="mission"][data-id="white-noise"]')
          .click();
        const preview = E.missionPreview(chapterThree, "white-noise", "supply");
        assert.equal((await read(page)).mission.seconds, preview.seconds);
        assert.equal((await read(page)).mission.diversion, preview.diversion);
        await page.clock.fastForward(5000);
        const underway = (await read(page)).mission;
        await page.reload();
        assert.deepEqual((await read(page)).mission, underway);
        await page.locator('#main [data-goal-focus="active-mission"]').click();
        const s = await read(page);
        await page.clock.fastForward((s.mission.end - s.clock) * 1000);
        await page.locator('#dialog [data-action="return-next"]').click();
        assert.match(
          await reportText(page),
          /先校验安全航线|优先校验安全航线/,
        );
        assert.match(await reportText(page), /等待稍长/);
        await page.locator('[data-action="claim"][data-id="share"]').click();
        await page.setViewportSize({ width: 375, height: 900 });
        await page
          .locator('[data-action="prepare"][data-id="calibrate"]')
          .click();
        await page.clock.runFor(3500);
        if (screenshotDir)
          await page.locator(".campaign-panel").screenshot({
            path: path.join(screenshotDir, "white-noise-plans-mobile.png"),
          });
        for (const [id, plan, choice, text] of [
          ["false-beacon", "calibrate", "aid", /两地公开的观测/],
          ["first-convoy", "relay", "letters", /收到应急供给/],
        ]) {
          await page
            .locator(`[data-action="prepare"][data-id="${plan}"]`)
            .click();
          await page
            .locator(`[data-action="mission"][data-id="${id}"]`)
            .click();
          const current = await read(page);
          await page.clock.fastForward(current.mission.seconds * 1000);
          await page.locator('#dialog [data-action="return-next"]').click();
          assert.match(await reportText(page), text);
          assert.equal(
            (await read(page)).campaign.completed.length,
            id === "false-beacon" ? 1 : 2,
          );
          assert.equal(
            await page.evaluate(
              () => document.documentElement.scrollWidth > innerWidth,
            ),
            false,
          );
          await page
            .locator(`[data-action="claim"][data-id="${choice}"]`)
            .click();
        }
        const completed = await read(page);
        assert.equal(completed.campaign.completed.length, 3);
        assert.equal(completed.lore.length, 8);
        assert.deepEqual(completed.lore.slice(0, 5), chapterThree.lore);
        assert.equal(completed.repeatId, "supply-run");
        assert.equal(
          await page
            .locator('[data-action="mission"][data-id="supply-run"]')
            .isEnabled(),
          true,
        );
        assert.match(
          await page.locator(".campaign-complete").textContent(),
          /第一支船队已经安全进港/,
        );
        await page.clock.runFor(3500);
        for (const width of [1280, 375]) {
          await page.setViewportSize({ width, height: 900 });
          assert.equal(
            await page.evaluate(
              () => document.documentElement.scrollWidth > innerWidth,
            ),
            false,
          );
          if (screenshotDir)
            await page.locator(".campaign-complete").screenshot({
              path: path.join(
                screenshotDir,
                `chapter-three-complete-${width}.png`,
              ),
            });
        }
        await page.locator('[data-focus="chapter-three"]').click();
        await page
          .locator('.campaign-complete [data-goal-focus="route-archive"]')
          .click();
        assert.equal(
          await page.locator("#route-archive").getAttribute("open"),
          "",
        );
        assert.match(
          await page.locator(".archive-current").innerText(),
          /第四章|第4章/,
        );
        await openArchiveRecord(page, '[data-focus="letter-receipt"]');
        await page.locator('[data-focus="letter-receipt"]').click();
        assert.match(
          await page.locator('[data-details-key="letter-receipt"]').innerText(),
          /平安讯息/,
        );
        await openArchiveRecord(page, '[data-focus="letter-handoff"]');
        await page.locator('[data-focus="letter-handoff"]').click();
        assert.match(
          await page.locator('[data-details-key="letter-handoff"]').innerText(),
          /下一班人知道怎么回家/,
        );
        await page.locator('[data-focus="story-observations"]').click();
        assert.match(
          await page
            .locator('[data-details-key="story-observations"]')
            .innerText(),
          /补给优先/,
        );
        assert.equal(
          await page.locator('#route-archive [data-action="claim"]').count(),
          0,
        );
        if (screenshotDir)
          await page
            .locator('[data-details-key="letter-handoff"]')
            .screenshot({
              path: path.join(screenshotDir, "qiyue-letter-mobile.png"),
            });
        assert.equal(
          (await read(page)).samples,
          completed.samples,
          "rereading never grants rewards",
        );
        assert.deepEqual((await read(page)).lore, completed.lore);
        await page.locator("#settings-button").click();
        const downloadPromise = page.waitForEvent("download");
        await page.locator('[data-action="export"]').click();
        const exported = JSON.parse(
          fs.readFileSync(await (await downloadPromise).path(), "utf8"),
        );
        assert.deepEqual(exported.campaign, completed.campaign);
        await page.keyboard.press("Escape");
        await page.locator("#settings-button").click();
        await page.locator("#import-file").setInputFiles({
          name: "third-chapter.json",
          mimeType: "application/json",
          buffer: Buffer.from(JSON.stringify(exported)),
        });
        assert.deepEqual((await read(page)).campaign, completed.campaign);
        assert.deepEqual((await read(page)).lore, completed.lore);
        await page.reload();
        assert.deepEqual((await read(page)).campaign, completed.campaign);
        await page.locator('#navigation [data-id="explore"]').click();
        await page
          .locator('[data-action="mission"][data-id="supply-run"]')
          .click();
        assert.equal((await read(page)).mission.id, "supply-run");
      },
    );
    const missingPrerequisite = structuredClone(chapterThree);
    missingPrerequisite.research = [];
    missingPrerequisite.modules.scanner = 1;
    missingPrerequisite.samples = 0;
    await scenario(
      "mobile current star map leads directly to research, samples and actual equipped gear; completed sectors remain folded",
      { [S.KEY]: JSON.stringify(missingPrerequisite) },
      async (page) => {
        await page.setViewportSize({ width: 375, height: 900 });
        await page.locator('#navigation [data-id="explore"]').click();
        await page
          .locator('.campaign-panel [data-goal-focus="research-navigation"]')
          .click();
        assert.equal(
          await page.evaluate(() => document.activeElement.id),
          "research-navigation",
        );
        await page
          .locator('[data-action="research"][data-id="navigation"]')
          .click();
        await page.locator('#navigation [data-id="explore"]').click();
        await page
          .locator('.campaign-panel [data-goal-focus="mission-belt"]')
          .click();
        assert.equal(
          await page.evaluate(() => document.activeElement.id),
          "mission-belt",
        );
        for (let i = 0; i < 2; i++) {
          await page.locator('[data-action="mission"][data-id="belt"]').click();
          const s = await read(page);
          await page.clock.fastForward(s.mission.seconds * 1000);
          await page.locator('#dialog [data-action="return-next"]').click();
          await page.locator('[data-action="claim"]').click();
        }
        await page
          .locator('.campaign-panel [data-goal-focus="module-scanner"]')
          .click();
        assert.equal(
          await page.evaluate(() => document.activeElement.id),
          "module-scanner",
        );
        await page.locator('[data-action="module"][data-id="scanner"]').click();
        assert.equal((await read(page)).modules.scanner, 2);
        assert.equal(
          await page.locator(".completed-sectors").getAttribute("open"),
          null,
        );
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth > innerWidth,
          ),
          false,
        );
        await page.locator('[data-focus="completed-sectors"]').click();
        assert.equal(
          await page.locator(".completed-sectors .sector").count(),
          3,
        );
        await page
          .locator('[data-action="mission"][data-id="message"]')
          .click();
        assert.equal((await read(page)).mission.id, "message");
      },
    );
    const chapterFour = structuredClone(chapterThree);
    for (const m of D.MISSIONS.filter((m) => m.campaign)) {
      E.prepareMission(chapterFour, m.id, "relay");
      E.startMission(chapterFour, m.id);
      E.advance(
        chapterFour,
        chapterFour.lastAt + chapterFour.mission.seconds * 1000,
      );
      E.claimMission(chapterFour, D.STORIES[m.story].choices[0].id);
    }
    chapterFour.lastAt = TIME;
    chapterFour.run.dust = D.PRESTIGE_DUST;
    // These two optional fields were absent in the published v3.3 save format.
    delete chapterFour.council;
    delete chapterFour.loadouts;
    const noOverflow = async (page) =>
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        ),
        false,
      );
    for (const focus of D.PORT_FOCUSES) {
      await scenario(
        `chapter four ${focus.name}: old v3.3 save, meeting, deliberate construction, real voyage metrics, mid-voyage gear/reload, safe offline report, archives and jump`,
        { [S.KEY]: JSON.stringify(chapterFour) },
        async (page) => {
          const loaded = await read(page);
          for (const key of [
            "dust",
            "cores",
            "samples",
            "buildings",
            "research",
            "modules",
            "lore",
            "campaign",
          ])
            assert.deepEqual(loaded[key], chapterFour[key]);
          await page
            .locator('#main [data-goal-focus="mission-port-council"]')
            .click();
          assert.equal(
            await page.locator(".campaign-complete").getAttribute("open"),
            null,
          );
          assert.ok(await page.locator(".council-panel").isVisible());
          await page
            .locator('[data-action="prepare"][data-id="relay"]')
            .click();
          await page
            .locator('[data-action="mission"][data-id="port-council"]')
            .click();
          let current = await read(page);
          await page.clock.fastForward(current.mission.seconds * 1000);
          await page.locator('#dialog [data-action="return-next"]').click();
          assert.match(
            await reportText(page),
            /禾继续照顾伤员/,
          );
          await page
            .locator('[data-action="claim"][data-id="capacity"]')
            .click();
          await page.clock.runFor(3500);
          for (const width of [1280, 375]) {
            await page.setViewportSize({ width, height: 900 });
            await noOverflow(page);
            await showExploreSection(page, "#port-focus");
            assert.ok(await page.locator("#port-focus").isVisible());
            if (screenshotDir && focus.id === "reception")
              await page.locator(".council-panel").screenshot({
                path: path.join(screenshotDir, `port-directions-${width}.png`),
              });
          }
          const beforeBuild = await read(page);
          await page
            .locator(`[data-action="port-focus"][data-id="${focus.id}"]`)
            .click();
          assert.match(
            await page.locator("#dialog-body").innerText(),
            /不能重新选择/,
          );
          await page.keyboard.press("Escape");
          assert.deepEqual((await read(page)).council, beforeBuild.council);
          assert.equal((await read(page)).samples, beforeBuild.samples);
          await page
            .locator(`[data-action="port-focus"][data-id="${focus.id}"]`)
            .click();
          await page
            .locator(
              `[data-action="confirm-port-focus"][data-id="${focus.id}"]`,
            )
            .click();
          assert.equal((await read(page)).samples, beforeBuild.samples - 18);
          assert.equal((await read(page)).council.priority, focus.id);
          assert.equal(
            await page.locator('[data-action="port-focus"]').count(),
            0,
          );
          current = await read(page);
          const preview = E.missionPreview(
            current,
            "old-observatory",
            "supply",
          );
          const preparation = page.locator(
            '[data-action="prepare"][data-id="supply"]',
          );
          assert.match(
            await preparation.innerText(),
            new RegExp(`${preview.samples} 样本`),
          );
          assert.match(
            await preparation.innerText(),
            new RegExp(`分流 ${Math.round(preview.diversion * 1000) / 10}%`),
          );
          await preparation.click();
          const saved = (await read(page)).council;
          await page.reload();
          assert.deepEqual((await read(page)).council, saved);
          await page
            .locator('#main [data-goal-focus="mission-old-observatory"]')
            .click();
          await page
            .locator('[data-action="mission"][data-id="old-observatory"]')
            .click();
          const launched = (await read(page)).mission;
          for (const key of ["seconds", "diversion", "dust", "samples"])
            assert.equal(launched[key], preview[key]);
          await page.locator('[data-action="equip"][data-id="nav"]').click();
          assert.deepEqual((await read(page)).mission, launched);
          await page.clock.fastForward(5000);
          await page.reload();
          assert.deepEqual((await read(page)).mission, launched);
          await page
            .locator('#main [data-goal-focus="active-mission"]')
            .click();
          current = await read(page);
          await page.clock.fastForward(
            (current.mission.end - current.clock) * 1000,
          );
          await page.locator('#dialog [data-action="return-next"]').click();
          assert.match(
            await reportText(page),
            /植物经历过的明暗/,
          );
          await page
            .locator('[data-action="claim"][data-id="crosscheck"]')
            .click();
          await page.locator('[data-action="equip"][data-id="nav"]').click();
          await page
            .locator('[data-action="prepare"][data-id="calibrate"]')
            .click();
          await page
            .locator('[data-action="mission"][data-id="shared-watch"]')
            .click();
          await page.clock.fastForward(8 * 3600 * 1000);
          await page.locator('#dialog [data-action="return-next"]').click();
          assert.equal((await read(page)).council.completed.length, 2);
          assert.match(
            await reportText(page),
            /把自己的名字写进第一班/,
          );
          await noOverflow(page);
          await page
            .locator('[data-action="claim"][data-id="joint-watch"]')
            .click();
          const completed = await read(page);
          assert.equal(completed.council.completed.length, 3);
          assert.equal(completed.lore.length, 11);
          assert.deepEqual(completed.lore.slice(0, 8), chapterFour.lore);
          assert.equal(
            await page.locator(".council-complete").getAttribute("open"),
            null,
          );
          assert.ok(await page.locator(".rescue-panel").isVisible());
          await page.locator('[data-focus="chapter-four"]').click();
          assert.match(
            await page.locator(".council-complete").innerText(),
            /离线不会导致剧情失败/,
          );
          for (const width of [1280, 375]) {
            await page.setViewportSize({ width, height: 900 });
            await noOverflow(page);
            if (screenshotDir && focus.id === "reception")
              await page.locator(".council-complete").screenshot({
                path: path.join(
                  screenshotDir,
                  `chapter-four-complete-${width}.png`,
                ),
              });
          }
          await page
            .locator('.council-panel [data-goal-focus="route-archive"]')
            .click();
          assert.match(
            await page.locator(".archive-current").innerText(),
            /第5章/,
          );
          await openArchiveRecord(page, '[data-focus="letter-next-watch"]');
        await page.locator('[data-focus="letter-next-watch"]').click();
          assert.match(
            await page
              .locator('[data-details-key="letter-next-watch"]')
              .innerText(),
            /等待不算失败/,
          );
          await page.locator('[data-focus="story-tide-record"]').click();
          assert.match(
            await page
              .locator('[data-details-key="story-tide-record"]')
              .innerText(),
            new RegExp(focus.text),
          );
          assert.equal((await read(page)).samples, completed.samples);
          await page.locator('#navigation [data-id="jump"]').click();
          await page.locator('[data-action="jump"]').click();
          await page.locator('[data-action="confirm-jump"]').click();
          assert.deepEqual((await read(page)).council, completed.council);
          await page.reload();
          assert.deepEqual((await read(page)).council, completed.council);
          assert.deepEqual((await read(page)).lore, completed.lore);
        },
      );
    }
    const presetSave = structuredClone(chapterThree);
    presetSave.modules.battery = 2;
    presetSave.modules.medbay = 2;
    presetSave.samples = 60;
    await scenario(
      "saved equipment presets: real production/voyage comparison, one-click two-slot replacement, active snapshot preservation, reload, upgrades and export/import",
      { [S.KEY]: JSON.stringify(presetSave) },
      async (page) => {
        await page.locator('#navigation [data-id="explore"]').click();
        await (await revealSection(page
          .locator('[data-action="loadout-save"][data-id="voyage"]'))).click();
        await (await revealSection(page.locator('[data-action="equip"][data-id="nav"]'))).click();
        await page.locator('[data-action="equip"][data-id="scanner"]').click();
        await page.locator('[data-action="equip"][data-id="battery"]').click();
        await page.locator('[data-action="equip"][data-id="medbay"]').click();
        await (await revealSection(page
          .locator('[data-action="loadout-save"][data-id="production"]'))).click();
        const production = await read(page);
        assert.deepEqual(production.loadouts.production, ["battery", "medbay"]);
        assert.deepEqual(production.loadouts.voyage, ["nav", "scanner"]);
        assert.equal(production.equipped.length, 2);
        await page.clock.runFor(3500);
        for (const width of [1280, 375]) {
          await page.setViewportSize({ width, height: 900 });
          await noOverflow(page);
          assert.ok(await page.locator("#loadouts").isVisible());
          if (screenshotDir)
            await page.locator("#loadouts").screenshot({
              path: path.join(screenshotDir, `equipment-presets-${width}.png`),
            });
        }
        await page
          .locator('[data-action="loadout-apply"][data-id="voyage"]')
          .click();
        assert.deepEqual((await read(page)).equipped, ["nav", "scanner"]);
        assert.equal(
          E.rawRate(await read(page)),
          E.loadoutPreview(production, "voyage", "white-noise").rate,
        );
        await (await revealSection(page.locator('[data-action="prepare"][data-id="supply"]'))).click();
        await page
          .locator('[data-action="mission"][data-id="white-noise"]')
          .click();
        const launched = (await read(page)).mission;
        await (await revealSection(page
          .locator('[data-action="loadout-apply"][data-id="production"]'))).click();
        assert.deepEqual((await read(page)).mission, launched);
        assert.deepEqual((await read(page)).equipped, ["battery", "medbay"]);
        await page.reload();
        assert.deepEqual((await read(page)).loadouts, production.loadouts);
        assert.deepEqual((await read(page)).mission, launched);
        await page.locator('#main [data-goal-focus="active-mission"]').click();
        await page.locator('[data-action="module"][data-id="nav"]').click();
        assert.equal((await read(page)).modules.nav, 3);
        await (await revealSection(page
          .locator('[data-action="loadout-apply"][data-id="voyage"]'))).click();
        assert.deepEqual((await read(page)).mission, launched);
        assert.deepEqual((await read(page)).equipped, ["nav", "scanner"]);
        const saved = await read(page);
        await page.locator("#settings-button").click();
        const downloadPromise = page.waitForEvent("download");
        await page.locator('[data-action="export"]').click();
        const exported = JSON.parse(
          fs.readFileSync(await (await downloadPromise).path(), "utf8"),
        );
        assert.deepEqual(exported.loadouts, saved.loadouts);
        assert.deepEqual(exported.mission, launched);
        await page.keyboard.press("Escape");
        await page.locator("#settings-button").click();
        await page.locator("#import-file").setInputFiles({
          name: "fourth-chapter-presets.json",
          mimeType: "application/json",
          buffer: Buffer.from(JSON.stringify(exported)),
        });
        await page.locator("#confirm-import").click();
        assert.deepEqual((await read(page)).loadouts, saved.loadouts);
        assert.deepEqual((await read(page)).mission, launched);
      },
    );
    function rescueReady(focus = "reception") {
      const s = E.sanitize(structuredClone(chapterFour), TIME);
      const finish = (id) => {
        assert.ok(E.prepareMission(s, id, "relay"));
        assert.ok(E.startMission(s, id));
        E.advance(s, s.lastAt + s.mission.seconds * 1000);
        assert.ok(E.claimMission(s, D.STORIES[s.result.story].choices[0].id));
      };
      finish("port-council");
      assert.ok(E.buildPortFocus(s, focus));
      finish("old-observatory");
      finish("shared-watch");
      s.lastAt = TIME;
      s.beacon.expiresAt = 0;
      return s;
    }
    for (const [index, focus] of D.PORT_FOCUSES.entries()) {
      const initial = rescueReady(focus.id),
        energy = D.RESCUE_ENERGY[index];
      delete initial.rescue; // Published v3.4 progress gets only optional empty rescue fields.
      await scenario(
        `chapter five ${focus.name}/${energy.name}: consent, backup waiting, gear snapshot, offline reports, protocol, archives, import and jump`,
        { [S.KEY]: JSON.stringify(initial) },
        async (page) => {
          const loaded = await read(page);
          for (const key of [
            "dust",
            "samples",
            "cores",
            "buildings",
            "research",
            "modules",
            "lore",
            "campaign",
            "council",
            "loadouts",
          ])
            assert.deepEqual(loaded[key], initial[key]);
          await page.locator('#main [data-goal-focus="rescue-energy"]').click();
          assert.equal(
            await page.locator(".campaign-complete[open]").count(),
            0,
          );
          assert.equal(await page.locator(".rescue-panel").count(), 1);
          for (const width of [1280, 375]) {
            await page.setViewportSize({ width, height: 900 });
            await noOverflow(page);
            if (screenshotDir && index === 0)
              await page.locator("#rescue-energy").screenshot({
                path: path.join(screenshotDir, `rescue-energy-${width}.png`),
              });
          }
          await page.clock.runFor(5000);
          const before = await read(page);
          await page
            .locator(`[data-action="rescue-energy"][data-id="${energy.id}"]`)
            .click();
          await noOverflow(page);
          await page.keyboard.press("Escape");
          assert.equal((await read(page)).rescue.energy, null);
          assert.equal((await read(page)).samples, before.samples);
          await page
            .locator(`[data-action="rescue-energy"][data-id="${energy.id}"]`)
            .click();
          await page
            .locator(
              `[data-action="confirm-rescue-energy"][data-id="${energy.id}"]`,
            )
            .click();
          assert.equal(
            (await read(page)).samples,
            before.samples - energy.samples,
          );
          const storyChoices = ["watch", "address", "water"];
          for (const [i, m] of D.RESCUE_MISSIONS.entries()) {
            if (m.requiresBackupBerth) {
              assert.ok(
                await page
                  .locator(`[data-action="mission"][data-id="${m.id}"]`)
                  .isDisabled(),
              );
              assert.ok(
                await page
                  .locator('[data-action="rescue-check"][data-id="captain"]')
                  .isDisabled(),
              );
              const waiting = (await read(page)).rescue;
              await page.clock.fastForward(8 * 3600 * 1000);
              await page.locator('#dialog [data-action="return-next"]').click();
              assert.deepEqual((await read(page)).rescue, waiting);
              assert.match(
                await page.locator("#rescue-berth").innerText(),
                /等待没有期限/,
              );
              await page.locator('[data-action="rescue-berth"]').click();
              assert.equal((await read(page)).rescue.berth, true);
            }
            assert.equal(
              (await read(page)).rescue.checks,
              null,
              "each convoy needs fresh consent",
            );
            await page
              .locator('[data-action="rescue-check"][data-id="captain"]')
              .click();
            assert.ok(
              await page
                .locator(`[data-action="mission"][data-id="${m.id}"]`)
                .isDisabled(),
            );
            assert.ok(
              await page
                .locator('[data-action="prepare"][data-id="relay"]')
                .isDisabled(),
            );
            await page.reload();
            assert.deepEqual((await read(page)).rescue.checks.confirmed, [
              "captain",
            ]);
            await page
              .locator('#main [data-goal-focus="rescue-checks"]')
              .click();
            assert.equal(
              await page.evaluate(() => document.activeElement.id),
              "rescue-checks",
            );
            await page
              .locator('[data-action="rescue-check"][data-id="observer"]')
              .click();
            await page
              .locator('[data-action="rescue-check"][data-id="berth"]')
              .click();
            const plan = D.EXPEDITION_PLANS[i];
            await page
              .locator(`[data-action="prepare"][data-id="${plan.id}"]`)
              .click();
            const prepared = await read(page),
              preview = E.missionPreview(prepared, m.id);
            assert.equal(prepared.rescue.preparation.plan, plan.id);
            for (const width of [1280, 375]) {
              await page.setViewportSize({ width, height: 900 });
              await noOverflow(page);
              if (screenshotDir && index === 0 && i === 1) {
                await page.locator("#rescue-berth").scrollIntoViewIfNeeded();
                await page.clock.runFor(3500);
                await page.screenshot({
                  path: path.join(screenshotDir, `backup-consent-${width}.png`),
                });
              }
            }
            await page
              .locator(`[data-action="mission"][data-id="${m.id}"]`)
              .click();
            const launched = (await read(page)).mission;
            for (const key of ["seconds", "samples", "dust", "diversion"])
              assert.equal(launched[key], preview[key]);
            assert.equal(launched.confirmations.length, 3);
            await page
              .locator(`[data-action="equip"][data-id="${m.equipment.id}"]`)
              .click();
            await page.locator('#navigation [data-id="home"]').click();
            assert.equal(
              await page.locator("#next-goal-title").innerText(),
              "等待当前航程归航",
            );
            await page.reload();
            assert.deepEqual((await read(page)).mission, launched);
            await page
              .locator('#main [data-goal-focus="active-mission"]')
              .click();
            await page.clock.fastForward(8 * 3600 * 1000);
            await page.locator('#dialog [data-action="return-next"]').click();
            assert.equal((await read(page)).rescue.completed.length, i);
            assert.equal((await read(page)).result.samples, launched.samples);
            assert.match(
              await reportText(page),
              new RegExp(D.STORIES[m.story].title),
            );
            await noOverflow(page);
            await page
              .locator(`[data-action="claim"][data-id="${storyChoices[i]}"]`)
              .click();
            assert.equal((await read(page)).rescue.completed.length, i + 1);
            assert.equal((await read(page)).result, null);
            await page
              .locator(`[data-action="equip"][data-id="${m.equipment.id}"]`)
              .click();
          }
          const rescued = await read(page);
          assert.equal(rescued.rescue.protocol, false);
          assert.match(
            await page.locator("#keeper-protocol").innerText(),
            /三队全部安全入港/,
          );
          await page.locator('[data-action="keeper-protocol"]').click();
          const completed = await read(page);
          assert.equal(completed.rescue.protocol, true);
          assert.equal(completed.samples, rescued.samples);
          assert.equal(
            await page.locator('[data-action="keeper-protocol"]').count(),
            0,
          );
          assert.ok(await page.locator(".epilogue-panel").isVisible());
          await page.locator('[data-focus="chapter-five"]').click();
          for (const width of [1280, 375]) {
            await page.setViewportSize({ width, height: 900 });
            await noOverflow(page);
            if (screenshotDir && index === 0)
              await page.locator("#keeper-protocol").screenshot({
                path: path.join(screenshotDir, `protocol-signed-${width}.png`),
              });
          }
          await page
            .locator('.rescue-panel [data-goal-focus="route-archive"]')
            .click();
          assert.match(
            await page.locator(".archive-current").innerText(),
            /第6章.*给未来一个地址/,
          );
          await openArchiveRecord(page, '[data-focus="letter-shared-protocol"]');
        await page.locator('[data-focus="letter-shared-protocol"]').click();
          assert.match(
            await page
              .locator('[data-details-key="letter-shared-protocol"]')
              .innerText(),
            /等待名单清空/,
          );
          assert.equal((await read(page)).samples, completed.samples);
          await page.locator("#settings-button").click();
          const downloaded = page.waitForEvent("download");
          await page.locator('[data-action="export"]').click();
          const download = await downloaded,
            source = await download.path(),
            exported = JSON.parse(fs.readFileSync(source, "utf8"));
          assert.deepEqual(exported.rescue, completed.rescue);
          await page.keyboard.press("Escape");
          await page.locator("#settings-button").click();
          await page.locator("#import-file").setInputFiles({
            name: "rescue-record.json",
            mimeType: "application/json",
            buffer: Buffer.from(JSON.stringify(exported)),
          });
          await page.locator("#confirm-import").click();
          assert.deepEqual((await read(page)).rescue, completed.rescue);
          await page.locator('#navigation [data-id="jump"]').click();
          await page.locator('[data-action="jump"]').click();
          await page.locator('[data-action="confirm-jump"]').click();
          await page.reload();
          assert.deepEqual((await read(page)).rescue, completed.rescue);
          assert.deepEqual((await read(page)).lore, completed.lore);
        },
      );
    }
    const scarce = rescueReady();
    scarce.samples = 0;
    scarce.buildings.drone = 1;
    await scenario(
      "rescue with no spare resources: paid options disabled, free rotation remains reachable, manual supply and safe waiting",
      { [S.KEY]: JSON.stringify(scarce) },
      async (page) => {
        await page.locator('#main [data-goal-focus="rescue-energy"]').click();
        assert.ok(
          await page
            .locator('[data-action="rescue-energy"][data-id="arrays"]')
            .isDisabled(),
        );
        assert.ok(
          await page
            .locator('[data-action="rescue-energy"][data-id="observatory"]')
            .isDisabled(),
        );
        assert.ok(
          await page
            .locator('[data-action="rescue-energy"][data-id="rotation"]')
            .isEnabled(),
        );
        await page.setViewportSize({ width: 375, height: 900 });
        await noOverflow(page);
        await page
          .locator('[data-action="rescue-energy"][data-id="rotation"]')
          .click();
        await page
          .locator('[data-action="confirm-rescue-energy"][data-id="rotation"]')
          .click();
        assert.equal((await read(page)).samples, 0);
        for (const c of D.RESCUE_CONFIRMATIONS)
          await page
            .locator(`[data-action="rescue-check"][data-id="${c.id}"]`)
            .click();
        await page.locator('[data-action="prepare"][data-id="relay"]').click();
        await page
          .locator('[data-action="mission"][data-id="convoy-relay"]')
          .click();
        assert.equal((await read(page)).mission.id, "convoy-relay");
        await noOverflow(page);
      },
    );
    function endingReady(focus, energy) {
      const s = rescueReady(focus);
      assert.ok(E.arrangeRescueEnergy(s, energy));
      for (const m of D.RESCUE_MISSIONS) {
        if (m.requiresBackupBerth) assert.ok(E.confirmBackupBerth(s));
        for (const c of D.RESCUE_CONFIRMATIONS)
          assert.ok(E.confirmRescue(s, m.id, c.id));
        assert.ok(E.prepareMission(s, m.id, "relay"));
        assert.ok(E.startMission(s, m.id));
        E.advance(s, s.lastAt + s.mission.seconds * 1000);
        assert.ok(E.claimMission(s, D.STORIES[m.story].choices[0].id));
      }
      assert.ok(E.adoptKeeperProtocol(s));
      s.samples = s.cores = s.dust = 0;
      s.lastAt = TIME;
      s.legacyArchive = {
        version: 31,
        expedition: { remaining: 55 },
        season: { unclaimed: ["reward"] },
      };
      return s;
    }
    for (const [index, focus] of D.PORT_FOCUSES.entries()) {
      for (const ending of D.ENDINGS) {
        const initial = endingReady(focus.id, D.RESCUE_ENERGY[index].id);
        delete initial.epilogue; // Published v3.5 save, not a constructed v3.6 ending record.
        await scenario(
          `chapter six ${focus.name}/${ending.title}: old save, zero cost, partial reload, preview/cancel, permanent ending, archives and free play`,
          { [S.KEY]: JSON.stringify(initial) },
          async (page) => {
            const before = await read(page);
            for (const key of [
              "dust",
              "cores",
              "samples",
              "buildings",
              "research",
              "rescue",
              "lore",
              "legacyArchive",
            ])
              assert.deepEqual(before[key], initial[key]);
            await page
              .locator('#main [data-goal-focus="epilogue-ayao"]')
              .click();
            assert.ok(await page.locator(".epilogue-panel").isVisible());
            assert.equal(
              await page
                .locator('[data-details-key="chapter-five"]')
                .getAttribute("open"),
              null,
            );
            assert.match(
              await page.locator("#epilogue-ayao").innerText(),
              /禾没有回来/,
            );
            assert.equal(
              await page
                .locator('[data-action="ending-preview"]:disabled')
                .count(),
              3,
            );
            await page
              .locator('[data-action="epilogue-confirm"][data-id="ayao"]')
              .click();
            assert.deepEqual((await read(page)).epilogue, {
              confirmed: ["ayao"],
              ending: null,
            });
            await page.reload();
            await page
              .locator('#main [data-goal-focus="epilogue-qiyue"]')
              .click();
            assert.deepEqual((await read(page)).epilogue.confirmed, ["ayao"]);
            await page
              .locator('[data-action="epilogue-confirm"][data-id="qiyue"]')
              .click();
            if (
              (await page.locator("#epilogue-wei").getAttribute("open")) ===
              null
            )
              await page.locator("#epilogue-wei summary").click();
            assert.match(
              await page.locator("#epilogue-wei").innerText(),
              /苇没有回来/,
            );
            await page
              .locator('[data-action="epilogue-confirm"][data-id="wei"]')
              .click();
            const handed = await read(page);
            assert.equal(handed.epilogue.ending, null);
            for (const key of [
              "dust",
              "cores",
              "samples",
              "buildings",
              "research",
              "rescue",
              "lore",
              "legacyArchive",
            ])
              assert.deepEqual(
                handed[key],
                initial[key],
                "handoffs never charge or re-award old resources",
              );
            assert.equal(
              await page
                .locator('[data-action="ending-preview"]:enabled')
                .count(),
              3,
            );
            for (const width of [1280, 375]) {
              await page.setViewportSize({ width, height: 900 });
              await noOverflow(page);
              await page
                .locator(`#ending-choices [data-id="${ending.id}"]`)
                .click();
              assert.match(
                await page.locator("dialog[open]").innerText(),
                new RegExp(ending.quote),
              );
              await noOverflow(page);
              assert.equal((await read(page)).epilogue.ending, null);
              await page.keyboard.press("Escape");
              assert.equal((await read(page)).epilogue.ending, null);
            }
            await page.reload();
            await page
              .locator('#main [data-goal-focus="ending-choices"]')
              .click();
            assert.equal((await read(page)).epilogue.ending, null);
            await page.setViewportSize({ width: 1280, height: 900 });
            if (screenshotDir && index === 0 && ending.id === "city") {
              await page.clock.runFor(5000);
              await page.locator("#ending-choices").screenshot({
                path: path.join(screenshotDir, "ending-choices-desktop.png"),
                animations: "disabled",
              });
            }
            const beforeEnding = await read(page);
            await page
              .locator(`#ending-choices [data-id="${ending.id}"]`)
              .click();
            await page
              .locator(`[data-action="confirm-ending"][data-id="${ending.id}"]`)
              .click();
            const finished = await read(page);
            assert.equal(finished.epilogue.ending, ending.id);
            for (const key of [
              "dust",
              "cores",
              "samples",
              "buildings",
              "research",
              "rescue",
              "lore",
              "legacyArchive",
            ])
              assert.deepEqual(finished[key], beforeEnding[key]);
            assert.match(
              await page.locator("#ending-record").innerText(),
              new RegExp(ending.quote),
            );
            for (const alternative of D.ENDINGS) {
              await page
                .locator(`#ending-choices [data-id="${alternative.id}"]`)
                .click();
              assert.equal(
                await page.locator('[data-action="confirm-ending"]').count(),
                0,
              );
              await page.keyboard.press("Escape");
              assert.deepEqual((await read(page)).epilogue, finished.epilogue);
            }
            await page.setViewportSize({ width: 375, height: 900 });
            await noOverflow(page);
            if (screenshotDir && index === 0 && ending.id === "city") {
              await page.clock.runFor(3500);
              await page.locator("#ending-record").screenshot({
                path: path.join(screenshotDir, "ending-city-mobile.png"),
                animations: "disabled",
              });
            }
            await page
              .locator('.ending-actions [data-goal-focus="route-archive"]')
              .click();
            assert.match(
              await page.locator(".archive-current").innerText(),
              new RegExp(`第6章.*主线完成.*${ending.title}`),
            );
            assert.equal(
              await page
                .locator('[data-details-key^="archive-handoff-"]')
                .count(),
              3,
            );
            assert.equal(
              await page.locator('[data-focus^="letter-future-"]').count(),
              3,
            );
            await openArchiveRecord(page, '[data-focus="letter-future-seed"]');
        await page.locator('[data-focus="letter-future-seed"]').click();
            assert.match(
              await page
                .locator('[data-details-key="letter-future-seed"]')
                .innerText(),
              /苇的种苗/,
            );
            assert.deepEqual((await read(page)).epilogue, finished.epilogue);
            await page.locator("#settings-button").click();
            const downloaded = page.waitForEvent("download");
            await page.locator('[data-action="export"]').click();
            const download = await downloaded;
            const exported = JSON.parse(
              fs.readFileSync(await download.path(), "utf8"),
            );
            assert.deepEqual(exported.epilogue, finished.epilogue);
            await page.keyboard.press("Escape");
            await page.locator("#settings-button").click();
            await page.locator("#import-file").setInputFiles({
              name: "ending-save.json",
              mimeType: "application/json",
              buffer: Buffer.from(JSON.stringify(exported)),
            });
            await page.locator("#confirm-import").click();
            assert.deepEqual((await read(page)).epilogue, finished.epilogue);
            await page.locator('#navigation [data-id="explore"]').click();
            await (await revealSection(page
              .locator('.ending-actions [data-goal-focus="mission-supply-run"]'))).click();
            await page
              .locator('[data-action="mission"][data-id="supply-run"]')
              .click();
            const active = await read(page);
            assert.equal(active.mission.id, "supply-run");
            await page.clock.fastForward(active.mission.seconds * 1000 + 5000);
            if (await page.locator("dialog[open]").count())
              await page.locator('[data-action="return-next"]').click();
            await page.locator('[data-action="claim"]').click();
            assert.ok((await read(page)).samples > 0);
            assert.deepEqual((await read(page)).epilogue, finished.epilogue);
            await page.locator('#navigation [data-id="jump"]').click();
            await page.locator('[data-action="jump"]').click();
            await page.locator('[data-action="confirm-jump"]').click();
            await page.reload();
            assert.deepEqual((await read(page)).epilogue, finished.epilogue);
            assert.deepEqual(
              (await read(page)).legacyArchive,
              initial.legacyArchive,
            );
            assert.ok(await page.locator("#next-goal-title").innerText());
          },
        );
      }
    }
    const automaticEpilogue = endingReady("ecology", "rotation");
    E.configure(automaticEpilogue, { dispatch: true });
    assert.ok(E.startMission(automaticEpilogue, "supply-run"));
    await scenario(
      "chapter six during automatic supply: active voyage survives handoff, eight-hour absence never selects ending, manual continuation still reachable",
      { [S.KEY]: JSON.stringify(automaticEpilogue) },
      async (page) => {
        await page.locator('#main [data-goal-focus="epilogue-ayao"]').click();
        const mission = (await read(page)).mission;
        await page
          .locator('[data-action="epilogue-confirm"][data-id="ayao"]')
          .click();
        assert.deepEqual((await read(page)).mission, mission);
        await page.clock.fastForward(D.OFFLINE_SECONDS * 1000);
        if (await page.locator("dialog[open]").count())
          await page.keyboard.press("Escape");
        const resumed = await read(page);
        assert.deepEqual(resumed.epilogue, {
          confirmed: ["ayao"],
          ending: null,
        });
        assert.ok(resumed.mission || resumed.result);
        await page.reload();
        assert.deepEqual((await read(page)).epilogue, resumed.epilogue);
        if (await page.locator("dialog[open]").count())
          await page.keyboard.press("Escape");
        const goal = page.locator('#main [data-action="nav"]').first();
        await goal.click();
        assert.ok(await page.locator(".epilogue-panel").isVisible());
        for (const h of D.EPILOGUE_HANDOFFS.filter((h) => h.id !== "ayao")) {
          const details = page.locator(`#epilogue-${h.id}`);
          if ((await details.getAttribute("open")) === null)
            await details.locator("summary").click();
          await page
            .locator(`[data-action="epilogue-confirm"][data-id="${h.id}"]`)
            .click();
        }
        const active = await read(page);
        await page.locator('#ending-choices [data-id="watch"]').click();
        await page.locator('[data-action="confirm-ending"]').focus();
        await page.keyboard.press("Enter");
        assert.equal((await read(page)).epilogue.ending, "watch");
        assert.deepEqual((await read(page)).mission, active.mission);
        const supplyFocus = active.result ? "report" : "active-mission";
        await page
          .locator(`.ending-actions [data-goal-focus="${supplyFocus}"]`)
          .click();
        assert.ok(await page.locator(`#${supplyFocus}`).isVisible());
        await noOverflow(page);
      },
    );
    for (let option = 0; option < 3; option++) {
      const initial = ready();
      initial.rebirths = 4;
      initial.cores = 30;
      initial.totalCores = 28;
      initial.samples = 100;
      initial.modules = { nav: 2, scanner: 2 };
      initial.equipped = ["nav", "scanner"];
      initial.research = ["navigation"];
      await scenario(
        `first two chapters dialogue path ${option + 1}: keyboard reading, distinct responses, direct archive focus, construction records, reload and unchanged rewards`,
        { [S.KEY]: JSON.stringify(initial) },
        async (page) => {
          const opening = page.locator('[data-details-key="home-awakening"]');
          const beforeOpening = await read(page);
          await opening.locator("summary").focus();
          await page.keyboard.press("Enter");
          assert.match(await opening.innerText(), /暂时只是一个名字/);
          assert.deepEqual(await read(page), beforeOpening);
          await page.locator('#navigation [data-id="explore"]').click();
          assert.equal(
            await page
              .locator('[data-details-key="archive-scene-port-lit"]')
              .count(),
            0,
          );
          assert.equal(await page.locator("#story-relay").count(), 0);
          for (const [mission, story] of [
            ["wreck", "hospital"],
            ["garden", "garden"],
            ...D.PROJECTS.map((p) => [p.mission, p.story]),
          ]) {
            const button = page.locator(
              `[data-action="mission"][data-id="${mission}"]`,
            );
            await (await revealSection(button)).click();
            const active = await read(page);
            assert.equal(active.mission.id, mission);
            await page.clock.fastForward(active.mission.seconds * 1000 + 5000);
            if (await page.locator("dialog[open]").count())
              await page.locator('[data-action="return-next"]').click();
            const pending = await read(page);
            const dialogue = page.locator(
              `#report [data-details-key="report-scene-${story}"]`,
            );
            assert.equal(await dialogue.getAttribute("open"), null);
            await dialogue.locator("summary").focus();
            await page.keyboard.press("Enter");
            assert.ok(await dialogue.locator(".scene-transcript").isVisible());
            const scene = E.storyScene(pending, story);
            for (const line of scene.lines)
              assert.ok((await dialogue.innerText()).includes(line.text));
            assert.equal(await dialogue.locator("h4").count(), 0);
            assert.deepEqual(await read(page), pending);
            for (const width of [1280, 375]) {
              await page.setViewportSize({ width, height: 900 });
              await noOverflow(page);
            }
            await page.setViewportSize({ width: 1280, height: 900 });
            if (screenshotDir && option === 1 && story === "hospital")
              await page.locator("#report").screenshot({
                path: path.join(screenshotDir, "dialogue-desktop.png"),
                animations: "disabled",
              });
            const choice = D.STORIES[story].choices[option];
            await page
              .locator(`[data-action="claim"][data-id="${choice.id}"]`)
              .click();
            const claimed = await read(page),
              response = E.storyScene(claimed, story);
            assert.equal(claimed.result, null);
            assert.equal(claimed.lore.at(-1).choice, choice.id);
            assert.equal(
              await page.locator('[data-action="claim"]').count(),
              0,
            );
            for (const line of response.response)
              assert.ok(
                (await page.locator(".scene-afterword").innerText()).includes(
                  line.text,
                ),
              );
            await page.locator('[data-action="scene-read"]').focus();
            await page.keyboard.press("Enter");
            assert.equal(
              await page.evaluate(() => document.activeElement.id),
              `story-${story}`,
            );
            const archiveEntry = page.locator(`#story-${story}`);
            assert.notEqual(await archiveEntry.getAttribute("open"), null);
            assert.ok(
              await archiveEntry
                .locator(".scene-transcript")
                .first()
                .isVisible(),
            );
            for (const line of response.response)
              assert.ok((await archiveEntry.innerText()).includes(line.text));
            assert.deepEqual(await read(page), claimed);
            await page.setViewportSize({ width: 375, height: 900 });
            await noOverflow(page);
            await (await revealSection(page.locator('[data-action="scene-dismiss"]'))).click();
            assert.deepEqual(await read(page), claimed);
            await page.reload();
            assert.deepEqual(await read(page), claimed);
            await page.locator('#navigation [data-id="explore"]').click();
            assert.equal(await page.locator(".scene-afterword").count(), 0);
            await openDetails(page, "#route-archive");
            await openArchiveRecord(page, `#story-${story}`);
            await openDetails(page, `#story-${story}`);
            assert.ok(
              (await page.locator(`#story-${story}`).innerText()).includes(
                response.response[0].text,
              ),
            );
            assert.deepEqual(await read(page), claimed);
            if (screenshotDir && option === 1 && story === "hospital")
              await page.locator(`#story-${story}`).screenshot({
                path: path.join(screenshotDir, "dialogue-mobile.png"),
                animations: "disabled",
              });
            if (story === "hospital") {
              for (const stage of D.PORT)
                await (await revealSection(page.locator('[data-action="port"]'))).click();
              assert.equal((await read(page)).starport, 3);
              assert.equal(
                await page
                  .locator('[data-details-key="archive-scene-port-lit"]')
                  .count(),
                1,
              );
            }
            const project = D.PROJECTS.find((p) => p.story === story);
            if (project) {
              assert.equal(
                await page
                  .locator(
                    `[data-details-key="archive-scene-${project.id}-built"]`,
                  )
                  .count(),
                0,
              );
              await (await revealSection(page
                .locator(`[data-action="project"][data-id="${project.id}"]`))).click();
              const built = await read(page);
              const record = page.locator(
                `[data-details-key="archive-scene-${project.id}-built"]`,
              );
              await openArchiveRecord(page, `[data-details-key="archive-scene-${project.id}-built"]`);
            await record.locator("summary").click();
              assert.ok(await record.locator(".scene-transcript").isVisible());
              assert.deepEqual(await read(page), built);
              await noOverflow(page);
            }
          }
          assert.equal((await read(page)).lore.length, 5);
          assert.equal((await read(page)).chapter.length, 3);
          await page.locator('#navigation [data-id="home"]').click();
          await page
            .locator('#main [data-goal-focus="mission-white-noise"]')
            .click();
          assert.equal(
            await page.evaluate(() => document.activeElement.id),
            "mission-white-noise",
          );
          assert.ok(
            await page
              .locator('[data-action="prepare"][data-mission="white-noise"]')
              .first()
              .isEnabled(),
          );
        },
      );
    }
    for (const [option, focus] of D.PORT_FOCUSES.entries()) {
      const initial = structuredClone(chapterThree);
      initial.samples = 100;
      initial.lore[0].choice = D.STORIES.hospital.choices[option].id;
      initial.lore[1].choice = D.STORIES.garden.choices[(option + 1) % 3].id;
      await scenario(
        `middle chapters ${focus.id}: actual plan echoes, six manual choices, keyboard dialogue, saved archive, permanent construction and rescue continuation`,
        { [S.KEY]: JSON.stringify(initial) },
        async (page) => {
          const missions = [
            ...D.MISSIONS.filter((m) => m.campaign),
            ...D.COUNCIL_MISSIONS,
          ];
          for (const [i, mission] of missions.entries()) {
            const home = page.locator('#navigation [data-id="home"]');
            if (await home.isEnabled()) await home.click();
            await page
              .locator(`#main [data-goal-focus="mission-${mission.id}"]`)
              .click();
            assert.equal(
              await page.locator(`#story-${mission.story}`).count(),
              0,
            );
            const plan = D.EXPEDITION_PLANS[(option + i) % 3];
            await page
              .locator(
                `[data-action="prepare"][data-mission="${mission.id}"][data-id="${plan.id}"]`,
              )
              .click();
            await page
              .locator(`[data-action="mission"][data-id="${mission.id}"]`)
              .click();
            const active = await read(page);
            assert.equal(active.mission.plan, plan.id);
            assert.equal(
              await page.locator(`#story-${mission.story}`).count(),
              0,
            );
            await page.clock.fastForward(active.mission.seconds * 1000 + 5000);
            if (await page.locator("dialog[open]").count())
              await page.locator('[data-action="return-next"]').click();
            const pending = await read(page),
              scene = E.storyScene(pending, mission.story);
            const dialogue = page.locator(
              `#report [data-details-key="report-scene-${mission.story}"]`,
            );
            assert.equal(await dialogue.getAttribute("open"), null);
            await dialogue.locator("summary").focus();
            await page.keyboard.press("Enter");
            assert.ok(await dialogue.locator(".scene-transcript").isVisible());
            assert.ok(
              (await dialogue.innerText()).includes(
                `${plan.name}：${plan.report}`,
              ),
            );
            for (const line of scene.lines)
              assert.ok((await dialogue.innerText()).includes(line.text));
            assert.equal(await dialogue.locator("h4").count(), 0);
            assert.deepEqual(await read(page), pending);
            for (const width of [1280, 375]) {
              await page.setViewportSize({ width, height: 900 });
              await noOverflow(page);
            }
            await page.setViewportSize({ width: 1280, height: 900 });
            if (
              screenshotDir &&
              option === 0 &&
              mission.story === "council-log"
            ) {
              await dialogue.evaluate((el) =>
                el.scrollIntoView({ block: "start" }),
              );
              await page.screenshot({
                path: path.join(screenshotDir, "middle-desktop.png"),
                animations: "disabled",
              });
            }
            const choice = D.STORIES[mission.story].choices[(option + i) % 3];
            await page
              .locator(`[data-action="claim"][data-id="${choice.id}"]`)
              .click();
            const claimed = await read(page),
              response = E.storyScene(claimed, mission.story);
            assert.equal(claimed.lore.at(-1).choice, choice.id);
            assert.equal(claimed.result, null);
            for (const line of response.response)
              assert.ok(
                (await page.locator(".scene-afterword").innerText()).includes(
                  line.text,
                ),
              );
            await page.locator('[data-action="scene-read"]').focus();
            await page.keyboard.press("Enter");
            assert.equal(
              await page.evaluate(() => document.activeElement.id),
              `story-${mission.story}`,
            );
            const entry = page.locator(`#story-${mission.story}`);
            assert.notEqual(await entry.getAttribute("open"), null);
            assert.ok(
              await entry.locator(".scene-transcript").first().isVisible(),
            );
            assert.ok(
              (await entry.innerText()).includes(
                `${plan.name}：${plan.report}`,
              ),
            );
            for (const line of response.response)
              assert.ok((await entry.innerText()).includes(line.text));
            assert.deepEqual(await read(page), claimed);
            if (mission.id === "port-council") {
              for (const p of D.PORT_FOCUSES)
                assert.equal(
                  await page
                    .locator(
                      `[data-details-key="archive-scene-port-${p.id}-built"]`,
                    )
                    .count(),
                  0,
                );
              await (await revealSection(page
                .locator(`[data-action="port-focus"][data-id="${focus.id}"]`))).click();
              await page
                .locator(
                  `[data-action="confirm-port-focus"][data-id="${focus.id}"]`,
                )
                .click();
              const built = await read(page);
              assert.equal(built.council.priority, focus.id);
              assert.equal(built.samples, claimed.samples - focus.samples);
              const construction = page.locator(
                `[data-details-key="archive-scene-port-${focus.id}-built"]`,
              );
              await openArchiveRecord(page, `[data-details-key="archive-scene-port-${focus.id}-built"]`);
            await construction.locator("summary").focus();
              await page.keyboard.press("Enter");
              assert.ok(
                await construction.locator(".scene-transcript").isVisible(),
              );
              for (const p of D.PORT_FOCUSES)
                assert.equal(
                  await page
                    .locator(
                      `[data-details-key="archive-scene-port-${p.id}-built"]`,
                    )
                    .count(),
                  p.id === focus.id ? 1 : 0,
                );
              assert.deepEqual(await read(page), built);
            }
            const saved = await read(page);
            await page.reload();
            assert.deepEqual(await read(page), saved);
            await page.locator('#navigation [data-id="explore"]').click();
            assert.equal(await page.locator(".scene-afterword").count(), 0);
            await openDetails(page, "#route-archive");
            await openArchiveRecord(page, `#story-${mission.story}`);
            await openDetails(page, `#story-${mission.story}`);
            const reread = page.locator(`#story-${mission.story}`);
            assert.ok(
              (await reread.innerText()).includes(response.response[0].text),
            );
            assert.ok(
              (await reread.innerText()).includes(
                `${plan.name}：${plan.report}`,
              ),
            );
            if (mission.requiresPortFocus)
              assert.ok(
                (await reread.innerText()).includes(
                  `${focus.name}：${focus.text}`,
                ),
              );
            assert.deepEqual(await read(page), saved);
            await page.setViewportSize({ width: 375, height: 900 });
            await noOverflow(page);
            if (
              screenshotDir &&
              option === 0 &&
              mission.story === "handoff-plan"
            ) {
              await reread.evaluate((el) =>
                el.scrollIntoView({ block: "start" }),
              );
              await page.screenshot({
                path: path.join(screenshotDir, "middle-mobile.png"),
                animations: "disabled",
              });
            }
            await page.setViewportSize({ width: 1280, height: 900 });
          }
          const completed = await read(page);
          assert.equal(completed.campaign.completed.length, 3);
          assert.equal(completed.council.completed.length, 3);
          assert.deepEqual(completed.rescue.completed, []);
          assert.equal(completed.rescue.protocol, false);
          await page.locator('#navigation [data-id="home"]').click();
          await page.locator('#main [data-goal-focus="rescue-energy"]').click();
          assert.equal(
            await page.evaluate(() => document.activeElement.id),
            "rescue-energy",
          );
          assert.ok(await page.locator(".rescue-panel").isVisible());
          assert.deepEqual(await read(page), completed);
          await noOverflow(page);
        },
      );
    }
    for (const [index, focus] of D.PORT_FOCUSES.entries()) {
      const energy = D.RESCUE_ENERGY[index];
      await scenario(`rescue dialogue ${focus.name}/${energy.name}: live replies, actual plans, safe waiting, chapter navigation and read-only reload`, { [S.KEY]: JSON.stringify(rescueReady(focus.id)) }, async (page) => {
        await page.locator('#navigation [data-id="explore"]').click();
        assert.equal(await page.locator('[data-details-key="rescue-power-scene"]').count(), 0);
        await page.locator(`[data-action="rescue-energy"][data-id="${energy.id}"]`).click();
        await page.locator(`[data-action="confirm-rescue-energy"][data-id="${energy.id}"]`).click();
        await page.locator('[data-details-key="rescue-power-scene"] > summary').click();
        assert.ok((await page.locator('[data-details-key="rescue-power-scene"]').innerText()).includes(energy.name));
        for (const [i, m] of D.RESCUE_MISSIONS.entries()) {
          const plan = D.EXPEDITION_PLANS[(index + i) % 3], choice = D.STORIES[m.story].choices[index];
          await page.setViewportSize({ width: i ? 375 : 1280, height: 900 });
          assert.equal(await page.locator(`[data-details-key="report-scene-${m.story}"]`).count(), 0);
          if (m.requiresBackupBerth) {
            const waiting = (await read(page)).rescue;
            await page.clock.fastForward(8 * 3600 * 1000);
            await page.locator('#dialog [data-action="return-next"]').click();
            assert.deepEqual((await read(page)).rescue, waiting);
            await page.locator('[data-action="rescue-berth"]').click();
            const before = await read(page);
            await page.locator('[data-details-key="backup-berth-scene"] > summary').click();
            assert.ok(await page.locator('[data-details-key="backup-berth-scene"] .scene-transcript').isVisible());
            assert.deepEqual(await read(page), before);
          }
          for (const c of D.RESCUE_CONFIRMATIONS)
            await (await revealSection(page.locator(`[data-action="rescue-check"][data-id="${c.id}"]`))).click();
          await page.locator(`[data-action="prepare"][data-mission="${m.id}"][data-id="${plan.id}"]`).click();
          await page.locator(`[data-action="mission"][data-id="${m.id}"]`).click();
          const active = await read(page);
          assert.equal(active.mission.plan, plan.id);
          assert.equal(active.mission.energy, energy.id);
          await page.clock.fastForward(active.mission.seconds * 1000);
          await page.locator('#dialog [data-action="return-next"]').click();
          await page.locator("#report").waitFor();
          const pending = await read(page), expected = E.storyScene(pending, m.story);
          const summary = page.locator(`[data-details-key="report-scene-${m.story}"] > summary`);
          await summary.focus();
          await page.keyboard.press("Enter");
          assert.ok(await page.locator(`[data-details-key="report-scene-${m.story}"] .scene-transcript`).isVisible());
          const text = await page.locator(`#report`).innerText();
          for (const line of expected.lines) assert.ok(text.includes(line.text));
          assert.deepEqual(await read(page), pending);
          await noOverflow(page);
          if (screenshotDir && index === 1 && i === 2)
            await page.locator("#report").screenshot({ path: path.join(screenshotDir, "v3.9-rescue-mobile.png"), animations: "disabled" });
          await page.locator(`[data-action="claim"][data-id="${choice.id}"]`).click();
          const claimed = await read(page), response = E.storyScene(claimed, m.story);
          assert.equal(await page.locator(".scene-afterword").count(), 1);
          for (const line of response.response) assert.ok((await page.locator(".scene-afterword").innerText()).includes(line.text));
          await page.locator('[data-action="scene-read"]').click();
          assert.equal(await page.evaluate(() => document.activeElement.id), `story-${m.story}`);
          assert.ok(await page.locator(`#story-${m.story} .scene-transcript`).first().isVisible());
          assert.deepEqual(await read(page), claimed);
          await page.reload();
          assert.deepEqual(await read(page), claimed);
          await page.locator('#navigation [data-id="explore"]').click();
          await openDetails(page, "#route-archive");
          await openArchiveRecord(page, `#story-${m.story}`);
          await openDetails(page, `#story-${m.story}`);
          assert.ok((await page.locator(`#story-${m.story}`).innerText()).includes(plan.name));
          assert.ok((await page.locator(`#story-${m.story}`).innerText()).includes(energy.name));
          for (const line of response.response) assert.ok((await page.locator(`#story-${m.story}`).innerText()).includes(line.text));
          assert.deepEqual(await read(page), claimed);
        }
        assert.equal(await page.locator('[data-details-key="archive-scene-keeper-signed"]').count(), 0);
        const before = await read(page);
        await (await revealSection(page.locator('[data-details-key="keeper-scene"] > summary'))).click();
        assert.deepEqual(await read(page), before);
        assert.equal(before.rescue.protocol, false);
        await page.locator('[data-action="keeper-protocol"]').click();
        const signed = await read(page);
        assert.equal(signed.rescue.protocol, true);
        assert.deepEqual(signed.epilogue, { confirmed: [], ending: null });
        await openArchiveRecord(page, '[data-details-key="archive-scene-keeper-signed"]');
        await page.locator('[data-details-key="archive-scene-keeper-signed"] > summary').click();
        assert.ok(await page.locator('[data-details-key="archive-scene-keeper-signed"] .scene-transcript').isVisible());
        assert.deepEqual(await read(page), signed);
        assert.equal(await page.locator('#route-archive [data-action="claim"]').count(), 0);
        await noOverflow(page);
      });
      await scenario(`finale dialogue ${focus.name}: all public previews, confirmed handoffs, six chapter archive and preserved permanent ending`, { [S.KEY]: JSON.stringify(endingReady(focus.id, energy.id)) }, async (page) => {
        await page.locator('#navigation [data-id="explore"]').click();
        for (const h of D.EPILOGUE_HANDOFFS) {
          const before = await read(page);
          const record = page.locator(`[data-details-key="epilogue-scene-${h.id}"]`);
          await record.locator("summary").click();
          assert.ok(await record.locator(".scene-transcript").isVisible());
          assert.deepEqual(await read(page), before);
          assert.equal(await page.locator(`[data-details-key="archive-handoff-${h.id}"]`).count(), 0);
          await page.locator(`[data-action="epilogue-confirm"][data-id="${h.id}"]`).click();
          assert.equal(await page.locator(`[data-details-key="archive-handoff-${h.id}"]`).count(), 1);
        }
        const ready = await read(page);
        for (const ending of D.ENDINGS) {
          await page.locator(`[data-action="ending-preview"][data-id="${ending.id}"]`).click();
          const record = page.locator(`#dialog [data-details-key="preview-ending-${ending.id}"]`);
          await record.locator("summary").focus();
          await page.keyboard.press("Enter");
          assert.ok(await record.locator(".scene-transcript").isVisible());
          assert.deepEqual(await read(page), ready);
          await page.keyboard.press("Escape");
          assert.equal((await read(page)).epilogue.ending, null);
          assert.equal(await page.locator('[data-details-key^="archive-ending-"]').count(), 0);
        }
        await page.reload();
        assert.deepEqual(await read(page), ready);
        await page.locator('#navigation [data-id="explore"]').click();
        const ending = D.ENDINGS[(index + 1) % 3];
        await page.locator(`[data-action="ending-preview"][data-id="${ending.id}"]`).click();
        await page.locator(`[data-action="confirm-ending"][data-id="${ending.id}"]`).click();
        const ended = await read(page);
        assert.equal(ended.epilogue.ending, ending.id);
        await page.locator('.ending-actions [data-goal-focus="route-archive"]').click();
        assert.equal(await page.locator(".archive-chapter").count(), 6);
        for (let n = 1; n <= 5; n++) assert.equal(await page.locator(`#archive-chapter-${n}`).getAttribute("open"), null);
        for (let n = 1; n <= 6; n++) {
          await page.locator(`#route-archive .archive-nav [data-goal-focus="archive-chapter-${n}"]`).click();
          assert.equal(await page.evaluate(() => document.activeElement.id), `archive-chapter-${n}`);
          assert.notEqual(await page.locator(`#archive-chapter-${n}`).getAttribute("open"), null);
          assert.deepEqual(await read(page), ended);
        }
        assert.equal(await page.locator('[data-details-key^="archive-ending-"]').count(), 1);
        await page.locator(`[data-details-key="archive-ending-${ending.id}"] > summary`).click();
        assert.ok(await page.locator(`[data-details-key="archive-ending-${ending.id}"] .scene-transcript`).isVisible());
        for (const width of [1280, 375]) {
          await page.setViewportSize({ width, height: 900 });
          await noOverflow(page);
        }
        assert.deepEqual(await read(page), ended);
        const summary = await page.locator("#archive-chapter-6 > summary").elementHandle();
        await page.clock.runFor(1000);
        assert.equal(await summary.evaluate((node) => node.isConnected), true, "income refresh retains the chapter summary being read");
        assert.deepEqual((await read(page)).epilogue, ended.epilogue);
        await page.clock.runFor(4000); // Reach the real five-second autosave before comparing a reload.
        const memory = await read(page);
        assert.equal(memory.lastAt, await page.evaluate(() => Date.now()));
        if (screenshotDir && index === 0) {
          await page.setViewportSize({ width: 1280, height: 900 });
          for (let n = 1; n <= 5; n++) await page.locator(`#archive-chapter-${n} > summary`).click();
          await page.locator("#route-archive").screenshot({ path: path.join(screenshotDir, "v3.9-archive-desktop.png"), animations: "disabled" });
        }
        await page.reload();
        const reloaded = { ...memory, beacon: { ...memory.beacon, expiresAt: 0 } }; // Storage deliberately dismisses an old visible beacon on load.
        assert.deepEqual(await read(page), reloaded);
        await page.locator('#navigation [data-id="explore"]').click();
        await page.locator('.ending-actions [data-goal-focus="route-archive"]').click();
        await openArchiveRecord(page, "#story-hospital");
        await page.locator("#story-hospital > summary").click();
        assert.ok(await page.locator("#story-hospital .scene-transcript").first().isVisible());
        assert.deepEqual(await read(page), reloaded);
        assert.equal((await read(page)).epilogue.ending, ending.id);
        assert.equal(await page.locator('#route-archive [data-action="claim"]').count(), 0);
      });
    }
    const finishedStory = (focus = "reception", ending = "city") => {
      const s = endingReady(focus, "rotation");
      for (const h of D.EPILOGUE_HANDOFFS) assert.ok(E.confirmEpilogue(s, h.id));
      assert.ok(E.chooseEnding(s, ending));
      return s;
    };
    for (const [index, focus] of D.PORT_FOCUSES.entries()) {
      const initial = finishedStory(focus.id, D.ENDINGS[index].id);
      await scenario(`v3.10 ${focus.name}: real starport, three fresh resident deliveries, choices, collections and reload`, { [S.KEY]: JSON.stringify(initial) }, async (page) => {
        const before = await read(page);
        assert.equal(await page.locator(".port-atlas").getAttribute("data-port-focus"), focus.id);
        assert.equal(await page.locator('.atlas-node[data-built="true"]').count(), 5);
        assert.equal(await page.locator(".atlas-arrivals path").count(), 3);
        for (const width of [1280, 375]) {
          await page.setViewportSize({width,height:900}); await noOverflow(page);
          if (screenshotDir && index === 1 && width === 1280) await page.locator("#starport-overview").screenshot({path:path.join(screenshotDir,"v3.10-starport-desktop.png")});
        }
        await page.locator('#starport-overview [data-goal-focus="resident-requests"]').click();
        for (const request of D.RESIDENT_REQUESTS) {
          await page.locator(`[data-action="resident-accept"][data-id="${request.id}"]`).click();
          assert.equal((await read(page)).afterword.active, request.id);
          assert.equal(await page.locator('[data-action="resident-reply"]').count(), 0);
          await page.reload();
          await page.locator('#main [data-goal-focus="mission-supply-run"]').click();
          await page.locator('[data-action="mission"][data-id="supply-run"]').click();
          const launched = await read(page);
          await page.clock.fastForward(launched.mission.seconds * 1000);
          if (await page.locator('#dialog[open] [data-action="return-next"]').count()) await page.locator('#dialog [data-action="return-next"]').click();
          await page.locator('[data-action="claim"]').click();
          assert.equal((await read(page)).afterword.ready, true);
          const resources = await read(page);
          if (screenshotDir && index === 1 && request.id === "seeds") await (await revealSection(page.locator("#resident-seeds"))).screenshot({path:path.join(screenshotDir,"v3.10-residents-mobile.png")});
          await (await revealSection(page.locator(`[data-action="resident-reply"][data-id="${request.id}"][data-reply="${request.replies[index % 2].id}"]`))).click();
          const completed = await read(page);
          assert.deepEqual([completed.dust,completed.cores,completed.samples],[resources.dust,resources.cores,resources.samples]);
          assert.equal(completed.afterword.completed.at(-1).id,request.id);
        }
        const saved=await read(page);
        for (const key of ["epilogue","rescue","lore","chapter","legacyArchive"]) assert.deepEqual(saved[key],before[key]);
        assert.equal(saved.afterword.completed.length,3);
        await page.reload();
        assert.deepEqual((await read(page)).afterword,saved.afterword);
        await page.locator('#starport-overview [data-goal-focus="resident-requests"]').click();
        assert.equal(await page.locator('[data-action="resident-accept"]:enabled').count(),0);
        assert.equal(await page.locator('.resident-collection').count(),3);
        await noOverflow(page);
      });
    }
    const partialPort=ready();partialPort.starport=1;partialPort.cores=100;partialPort.totalCores=100;partialPort.samples=100;
    await scenario("v3.10 starport only lights actual construction and changes immediately after repair",{[S.KEY]:JSON.stringify(partialPort)},async(page)=>{
      assert.equal(await page.locator('.atlas-node[data-built="true"]').count(),0);
      assert.match(await page.locator('.atlas-legend').innerText(),/修复 1\/3/);
      await page.locator('.atlas-legend [data-goal-focus="port-panel"]').click();
      await page.locator('[data-action="port"]').click();
      await page.locator('[data-action="port"]').click();
      await page.locator('#navigation [data-id="home"]').click();
      assert.equal(await page.locator('.atlas-node[data-built="true"]').count(),1);
      assert.equal(await page.locator('[data-port-node="hub"]').getAttribute("data-built"),"true");
      assert.equal(await page.locator('.atlas-arrivals path').count(),0);
      await page.setViewportSize({width:375,height:900});await noOverflow(page);
    });
    const stockedPort=ready();stockedPort.starport=1;stockedPort.cores=100;stockedPort.totalCores=100;stockedPort.samples=100;
    await scenario("starport repair shows stock, completion record and lights the new region once",{[S.KEY]:JSON.stringify(stockedPort)},async(page)=>{
      await page.locator('.atlas-legend [data-goal-focus="port-panel"]').click();
      assert.equal(await page.locator('#port-panel .port-meter').count(),2);
      assert.equal(await page.locator('#port-panel .port-meter.is-ready').count(),2);
      assert.match(await page.locator('#port-panel .port-unlock').innerText(),/停泊区/);
      await page.locator('[data-action="port"]').click();
      assert.equal((await read(page)).starport,2);
      assert.match(await page.locator('#port-panel .port-built').innerText(),/修复跃迁泊位/);
      assert.match(await page.locator('#port-panel .port-built').innerText(),/停泊区亮起/);
      await page.locator('#port-panel .port-built [data-action="nav"]').click();
      assert.equal(await page.locator('[data-facility="docking"].is-new').count(),1);
      assert.equal(await page.locator('[data-facility="docking"]').getAttribute("data-built"),"true");
      await page.locator('#navigation [data-id="explore"]').click();
      assert.equal(await page.locator('#port-panel .port-built').count(),0);
      await page.setViewportSize({width:375,height:900});await noOverflow(page);
    });
    const stockedChapter=ready();stockedChapter.starport=3;stockedChapter.rebirths=4;stockedChapter.cores=100;stockedChapter.totalCores=100;stockedChapter.samples=100;
    stockedChapter.lore=[{story:"hospital",choice:"repair"},{story:"garden",choice:"scrap"},{story:"relay",choice:"public"}];
    await scenario("chapter projects show stock, completion record and light their starport node once",{[S.KEY]:JSON.stringify(stockedChapter)},async(page)=>{
      await page.locator('#navigation [data-id="explore"]').click();
      const build=await revealSection(page.locator('[data-action="project"][data-id="relay"]'));
      assert.equal(await page.locator('#project-relay .port-meter').count(),2);
      assert.equal(await page.locator('#project-relay .port-meter.is-ready').count(),2);
      assert.match(await page.locator('#project-relay .port-unlock').innerText(),/产量/);
      assert.match(await build.innerText(),/动工 · 共鸣中继/);
      assert.match(await page.locator('#project-nursery .project-reason').textContent(),/首次探索/);
      assert.equal(await page.locator('[data-action="project"][data-id="nursery"]').isDisabled(),true);
      await build.click();
      assert.deepEqual((await read(page)).chapter,["relay"]);
      const done=page.locator('.chapter-map .port-built');
      assert.match(await done.innerText(),/永久建设 1 \/ 3/);
      assert.match(await done.innerText(),/共鸣中继接通/);
      await done.locator('[data-action="nav"]').click();
      assert.equal(await page.locator('[data-port-node="relay"].is-new').count(),1);
      assert.equal(await page.locator('[data-port-node="relay"]').getAttribute("data-built"),"true");
      await page.locator('#navigation [data-id="explore"]').click();
      assert.equal(await page.locator('.chapter-map .port-built').count(),0);
      await page.setViewportSize({width:375,height:900});await noOverflow(page);
    });
    await scenario("port chatter: residents on the starport map speak and flag new lines once",{[S.KEY]:JSON.stringify(stockedChapter)},async(page)=>{
      // The game opens on the home page, where the starport overview lives.
      assert.equal(await page.locator('#navigation [data-id="home"]').getAttribute("aria-current"),"page");
      assert.equal(await page.locator('#port-chatter [data-resident]').count(),1);
      assert.equal(await page.locator('#port-chatter .has-news').count(),0);
      await page.locator('#port-chatter [data-resident="home"]').click();
      assert.match(await page.locator('#port-chatter .chatter-line').innerText(),/中枢醒了/);
      await page.locator('#port-chatter [data-resident="home"]').click();
      assert.equal(await page.locator('#port-chatter .chatter-line').count(),0);
      await page.locator('#navigation [data-id="explore"]').click();
      await (await revealSection(page.locator('[data-action="project"][data-id="relay"]'))).click();
      await page.locator('#navigation [data-id="home"]').click();
      const ayao=page.locator('#port-chatter [data-resident="ayao"]');
      assert.match(await ayao.innerText(),/有新话/);
      assert.equal(await page.locator('[data-resident-figure="ayao"].has-news').count(),1);
      await ayao.click();
      assert.equal(await ayao.getAttribute("aria-pressed"),"true");
      assert.match(await page.locator('#port-chatter .chatter-line').innerText(),/不用隔着静电/);
      assert.doesNotMatch(await ayao.innerText(),/有新话/);
      assert.equal(await page.locator('[data-resident-figure="ayao"].has-news').count(),0);
      await page.setViewportSize({width:375,height:900});await noOverflow(page);
    });
    const askingPort=JSON.parse(JSON.stringify(stockedChapter));askingPort.discoveries=5;
    askingPort.continuation.asks={active:{person:"home",id:"readings",base:3,need:2},done:[]};
    await scenario("resident asks: a finished ask is flagged, delivered from the chat and the next one can be taken or put down",{[S.KEY]:JSON.stringify(askingPort)},async(page)=>{
      const home=page.locator('#port-chatter [data-resident="home"]');
      assert.match(await home.innerText(),/请求已办成/);
      await home.click();
      const ask=page.locator('#port-chatter .chatter-ask');
      assert.equal(await ask.getAttribute("data-ask-state"),"ready");
      assert.match(await ask.innerText(),/成功探索\s*2 \/ 2/);
      const before=(await read(page)).samples;
      await ask.locator('[data-action="ask-claim"]').click();
      assert.match(await page.locator('#port-chatter .chatter-line').innerText(),/各起了个名字/);
      let saved=await read(page);
      assert.equal(saved.samples,before+D.RESIDENT_ASKS.home.find(a=>a.id==="readings").reward,"the ask pays its own listed reward");
      assert.deepEqual(saved.continuation.asks,{active:null,done:["home:readings"]});
      assert.equal(await ask.getAttribute("data-ask-state"),"offer");
      assert.match(await ask.innerText(),/旧航段的回声/);
      assert.doesNotMatch(await home.innerText(),/请求已办成/);
      await ask.locator('[data-action="ask-accept"]').click();
      assert.equal(await ask.getAttribute("data-ask-state"),"active");
      assert.match(await ask.innerText(),/跃迁\s*0 \/ 1/);
      saved=await read(page);
      assert.deepEqual(saved.continuation.asks.active,{person:"home",id:"echo",base:4,need:1});
      await page.setViewportSize({width:375,height:900});await noOverflow(page);
      await ask.locator('[data-action="ask-drop"]').click();
      assert.equal(await ask.getAttribute("data-ask-state"),"offer");
      assert.equal((await read(page)).continuation.asks.active,null);
    });
    const trustingPort=JSON.parse(JSON.stringify(stockedChapter));trustingPort.discoveries=9;
    trustingPort.continuation.asks={active:{person:"home",id:"ledger",base:5,need:4},done:["home:readings","home:echo"]};
    await scenario("resident trust: the last ask opens the third letter and the resident gets a new line",{[S.KEY]:JSON.stringify(trustingPort)},async(page)=>{
      const home=page.locator('#port-chatter [data-resident="home"]');
      await home.click();
      assert.equal(await page.locator('#port-chatter .chatter-trust').getAttribute("data-trust"),"2");
      assert.equal(await page.locator('#port-chatter .chatter-letters').evaluate(n=>n.open),false);
      await page.locator('#port-chatter [data-action="ask-claim"]').click();
      assert.equal(await page.locator('#port-chatter .chatter-trust').getAttribute("data-trust"),"3");
      assert.equal(await page.locator('#port-chatter .trust-pip.is-on').count(),3);
      const letters=page.locator('#port-chatter .chatter-letters');
      assert.equal(await letters.evaluate(n=>n.open),true,"the new letter opens by itself");
      assert.equal(await letters.locator('article').count(),3);
      assert.match(await letters.innerText(),/新的认证/);
      assert.equal(await page.locator('#port-chatter .chatter-ask').getAttribute("data-ask-state"),"done");
      await home.click();await home.click();
      assert.match(await page.locator('#port-chatter .chatter-line').innerText(),/常客不用登记/);
      assert.equal(await page.locator('#port-chatter .chatter-letters').evaluate(n=>n.open),false);
      await page.setViewportSize({width:375,height:900});await noOverflow(page);
    });
    const readingSave=finishedStory();
    await scenario("v3.10 reading: persisted sizes, archive anchor/offset, current chapter and independent save", {[S.KEY]:JSON.stringify(readingSave)}, async(page)=>{
      const before=await read(page);
      await page.setViewportSize({width:375,height:900});
      await page.locator("#settings-button").click();
      await page.locator('[data-action="reading-size"][data-id="larger"]').click();
      assert.equal(await page.locator("html").getAttribute("data-reading-size"),"larger");
      assert.equal(await page.locator("html").evaluate(el=>getComputedStyle(el).fontSize),"19px");
      assert.deepEqual(await read(page),before);
      await page.keyboard.press("Escape");
      await page.locator('[data-action="nav"][data-id="explore"]').first().click();
      await openDetails(page, "#route-archive");
      await page.locator('#route-archive [data-goal-focus="archive-chapter-1"]').click();
      await page.locator('#story-hospital > summary').click();
      await page.locator('#story-hospital').evaluate(el=>window.scrollBy(0,el.getBoundingClientRect().top+700));
      await page.clock.runFor(250);
      await page.evaluate(()=>window.dispatchEvent(new Event("pagehide")));
      const preferences=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),S.UI_KEY);
      assert.equal(preferences.anchor,"story-hospital");
      assert.ok(preferences.offset < -600,"persist a point deep inside the long transcript");
      await page.reload();
      assert.equal(await page.locator("html").getAttribute("data-reading-size"),"larger");
      await page.locator('[data-action="nav"][data-id="explore"]').first().click();
      assert.ok(await page.locator('#story-hospital').evaluate(el=>el.open));
      await (await revealSection(page.locator('[data-action="archive-resume"]'))).click();
      assert.equal(await page.evaluate(()=>document.activeElement.id),"story-hospital");
      assert.ok(Math.abs(await page.locator('#story-hospital').evaluate(el=>el.getBoundingClientRect().top)-preferences.offset)<8);
      await page.locator('[data-action="archive-current"]').click();
      assert.equal(await page.evaluate(()=>document.activeElement.id),"archive-chapter-6");
      if(screenshotDir) await page.screenshot({path:path.join(screenshotDir,"v3.10-reading-mobile.png")});
      await noOverflow(page);
    });
    await scenario("v3.10 page cache lifecycle: hidden/pagehide overlap, restored page, single offline settlement and saved voyage",{[S.KEY]:JSON.stringify(readingSave)},async(page)=>{
      const before=await read(page);
      await page.evaluate(()=>{
        Object.defineProperty(document,"hidden",{configurable:true,get:()=>true});
        document.dispatchEvent(new Event("visibilitychange"));
        window.dispatchEvent(new Event("pagehide"));
      });
      await page.clock.fastForward(120000);
      await page.evaluate(()=>{
        Object.defineProperty(document,"hidden",{configurable:true,get:()=>false});
        window.dispatchEvent(new PageTransitionEvent("pageshow",{persisted:true}));
        document.dispatchEvent(new Event("visibilitychange"));
      });
      const after=await read(page), expected=E.sanitize(before,TIME);
      E.advance(expected,TIME+120000,{offline:true});
      assert.equal(after.dust,expected.dust);
      assert.equal(after.timing.offlineSeconds-before.timing.offlineSeconds,120);
      assert.equal(after.clock-before.clock,120);
      assert.deepEqual(after.afterword,before.afterword);
      assert.deepEqual(after.epilogue,before.epilogue);
      await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent("pageshow",{persisted:true})));
      assert.deepEqual(await read(page),after);
      await page.reload();
      assert.equal((await read(page)).dust,after.dust);
    });
    const reportSave=ready();
    assert.ok(E.startMission(reportSave,"wreck"));
    E.advance(reportSave,reportSave.lastAt+reportSave.mission.seconds*1000);
    reportSave.lastAt=TIME;
    await scenario("v3.10 report summary: full discovery is optional, choices visible and reading does not claim rewards",{[S.KEY]:JSON.stringify(reportSave)},async(page)=>{
      await page.locator('#main [data-goal-focus="report"]').click();
      const before=await read(page);
      assert.equal(await page.locator(".report-discovery").evaluate(el=>el.open),false);
      assert.match(await page.locator(".report-next").innerText(),/下一步/);
      assert.ok(await page.locator('[data-action="claim"]').first().isVisible());
      await page.locator('.report-discovery > summary').click();
      assert.ok((await page.locator('.report-discovery p').innerText()).length>(await page.locator('.report-summary').innerText()).length);
      assert.deepEqual(await read(page),before);
      await page.setViewportSize({width:375,height:900});await noOverflow(page);
      if(screenshotDir) await page.locator('#report').screenshot({path:path.join(screenshotDir,"v3.10-report-mobile.png")});
    });
    const backupEnvelope = (text, kind = "manual", label = "测试航线") => JSON.stringify({ version: 1, createdAt: TIME - 1000, kind, label, text });
    await scenario("v3.11 manual backups: escaped labels, independent rotation, reload and mobile settings", { [S.KEY]: JSON.stringify(ready()) }, async(page) => {
      await page.locator("#settings-button").click();
      const before = await read(page);
      for (let i = 0; i < 4; i++) {
        await page.locator("#backup-label").fill(i === 3 ? '<img src=x onerror="alert(1)">' : `跃迁前-${i}`);
        await page.locator('[data-action="checkpoint"]').click();
        await page.clock.fastForward(1000);
      }
      assert.equal(await page.locator('.backup-list li').count(), 4, "three manual plus one automatic");
      assert.ok(await page.locator('.backup-list').getByText('<img src=x onerror="alert(1)">', {exact:true}).isVisible());
      assert.equal(await page.locator("#dialog-body img").count(), 0);
      assert.equal((await read(page)).cores, before.cores);
      assert.match(await page.locator('.backup-list').innerText(), /跃迁前-1/);
      assert.doesNotMatch(await page.locator('.backup-list').innerText(), /跃迁前-0/);
      await page.reload();
      await page.locator("#settings-button").click();
      assert.equal(await page.locator('.backup-list li').count(), 4);
      await page.setViewportSize({width:375,height:900});
      await page.locator('[data-action="reading-size"][data-id="larger"]').click();
      await noOverflow(page);
      assert.equal(await page.locator("#dialog").evaluate(el => el.scrollWidth > el.clientWidth), false);
      assert.ok(await page.locator('[data-action="checkpoint"]').evaluate(el => el.getBoundingClientRect().height >= 44));
      if (screenshotDir) { await page.locator('.backup-list li').first().scrollIntoViewIfNeeded(); await page.screenshot({path:path.join(screenshotDir,"v3.11-backups-mobile.png")}); }
    });
    await scenario("v3.11 import preview: comparison and cancel are read-only; malformed and future files do not replace data", {[S.KEY]:JSON.stringify(readingSave)}, async(page) => {
      const before = await read(page);
      await page.locator("#settings-button").click();
      await page.locator("#import-file").setInputFiles({name:"older.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(ready()))});
      await page.locator('#confirm-import').waitFor();
      assert.match(await page.locator('#dialog-title').innerText(), /恢复前预览/);
      assert.match(await page.locator('.restore-preview').innerText(), /星港修复|故事结局|星尘/);
      assert.ok(readingSave.epilogue.ending);
      assert.match(await page.locator('.restore-preview').innerText(), new RegExp(D.ENDINGS.find(item => item.id === readingSave.epilogue.ending).title));
      assert.match(await page.locator('.restore-warnings').innerText(), /永久进度|结局/);
      assert.deepEqual(await read(page), before);
      if (screenshotDir) await page.screenshot({path:path.join(screenshotDir,"v3.11-preview-desktop.png")});
      await page.setViewportSize({width:375,height:900});
      await noOverflow(page);
      assert.equal(await page.locator("#dialog").evaluate(el => el.scrollWidth > el.clientWidth), false);
      if (screenshotDir) await page.screenshot({path:path.join(screenshotDir,"v3.11-preview-mobile.png")});
      await page.locator('#dialog [data-action="cancel"]').click();
      assert.deepEqual(await read(page), before);
      for (const [text, message] of [["{invalid", /文件未能读取/], ['{"schema":"salvage-orbit","version":99}', /当前航线版本/]]) {
        await page.locator("#settings-button").click();
        await page.locator("#import-file").setInputFiles({name:"invalid.json",mimeType:"application/json",buffer:Buffer.from(text)});
        await page.locator('#toast').filter({hasText:message}).waitFor();
        assert.equal(await page.locator('#confirm-import').count(),0);
        assert.deepEqual(await read(page),before);
        await page.keyboard.press("Escape");
      }
    });
    await scenario("v3.11 backup restore: confirmation tolerates own autosaves, preserves live progress and pending report without rewards", {
      [S.KEY]:JSON.stringify(readingSave), [S.BACKUP_PREFIX+"kept-0"]:backupEnvelope(JSON.stringify(reportSave)),
    }, async(page) => {
      await page.locator("#settings-button").click();
      await page.locator('[data-action="backup"][data-id="kept-0"]').click();
      assert.match(await page.locator('#dialog-body').innerText(), /待领取报告/);
      await page.clock.fastForward(12000);
      const before = await read(page);
      await page.locator('#confirm-backup').click();
      const after = await read(page);
      assert.equal(after.dust,reportSave.dust);
      assert.equal(after.samples,reportSave.samples);
      assert.deepEqual(after.result,reportSave.result);
      assert.deepEqual(after.lore,reportSave.lore);
      assert.equal(after.lastAt,TIME+12000);
      const entries = await page.evaluate(() => SalvageStorage.backups(localStorage).entries);
      assert.ok(entries.some(entry => entry.kind === "restore" && JSON.parse(entry.text).clock >= before.clock));
      await page.reload();
      assert.deepEqual((await read(page)).result, reportSave.result);
      await page.locator('#main [data-goal-focus="report"]').click();
      assert.ok(await page.locator('[data-action="claim"]').first().isVisible());
    });
    await scenario("v3.11 damaged save recovery: raw export, invalid backup export and confirmed recovery keep original bytes", {
      [S.KEY]:"{corrupt",[S.BACKUP]:JSON.stringify(ready()),[S.BACKUP_PREFIX+"kept-0"]:"{damaged-envelope",
    },async(page)=>{
      let downloading=page.waitForEvent("download");
      await page.locator('#dialog [data-action="raw-export"]').click();
      assert.equal(fs.readFileSync(await (await downloading).path(),"utf8"),"{corrupt");
      await page.locator('[data-action="settings"]').click();
      assert.ok(await page.locator('[data-action="backup"][data-id="kept-0"]').isDisabled());
      downloading=page.waitForEvent("download");
      await page.locator('[data-action="backup-export"][data-id="kept-0"]').click();
      assert.equal(fs.readFileSync(await (await downloading).path(),"utf8"),"{damaged-envelope");
      await page.locator('[data-action="backup"][data-id="previous"]').click();
      assert.match(await page.locator('.restore-warnings').innerText(),/原文/);
      assert.equal(await page.evaluate(key=>localStorage.getItem(key),S.KEY),"{corrupt");
      await page.locator('#confirm-backup').click();
      assert.equal((await read(page)).dust,ready().dust);
      assert.equal(await page.evaluate(key=>localStorage.getItem(key),S.BACKUP),"{corrupt");
      await page.clock.fastForward(6000);
      assert.ok((await read(page)).dust>ready().dust);
    });
    await scenario("v3.11 quota failure: preview may open but unsuccessful backup never overwrites the current save", {[S.KEY]:JSON.stringify(ready())},async(page)=>{
      const before = await read(page);
      await page.locator("#settings-button").click();
      await page.locator("#import-file").setInputFiles({name:"new.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(E.createState(TIME)))});
      await page.locator('#confirm-import').waitFor();
      await page.evaluate(prefix=>{
        const original=Storage.prototype.setItem;
        Storage.prototype.setItem=function(key,value){if(key.startsWith(prefix)) throw new DOMException("full","QuotaExceededError");return original.call(this,key,value);};
      },S.BACKUP_PREFIX);
      await page.locator('#confirm-import').click();
      assert.match(await page.locator('#toast').innerText(),/未能接续/);
      assert.deepEqual(await read(page),before);
      assert.ok(await page.locator('#confirm-import').isEnabled(), "failed confirmation can be retried");
      assert.ok(await page.locator('#dialog').evaluate(el=>el.open));
    });
    await scenario("v3.11 other-window update invalidates restore preview and pauses autosave without overwriting newer progress", {[S.KEY]:JSON.stringify(ready())},async(page,context)=>{
      await page.locator("#settings-button").click();
      await page.locator("#import-file").setInputFiles({name:"new.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(E.createState(TIME)))});
      await page.locator('#confirm-import').waitFor();
      const other=await context.newPage();
      await other.goto(url);
      const changed=ready();changed.dust=67890;changed.lastAt=TIME;
      const text=JSON.stringify(changed);
      await other.evaluate(({key,text})=>localStorage.setItem(key,text),{key:S.KEY,text});
      await other.close();
      await page.locator('#reload-game').waitFor();
      assert.equal(await page.locator('#confirm-import').count(),0);
      await page.clock.fastForward(10000);
      assert.equal(await page.evaluate(key=>localStorage.getItem(key),S.KEY),text);
      await page.locator('#reload-game').click();
      assert.ok((await read(page)).dust>=changed.dust);
    });
    await scenario("v3.11 historical single backup: restore requires preview and cancellation preserves the current primary", {[S.KEY]:JSON.stringify(ready()),[S.BACKUP]:JSON.stringify(E.createState(TIME))},async(page)=>{
      const before=await read(page);
      await page.locator("#settings-button").click();
      await page.locator('[data-action="backup"][data-id="previous"]').click();
      assert.ok(await page.locator('#confirm-backup').isVisible());
      assert.deepEqual(await read(page),before);
      await page.keyboard.press("Escape");
      assert.deepEqual(await read(page),before);
    });
    await scenario("v3.11 failed primary write preserves the selected historical recovery source for another attempt", {[S.KEY]:JSON.stringify(ready()),[S.BACKUP]:JSON.stringify(E.createState(TIME))},async(page)=>{
      const original=await page.evaluate(key=>localStorage.getItem(key),S.KEY), target=await page.evaluate(key=>localStorage.getItem(key),S.BACKUP);
      await page.locator("#settings-button").click();
      await page.locator('[data-action="backup"][data-id="previous"]').click();
      await page.evaluate(key=>{
        const original=Storage.prototype.setItem;
        Storage.prototype.setItem=function(name,value){if(name===key) throw new DOMException("full","QuotaExceededError");return original.call(this,name,value);};
      },S.KEY);
      await page.locator('#confirm-backup').click();
      assert.match(await page.locator('#toast').innerText(),/未能接续/);
      assert.equal(await page.evaluate(key=>localStorage.getItem(key),S.KEY),original);
      const entries=await page.evaluate(()=>SalvageStorage.backups(localStorage).entries);
      assert.ok(entries.some(entry=>entry.valid&&entry.text===target),"the recovery source is still recoverable");
    });
    const lateSave = (() => {
      const raw = require("./fixtures/v324-saves.json").states.find((x) => x.name === "city-v324-mature").state;
      const late = E.sanitize(structuredClone(raw), raw.lastAt);
      for (let i = 0; i < D.HARBOR_SHIPS.length; i++) {
        E.advance(late, late.lastAt + (D.SHIP_FIRST_DELAY + D.SHIP_INTERVAL + 10) * 1000);
        const w = E.harborShips(late).waiting;
        assert.ok(w, "a ship arrives");
        assert.ok(E.receiveShip(late, w.id, "welcome"));
      }
      assert.ok(E.harborShips(late).complete);
      late.lastAt = TIME;
      return late;
    })();
    await scenario("v3.46 late game: home keeps one goal in view and folds the port extras; finished visiting ships fold on the residents page", { [S.KEY]: JSON.stringify(lateSave) }, async (page) => {
      for (let i = 0; i < 4 && (await page.locator("#dialog[open]").count()); i++) await page.locator("#dialog-close").click();
      const more = page.locator("details.home-more");
      assert.equal(await more.count(), 1);
      assert.equal(await more.evaluate((el) => el.open), false, "port extras start folded");
      assert.match(await more.locator("summary").innerText(), /星港近况/);
      assert.ok(await page.locator("#next-goal-title").isVisible());
      assert.doesNotMatch(await page.locator("[data-goal-detail]").innerText(), /%|百分点/);
      await more.locator("summary").click();
      assert.ok(await more.locator(".community-scene").isVisible());
      await page.locator('#navigation [data-id="residents"]').click();
      const ships = page.locator("details#harbor-ships.done-fold");
      assert.equal(await ships.count(), 1);
      assert.equal(await ships.evaluate((el) => el.open), false);
      assert.match(await ships.locator(":scope > summary").innerText(), /都已接待/);
      await ships.locator(":scope > summary").click();
      assert.ok(await ships.locator(".ship-log summary").isVisible(), "the harbor book is still there inside");
    });
    await scenario("v3.47 port annals: the home rail shows the current volume, writing it opens its page and adds spendable cores once", { [S.KEY]: JSON.stringify(lateSave) }, async (page) => {
      for (let i = 0; i < 4 && (await page.locator("#dialog[open]").count()); i++) await page.locator("#dialog-close").click();
      const card = page.locator("#port-annals");
      assert.ok(await card.isVisible());
      assert.match(await card.locator("h2").innerText(), /第 1 \/ 6 卷/);
      const before = await read(page);
      await card.locator('[data-action="annals-claim"]').click();
      assert.match(await page.locator("#dialog-title").innerText(), /星港年表 · 第 1 卷/);
      assert.match(await page.locator("#dialog-body").innerText(), new RegExp(D.ANNALS[0].text));
      await page.locator("#dialog-close").click();
      const after = await read(page);
      assert.equal(after.cores, before.cores + D.ANNALS[0].cores);
      assert.equal(after.totalCores, before.totalCores);
      assert.deepEqual(after.continuation.annals.claimed, ["lamp"]);
      assert.match(await card.locator("h2").innerText(), /第 2 \/ 6 卷/);
      await page.reload();
      await page.locator("#next-goal-title").waitFor();
      for (let i = 0; i < 4 && (await page.locator("#dialog[open]").count()); i++) await page.locator("#dialog-close").click();
      assert.deepEqual((await read(page)).continuation.annals.claimed, ["lamp"]);
      assert.equal((await read(page)).cores, after.cores, "reloading never pays twice");
      await page.setViewportSize({ width: 375, height: 900 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    });
    const driftSave = (() => {
      const d = structuredClone(lateSave);
      E.advance(d, d.lastAt + 2000);
      d.continuation.drift.goals = [{ kind: "deliveries", start: 0, target: 1 }, { kind: "dust", start: 0, target: 1 }];
      d.lastAt = TIME;
      return d;
    })();
    await scenario("v3.48 harbor board: a finished drift commission is handed in from the home rail once, and the next one is posted", { [S.KEY]: JSON.stringify(driftSave) }, async (page) => {
      for (let i = 0; i < 4 && (await page.locator("#dialog[open]").count()); i++) await page.locator("#dialog-close").click();
      const board = page.locator("#drift-board");
      assert.ok(await board.isVisible());
      assert.match(await board.locator("h2").innerText(), /漂流委托第 1 份/);
      const before = await read(page);
      await board.locator('[data-action="drift-claim"]').click();
      const after = await read(page);
      assert.equal(after.cores, before.cores + before.continuation.drift.cores);
      assert.equal(after.totalCores, before.totalCores);
      assert.equal(after.continuation.drift.serial, 2);
      assert.match(await board.locator("h2").innerText(), /漂流委托第 2 份/);
      assert.equal(await board.locator('[data-action="drift-claim"]').count(), 0, "the new one starts from zero");
      await page.reload();
      await page.locator("#next-goal-title").waitFor();
      assert.equal((await read(page)).cores, after.cores, "reloading never pays twice");
      await page.setViewportSize({ width: 375, height: 900 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    });
    await scenario("v3.49 jump kit: the jump page lets one ship type ride along for cores, and the confirmation names it", { [S.KEY]: JSON.stringify(lateSave) }, async (page) => {
      for (let i = 0; i < 4 && (await page.locator("#dialog[open]").count()); i++) await page.locator("#dialog-close").click();
      await page.locator('#navigation [data-id="jump"]').click();
      const kit = page.locator("#jump-keep");
      assert.ok(await kit.isVisible());
      assert.equal(await kit.locator('[data-action="jump-keep"][aria-pressed="true"]').innerText(), "不带，从 1 艘无人机开始");
      await kit.locator('[data-action="jump-keep"][data-id="forge"]').click();
      assert.equal(await kit.locator('[data-action="jump-keep"][data-id="forge"]').getAttribute("aria-pressed"), "true");
      const before = await read(page), gain = E.prestigeGain(before), cost = E.jumpKeepOffer(before, "forge").cost;
      assert.equal(cost, 8 + Math.floor(Math.max(0, before.buildings.forge - 40) / 10));
      await page.locator('[data-action="jump"]').click();
      assert.match(await page.locator("#dialog-body").innerText(), new RegExp(`跃迁行装：花 ${cost} 星核，带上 ${before.buildings.forge} 艘轨道熔铸站`));
      await page.locator('[data-action="confirm-jump"]').click();
      const after = await read(page);
      assert.equal(after.rebirths, before.rebirths + 1);
      assert.equal(after.buildings.forge >= before.buildings.forge, true, "the whole forge fleet rode along");
      assert.equal(after.cores, before.cores + gain - cost);
      assert.equal(after.totalCores, before.totalCores + gain);
      await page.locator('#navigation [data-id="jump"]').click();
      assert.equal(await page.locator('#jump-keep [data-action="jump-keep"][aria-pressed="true"]').innerText(), "不带，从 1 艘无人机开始", "the choice is for one jump only");
    });
    await scenario("v3.49.1 relay kit: a price that moved while the confirmation was open is shown again before any cores are spent", { [S.KEY]: JSON.stringify((() => { const s = structuredClone(lateSave); s.buildings.relay = 49; s.dust = 0; s.cores = 50; s.automation.enabled = false; return s; })()) }, async (page) => {
      for (let i = 0; i < 4 && (await page.locator("#dialog[open]").count()); i++) await page.locator("#dialog-close").click();
      await page.locator('#navigation [data-id="jump"]').click();
      await page.locator('#jump-keep [data-action="jump-keep"][data-id="relay"]').click();
      await page.locator('[data-action="jump"]').click();
      assert.match(await page.locator("#dialog-body").innerText(), /花 16 星核，带上 49 艘深空中继环/);
      const before = await read(page);
      // Stands in for auto-buy adding ships behind the open dialog: the price moves by one core.
      await page.evaluate(() => { SalvageData.JUMP_KEEP_CORES.relay += 1; });
      await page.locator('[data-action="confirm-jump"]').click();
      assert.match(await page.locator("#dialog-body").innerText(), /花 17 星核，带上 49 艘深空中继环/);
      assert.equal((await read(page)).rebirths, before.rebirths, "nothing jumped at a price the player had not seen");
      await page.locator('[data-action="confirm-jump"]').click();
      const after = await read(page);
      assert.equal(after.rebirths, before.rebirths + 1);
      assert.ok(after.buildings.relay >= 49);
      assert.equal(after.cores, before.cores + after.totalCores - before.totalCores - 17);
    });
    if (shard) console.log(`V3_SHARD_RESULT ${JSON.stringify({ shard: `${shard.index}/${shard.count}`, flows: checks, declared: declaredFlows })}`);
    assert.ok(checks > 0, "At least one browser flow must execute; unmatched filters are errors");
    console.log(
      `v3 browser ok: ${checks} complete flows; identity/content/assets/console checked in every flow`,
    );
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
}
run().catch((error) => {
  console.error(error);
  server.close();
  process.exitCode = 1;
});
