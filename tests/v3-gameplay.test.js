"use strict";
const assert = require("node:assert/strict");
const D = require("../v3/data.js"),
  E = require("../v3/engine.js"),
  S = require("../v3/storage.js");
let checks = 0;
function test(name, run) {
  run();
  checks++;
  console.log(`ok ${checks} - ${name}`);
}
function memory(initial = {}) {
  const items = new Map(Object.entries(initial));
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => items.set(key, String(value)),
  };
}
function ready() {
  const s = E.createState(1000, 42);
  s.buildings.drone = 10;
  s.run.dust = 10000;
  s.dust = 10000;
  s.run.routeChosen = true;
  return s;
}

test("fresh save has a reachable goal; scans throttle and first drone creates passive income", () => {
  const s = E.createState(0);
  assert.ok(E.reachable(s, E.nextGoal(s).action));
  assert.equal(E.reachable(s, "explore"), false);
  assert.equal(E.reachable(s, "jump"), false);
  for (let t = 0; t < 6; t++) {
    E.advance(s, t * 1000);
    assert.equal(E.scan(s), 2);
    assert.equal(E.scan(s), 0);
  }
  assert.equal(E.buy(s, "drone"), 1);
  const dust = s.dust;
  E.advance(s, s.lastAt + 1000);
  assert.equal(s.dust, dust + 0.8);
});
test("bulk purchase respects funds and capacity; 10/25/50 change production", () => {
  const s = ready();
  s.buildings.drone = 9;
  const before = E.rawRate(s);
  E.buy(s, "drone");
  assert.ok(E.rawRate(s) > before * 2);
  for (const n of [25, 50]) {
    s.buildings.drone = n - 1;
    s.dust = 1e20;
    const before = E.rawRate(s);
    E.buy(s, "drone");
    assert.ok(E.rawRate(s) > before * 2);
  }
  const poor = E.createState(0);
  poor.dust = 12;
  assert.equal(E.buy(poor, "drone", "max"), 1);
  assert.equal(poor.dust, 0);
  s.buildings.drone = 10000;
  assert.equal(E.buy(s, "drone"), 0);
  assert.equal(E.buildingCost(s, "drone"), Infinity);
});
test("route is a single committed choice each run; unreachable goals are never emitted", () => {
  const s = ready();
  s.run.routeChosen = false;
  assert.equal(E.chooseRoute(s, "explore"), true);
  assert.equal(E.chooseRoute(s, "industry"), false);
  for (const dust of [
    0,
    599,
    600,
    10000,
    D.PRESTIGE_DUST * 0.3,
    D.PRESTIGE_DUST,
  ]) {
    s.run.dust = dust;
    assert.ok(E.reachable(s, E.nextGoal(s).action));
  }
});
test("automation gates prevent early unlocks, obey reserve and buy at most once per second", () => {
  const s = ready();
  E.configure(s, {
    enabled: true,
    reserve: 99999,
    policy: "advanced",
    research: true,
    dispatch: true,
  });
  assert.deepEqual(s.automation, {
    enabled: false,
    reserve: 0,
    policy: "balanced",
    research: false,
    dispatch: false,
  });
  const before = { ...s.buildings };
  E.advance(s, s.lastAt + 1000);
  assert.deepEqual(s.buildings, before);
  s.rebirths = 2;
  E.configure(s, { enabled: true, reserve: 10000 });
  E.advance(s, s.lastAt + 1000);
  assert.deepEqual(s.buildings, before);
  assert.ok(s.dust >= 10000);
  s.dust = 1e8;
  E.advance(s, s.lastAt + 5000);
  assert.equal(
    Object.values(s.buildings).reduce((a, b) => a + b, 0) -
      Object.values(before).reduce((a, b) => a + b, 0),
    5,
  );
  assert.ok(s.dust >= s.automation.reserve);
});
test("fractional time, offline automation and mission completion are chunk invariant", () => {
  const s = ready();
  s.rebirths = 4;
  E.configure(s, {
    enabled: true,
    research: true,
    dispatch: true,
    reserve: 100,
  });
  E.startMission(s, "wreck");
  const a = structuredClone(s),
    b = structuredClone(s);
  E.advance(a, a.lastAt + 600650, { offline: true });
  for (let i = 0; i < 600; i++)
    E.advance(b, b.lastAt + 1000, { offline: true });
  E.advance(b, b.lastAt + 650, { offline: true });
  assert.deepEqual(a, b);
  assert.equal(a.result.story, "hospital");
  assert.equal(a.mission, null, "auto dispatch must wait for a story choice");
});
test("offline cap and reversed system clock never grant extra income", () => {
  const a = ready(),
    b = structuredClone(a);
  const report = E.advance(a, a.lastAt + 48 * 3600000, { offline: true });
  E.advance(b, b.lastAt + D.OFFLINE_SECONDS * 1000, { offline: true });
  assert.equal(report.seconds, D.OFFLINE_SECONDS);
  assert.equal(report.capped, true);
  assert.equal(a.dust, b.dust);
  const old = structuredClone(a);
  E.advance(a, a.lastAt - 100000);
  assert.deepEqual(a, old);
});
test("clock moved forward then back, or a broken time value, never pays twice", () => {
  const a = ready(),
    once = structuredClone(a),
    start = a.lastAt;
  E.advance(a, start + 3600000, { offline: true });
  E.advance(once, start + 3600000, { offline: true });
  const after = structuredClone(a);
  E.advance(a, start + 1000, { offline: true });
  assert.deepEqual(a, after, "turning the clock back after a jump forward changes nothing");
  E.advance(a, start + 1800000, { offline: true });
  assert.deepEqual(a, after, "time already paid for is not paid again while the clock catches up");
  E.advance(a, start + 3600000 + 5000);
  E.advance(once, start + 3600000 + 5000);
  assert.deepEqual(a, once, "once the clock passes the jump, play continues as if it never moved back");
  for (const broken of [NaN, Infinity, -Infinity, "later", undefined, null, {}]) {
    const before = structuredClone(a);
    assert.deepEqual(E.advance(a, broken, { offline: true }), { seconds: 0, dust: 0, capped: false }, String(broken));
    assert.deepEqual(a, before, `${String(broken)} leaves the save untouched`);
  }
  const future = ready();
  future.lastAt = 8.64e15;
  const loaded = E.sanitize(JSON.parse(JSON.stringify(future)), 5000);
  assert.equal(loaded.lastAt, 5000, "a save stamped in the future is brought back to now on load");
  const dust = loaded.dust;
  E.advance(loaded, 6000, { offline: true });
  assert.ok(loaded.dust > dust, "so production resumes at once instead of waiting for that date");
});
test("mission result survives a save round trip; reward and story choice can only be claimed once", () => {
  const s = ready();
  assert.equal(E.startMission(s, "wreck"), true);
  assert.equal(E.startMission(s, "echo"), false);
  E.advance(s, s.lastAt + 90000, { offline: true });
  const restored = E.sanitize(JSON.parse(JSON.stringify(s)), s.lastAt);
  assert.deepEqual(restored.result, s.result);
  assert.equal(E.claimMission(restored), false);
  assert.equal(E.claimMission(restored, "repair"), true);
  assert.equal(restored.modules.medbay, 1);
  const after = structuredClone(restored);
  assert.equal(E.claimMission(restored, "repair"), false);
  assert.deepEqual(restored, after);
  assert.equal(restored.lore.length, 1);
  assert.equal(restored.run.choices, 1);
});
test("risk outcomes are deterministic across reload and failures have no dust penalty", () => {
  const s = ready();
  E.startMission(s, "echo");
  const restored = E.sanitize(JSON.parse(JSON.stringify(s)), s.lastAt);
  E.advance(s, s.lastAt + 150000);
  E.advance(restored, restored.lastAt + 150000);
  assert.deepEqual(s.result, restored.result);
  s.result.succeeded = false;
  s.result.dust = 0;
  s.result.samples = 1;
  s.result.module = null;
  const dust = s.dust;
  E.claimMission(s);
  assert.equal(s.dust, dust);
  assert.equal(s.samples, 1);
});
test("golden beacon expires, cannot be claimed twice, and recovery route adds a finite burst", () => {
  const s = ready();
  s.run.route = "reclaim";
  E.advance(s, s.lastAt + 45000);
  assert.ok(s.beacon.expiresAt);
  assert.ok(E.claimBeacon(s));
  assert.equal(s.burstUntil, s.clock + 20);
  assert.equal(E.claimBeacon(s), 0);
  const raw = E.rawRate(s);
  assert.equal(E.productionRate(s), raw * 2);
  E.advance(s, s.lastAt + 20000);
  assert.equal(E.productionRate(s), raw);
  s.beacon.expiresAt = s.clock;
  assert.equal(E.claimBeacon(s), 0);
});
test("jump preserves permanent progress and blocks pending exploration", () => {
  const s = ready();
  s.run.dust = D.PRESTIGE_DUST;
  s.modules.medbay = 2;
  s.equipped = ["medbay"];
  s.samples = 7;
  s.lore = [{ story: "hospital", choice: "repair" }];
  s.starport = 1;
  s.research = ["laser"];
  s.clock = 1200;
  E.startMission(s, "belt");
  assert.equal(E.prestige(s), false);
  s.mission = null;
  assert.equal(E.prestige(s), 4);
  assert.equal(s.rebirths, 1);
  assert.equal(s.buildings.drone, 1);
  assert.equal(s.dust, 12);
  assert.deepEqual(s.research, []);
  assert.equal(s.modules.medbay, 2);
  assert.equal(s.samples, 7);
  assert.equal(s.lore.length, 1);
  assert.equal(s.starport, 1);
  assert.equal(s.automation.enabled, true);
  assert.equal(s.run.routeChosen, false);
  assert.equal(s.records[0].seconds, 1200);
});
test("starport spends available cores without removing historical production bonus", () => {
  const s = ready();
  const first = D.PORT[0];
  s.cores = s.totalCores = first.cores + 2;
  s.samples = first.samples;
  const rate = E.rawRate(s);
  assert.equal(E.repairPort(s), true);
  assert.equal(s.cores, 2);
  assert.equal(s.totalCores, first.cores + 2);
  assert.equal(E.rawRate(s), rate);
  assert.equal(s.samples, 0);
  assert.equal(E.repairPort(s), false);
  assert.equal(s.starport, 1);
});
test("equipment has two slots and no duplicate stacking", () => {
  const s = ready();
  s.modules = { battery: 1, scanner: 2, nav: 3 };
  assert.ok(E.equip(s, "battery"));
  assert.ok(E.equip(s, "scanner"));
  assert.equal(E.equip(s, "nav"), false);
  assert.ok(E.equip(s, "battery"));
  assert.ok(E.equip(s, "nav"));
  assert.equal(s.equipped.length, 2);
});
test("legacy migration preserves every field, original text and live v2 save", () => {
  const old = {
    version: 31,
    dust: 123456.7,
    runDust: 999999,
    lifetimeDust: 9e8,
    cores: 8,
    totalCores: 40,
    rebirths: 2,
    buildings: { drone: 25, sail: 14, lab: 99, dyson: 3 },
    upgrades: ["gloves", "unrecognized-research"],
    expedition: { active: { sector: 4, finishesAt: 123 } },
    season: { unclaimed: ["reward-7"] },
    starfall: { coins: 22 },
  };
  const text = JSON.stringify(old, null, 2);
  const storage = memory({ [S.LEGACY_KEY]: text });
  const migrated = S.restore(storage, text, 1000);
  assert.deepEqual(migrated.legacyArchive, old);
  assert.equal(migrated.dust, old.dust);
  assert.equal(migrated.cores, old.cores);
  assert.equal(migrated.buildings.drone, 25);
  assert.equal(storage.getItem(S.LEGACY_KEY), text);
  assert.equal(storage.getItem(S.LEGACY_BACKUP), text);
  assert.deepEqual(E.sanitize(migrated).legacyArchive, old);
});
test("corrupt and future records stay intact; failed backup aborts restore", () => {
  for (const text of [
    "{broken",
    JSON.stringify({ schema: "salvage-orbit", version: 99 }),
  ]) {
    const store = memory({ [S.KEY]: text });
    assert.ok(S.load(store).error);
    assert.equal(store.getItem(S.KEY), text);
  }
  const original = JSON.stringify(ready()),
    store = memory({ [S.KEY]: original });
  store.setItem = () => {
    throw new Error("QuotaExceededError");
  };
  assert.throws(
    () => S.restore(store, JSON.stringify(E.createState(0))),
    /Quota/,
  );
  assert.equal(store.getItem(S.KEY), original);
});
test("untrusted save text cannot become executable journal markup or unlock unknown systems", () => {
  const raw = ready();
  raw.journal = [{ text: '<img src=x onerror="alert(1)">', clock: 0 }];
  raw.run.route = "unknown";
  raw.research = ["free-nuclear-power"];
  raw.modules = { unknown: 99999 };
  raw.equipped = ["unknown"];
  const s = E.sanitize(raw);
  assert.equal(s.run.route, "industry");
  assert.deepEqual(s.research, []);
  assert.deepEqual(s.equipped, []);
  assert.equal(E.reachable(s, "unknown"), false);
  // Rendering escapes journal text; browser coverage verifies this with a malicious imported journal.
  assert.equal(s.journal[0].text, raw.journal[0].text);
});
test("every story choice permits later crafting and upgrading without changing the choice or repeating rewards", () => {
  for (const [story, id] of [
    ["hospital", "medbay"],
    ["garden", "solar"],
  ]) {
    for (const choice of D.STORIES[story].choices) {
      const s = ready();
      s.samples = 50;
      assert.equal(E.moduleOffer(s, id).unlocked, false);
      assert.equal(E.buildModule(s, id), false);
      s.result = {
        id: story === "hospital" ? "wreck" : "garden",
        story,
        succeeded: true,
        dust: 50,
        samples: 2,
        module: null,
      };
      assert.ok(E.claimMission(s, choice.id));
      const dust = s.dust,
        lore = structuredClone(s.lore),
        choices = s.run.choices;
      const initialSamples = s.samples,
        initialLevel = s.modules[id] || 0;
      while ((s.modules[id] || 0) < D.MODULE_MAX_LEVEL)
        assert.ok(E.buildModule(s, id));
      assert.equal(
        initialSamples - s.samples,
        D.MODULE_UPGRADE_SAMPLES.reduce((a, b) => a + b, 0) +
          (initialLevel ? 0 : D.MODULES.find((m) => m.id === id).samples),
      );
      assert.equal(E.buildModule(s, id), false);
      assert.equal(E.claimMission(s, choice.id), false);
      assert.deepEqual(s.lore, lore);
      assert.equal(s.run.choices, choices);
      assert.equal(s.dust, dust);
      assert.equal(s.modules[id], 3);
    }
  }
});
test("workshop costs come from real safe exploration, all five modules reach level three, and full slots are preserved", () => {
  const s = ready();
  s.run.route = "explore";
  assert.equal(E.buildModule(s, "battery"), false);
  assert.ok(E.research(s, "navigation"));
  function voyage(id, choice) {
    assert.ok(E.startMission(s, id));
    E.advance(s, s.lastAt + (s.mission.end - s.clock) * 1000, {
      offline: true,
    });
    assert.ok(E.claimMission(s, choice));
  }
  voyage("wreck", "preserve");
  s.cores = s.totalCores = 4;
  assert.ok(E.repairPort(s));
  voyage("garden", "scrap");
  for (const m of D.MODULES) {
    while ((s.modules[m.id] || 0) < 3) {
      const offer = E.moduleOffer(s, m.id);
      while (s.samples < offer.samples) voyage("belt");
      const slots = [...s.equipped];
      assert.ok(E.buildModule(s, m.id));
      if (slots.length === 2) assert.deepEqual(s.equipped, slots);
    }
  }
  assert.equal(s.equipped.length, 2);
  assert.deepEqual(s.lore, [
    { story: "hospital", choice: "preserve" },
    { story: "garden", choice: "scrap" },
  ]);
  const before = structuredClone(s);
  assert.equal(E.buildModule(s, "battery"), false);
  assert.equal(E.buildModule(s, "unknown"), false);
  assert.deepEqual(s, before);
  s.samples = 0;
  s.modules.nav = 1;
  const poor = structuredClone(s);
  assert.equal(E.buildModule(s, "nav"), false);
  assert.deepEqual(s, poor);
});
test("purchase previews match actual milestone, research, core, route and equipped effects without mutating state", () => {
  for (const route of D.ROUTES) {
    for (const id of ["drone", "sail"]) {
      const s = ready();
      s.run.route = route.id;
      s.buildings = { drone: 9, sail: 24, forge: 2, relay: 0 };
      s.totalCores = 16;
      s.research = ["panels", "network", "compact"];
      s.modules = { medbay: 3, solar: 2 };
      s.equipped = ["medbay", "solar"];
      assert.ok(E.startMission(s, "belt"));
      s.burstUntil = s.clock + 20;
      const before = structuredClone(s),
        rate = E.productionRate(s);
      const p = E.purchasePreview(s, id, 10);
      assert.deepEqual(s, before, "preview cannot change progress or RNG");
      assert.equal(E.buy(s, id, 10), p.count);
      assert.ok(Math.abs(E.productionRate(s) - rate - p.delta) < 1e-8);
      assert.equal(before.dust - s.dust, p.cost);
      assert.equal(
        p.payback,
        Math.ceil(p.cost / (p.delta / 2)),
        "burst is excluded from payback",
      );
    }
  }
  const poor = E.createState(0);
  poor.dust = 12;
  assert.equal(E.purchasePreview(poor, "drone", "max").count, 1);
  assert.equal(E.purchasePreview(poor, "sail").count, 0);
  poor.buildings.drone = 10000;
  assert.equal(E.purchasePreview(poor, "drone").count, 0);
});
test("income ETA accounts for burst expiry and mission diversion ending and stays finite or unknown", () => {
  const s = E.createState(0);
  assert.equal(E.incomeEta(s, 12), null);
  assert.equal(E.incomeEta(s, 0), 0);
  s.buildings.drone = 1;
  s.run.dust = 600;
  s.run.route = "explore";
  assert.ok(E.startMission(s, "belt"));
  s.burstUntil = 20;
  const source = structuredClone(s);
  for (const missing of [10, 50, 100]) {
    const predicted = E.incomeEta(s, missing);
    const actual = structuredClone(s),
      initial = actual.dust;
    while (actual.dust - initial < missing)
      E.advance(actual, actual.lastAt + 1000, { offline: true });
    assert.equal(predicted, actual.clock);
  }
  assert.deepEqual(s, source);
  assert.equal(E.incomeEta(s, Infinity), null);
});
test("unclaimed reports outrank construction, routes and jumps, and every next goal remains reachable", () => {
  for (const drone of [0, 1, 10, 50]) {
    for (const dust of [0, 599, 600, D.PRESTIGE_DUST]) {
      const s = ready();
      s.buildings.drone = drone;
      s.run.dust = dust;
      s.run.routeChosen = false;
      s.result = {
        id: "wreck",
        story: "hospital",
        succeeded: true,
        dust: 10,
        samples: 2,
        module: null,
      };
      const goal = E.nextGoal(s);
      assert.equal(goal.action, "explore");
      assert.equal(goal.focus, "report");
      assert.equal(goal.eta, 0);
      assert.ok(E.reachable(s, goal.action));
      s.result = null;
      assert.ok(E.reachable(s, E.nextGoal(s).action));
    }
  }
  const s = ready();
  assert.equal(E.nextGoal(s).focus, "research-laser");
  s.research = ["laser"];
  assert.equal(E.nextGoal(s).action, "explore");
  s.lore = [{ story: "hospital", choice: "preserve" }];
  s.research = D.RESEARCH.map((r) => r.id);
  s.discoveries = 1;
  assert.match(E.nextGoal(s).focus, /^building-/, "an expansion that is already paid for comes before optional exploring");
  s.dust = 0;
  assert.equal(E.nextGoal(s).focus, "mission-belt");
  s.discoveries = 2;
  assert.equal(E.nextGoal(s).focus, "mission-echo");
  s.discoveries = 3;
  assert.match(E.nextGoal(s).focus, /^building-/);
  assert.ok(Number.isFinite(E.nextGoal(s).eta));
});
test("opening goals keep the player busy while the first ship is out and prefer quick milestones", () => {
  const s = ready();
  s.research = D.RESEARCH.map((r) => r.id);
  s.dust = 0;
  assert.ok(E.startMission(s, "wreck"));
  assert.equal(E.nextGoal(s).focus, "active-mission", "nothing affordable yet: show the trip");
  s.dust = 2000;
  const waiting = E.nextGoal(s);
  assert.match(waiting.focus, /^building-/, "unspent dust during the wait points to expansion");
  assert.match(waiting.detail, /探索船约 .+后带回第一段故事/);
  s.dust = 0;
  assert.ok(!E.nextGoal(s).estimate, "the trip's countdown is exact, not a production estimate");
  s.dust = 2000;
  s.clock = s.mission.end - 20;
  assert.equal(E.nextGoal(s).focus, "active-mission", "in the last 30 s the return stays in view");
  const later = ready();
  later.lore = [{ story: "hospital", choice: "preserve" }];
  later.research = D.RESEARCH.map((r) => r.id);
  later.discoveries = 3;
  later.dust = 0;
  const goal = E.nextGoal(later);
  assert.match(goal.focus, /^building-/);
  const quick = D.BUILDINGS.filter((b) => E.buildingCost(later, b.id) < Infinity)
    .map((b) => {
      const target = D.MILESTONES.find((n) => n > later.buildings[b.id]);
      return target && E.purchaseImpact(later, b.id, target - later.buildings[b.id]);
    })
    .filter((p) => p && p.count && p.delta > 0 && p.wait !== null && p.wait <= 90);
  if (quick.length) assert.ok(goal.eta <= 90, "a milestone reachable within 90 s is preferred");
});
test("starport repair goals send the player exploring when samples are short", () => {
  const s = ready();
  s.research = D.RESEARCH.map((r) => r.id);
  s.lore = [{ story: "hospital", choice: "preserve" }];
  s.discoveries = 3;
  s.rebirths = 1;
  s.starport = 1;
  const stage = D.PORT[1];
  s.cores = stage.cores;
  s.samples = stage.samples - 3;
  s.dust = 0;
  const short = E.nextGoal(s);
  assert.equal(short.focus, "mission-belt", "short on samples: point at a safe trip, not a locked button");
  assert.match(short.detail, /还差 3 份样本/);
  assert.ok(E.startMission(s, "belt"));
  const out = E.nextGoal(s);
  assert.equal(out.focus, "active-mission");
  assert.ok(!out.estimate);
  assert.equal(out.eta, s.mission.end - s.clock);
  s.mission = null;
  s.samples = stage.samples;
  const repair = E.nextGoal(s);
  assert.equal(repair.focus, "port-panel");
  assert.equal(repair.eta, 0);
  s.cores = stage.cores - 1;
  s.samples = 0;
  assert.notEqual(E.nextGoal(s).focus, "mission-belt", "without the cores the samples are not the next step");
});
test("local milestone timings distinguish visible and offline seconds, record once and survive a jump and reload", () => {
  const s = E.createState(0);
  E.advance(s, 5000, { active: true });
  s.dust = 12;
  assert.equal(E.buy(s, "drone"), 1);
  const firstDrone = structuredClone(s.timing.events.drone);
  assert.deepEqual(firstDrone, {
    elapsedSeconds: 5,
    foregroundSeconds: 5,
    offlineSeconds: 0,
    run: 1,
    source: "manual",
  });
  E.advance(s, 105000, { offline: true });
  s.run.dust = 600;
  assert.ok(E.research(s, "laser"));
  assert.equal(s.timing.events.research.elapsedSeconds, 105);
  assert.equal(s.timing.events.research.foregroundSeconds, 5);
  assert.equal(s.timing.events.research.offlineSeconds, 100);
  s.dust = 100;
  E.buy(s, "drone");
  assert.deepEqual(s.timing.events.drone, firstDrone);
  E.startMission(s, "wreck");
  E.advance(s, s.lastAt + 90000, { active: true });
  E.claimMission(s, "preserve");
  s.run.dust = D.PRESTIGE_DUST;
  assert.equal(E.prestige(s), 4);
  const timing = structuredClone(s.timing);
  assert.equal(timing.events.report.foregroundSeconds, 95);
  assert.equal(timing.events.prestige.run, 1);
  assert.deepEqual(E.sanitize(s, s.lastAt).timing, timing);
  E.advance(s, s.lastAt + 1000, { active: true });
  E.buy(s, "drone");
  assert.deepEqual(s.timing.events.drone, firstDrone);
  const auto = ready();
  auto.rebirths = 4;
  E.configure(auto, { enabled: true, research: true, dispatch: true });
  E.startMission(auto, "belt");
  E.advance(auto, auto.lastAt + 120000, { offline: true });
  assert.equal(auto.timing.events.drone.source, "offline");
  assert.equal(auto.timing.events.research.source, "offline");
  assert.equal(auto.timing.events.report.source, "offline");
  assert.equal(auto.timing.foregroundSeconds, 0);
});
test("v3.0 saves retain inventory, pending missions and archives; missing timing data starts now without fabricated events", () => {
  const raw = ready();
  delete raw.timing;
  raw.modules = { medbay: 2, solar: 1 };
  raw.equipped = ["medbay", "solar"];
  raw.lore = [
    { story: "hospital", choice: "preserve" },
    { story: "garden", choice: "scrap" },
  ];
  raw.samples = 17;
  raw.clock = 123;
  raw.legacyArchive = {
    buildings: { lab: 20 },
    expedition: { active: true },
    season: { unclaimed: [7] },
  };
  E.startMission(raw, "belt");
  const restored = E.sanitize(raw, raw.lastAt);
  for (const key of [
    "dust",
    "cores",
    "samples",
    "modules",
    "equipped",
    "lore",
    "buildings",
    "research",
    "mission",
    "legacyArchive",
  ])
    assert.deepEqual(restored[key], raw[key], key);
  assert.equal(restored.timing.sinceClock, 123);
  assert.equal(restored.timing.late, true);
  assert.deepEqual(restored.timing.events, {});
  assert.ok(E.moduleOffer(restored, "medbay").available);
  restored.timing = {
    sinceClock: -100,
    foregroundSeconds: Infinity,
    offlineSeconds: 999,
    events: {
      drone: {
        elapsedSeconds: 999,
        foregroundSeconds: 999,
        offlineSeconds: 999,
        run: -1,
        source: "manual",
      },
      research: { source: '<img src=x onerror="alert(1)">' },
      unknown: { source: "manual" },
    },
  };
  const cleaned = E.sanitize(restored, restored.lastAt).timing;
  assert.equal(
    cleaned.foregroundSeconds + cleaned.offlineSeconds <= restored.clock,
    true,
  );
  assert.equal(cleaned.events.drone.elapsedSeconds, restored.clock);
  assert.equal(cleaned.events.drone.offlineSeconds, 0);
  assert.equal(cleaned.events.research, undefined);
  assert.equal(cleaned.events.unknown, undefined);
});
test("return briefing is observational: actual purchases, research, income and net balance match the unchanged simulation", () => {
  const s = ready();
  s.rebirths = 4;
  E.configure(s, { enabled: true, research: true, dispatch: true });
  E.startMission(s, "belt");
  const before = E.progressSnapshot(s),
    plain = structuredClone(s);
  const report = E.advance(s, s.lastAt + 600000, {
    offline: true,
    report: true,
  });
  E.advance(plain, plain.lastAt + 600000, { offline: true });
  assert.deepEqual(s, plain);
  assert.ok(report.spentDust > 0);
  assert.ok(report.buildings.length > 0);
  assert.deepEqual(report.research, s.research);
  assert.equal(report.netDust, s.dust - before.dust);
  assert.ok(Math.abs(report.dust - report.spentDust - report.netDust) < 1e-7);
  assert.equal(report.samples, s.samples - before.samples);
  assert.equal(report.missionsCompleted, report.reportsClaimed);
  assert.ok(report.reportsClaimed >= 4);
  assert.equal(report.pending, null);
});
test("return briefing leaves a story pending, counts failed voyages, and never claims a story reward", () => {
  const s = ready();
  s.rebirths = 4;
  E.configure(s, { dispatch: true });
  E.startMission(s, "wreck");
  const report = E.advance(s, s.lastAt + 600000, {
    offline: true,
    report: true,
  });
  assert.equal(report.missionsCompleted, 1);
  assert.equal(report.reportsClaimed, 0);
  assert.equal(report.pending, "wreck");
  assert.equal(report.story, "hospital");
  assert.deepEqual(s.lore, []);
  assert.equal(s.samples, 0);
  const failed = ready();
  E.startMission(failed, "echo");
  failed.mission.succeeded = false;
  const failure = E.advance(failed, failed.lastAt + 150000, {
    offline: true,
    report: true,
  });
  assert.equal(failure.missionsCompleted, 1);
  assert.equal(failure.reportsClaimed, 0);
  assert.equal(failure.samples, 0);
});
test("background briefing aggregates several ticks and still respects the eight-hour cap", () => {
  const a = ready(),
    b = structuredClone(a),
    before = E.progressSnapshot(a);
  const totals = {
    seconds: 0,
    dust: 0,
    spentDust: 0,
    missionsCompleted: 0,
    reportsClaimed: 0,
    capped: false,
  };
  for (let i = 0; i < 120; i++) {
    const report = E.advance(a, a.lastAt + 1000, {
      offline: true,
      report: true,
    });
    for (const key of Object.keys(totals))
      if (key !== "capped") totals[key] += report[key];
  }
  const report = E.advance(b, b.lastAt + 120000, {
    offline: true,
    report: true,
  });
  assert.deepEqual(E.returnReport(a, before, totals), report);
  const capped = E.advance(a, a.lastAt + 48 * 3600000, {
    offline: true,
    report: true,
  });
  assert.equal(capped.seconds, D.OFFLINE_SECONDS);
  assert.equal(capped.capped, true);
});
function chapterReady() {
  const s = ready();
  s.starport = 3;
  s.rebirths = 4;
  s.cores = 12;
  s.totalCores = 28;
  s.samples = 60;
  s.modules = { nav: 2, scanner: 2 };
  s.equipped = ["nav", "scanner"];
  s.research = ["navigation"];
  s.lore = [
    { story: "hospital", choice: "preserve" },
    { story: "garden", choice: "preserve" },
  ];
  s.run.choices = 2;
  return s;
}
test("chapter two gates each sector and construction in sequence, including actually equipped level-two gear", () => {
  const s = ready();
  assert.ok(E.missionLock(s, "message"));
  assert.equal(E.startMission(s, "message"), false);
  assert.equal(E.buildProject(s, "relay"), false);
  s.starport = 3;
  assert.match(E.missionLock(s, "message"), /最后一盏手术灯/);
  s.lore = [{ story: "hospital", choice: "scrap" }];
  assert.equal(E.missionLock(s, "message"), "");
  assert.match(E.missionLock(s, "seedbank"), /共鸣中继/);
  s.lore.push({ story: "relay", choice: "public" });
  s.cores = 2;
  s.samples = 10;
  assert.ok(E.buildProject(s, "relay"));
  assert.match(E.missionLock(s, "seedbank"), /等不到的日出/);
  s.lore.push({ story: "garden", choice: "scrap" });
  s.modules.nav = 2;
  assert.match(E.missionLock(s, "seedbank"), /装备 2 级/);
  assert.ok(E.equip(s, "nav"));
  assert.equal(E.missionLock(s, "seedbank"), "");
  assert.equal(E.buildProject(s, "nursery"), false);
  assert.equal(E.startMission(s, "horizon"), false);
  const unchanged = structuredClone(s);
  assert.equal(E.buildProject(s, "relay"), false);
  assert.equal(E.buildProject(s, "unknown"), false);
  assert.deepEqual(s, unchanged);
});
test("all nine old-choice combinations continue through three new stories without overwriting choices or automatic decisions", () => {
  for (const hospital of D.STORIES.hospital.choices)
    for (const garden of D.STORIES.garden.choices) {
      const s = chapterReady();
      s.lore[0].choice = hospital.id;
      s.lore[1].choice = garden.id;
      const original = structuredClone(s.lore);
      assert.match(
        E.storyText(s, "relay"),
        new RegExp(D.STORIES.relay.continuity.choices[hospital.id]),
      );
      assert.match(
        E.storyText(s, "nursery"),
        new RegExp(D.STORIES.nursery.continuity.choices[garden.id]),
      );
      for (const project of D.PROJECTS) {
        const before = structuredClone(s);
        assert.ok(E.startMission(s, project.mission));
        const saved = E.sanitize(s, s.lastAt);
        assert.deepEqual(
          saved.mission,
          s.mission,
          "long voyages must survive a reload",
        );
        E.configure(s, { dispatch: true });
        E.advance(s, s.lastAt + s.mission.seconds * 1000, { offline: true });
        assert.equal(s.result.story, project.story);
        assert.deepEqual(
          s.lore,
          before.lore,
          "automation never chooses chapter stories",
        );
        assert.ok(
          E.claimMission(
            s,
            D.STORIES[project.story].choices[
              D.STORIES.hospital.choices.indexOf(hospital)
            ].id,
          ),
        );
        const rate = E.rawRate(s),
          cores = s.totalCores;
        assert.ok(E.buildProject(s, project.id));
        assert.equal(s.totalCores, cores);
        if (project.id === "relay")
          assert.ok(Math.abs(E.rawRate(s) - rate * 1.05) < 1e-8);
        assert.equal(
          s.run.choices,
          2,
          "chapter choices do not consume the original two-story limit",
        );
        assert.equal(E.claimMission(s), false);
      }
      assert.deepEqual(s.lore.slice(0, 2), original);
      assert.deepEqual(
        s.chapter,
        D.PROJECTS.map((p) => p.id),
      );
      assert.equal(s.lore.length, 5);
      assert.deepEqual(E.sanitize(s, s.lastAt), s);
      const preview = E.missionPreview(s, "belt");
      const noBonus = structuredClone(s);
      noBonus.chapter = ["relay"];
      assert.equal(
        preview.samples,
        E.missionPreview(noBonus, "belt").samples + 1,
      );
      assert.ok(
        preview.seconds <=
          Math.ceil(E.missionPreview(noBonus, "belt").seconds * 0.9),
      );
      s.run.dust = D.PRESTIGE_DUST;
      assert.ok(E.prestige(s));
      assert.deepEqual(
        s.chapter,
        D.PROJECTS.map((p) => p.id),
      );
      assert.deepEqual(s.lore.slice(0, 2), original);
    }
});
test("chapter goals always lead to a reachable prerequisite, gear, sample, report or construction target", () => {
  const s = chapterReady();
  assert.equal(E.nextGoal(s).focus, "mission-message");
  s.lore.push({ story: "relay", choice: "public" });
  s.cores = 0;
  assert.equal(E.nextGoal(s).action, "jump");
  s.rebirths = 0;
  assert.equal(E.nextGoal(s).action, "fleet");
  assert.ok(E.reachable(s, E.nextGoal(s).action));
  s.cores = 12;
  s.rebirths = 4;
  s.samples = 0;
  assert.equal(E.nextGoal(s).focus, "mission-message");
  s.samples = 60;
  assert.equal(E.nextGoal(s).focus, "project-relay");
  E.buildProject(s, "relay");
  s.equipped = [];
  s.modules.nav = 1;
  s.samples = 0;
  assert.equal(E.nextGoal(s).focus, "mission-belt");
  s.samples = 60;
  assert.equal(E.nextGoal(s).focus, "module-nav");
  s.modules.nav = 2;
  s.equipped = ["nav"];
  assert.equal(E.nextGoal(s).focus, "mission-seedbank");
  E.startMission(s, "seedbank");
  assert.equal(E.nextGoal(s).focus, "active-mission");
  E.advance(s, s.lastAt + s.mission.seconds * 1000);
  assert.equal(E.nextGoal(s).focus, "report");
});
test("old saves gain only the optional empty chapter; invalid construction and repeat dispatch cannot unlock or replay chapter rewards", () => {
  const old = chapterReady();
  delete old.chapter;
  const restored = E.sanitize(old, old.lastAt);
  assert.deepEqual(restored, { ...old, chapter: [] });
  old.chapter = ["lighthouse", "unknown"];
  old.repeatId = "horizon";
  const cleaned = E.sanitize(old, old.lastAt);
  assert.deepEqual(cleaned.chapter, []);
  assert.equal(cleaned.repeatId, "belt");
  const s = chapterReady();
  s.modules.battery = 3;
  E.startMission(s, "message");
  E.advance(s, s.lastAt + s.mission.seconds * 1000);
  const samples = s.samples,
    reward = s.result.samples;
  assert.ok(E.claimMission(s, "power"));
  assert.equal(s.samples, samples + reward + 6);
  s.result = {
    id: "message",
    story: "relay",
    samples: 4,
    dust: 20,
    succeeded: true,
    module: null,
  };
  assert.equal(E.sanitize(s, s.lastAt).result.story, null);
});
test("auto dispatch pauses for a reachable new chapter story but still runs ordinary safe voyages when prerequisites are missing", () => {
  const s = chapterReady();
  E.configure(s, { dispatch: true });
  E.advance(s, s.lastAt + 1000);
  assert.equal(s.mission, null, "first new story awaits a deliberate dispatch");
  s.lore.push({ story: "relay", choice: "public" });
  assert.ok(E.buildProject(s, "relay"));
  s.modules.nav = 1;
  E.advance(s, s.lastAt + 1000);
  assert.equal(s.mission.id, "belt");
  assert.equal(
    E.nextGoal(s).focus,
    "module-nav",
    "ordinary automation must not hide the prerequisite goal",
  );
  s.modules.nav = 2;
  E.advance(s, s.lastAt + 120000);
  assert.equal(s.mission, null);
  assert.equal(s.result, null);
  assert.equal(E.nextGoal(s).focus, "mission-seedbank");
});
function thirdChapterReady() {
  const s = chapterReady();
  s.chapter = D.PROJECTS.map((p) => p.id);
  s.lore.push(
    { story: "relay", choice: "public" },
    { story: "nursery", choice: "seeds" },
    { story: "horizon", choice: "welcome" },
  );
  s.modules = { nav: 2, scanner: 2 };
  s.equipped = ["nav", "scanner"];
  s.research = ["navigation"];
  return s;
}
test("chapter three requires a deliberate preparation and previews real time, diversion and rewards without spending resources", () => {
  const s = thirdChapterReady(),
    before = structuredClone(s);
  const previews = D.EXPEDITION_PLANS.map((p) =>
    E.missionPreview(s, "white-noise", p.id),
  );
  assert.deepEqual(s, before);
  assert.ok(
    previews[0].seconds < previews[2].seconds &&
      previews[2].seconds < previews[1].seconds,
  );
  assert.ok(
    previews[0].diversion > previews[1].diversion &&
      previews[1].diversion > previews[2].diversion,
  );
  assert.ok(
    previews[1].dust > previews[2].dust && previews[2].dust > previews[0].dust,
  );
  assert.ok(
    previews[1].samples > previews[2].samples &&
      previews[2].samples > previews[0].samples,
  );
  assert.equal(E.startMission(s, "white-noise"), false);
  assert.equal(E.prepareMission(s, "false-beacon", "supply"), false);
  assert.equal(E.prepareMission(s, "white-noise", "unknown"), false);
  const unprepared = E.nextGoal(s);
  assert.ok(E.prepareMission(s, "white-noise", "supply"));
  const prepared = E.nextGoal(s);
  assert.ok(unprepared.title.startsWith("准备") && prepared.title.startsWith("派遣"));
  assert.notEqual(prepared.label, unprepared.label, "once a plan is chosen the goal button says to dispatch, not to prepare again");
  assert.match(prepared.detail, /准备方案已选好/);
  assert.equal(prepared.focus, unprepared.focus);
  assert.equal(s.dust, before.dust);
  assert.deepEqual(E.sanitize(s, s.lastAt), s);
  assert.ok(E.startMission(s, "white-noise"));
  for (const key of ["seconds", "diversion", "dust", "samples"])
    assert.equal(s.mission[key], previews[1][key]);
  assert.equal(s.mission.plan, "supply");
  assert.equal(s.campaign.preparation, null);
  assert.equal(E.prepareMission(s, "white-noise", "relay"), false);
});
test("nine old-choice combinations and every preparation and new decision finish chapter three with one-time rewards and original records", () => {
  for (const hospital of D.STORIES.hospital.choices)
    for (const garden of D.STORIES.garden.choices)
      for (let planIndex = 0; planIndex < 3; planIndex++)
        for (let choiceIndex = 0; choiceIndex < 3; choiceIndex++) {
          const s = thirdChapterReady();
          s.lore[0].choice = hospital.id;
          s.lore[1].choice = garden.id;
          const original = structuredClone(s.lore);
          E.configure(s, { dispatch: true });
          for (const [i, m] of D.MISSIONS.filter(
            (item) => item.campaign,
          ).entries()) {
            const plan = D.EXPEDITION_PLANS[(planIndex + i) % 3].id;
            assert.equal(E.campaignMission(s).id, m.id);
            assert.equal(E.missionLock(s, m.id), "");
            assert.ok(E.prepareMission(s, m.id, plan));
            assert.ok(E.startMission(s, m.id));
            assert.deepEqual(E.sanitize(s, s.lastAt), s);
            E.advance(s, s.lastAt + (s.mission.seconds + 600) * 1000, {
              offline: true,
            });
            assert.equal(
              s.result.story,
              m.story,
              "offline automation must wait for each decision",
            );
            assert.equal(s.campaign.completed.length, i);
            assert.match(
              E.storyText(s, m.story),
              new RegExp(D.EXPEDITION_PLANS[(planIndex + i) % 3].report),
            );
            const result = structuredClone(s.result);
            assert.ok(
              E.claimMission(
                s,
                D.STORIES[m.story].choices[(choiceIndex + i) % 3].id,
              ),
            );
            const awarded = {
              dust: s.dust,
              samples: s.samples,
              modules: structuredClone(s.modules),
            };
            s.result = result;
            assert.equal(
              E.claimMission(s, D.STORIES[m.story].choices[0].id),
              false,
            );
            assert.deepEqual(
              { dust: s.dust, samples: s.samples, modules: s.modules },
              awarded,
            );
            assert.equal(E.sanitize(s, s.lastAt).result, null);
            s.result = null;
          }
          assert.deepEqual(s.lore.slice(0, 5), original);
          assert.equal(s.lore.length, 8);
          assert.equal(s.run.choices, 2);
          assert.equal(s.campaign.completed.length, 3);
          assert.equal(s.repeatId, "supply-run");
          assert.ok(E.missionOptions(s).some((m) => m.id === "supply-run"));
          assert.equal(E.prepareMission(s, "first-convoy", "supply"), false);
          assert.deepEqual(E.sanitize(s, s.lastAt), s);
          assert.equal(E.routeArchive(s).chapter, 4);
          assert.equal(E.routeArchive(s).complete, false);
          E.configure(s, { dispatch: false });
          s.run.dust = D.PRESTIGE_DUST;
          const campaign = structuredClone(s.campaign),
            lore = structuredClone(s.lore);
          assert.ok(E.prestige(s));
          assert.deepEqual(s.campaign, campaign);
          assert.deepEqual(s.lore, lore);
          assert.deepEqual(E.sanitize(s, s.lastAt).campaign, campaign);
        }
});
test("long supply voyages and high-diversion calibration survive reload; offline claims never duplicate campaign rewards", () => {
  for (const plan of ["supply", "calibrate"]) {
    let s = thirdChapterReady();
    for (const id of ["white-noise", "false-beacon"]) {
      E.prepareMission(s, id, "relay");
      E.startMission(s, id);
      E.advance(s, s.lastAt + s.mission.seconds * 1000);
      E.claimMission(s, D.STORIES[s.result.story].choices[0].id);
    }
    s.equipped = [];
    E.prepareMission(s, "first-convoy", plan);
    E.startMission(s, "first-convoy");
    if (plan === "supply") assert.ok(s.mission.seconds > 300);
    else assert.ok(s.mission.diversion > 0.4);
    E.advance(s, s.lastAt + 5000);
    assert.deepEqual(E.sanitize(s, s.lastAt), s);
    const storage = memory({ [S.KEY]: JSON.stringify(s) });
    const loaded = S.load(storage, s.lastAt + 8 * 3600 * 1000);
    s = loaded.state;
    assert.equal(loaded.report.missionsCompleted, 1);
    assert.equal(s.result.plan, plan);
    assert.equal(s.campaign.completed.length, 2);
    assert.ok(E.claimMission(s, "watch"));
    S.save(storage, s);
    const again = S.load(storage, s.lastAt);
    assert.equal(again.state.result, null);
    assert.equal(again.state.campaign.completed.length, 3);
    assert.equal(again.state.samples, s.samples);
  }
});
test("v32 records gain only optional campaign data; invalid preparations, out-of-order records and fabricated reports cannot skip the story", () => {
  const old = thirdChapterReady();
  delete old.campaign;
  assert.equal(D.VERSION, 32);
  assert.deepEqual(E.sanitize(old, old.lastAt), {
    ...old,
    campaign: { completed: [], preparation: null },
  });
  const invalid = {
    ...old,
    campaign: {
      completed: [{ id: "first-convoy", plan: "supply" }],
      preparation: { id: "false-beacon", plan: "relay" },
    },
  };
  invalid.lore.push({ story: "arrival", choice: "watch" });
  const clean = E.sanitize(invalid, invalid.lastAt);
  assert.deepEqual(clean.campaign, { completed: [], preparation: null });
  assert.equal(clean.lore.length, 5);
  for (const result of [
    { id: "first-convoy", plan: "supply", story: "arrival", succeeded: true },
    {
      id: "white-noise",
      plan: "unknown",
      story: "observations",
      succeeded: true,
    },
    { id: "white-noise", plan: "supply", story: null, succeeded: true },
    {
      id: "white-noise",
      plan: "supply",
      story: "observations",
      succeeded: false,
    },
  ])
    assert.equal(E.sanitize({ ...old, result }, old.lastAt).result, null);
});
test("campaign goals expose reachable research, sample and gear prerequisites; archives reflect old decisions and rereading is observational", () => {
  const s = thirdChapterReady();
  s.research = [];
  assert.equal(E.nextGoal(s).focus, "research-navigation");
  s.research = ["navigation"];
  s.modules.scanner = 1;
  s.samples = 0;
  assert.equal(E.nextGoal(s).focus, "mission-belt");
  s.samples = 10;
  assert.equal(E.nextGoal(s).focus, "module-scanner");
  s.modules.scanner = 2;
  s.equipped = ["nav"];
  assert.equal(E.nextGoal(s).focus, "module-scanner");
  E.equip(s, "scanner");
  assert.equal(E.nextGoal(s).focus, "mission-white-noise");
  for (const route of D.ROUTES) {
    s.run.route = route.id;
    assert.ok(E.reachable(s, E.nextGoal(s).action));
  }
  const before = structuredClone(s),
    archive = E.routeArchive(s);
  assert.deepEqual(s, before);
  assert.equal(archive.chapter, 3);
  assert.equal(archive.characters.length, 2);
  assert.equal(archive.letters.length, 2);
  assert.equal(archive.entries[0].choice, s.lore[0].choice);
  assert.match(archive.letters[0].text, /备用电源|拆解登记|平安讯息/);
  assert.ok(!archive.characters.some((c) => c.id === "qiyue"));
});
test("automation waits for manual campaign and council preparations; the unlocked safe supply route remains playable", () => {
  const s = thirdChapterReady();
  E.configure(s, { dispatch: true });
  E.advance(s, s.lastAt + 8 * 3600 * 1000, { offline: true });
  assert.equal(s.mission, null);
  assert.equal(s.result, null);
  assert.equal(s.campaign.completed.length, 0);
  for (const m of D.MISSIONS.filter((item) => item.campaign)) {
    E.prepareMission(s, m.id, "relay");
    E.startMission(s, m.id);
    E.advance(s, s.lastAt + s.mission.seconds * 1000);
    assert.equal(E.nextGoal(s).focus, "report");
    E.claimMission(s, D.STORIES[m.story].choices[0].id);
  }
  const lore = structuredClone(s.lore),
    samples = s.samples;
  E.advance(s, s.lastAt + 1000);
  assert.equal(
    s.mission,
    null,
    "the new council story awaits manual preparation",
  );
  assert.ok(E.startMission(s, "supply-run"));
  assert.equal(s.mission.id, "supply-run");
  E.advance(s, s.lastAt + s.mission.seconds * 1000);
  assert.equal(s.result, null);
  assert.ok(s.samples > samples);
  assert.deepEqual(s.lore, lore);
});
function finishVoyage(s, id, plan = "relay", choice) {
  assert.ok(E.prepareMission(s, id, plan));
  assert.ok(E.startMission(s, id));
  E.advance(s, s.lastAt + s.mission.seconds * 1000, { offline: true });
  assert.ok(
    E.claimMission(s, choice || D.STORIES[s.result.story].choices[0].id),
  );
}
function fourthChapterReady() {
  const s = thirdChapterReady();
  for (const m of D.MISSIONS.filter((m) => m.campaign)) finishVoyage(s, m.id);
  return s;
}
test("v3.3 archives, prepared and active voyages gain only optional council/loadouts fields with no changes to resources or rewards", () => {
  for (const stage of ["ready", "prepared", "active", "report", "complete"]) {
    const old =
      stage === "complete" ? fourthChapterReady() : thirdChapterReady();
    if (["prepared", "active", "report"].includes(stage))
      E.prepareMission(old, "white-noise", "supply");
    if (["active", "report"].includes(stage))
      E.startMission(old, "white-noise");
    if (stage === "report")
      E.advance(old, old.lastAt + old.mission.seconds * 1000);
    delete old.council;
    delete old.loadouts;
    assert.deepEqual(E.sanitize(old, old.lastAt), {
      ...old,
      council: { completed: [], priority: null, preparation: null },
      loadouts: { production: null, voyage: null },
    });
  }
  assert.equal(D.VERSION, 32);
  assert.equal(S.KEY, "stellarOutpostIdleSave_v3");
});
test("fourth chapter requires the first convoy, a manual meeting and exactly one affordable permanent construction", () => {
  const s = thirdChapterReady();
  assert.equal(E.councilMission(s), null);
  assert.equal(E.prepareMission(s, "port-council", "relay"), false);
  assert.equal(E.buildPortFocus(s, "reception"), false);
  for (const m of D.MISSIONS.filter((m) => m.campaign)) finishVoyage(s, m.id);
  assert.equal(E.nextGoal(s).focus, "mission-port-council");
  assert.equal(E.prepareMission(s, "old-observatory", "relay"), false);
  finishVoyage(s, "port-council");
  assert.equal(E.nextGoal(s).focus, "port-focus");
  assert.equal(E.prepareMission(s, "old-observatory", "relay"), false);
  s.samples = 17;
  const before = structuredClone(s);
  assert.equal(E.buildPortFocus(s, "archive"), false);
  assert.equal(E.buildPortFocus(s, "unknown"), false);
  assert.deepEqual(s, before);
  assert.equal(E.nextGoal(s).focus, "mission-supply-run");
  s.samples = 18;
  const cores = s.totalCores;
  assert.ok(E.buildPortFocus(s, "archive"));
  assert.equal(s.samples, 0);
  assert.equal(s.totalCores, cores);
  assert.equal(s.council.priority, "archive");
  const built = structuredClone(s);
  for (const p of D.PORT_FOCUSES)
    assert.equal(E.buildPortFocus(s, p.id), false);
  assert.deepEqual(s, built);
});
test("all nine original choices, every port direction, preparation and new choice reach the same fourth-chapter finish with one-time rewards", () => {
  for (const hospital of D.STORIES.hospital.choices)
    for (const garden of D.STORIES.garden.choices)
      for (const focus of D.PORT_FOCUSES)
        for (let index = 0; index < 3; index++) {
          const s = fourthChapterReady();
          s.lore[0].choice = hospital.id;
          s.lore[1].choice = garden.id;
          const original = structuredClone(s.lore),
            campaign = structuredClone(s.campaign);
          E.configure(s, { dispatch: true });
          for (const [i, m] of D.COUNCIL_MISSIONS.entries()) {
            if (i === 1) assert.ok(E.buildPortFocus(s, focus.id));
            assert.equal(E.councilMission(s).id, m.id);
            assert.ok(E.reachable(s, E.nextGoal(s).action));
            const plan = D.EXPEDITION_PLANS[(index + i) % 3].id;
            assert.ok(E.prepareMission(s, m.id, plan));
            const preview = E.missionPreview(s, m.id);
            assert.ok(E.startMission(s, m.id));
            for (const key of ["seconds", "diversion", "samples", "dust"])
              assert.equal(s.mission[key], preview[key]);
            assert.deepEqual(E.sanitize(s, s.lastAt), s);
            E.advance(s, s.lastAt + (s.mission.seconds + 120) * 1000, {
              offline: true,
            });
            assert.equal(s.result.story, m.story);
            assert.equal(s.council.completed.length, i);
            const result = structuredClone(s.result),
              decision = D.STORIES[m.story].choices[(index + i) % 3].id;
            assert.ok(E.claimMission(s, decision));
            const awarded = structuredClone(s);
            s.result = result;
            assert.equal(E.claimMission(s, decision), false);
            assert.equal(E.sanitize(s, s.lastAt).result, null);
            s.result = null;
            assert.deepEqual(s, awarded);
          }
          assert.equal(s.council.completed.length, 3);
          assert.equal(E.councilMission(s), null);
          assert.equal(s.lore.length, 11);
          assert.deepEqual(s.lore.slice(0, 8), original);
          assert.deepEqual(s.campaign, campaign);
          assert.equal(s.run.choices, 2);
          assert.equal(E.routeArchive(s).chapter, 5);
          assert.equal(E.routeArchive(s).complete, false);
          assert.equal(E.routeArchive(s).letters.length, 8);
          assert.equal(E.routeArchive(s).priority, focus.name);
          assert.deepEqual(E.sanitize(s, s.lastAt), s);
          assert.match(E.storyText(s, "handoff-plan"), new RegExp(focus.text));
        }
});
test("port directions have distinct bounded effects on later voyages, never change old economy, and previews are observational", () => {
  const base = fourthChapterReady();
  finishVoyage(base, "port-council");
  const original = structuredClone(base),
    previews = [];
  for (const focus of D.PORT_FOCUSES) {
    const s = structuredClone(base);
    assert.ok(E.buildPortFocus(s, focus.id));
    const before = structuredClone(s);
    previews.push(E.missionPreview(s, "old-observatory", "relay"));
    for (const m of D.MISSIONS.filter((m) => !m.council && !m.rescue))
      assert.deepEqual(
        E.missionPreview(s, m.id, "relay"),
        E.missionPreview(base, m.id, "relay"),
      );
    assert.equal(E.rawRate(s), E.rawRate(base));
    assert.deepEqual(s, before);
  }
  assert.deepEqual(base, original);
  assert.ok(previews[0].diversion < previews[1].diversion);
  assert.equal(previews[1].samples, previews[0].samples + 2);
  assert.ok(previews[2].seconds < previews[0].seconds);
  assert.equal(previews[0].dust, previews[1].dust);
});
test("saved loadouts switch both slots atomically, preview real effects, follow upgrades and survive prestige/export/import", () => {
  const s = fourthChapterReady();
  s.modules.battery = 2;
  s.modules.medbay = 2;
  s.equipped = ["battery", "medbay"];
  assert.ok(E.saveLoadout(s, "production"));
  s.equipped = ["nav", "scanner"];
  assert.ok(E.saveLoadout(s, "voyage"));
  const before = structuredClone(s),
    production = E.loadoutPreview(s, "production", "port-council"),
    voyage = E.loadoutPreview(s, "voyage", "port-council");
  assert.deepEqual(s, before);
  assert.ok(production.rate > voyage.rate);
  assert.ok(voyage.mission.seconds < production.mission.seconds);
  assert.ok(E.applyLoadout(s, "production"));
  assert.deepEqual(s.equipped, ["battery", "medbay"]);
  assert.equal(E.rawRate(s), production.rate);
  assert.ok(E.applyLoadout(s, "voyage"));
  assert.equal(
    E.missionPreview(s, "port-council").seconds,
    voyage.mission.seconds,
  );
  s.modules.nav = 3;
  assert.ok(
    E.loadoutPreview(s, "voyage", "port-council").mission.seconds <
      voyage.mission.seconds,
  );
  const loadouts = structuredClone(s.loadouts),
    council = structuredClone(s.council);
  s.run.dust = D.PRESTIGE_DUST;
  assert.ok(E.prestige(s));
  assert.deepEqual(s.loadouts, loadouts);
  assert.deepEqual(s.council, council);
  const store = memory();
  S.save(store, s);
  assert.deepEqual(S.load(store, s.lastAt).state.loadouts, loadouts);
  assert.deepEqual(
    S.restore(store, JSON.stringify(s), s.lastAt).loadouts,
    loadouts,
  );
});
test("invalid or unavailable loadouts cannot partly change equipment; explicit empty loadouts remain valid", () => {
  const s = thirdChapterReady();
  for (const items of [
    ["nav", "unknown"],
    ["nav", "nav"],
    ["nav", "scanner", "battery"],
    "nav",
    ["solar"],
  ]) {
    s.loadouts.production = items;
    const before = structuredClone(s);
    assert.equal(E.applyLoadout(s, "production"), false);
    assert.equal(E.loadoutPreview(s, "production", "white-noise"), null);
    assert.deepEqual(s, before);
    const sanitized = E.sanitize(s, s.lastAt);
    assert.equal(sanitized.loadouts.production, null);
    assert.deepEqual(sanitized.equipped, s.equipped);
  }
  assert.equal(E.applyLoadout(s, "unknown"), false);
  assert.equal(E.saveLoadout(s, "unknown"), false);
  s.equipped = [];
  assert.ok(E.saveLoadout(s, "production"));
  assert.ok(E.applyLoadout(s, "production"));
  assert.deepEqual(E.sanitize(s, s.lastAt).loadouts.production, []);
});
test("long council supply voyages, high diversion and ecology samples survive gear changes/reloads/offline returns without altered snapshots", () => {
  for (const [focus, plan] of [
    ["reception", "calibrate"],
    ["ecology", "supply"],
    ["archive", "supply"],
  ]) {
    let s = fourthChapterReady();
    finishVoyage(s, "port-council");
    E.buildPortFocus(s, focus);
    finishVoyage(s, "old-observatory");
    E.prepareMission(s, "shared-watch", plan);
    E.startMission(s, "shared-watch");
    const snapshot = structuredClone(s.mission);
    s.equipped = [];
    E.saveLoadout(s, "production");
    E.applyLoadout(s, "production");
    assert.deepEqual(s.mission, snapshot);
    assert.equal(E.nextGoal(s).focus, "active-mission");
    assert.deepEqual(E.sanitize(s, s.lastAt).mission, snapshot);
    const store = memory({ [S.KEY]: JSON.stringify(s) });
    s = S.load(store, s.lastAt + 8 * 3600 * 1000).state;
    assert.equal(s.result.plan, plan);
    assert.equal(s.result.samples, snapshot.samples);
    assert.equal(s.result.dust, snapshot.dust);
    assert.equal(s.council.completed.length, 2);
    assert.ok(E.claimMission(s, "joint-watch"));
    S.save(store, s);
    assert.deepEqual(S.load(store, s.lastAt).state, s);
  }
});
test("council goals expose construction, samples, research, saved gear and pending reports while rejecting out-of-order records", () => {
  const s = fourthChapterReady();
  finishVoyage(s, "port-council");
  s.samples = 0;
  assert.equal(E.nextGoal(s).focus, "mission-supply-run");
  s.samples = 18;
  assert.equal(E.nextGoal(s).focus, "port-focus");
  E.buildPortFocus(s, "ecology");
  s.research = [];
  assert.equal(E.nextGoal(s).focus, "research-navigation");
  s.research = ["navigation"];
  E.saveLoadout(s, "voyage");
  s.equipped = [];
  assert.equal(E.nextGoal(s).focus, "loadouts");
  E.applyLoadout(s, "voyage");
  E.prepareMission(s, "old-observatory", "supply");
  E.startMission(s, "old-observatory");
  E.advance(s, s.lastAt + s.mission.seconds * 1000, { offline: true });
  assert.equal(E.nextGoal(s).focus, "report");
  assert.deepEqual(E.sanitize(s, s.lastAt), s);
  const invalid = fourthChapterReady();
  invalid.council = {
    completed: [{ id: "shared-watch", plan: "relay" }],
    priority: "ecology",
    preparation: { id: "old-observatory", plan: "relay" },
  };
  invalid.lore.push({ story: "handoff-plan", choice: "backup" });
  const cleaned = E.sanitize(invalid, invalid.lastAt);
  assert.deepEqual(cleaned.council, {
    completed: [],
    priority: null,
    preparation: null,
  });
  assert.equal(cleaned.lore.length, 8);
  for (const result of [
    {
      id: "shared-watch",
      plan: "relay",
      story: "handoff-plan",
      succeeded: true,
    },
    {
      id: "port-council",
      plan: "invalid",
      story: "council-log",
      succeeded: true,
    },
    { id: "port-council", plan: "relay", story: null, succeeded: true },
  ])
    assert.equal(
      E.sanitize({ ...invalid, result }, invalid.lastAt).result,
      null,
    );
});
test("eight hours offline never choose port construction or council stories; completed chapter and presets survive further production and jumps", () => {
  const s = fourthChapterReady();
  E.configure(s, { dispatch: true });
  const old = structuredClone(s.lore);
  E.advance(s, s.lastAt + 8 * 3600 * 1000, { offline: true });
  assert.equal(s.mission, null);
  assert.deepEqual(s.lore, old);
  finishVoyage(s, "port-council");
  E.advance(s, s.lastAt + 8 * 3600 * 1000, { offline: true });
  assert.equal(s.council.priority, null);
  assert.equal(s.council.completed.length, 1);
  E.configure(s, { dispatch: false });
  if (s.mission) E.advance(s, s.lastAt + s.mission.seconds * 1000);
  if (s.result) E.claimMission(s);
  E.buildPortFocus(s, "reception");
  finishVoyage(s, "old-observatory");
  finishVoyage(s, "shared-watch");
  E.saveLoadout(s, "voyage");
  const completed = structuredClone(s.council),
    lore = structuredClone(s.lore),
    loadouts = structuredClone(s.loadouts);
  E.configure(s, { dispatch: true });
  E.advance(s, s.lastAt + 1000);
  assert.equal(s.mission, null, "the new rescue waits for manual confirmation");
  assert.ok(
    E.startMission(s, "supply-run"),
    "ordinary safe voyages remain playable",
  );
  E.advance(s, s.lastAt + s.mission.seconds * 1000);
  assert.equal(s.result, null);
  assert.deepEqual(s.council, completed);
  assert.deepEqual(s.lore, lore);
  E.configure(s, { dispatch: false });
  assert.equal(s.mission, null);
  s.run.dust = D.PRESTIGE_DUST;
  assert.ok(E.prestige(s));
  assert.deepEqual(s.council, completed);
  assert.deepEqual(s.lore, lore);
  assert.deepEqual(s.loadouts, loadouts);
  assert.deepEqual(E.sanitize(s, s.lastAt), s);
});
function fifthChapterReady(focus = "reception") {
  const s = fourthChapterReady();
  finishVoyage(s, "port-council");
  assert.ok(E.buildPortFocus(s, focus));
  finishVoyage(s, "old-observatory");
  finishVoyage(s, "shared-watch");
  return s;
}
function rescueChecks(s, id) {
  for (const c of D.RESCUE_CONFIRMATIONS)
    assert.ok(E.confirmRescue(s, id, c.id));
}
function finishRescue(s, m, plan = "relay", choice) {
  if (m.requiresBackupBerth) assert.ok(E.confirmBackupBerth(s));
  rescueChecks(s, m.id);
  finishVoyage(s, m.id, plan, choice);
}
test("rescue requires the completed drill and manual energy; the resource-free plan works without ships, samples or lost records", () => {
  const early = fourthChapterReady();
  assert.equal(E.rescueUnlocked(early), false);
  assert.equal(E.rescueMission(early), null);
  assert.equal(E.arrangeRescueEnergy(early, "rotation"), false);
  assert.equal(E.confirmRescue(early, "convoy-relay", "observer"), false);
  assert.equal(E.adoptKeeperProtocol(early), false);
  const s = fifthChapterReady();
  s.samples = 0;
  s.buildings.drone = 1;
  const before = structuredClone(s),
    rate = E.rawRate(s);
  assert.equal(E.nextGoal(s).focus, "rescue-energy");
  assert.equal(E.startMission(s, "convoy-relay"), false);
  assert.equal(E.prepareMission(s, "convoy-relay", "relay"), false);
  assert.equal(E.rescueEnergyOffer(s, "arrays").available, false);
  assert.equal(E.rescueEnergyOffer(s, "observatory").available, false);
  assert.ok(E.arrangeRescueEnergy(s, "rotation"));
  assert.equal(E.arrangeRescueEnergy(s, "arrays"), false);
  assert.equal(E.arrangeRescueEnergy(s, "rotation"), false);
  assert.equal(E.rawRate(s), rate);
  for (const key of [
    "samples",
    "cores",
    "dust",
    "buildings",
    "research",
    "lore",
    "campaign",
    "council",
  ])
    assert.deepEqual(s[key], before[key]);
  assert.deepEqual(E.sanitize(s, s.lastAt), s);
  for (const m of D.RESCUE_MISSIONS) finishRescue(s, m);
  assert.ok(E.adoptKeeperProtocol(s));
});
test("every original choice, port direction, energy and preparation rescues three distinct teams with single rewards and unchanged prior chapters", () => {
  for (const hospital of D.STORIES.hospital.choices)
    for (const garden of D.STORIES.garden.choices)
      for (const focus of D.PORT_FOCUSES)
        for (const energy of D.RESCUE_ENERGY)
          for (const plan of D.EXPEDITION_PLANS) {
            const s = fifthChapterReady(focus.id);
            s.lore[0].choice = hospital.id;
            s.lore[1].choice = garden.id;
            s.run.choices = 2;
            const original = structuredClone(s.lore),
              campaign = structuredClone(s.campaign),
              council = structuredClone(s.council);
            const samples = s.samples;
            assert.ok(E.arrangeRescueEnergy(s, energy.id));
            assert.equal(s.samples, samples - energy.samples);
            for (const [i, m] of D.RESCUE_MISSIONS.entries()) {
              assert.equal(E.rescueMission(s).id, m.id);
              if (m.requiresBackupBerth) assert.ok(E.confirmBackupBerth(s));
              rescueChecks(s, m.id);
              assert.ok(E.prepareMission(s, m.id, plan.id));
              const preview = E.missionPreview(s, m.id),
                choice =
                  D.STORIES[m.story].choices[D.EXPEDITION_PLANS.indexOf(plan)]
                    .id;
              assert.ok(E.startMission(s, m.id));
              for (const key of ["seconds", "diversion", "samples", "dust"])
                assert.equal(s.mission[key], preview[key]);
              assert.equal(s.mission.energy, energy.id);
              assert.equal(s.mission.confirmations.length, 3);
              assert.deepEqual(E.sanitize(s, s.lastAt), s);
              E.advance(s, s.lastAt + preview.seconds * 1000, {
                offline: true,
              });
              const result = structuredClone(s.result);
              assert.equal(s.rescue.completed.length, i);
              assert.ok(E.claimMission(s, choice));
              assert.equal(s.rescue.checks, null);
              assert.equal(s.rescue.completed.length, i + 1);
              const awarded = structuredClone(s);
              s.result = result;
              assert.equal(E.claimMission(s, choice), false);
              assert.equal(E.sanitize(s, s.lastAt).result, null);
              s.result = null;
              assert.deepEqual(s, awarded);
              assert.deepEqual(E.sanitize(s, s.lastAt), s);
            }
            assert.equal(E.rescueMission(s), null);
            assert.equal(s.rescue.protocol, false);
            assert.equal(E.nextGoal(s).focus, "keeper-protocol");
            assert.equal(E.routeArchive(s).complete, false);
            assert.ok(E.adoptKeeperProtocol(s));
            const signed = structuredClone(s);
            assert.equal(E.adoptKeeperProtocol(s), false);
            assert.deepEqual(s, signed);
            assert.equal(E.routeArchive(s).chapter, 6);
            assert.equal(E.routeArchive(s).complete, false);
            assert.equal(E.routeArchive(s).letters.length, 12);
            assert.equal(s.lore.length, 14);
            assert.deepEqual(s.lore.slice(0, 11), original);
            assert.deepEqual(s.campaign, campaign);
            assert.deepEqual(s.council, council);
            assert.equal(s.run.choices, 2);
            assert.match(
              E.storyText(s, "light-arrival"),
              new RegExp(energy.text),
            );
          }
});
test("three independent confirmations survive refresh, cannot be reused, and backup waiting has no offline deadline", () => {
  let s = fifthChapterReady();
  E.arrangeRescueEnergy(s, "rotation");
  assert.equal(E.confirmRescue(s, "convoy-berth", "observer"), false);
  assert.equal(E.confirmRescue(s, "convoy-relay", "missing"), false);
  assert.ok(E.confirmRescue(s, "convoy-relay", "captain"));
  assert.equal(E.confirmRescue(s, "convoy-relay", "captain"), false);
  assert.equal(E.prepareMission(s, "convoy-relay", "relay"), false);
  s = E.sanitize(s, s.lastAt);
  assert.deepEqual(s.rescue.checks.confirmed, ["captain"]);
  E.confirmRescue(s, "convoy-relay", "observer");
  E.confirmRescue(s, "convoy-relay", "berth");
  finishVoyage(s, "convoy-relay");
  assert.equal(E.nextGoal(s).focus, "rescue-berth");
  assert.equal(E.confirmRescue(s, "convoy-berth", "observer"), false);
  assert.equal(E.startMission(s, "convoy-berth"), false);
  E.configure(s, { dispatch: true });
  const rescue = structuredClone(s.rescue),
    lore = structuredClone(s.lore),
    samples = s.samples;
  E.advance(s, s.lastAt + 8 * 3600 * 1000, { offline: true });
  assert.deepEqual(s.rescue, rescue);
  assert.deepEqual(s.lore, lore);
  assert.equal(s.samples, samples);
  assert.equal(s.mission, null);
  assert.ok(E.confirmBackupBerth(s));
  assert.equal(E.confirmBackupBerth(s), false);
  s = E.sanitize(s, s.lastAt);
  assert.equal(s.rescue.berth, true);
  assert.equal(E.nextGoal(s).focus, "rescue-checks");
  assert.equal(s.rescue.checks, null);
});
test("long rescue snapshots and rewards survive all gear changes, reloads and eight-hour returns while remaining manual", () => {
  for (const focus of D.PORT_FOCUSES) {
    let s = fifthChapterReady(focus.id);
    E.arrangeRescueEnergy(s, "rotation");
    rescueChecks(s, "convoy-relay");
    E.prepareMission(s, "convoy-relay", "supply");
    E.equip(s, "nav");
    assert.ok(E.startMission(s, "convoy-relay"));
    const snapshot = structuredClone(s.mission);
    assert.ok(
      snapshot.seconds >
        D.RESCUE_MISSIONS[0].seconds * (focus.id === "archive" ? 0.85 : 1),
    );
    E.equip(s, "scanner");
    assert.equal(E.nextGoal(s).focus, "active-mission");
    s = E.sanitize(s, s.lastAt);
    assert.deepEqual(s.mission, snapshot);
    E.configure(s, { dispatch: true });
    E.advance(s, s.lastAt + 8 * 3600 * 1000, { offline: true });
    assert.equal(s.result.samples, snapshot.samples);
    assert.equal(s.result.dust, snapshot.dust);
    assert.equal(s.result.story, "relay-arrival");
    assert.equal(s.rescue.completed.length, 0);
    assert.equal(E.adoptKeeperProtocol(s), false);
    assert.deepEqual(E.sanitize(s, s.lastAt).result, s.result);
    const pending = structuredClone(s.result);
    E.advance(s, s.lastAt + 8 * 3600 * 1000, { offline: true });
    assert.deepEqual(s.result, pending);
    assert.ok(E.claimMission(s, "watch"));
    assert.equal(s.rescue.completed.length, 1);
  }
});
test("energy effects change rescue previews only; paid arrangements charge once and do not remove any buildings, modules or observations", () => {
  const base = fifthChapterReady(),
    metrics = [];
  for (const energy of D.RESCUE_ENERGY) {
    const s = structuredClone(base),
      before = structuredClone(s);
    assert.ok(E.arrangeRescueEnergy(s, energy.id));
    assert.equal(s.samples, before.samples - energy.samples);
    assert.equal(E.arrangeRescueEnergy(s, energy.id), false);
    assert.equal(s.samples, before.samples - energy.samples);
    for (const key of [
      "buildings",
      "modules",
      "equipped",
      "lore",
      "chapter",
      "campaign",
      "council",
    ])
      assert.deepEqual(s[key], before[key]);
    assert.equal(E.rawRate(s), E.rawRate(base));
    for (const m of D.MISSIONS.filter((m) => !m.rescue))
      assert.deepEqual(
        E.missionPreview(s, m.id, "relay"),
        E.missionPreview(base, m.id, "relay"),
      );
    const original = structuredClone(s);
    metrics.push(E.missionPreview(s, "convoy-relay", "relay"));
    E.routeArchive(s);
    E.rescueEnergyOffer(s, energy.id);
    E.nextGoal(s);
    assert.deepEqual(s, original);
  }
  assert.ok(
    metrics[0].seconds > metrics[2].seconds &&
      metrics[2].seconds > metrics[1].seconds,
  );
  assert.equal(metrics[2].samples, metrics[0].samples + 2);
  assert.equal(metrics[0].dust, metrics[1].dust);
});
test("invalid rescue records, consent snapshots and premature signatures cannot skip teams, duplicate rewards or erase valid earlier choices", () => {
  const s = fifthChapterReady(),
    defaults = structuredClone(s.rescue);
  const fake = structuredClone(s);
  fake.rescue = {
    ...defaults,
    energy: "unknown",
    protocol: true,
    berth: true,
    completed: [{ id: "convoy-light", plan: "relay" }],
  };
  fake.lore.push({ story: "light-arrival", choice: "water" });
  const clean = E.sanitize(fake, fake.lastAt);
  assert.deepEqual(clean.rescue, defaults);
  assert.deepEqual(clean.lore, s.lore);
  E.arrangeRescueEnergy(s, "rotation");
  rescueChecks(s, "convoy-relay");
  E.prepareMission(s, "convoy-relay", "relay");
  E.startMission(s, "convoy-relay");
  for (const bad of [
    [],
    ["observer", "observer", "berth"],
    ["observer", "captain", "unknown"],
  ]) {
    const invalid = structuredClone(s);
    invalid.mission.confirmations = bad;
    assert.equal(E.sanitize(invalid, invalid.lastAt).mission, null);
  }
  const invalidEnergy = structuredClone(s);
  invalidEnergy.mission.energy = "arrays";
  assert.equal(E.sanitize(invalidEnergy, invalidEnergy.lastAt).mission, null);
  E.advance(s, s.lastAt + s.mission.seconds * 1000);
  for (const bad of [[], ["observer", "captain", "captain"]]) {
    const invalid = structuredClone(s);
    invalid.result.confirmations = bad;
    assert.equal(E.claimMission(invalid, "watch"), false);
    assert.equal(E.sanitize(invalid, invalid.lastAt).result, null);
  }
  E.claimMission(s, "watch");
  const skip = structuredClone(s);
  skip.rescue.completed.push({ id: "convoy-berth", plan: "relay" });
  skip.lore.push({ story: "berth-arrival", choice: "address" });
  skip.rescue.protocol = true;
  const truncated = E.sanitize(skip, skip.lastAt);
  assert.equal(truncated.rescue.completed.length, 1);
  assert.equal(truncated.rescue.protocol, false);
  assert.deepEqual(truncated.lore, s.lore);
});
test("completed rescue, consent protocol and energy survive prestige and export/import; auto safe supply resumes only after signing", () => {
  let s = fifthChapterReady("ecology");
  E.arrangeRescueEnergy(s, "observatory");
  for (const m of D.RESCUE_MISSIONS) finishRescue(s, m);
  E.configure(s, { dispatch: true });
  E.advance(s, s.lastAt + 1000);
  assert.equal(s.mission, null);
  assert.ok(E.adoptKeeperProtocol(s));
  const rescue = structuredClone(s.rescue),
    lore = structuredClone(s.lore);
  E.advance(s, s.lastAt + 1000);
  assert.equal(s.mission.id, "supply-run");
  E.configure(s, { dispatch: false });
  E.advance(s, s.lastAt + s.mission.seconds * 1000);
  E.claimMission(s);
  s.run.dust = D.PRESTIGE_DUST;
  assert.ok(E.prestige(s));
  assert.deepEqual(s.rescue, rescue);
  assert.deepEqual(s.lore, lore);
  const storage = memory();
  S.save(storage, s);
  s = S.restore(storage, JSON.stringify(s), s.lastAt);
  assert.deepEqual(s.rescue, rescue);
  assert.deepEqual(E.sanitize(s, s.lastAt), s);
  assert.match(E.routeArchive(s).protocol, /失联当作同意/);
});
test("v3.4 ready, partially prepared, active and pending council saves acquire only optional rescue defaults", () => {
  for (const stage of ["ready", "prepared", "active", "report", "complete"]) {
    const s = stage === "complete" ? fifthChapterReady() : fourthChapterReady();
    if (["prepared", "active", "report"].includes(stage))
      E.prepareMission(s, "port-council", "supply");
    if (["active", "report"].includes(stage)) E.startMission(s, "port-council");
    if (stage === "report") E.advance(s, s.lastAt + s.mission.seconds * 1000);
    const empty = structuredClone(s.rescue);
    delete s.rescue;
    assert.deepEqual(E.sanitize(s, s.lastAt), { ...s, rescue: empty });
  }
  assert.equal(D.VERSION, 32);
});
function sixthChapterReady(
  focus = "reception",
  energy = "rotation",
  plan = "relay",
) {
  const s = fifthChapterReady(focus);
  assert.ok(E.arrangeRescueEnergy(s, energy));
  for (const m of D.RESCUE_MISSIONS) finishRescue(s, m, plan);
  assert.ok(E.adoptKeeperProtocol(s));
  return s;
}
test("chapter six requires the signed rescue protocol; no time, offline production or automation chooses handoffs or endings", () => {
  const early = fifthChapterReady();
  assert.equal(E.epilogueUnlocked(early), false);
  assert.equal(E.confirmEpilogue(early, "ayao"), false);
  assert.equal(E.chooseEnding(early, "city"), false);
  const s = sixthChapterReady();
  const empty = structuredClone(s.epilogue);
  E.configure(s, { dispatch: true });
  E.advance(s, s.lastAt + D.OFFLINE_SECONDS * 1000, { offline: true });
  assert.deepEqual(s.epilogue, empty);
  assert.ok(
    s.mission || s.result,
    "ordinary safe supply remains available during the epilogue",
  );
  assert.equal(E.routeArchive(s).chapter, 6);
  assert.equal(E.routeArchive(s).complete, false);
  assert.equal(E.endingOffer(s, "city").available, false);
});
test("all original choices, port directions, energies and preparations reach every explicit ending at zero cost without hidden karma", () => {
  let variants = 0;
  for (const hospital of D.STORIES.hospital.choices)
    for (const garden of D.STORIES.garden.choices)
      for (const focus of D.PORT_FOCUSES)
        for (const energy of D.RESCUE_ENERGY)
          for (const plan of D.EXPEDITION_PLANS) {
            const initial = sixthChapterReady(focus.id, energy.id, plan.id);
            initial.lore[0].choice = hospital.id;
            initial.lore[1].choice = garden.id;
            initial.samples = initial.cores = initial.dust = 0;
            const context = E.epilogueContext(initial);
            assert.ok(context.length > 75);
            assert.match(context, /所有三种未来仍然开放/);
            for (const ending of D.ENDINGS) {
              const s = structuredClone(initial),
                original = structuredClone(s);
              assert.ok(E.reachable(s, E.nextGoal(s).action));
              assert.equal(E.chooseEnding(s, ending.id), false);
              for (const h of [...D.EPILOGUE_HANDOFFS].reverse()) {
                assert.ok(E.confirmEpilogue(s, h.id));
                const confirmed = structuredClone(s);
                assert.equal(E.confirmEpilogue(s, h.id), false);
                assert.deepEqual(s, confirmed);
                assert.deepEqual(E.sanitize(s, s.lastAt), s);
              }
              assert.equal(E.nextGoal(s).focus, "ending-choices");
              assert.equal(E.endingOffer(s, ending.id).available, true);
              assert.ok(E.chooseEnding(s, ending.id));
              assert.deepEqual(E.sanitize(s, s.lastAt), s);
              const finished = structuredClone(s);
              for (const alternative of D.ENDINGS)
                assert.equal(E.chooseEnding(s, alternative.id), false);
              assert.deepEqual(
                s,
                finished,
                "one irreversible ending, no repeated reward",
              );
              for (const key of Object.keys(original).filter(
                (k) => !["epilogue", "journal"].includes(k),
              ))
                assert.deepEqual(
                  s[key],
                  original[key],
                  `ending leaves ${key} intact`,
                );
              const archive = E.routeArchive(s);
              assert.equal(archive.complete, true);
              assert.equal(archive.ending.id, ending.id);
              assert.equal(archive.handoffs.length, 3);
              assert.equal(archive.letters.length, 15);
              assert.ok(E.reachable(s, E.nextGoal(s).action));
              assert.ok(E.missionOptions(s).some((m) => m.id === "supply-run"));
              assert.deepEqual(
                s,
                finished,
                "archive reading is side-effect free",
              );
              variants++;
            }
          }
  assert.equal(variants, 729);
});
test("partial handoffs, permanent ending, old records and legacy archive survive restore and prestige; ordinary active voyages are unchanged", () => {
  for (const ending of D.ENDINGS) {
    let s = sixthChapterReady();
    s.legacyArchive = {
      version: 31,
      expedition: { remaining: 44 },
      season: { unclaimed: ["reward"] },
    };
    assert.ok(E.startMission(s, "supply-run"));
    const mission = structuredClone(s.mission);
    assert.ok(E.confirmEpilogue(s, "ayao"));
    const storage = memory();
    S.save(storage, s);
    s = S.restore(storage, JSON.stringify(s), s.lastAt);
    assert.deepEqual(s.epilogue.confirmed, ["ayao"]);
    assert.deepEqual(s.mission, mission);
    for (const id of ["qiyue", "wei"]) E.confirmEpilogue(s, id);
    E.chooseEnding(s, ending.id);
    assert.deepEqual(s.mission, mission);
    const preserved = {
      epilogue: structuredClone(s.epilogue),
      rescue: structuredClone(s.rescue),
      lore: structuredClone(s.lore),
      legacyArchive: structuredClone(s.legacyArchive),
    };
    E.advance(s, s.lastAt + s.mission.seconds * 1000);
    assert.ok(E.claimMission(s));
    s.run.dust = D.PRESTIGE_DUST;
    assert.ok(E.prestige(s));
    s = S.restore(storage, JSON.stringify(s), s.lastAt);
    for (const key of Object.keys(preserved))
      assert.deepEqual(s[key], preserved[key]);
    assert.ok(E.reachable(s, E.nextGoal(s).action));
    E.chooseRoute(s, "industry");
    E.addDust(s, 600);
    assert.ok(E.startMission(s, "supply-run"));
  }
});
test("malformed or premature final records cannot skip chapters, commit an ending early or inject archive text", () => {
  for (const initial of [ready(), fifthChapterReady()]) {
    initial.epilogue = {
      confirmed: D.EPILOGUE_HANDOFFS.map((h) => h.id),
      ending: "city",
    };
    assert.deepEqual(E.sanitize(initial, initial.lastAt).epilogue, {
      confirmed: [],
      ending: null,
    });
  }
  const s = sixthChapterReady();
  s.epilogue = { confirmed: ["ayao", "ayao", "bad", null], ending: "city" };
  assert.deepEqual(E.sanitize(s, s.lastAt).epilogue, {
    confirmed: ["ayao"],
    ending: null,
  });
  s.epilogue = {
    confirmed: D.EPILOGUE_HANDOFFS.map((h) => h.id),
    ending: "<script>bad</script>",
    quote: "injected",
  };
  const clean = E.sanitize(s, s.lastAt);
  assert.equal(clean.epilogue.ending, null);
  assert.equal(E.chooseEnding(clean, "invalid"), false);
  assert.equal(E.confirmEpilogue(clean, "invalid"), false);
  assert.equal(E.endingOffer(clean, "invalid"), null);
  assert.deepEqual(E.sanitize(clean, clean.lastAt), clean);
});
test("v3.5 prepared, active, pending, partial-consent and protocol saves acquire only optional epilogue defaults", () => {
  for (const stage of [
    "ready",
    "checks",
    "prepared",
    "active",
    "report",
    "complete",
  ]) {
    const s = stage === "complete" ? sixthChapterReady() : fifthChapterReady();
    if (stage !== "complete") E.arrangeRescueEnergy(s, "rotation");
    if (stage === "checks") E.confirmRescue(s, "convoy-relay", "captain");
    if (["prepared", "active", "report"].includes(stage)) {
      rescueChecks(s, "convoy-relay");
      E.prepareMission(s, "convoy-relay", "supply");
    }
    if (["active", "report"].includes(stage)) E.startMission(s, "convoy-relay");
    if (stage === "report") E.advance(s, s.lastAt + s.mission.seconds * 1000);
    const empty = structuredClone(s.epilogue);
    delete s.epilogue;
    assert.deepEqual(E.sanitize(s, s.lastAt), { ...s, epilogue: empty });
  }
  assert.equal(D.VERSION, 32);
  assert.equal(S.KEY, "stellarOutpostIdleSave_v3");
});
test("early dialogue unlocks only after the actual event, with no future scenes or premature choice responses", () => {
  const s = E.createState(1000, 42);
  for (const id of [...Object.keys(D.NARRATIVE_SCENES), "unknown", "__proto__"])
    assert.equal(E.storyScene(s, id), null);
  assert.deepEqual(E.routeArchive(s).milestones, []);
  E.addDust(s, 12);
  E.buy(s, "drone");
  assert.ok(E.storyScene(s, "awakening"));
  assert.equal(E.storyScene(s, "hospital"), null);
  E.addDust(s, 1000);
  E.chooseRoute(s, "industry");
  E.startMission(s, "wreck");
  assert.equal(E.storyScene(s, "hospital"), null);
  E.advance(s, s.lastAt + s.mission.seconds * 1000);
  const before = structuredClone(s),
    scene = E.storyScene(s, "hospital");
  assert.equal(scene.pending, true);
  assert.equal(scene.choice, null);
  assert.deepEqual(scene.response, []);
  assert.ok(scene.lines.some((line) => line.speaker === "禾 · 留存录音"));
  assert.deepEqual(s, before);
  const invalid = structuredClone(s);
  invalid.result.succeeded = false;
  assert.equal(E.storyScene(invalid, "hospital"), null);
  invalid.result.succeeded = true;
  invalid.result.id = "belt";
  assert.equal(E.storyScene(invalid, "hospital"), null);
});
test("all original choices and every second-chapter reply have distinct read-only responses, retained continuity and event-gated construction scenes", () => {
  const replies = new Map(
    ["hospital", "garden", "relay", "nursery", "horizon"].map((id) => [
      id,
      new Set(),
    ]),
  );
  for (const hospital of D.STORIES.hospital.choices)
    for (const garden of D.STORIES.garden.choices)
      for (let option = 0; option < 3; option++) {
        const s = ready();
        s.rebirths = 4;
        s.cores = 30;
        s.totalCores = 28;
        s.samples = 100;
        s.modules = { nav: 2, scanner: 2 };
        s.equipped = ["nav", "scanner"];
        s.research = ["navigation"];
        for (const [mission, story, choice] of [
          ["wreck", "hospital", hospital.id],
          ["garden", "garden", garden.id],
          ...D.PROJECTS.map((p) => [
            p.mission,
            p.story,
            D.STORIES[p.story].choices[option].id,
          ]),
        ]) {
          assert.ok(E.startMission(s, mission));
          E.advance(s, s.lastAt + s.mission.seconds * 1000);
          assert.equal(E.storyScene(s, story).pending, true);
          assert.ok(E.claimMission(s, choice));
          const before = structuredClone(s),
            scene = E.storyScene(s, story);
          assert.equal(
            scene.choice,
            D.STORIES[story].choices.find((c) => c.id === choice).name,
          );
          assert.equal(scene.pending, false);
          assert.ok(scene.response.length);
          replies.get(story).add(JSON.stringify(scene.response));
          assert.equal(E.claimMission(s, choice), false);
          E.routeArchive(s);
          assert.deepEqual(s, before);
          if (story === "hospital") {
            assert.equal(E.storyScene(s, "port-lit"), null);
            for (const stage of D.PORT) assert.ok(E.repairPort(s));
            assert.ok(E.storyScene(s, "port-lit"));
          }
          const project = D.PROJECTS.find((p) => p.story === story);
          if (project) {
            assert.equal(E.storyScene(s, `${project.id}-built`), null);
            assert.ok(E.buildProject(s, project.id));
            assert.ok(E.storyScene(s, `${project.id}-built`));
          }
        }
        assert.deepEqual(s.lore.slice(0, 2), [
          { story: "hospital", choice: hospital.id },
          { story: "garden", choice: garden.id },
        ]);
        const relay = E.storyScene(s, "relay"),
          nursery = E.storyScene(s, "nursery"),
          horizon = E.storyScene(s, "horizon");
        assert.ok(
          relay.lines.some(
            (line) =>
              line.text === D.STORIES.relay.continuity.choices[hospital.id],
          ),
        );
        assert.ok(
          nursery.lines.some(
            (line) =>
              line.text === D.STORIES.nursery.continuity.choices[garden.id],
          ),
        );
        assert.equal(
          horizon.lines.filter((line) => line.speaker === "航线回响").length,
          2,
        );
        assert.equal(E.routeArchive(s).milestones.length, 5);
        assert.deepEqual(E.sanitize(s, s.lastAt), s);
      }
  for (const responses of replies.values()) assert.equal(responses.size, 3);
});
test("historical dialogue is reconstructed from existing records across restores, endings and jumps, without a new saved field or mutable shared text", () => {
  const s = sixthChapterReady();
  for (const h of D.EPILOGUE_HANDOFFS) E.confirmEpilogue(s, h.id);
  E.chooseEnding(s, "watch");
  const before = structuredClone(s),
    text = structuredClone(D.NARRATIVE_SCENES);
  const archive = E.routeArchive(s);
  archive.entries[0].scene.lines[0].text = "changed returned copy";
  archive.entries[0].scene.response[0].speaker = "changed returned copy";
  archive.milestones[0].lines.pop();
  assert.deepEqual(D.NARRATIVE_SCENES, text);
  assert.deepEqual(s, before);
  const restored = S.restore(memory(), JSON.stringify(s), s.lastAt);
  assert.deepEqual(restored, before);
  assert.deepEqual(E.routeArchive(restored), E.routeArchive(s));
  s.run.dust = D.PRESTIGE_DUST;
  assert.ok(E.prestige(s));
  assert.deepEqual(
    E.routeArchive(s).milestones,
    E.routeArchive(restored).milestones,
  );
  assert.deepEqual(E.routeArchive(s).entries, E.routeArchive(restored).entries);
  assert.equal(D.VERSION, 32);
});
test("middle dialogue waits for actual reports and port construction; preparation and rehearsal do not finish the later rescue", () => {
  const s = thirdChapterReady();
  for (const id of Object.keys(D.MIDDLE_SCENES))
    assert.equal(E.storyScene(s, id), null);
  assert.ok(E.prepareMission(s, "white-noise", "supply"));
  assert.equal(E.storyScene(s, "observations"), null);
  assert.ok(E.startMission(s, "white-noise"));
  assert.equal(E.storyScene(s, "observations"), null);
  E.advance(s, s.lastAt + s.mission.seconds * 1000);
  const pending = E.storyScene(s, "observations");
  assert.equal(pending.pending, true);
  assert.equal(pending.choice, null);
  assert.deepEqual(pending.response, []);
  assert.ok(
    pending.lines.some(
      (l) =>
        l.speaker === "航前方案" &&
        l.text.includes(D.EXPEDITION_PLANS.find((p) => p.id === "supply").name),
    ),
  );
  const premature = fourthChapterReady();
  premature.council.priority = "archive";
  assert.equal(E.storyScene(premature, "port-archive-built"), null);
  for (const focus of D.PORT_FOCUSES) {
    const port = fourthChapterReady();
    finishVoyage(port, "port-council");
    for (const p of D.PORT_FOCUSES)
      assert.equal(E.storyScene(port, `port-${p.id}-built`), null);
    assert.ok(E.buildPortFocus(port, focus.id));
    for (const p of D.PORT_FOCUSES)
      assert.equal(
        Boolean(E.storyScene(port, `port-${p.id}-built`)),
        p.id === focus.id,
      );
    assert.equal(E.routeArchive(port).milestones.length, 6);
    finishVoyage(port, "old-observatory");
    finishVoyage(port, "shared-watch");
    assert.deepEqual(port.rescue.completed, []);
    assert.equal(port.rescue.protocol, false);
    assert.equal(E.nextGoal(port).focus, "rescue-energy");
  }
});
test("all middle replies retain actual voyage plans, old decisions and the built port through reading, restoring and jumps", () => {
  const missions = [
    ...D.MISSIONS.filter((m) => m.campaign),
    ...D.COUNCIL_MISSIONS,
  ];
  const responses = new Map(missions.map((m) => [m.story, new Set()]));
  const config = structuredClone(D.NARRATIVE_SCENES);
  for (const hospital of D.STORIES.hospital.choices)
    for (const garden of D.STORIES.garden.choices)
      for (const focus of D.PORT_FOCUSES)
        for (let planIndex = 0; planIndex < 3; planIndex++)
          for (let option = 0; option < 3; option++) {
            let s = thirdChapterReady();
            s.lore[0].choice = hospital.id;
            s.lore[1].choice = garden.id;
            for (const [i, m] of missions.entries()) {
              if (m.requiresPortFocus && !s.council.priority)
                assert.ok(E.buildPortFocus(s, focus.id));
              const plan = D.EXPEDITION_PLANS[(planIndex + i) % 3];
              assert.ok(E.prepareMission(s, m.id, plan.id));
              assert.ok(E.startMission(s, m.id));
              E.advance(s, s.lastAt + s.mission.seconds * 1000, {
                offline: true,
              });
              const report = structuredClone(s);
              s = S.restore(memory(), JSON.stringify(s), s.lastAt);
              assert.deepEqual(s, report);
              const pending = E.storyScene(s, m.story);
              assert.equal(pending.pending, true);
              assert.deepEqual(pending.response, []);
              assert.ok(
                pending.lines.some(
                  (l) =>
                    l.speaker === "航前方案" &&
                    l.text === `${plan.name}：${plan.report}`,
                ),
              );
              const choice = D.STORIES[m.story].choices[option];
              assert.ok(E.claimMission(s, choice.id));
              const claimed = structuredClone(s),
                scene = E.storyScene(s, m.story);
              assert.equal(scene.choice, choice.name);
              assert.equal(scene.pending, false);
              assert.equal(scene.response.length, 2);
              responses.get(m.story).add(JSON.stringify(scene.response));
              for (const echo of D.MIDDLE_SCENES[m.story].echoes || []) {
                const oldChoice = s.lore.find(
                  (r) => r.story === echo.story,
                ).choice;
                assert.ok(
                  scene.lines.some((l) => l.text === echo.choices[oldChoice]),
                );
              }
              assert.equal(
                scene.lines.some((l) => l.speaker === "港务回响"),
                Boolean(m.requiresPortFocus),
              );
              if (m.requiresPortFocus)
                assert.ok(
                  scene.lines.some(
                    (l) => l.text === `${focus.name}：${focus.text}`,
                  ),
                );
              assert.equal(E.claimMission(s, choice.id), false);
              E.routeArchive(s);
              assert.deepEqual(s, claimed);
              s = S.restore(memory(), JSON.stringify(s), s.lastAt);
              assert.deepEqual(s, claimed);
              assert.deepEqual(E.storyScene(s, m.story), scene);
              const next = missions[i + 1];
              if (next && !next.requiresPortFocus)
                E.prepareMission(
                  s,
                  next.id,
                  D.EXPEDITION_PLANS[(planIndex + i + 1) % 3].id,
                );
              assert.deepEqual(
                E.storyScene(s, m.story),
                scene,
                "a new preparation cannot rewrite the completed voyage",
              );
            }
            const archive = E.routeArchive(s);
            s.run.dust = D.PRESTIGE_DUST;
            assert.ok(E.prestige(s));
            assert.deepEqual(E.routeArchive(s).entries, archive.entries);
            assert.deepEqual(E.routeArchive(s).milestones, archive.milestones);
          }
  for (const replies of responses.values()) assert.equal(replies.size, 3);
  assert.deepEqual(D.NARRATIVE_SCENES, config);
  assert.equal(D.VERSION, 32);
});
test("older choice-only archives do not invent a voyage plan, and a duplicate pending result cannot replace recorded history", () => {
  const s = fourthChapterReady();
  const original = E.storyScene(s, "observations");
  s.campaign.preparation = { id: "white-noise", plan: "supply" };
  s.result = {
    id: "white-noise",
    story: "observations",
    succeeded: true,
    plan: "calibrate",
  };
  assert.deepEqual(E.storyScene(s, "observations"), original);
  s.campaign.completed = [];
  const before = structuredClone(s),
    scene = E.storyScene(s, "observations");
  assert.equal(scene.pending, false);
  assert.ok(scene.response.length);
  assert.equal(
    scene.lines.some((l) => l.speaker === "航前方案"),
    false,
  );
  scene.lines[0].text = "modified local copy";
  scene.response.pop();
  assert.deepEqual(s, before);
  assert.deepEqual(E.storyScene(s, "observations").response, original.response);
});
test("late communications require actual power, waiting, rescue reports, protocol and resident records", () => {
  const s = fifthChapterReady();
  for (const id of Object.keys(D.LATE_SCENES)) {
    assert.equal(E.storyScene(s, id), null, id);
    assert.equal(E.storyScene(s, id, { preview: true }), null, id);
  }
  assert.ok(E.arrangeRescueEnergy(s, "rotation"));
  assert.ok(E.storyScene(s, "rescue-power"));
  assert.equal(E.storyScene(s, "backup-berth"), null);
  assert.equal(E.storyScene(s, "relay-arrival"), null);
  finishRescue(s, D.RESCUE_MISSIONS[0]);
  assert.equal(E.storyScene(s, "backup-berth"), null);
  assert.ok(E.confirmBackupBerth(s));
  assert.ok(E.storyScene(s, "backup-berth"));
  rescueChecks(s, D.RESCUE_MISSIONS[1].id);
  finishVoyage(s, D.RESCUE_MISSIONS[1].id);
  assert.equal(E.storyScene(s, "keeper-signed", { preview: true }), null);
  finishRescue(s, D.RESCUE_MISSIONS[2]);
  const before = structuredClone(s);
  assert.ok(E.storyScene(s, "keeper-signed", { preview: true }));
  assert.equal(E.storyScene(s, "keeper-signed"), null);
  assert.equal(E.storyScene(s, "future-meeting"), null);
  assert.deepEqual(s, before);
  assert.ok(E.adoptKeeperProtocol(s));
  assert.ok(E.storyScene(s, "keeper-signed"));
  assert.ok(E.storyScene(s, "future-meeting"));
  for (const h of D.EPILOGUE_HANDOFFS) {
    assert.equal(E.storyScene(s, `epilogue-${h.id}`), null);
    assert.ok(E.storyScene(s, `epilogue-${h.id}`, { preview: true }));
  }
  assert.ok(E.confirmEpilogue(s, "ayao"));
  assert.ok(E.storyScene(s, "epilogue-ayao"));
  assert.equal(E.storyScene(s, "epilogue-qiyue"), null);
});
test("every rescue reply retains its actual supply, voyage plan, port and original memories without reading or claiming twice", () => {
  const replies = new Map(D.RESCUE_MISSIONS.map((m) => [m.story, new Set()]));
  for (const h of D.STORIES.hospital.choices) for (const g of D.STORIES.garden.choices)
    for (const focus of D.PORT_FOCUSES) for (const energy of D.RESCUE_ENERGY) for (const plan of D.EXPEDITION_PLANS) {
      let s = fifthChapterReady(focus.id);
      s.lore.find((r) => r.story === "hospital").choice = h.id;
      s.lore.find((r) => r.story === "garden").choice = g.id;
      assert.ok(E.arrangeRescueEnergy(s, energy.id));
      for (const m of D.RESCUE_MISSIONS) {
        if (m.requiresBackupBerth) assert.ok(E.confirmBackupBerth(s));
        rescueChecks(s, m.id);
        assert.ok(E.prepareMission(s, m.id, plan.id));
        assert.ok(E.startMission(s, m.id));
        assert.equal(E.storyScene(s, m.story), null);
        E.advance(s, s.lastAt + s.mission.seconds * 1000, { offline: true });
        const before = structuredClone(s), scene = E.storyScene(s, m.story);
        assert.equal(scene.pending, true);
        assert.deepEqual(scene.response, []);
        for (const name of [plan.name, energy.name, focus.name])
          assert.ok(scene.lines.some((line) => line.text.includes(name)), name);
        assert.ok(scene.lines.some((line) => line.speaker === "出航应答"));
        assert.deepEqual(s, before);
        for (const choice of D.STORIES[m.story].choices) {
          const variant = structuredClone(s);
          assert.ok(E.claimMission(variant, choice.id));
          const claimed = structuredClone(variant), response = E.storyScene(variant, m.story);
          assert.equal(response.choice, choice.name);
          assert.equal(response.response.length, 2);
          replies.get(m.story).add(JSON.stringify(response.response));
          assert.ok(response.lines.some((line) => line.text.includes(energy.name)));
          assert.ok(response.lines.some((line) => line.text.includes(plan.name)));
          E.routeArchive(variant);
          assert.deepEqual(variant, claimed);
          assert.equal(E.claimMission(variant, choice.id), false);
          const restored = E.sanitize(JSON.parse(JSON.stringify(variant)), variant.lastAt);
          assert.deepEqual(E.storyScene(restored, m.story), response);
        }
        assert.ok(E.claimMission(s, D.STORIES[m.story].choices[0].id));
      }
      const light = E.storyScene(s, "light-arrival");
      assert.ok(light.lines.some((line) => line.text === D.LATE_SCENES["light-arrival"].echoes[0].choices[h.id]));
    }
  for (const responses of replies.values()) assert.equal(responses.size, 3);
});
test("finale previews cannot commit a future, and the archive contains only confirmed residents and the chosen ending", () => {
  for (const focus of D.PORT_FOCUSES) {
    const s = sixthChapterReady(focus.id);
    for (const ending of D.ENDINGS)
      assert.equal(E.storyScene(s, `ending-${ending.id}`, { preview: true }), null);
    for (const h of D.EPILOGUE_HANDOFFS) assert.ok(E.confirmEpilogue(s, h.id));
    const before = structuredClone(s);
    for (const ending of D.ENDINGS) {
      assert.ok(E.storyScene(s, `ending-${ending.id}`, { preview: true }));
      assert.equal(E.storyScene(s, `ending-${ending.id}`), null);
    }
    assert.deepEqual(s, before);
    assert.equal(E.routeArchive(s).milestones.filter((scene) => scene.id.startsWith("ending-")).length, 0);
    for (const ending of D.ENDINGS) {
      const chosen = structuredClone(s);
      assert.ok(E.chooseEnding(chosen, ending.id));
      const stable = structuredClone(chosen);
      assert.deepEqual(E.routeArchive(chosen).milestones.filter((scene) => scene.id.startsWith("ending-")).map((scene) => scene.id), [`ending-${ending.id}`]);
      for (const other of D.ENDINGS) assert.ok(E.storyScene(chosen, `ending-${other.id}`, { preview: true }));
      assert.deepEqual(chosen, stable);
      const restored = E.sanitize(JSON.parse(JSON.stringify(chosen)), chosen.lastAt);
      assert.deepEqual(E.routeArchive(restored), E.routeArchive(chosen));
      chosen.run.dust = D.PRESTIGE_DUST;
      assert.ok(E.prestige(chosen));
      assert.equal(chosen.epilogue.ending, ending.id);
      assert.ok(E.storyScene(chosen, `ending-${ending.id}`));
    }
  }
});
test("chapter archives partition known records and letters exactly once and keep future chapters out", () => {
  const early = E.createState(1000, 42);
  assert.deepEqual(E.routeArchive(early).chapters.map((c) => c.number), [1]);
  const s = sixthChapterReady();
  for (const h of D.EPILOGUE_HANDOFFS) assert.ok(E.confirmEpilogue(s, h.id));
  assert.ok(E.chooseEnding(s, "city"));
  const before = structuredClone(s), a = E.routeArchive(s);
  const sorted = (rows, key) => rows.map((r) => r[key]).sort();
  assert.deepEqual(sorted(a.chapters.flatMap((c) => c.entries), "story"), sorted(a.entries, "story"));
  assert.deepEqual(sorted(a.chapters.flatMap((c) => c.milestones), "id"), sorted(a.milestones, "id"));
  assert.deepEqual(sorted(a.chapters.flatMap((c) => c.letters), "id"), sorted(a.letters, "id"));
  assert.equal(a.chapters.filter((c) => c.current).length, 1);
  assert.equal(a.chapters.at(-1).number, 6);
  assert.equal(a.chapters.at(-1).letters.length, 3);
  assert.deepEqual(s, before);
});
test("historical rescue dialogue does not guess a missing voyage plan or replace a completed choice with a duplicate report", () => {
  const s = fifthChapterReady();
  assert.ok(E.arrangeRescueEnergy(s, "rotation"));
  finishRescue(s, D.RESCUE_MISSIONS[0], "calibrate", "captains");
  const original = E.storyScene(s, "relay-arrival");
  s.result = { id: "convoy-relay", story: "relay-arrival", succeeded: true, plan: "supply", energy: "arrays" };
  assert.deepEqual(E.storyScene(s, "relay-arrival"), original);
  s.result = null;
  s.rescue.completed = [];
  const old = E.storyScene(s, "relay-arrival");
  assert.equal(old.lines.some((line) => line.speaker === "航前方案"), false);
  assert.equal(old.lines.some((line) => line.speaker === "出航应答"), false);
  assert.ok(old.lines.some((line) => line.text.includes(D.RESCUE_ENERGY[0].name)));
  const copy = structuredClone(old);
  old.lines[0].text = "mutated local read";
  old.response.pop();
  assert.deepEqual(E.storyScene(s, "relay-arrival"), copy);
});
test("preview mode never bypasses early story or milestone gates, and pending rescue dialogue requires the matching successful report", () => {
  const s = fifthChapterReady();
  for (const id of ["berth-arrival", "light-arrival", "backup-berth", "future-meeting", "epilogue-ayao", "ending-city"])
    assert.equal(E.storyScene(s, id, { preview: true }), null);
  assert.ok(E.arrangeRescueEnergy(s, "rotation"));
  rescueChecks(s, "convoy-relay");
  assert.ok(E.prepareMission(s, "convoy-relay", "relay"));
  assert.ok(E.startMission(s, "convoy-relay"));
  E.advance(s, s.lastAt + s.mission.seconds * 1000);
  assert.ok(E.storyScene(s, "relay-arrival"));
  s.result.succeeded = false;
  assert.equal(E.storyScene(s, "relay-arrival", { preview: true }), null);
  s.result.succeeded = true;
  s.result.id = "convoy-berth";
  assert.equal(E.storyScene(s, "relay-arrival", { preview: true }), null);
});
test("rescue goal points to the dispatch button once a plan is chosen", () => {
  const s = fifthChapterReady();
  assert.ok(E.arrangeRescueEnergy(s, "rotation"));
  rescueChecks(s, "convoy-relay");
  const m = D.MISSIONS.find((x) => x.id === "convoy-relay");
  const before = E.nextGoal(s);
  assert.equal(before.focus, "mission-convoy-relay");
  assert.equal(before.label, "安排救援航程");
  assert.ok(E.prepareMission(s, "convoy-relay", "relay"));
  const after = E.nextGoal(s);
  assert.equal(after.title, `派遣${m.name}`);
  assert.equal(after.label, `去派遣${m.name}`);
  assert.equal(after.focus, "mission-convoy-relay");
  assert.match(after.detail, /准备方案已选好/);
});
function completedMainStory(ending = "city") {
  const s = sixthChapterReady();
  for (const h of D.EPILOGUE_HANDOFFS) assert.ok(E.confirmEpilogue(s, h.id));
  assert.ok(E.chooseEnding(s, ending));
  return s;
}
test("resident requests require a confirmed ending, an idle ship and a fresh delivery after accepting", () => {
  for (const s of [ready(), sixthChapterReady()]) {
    assert.deepEqual(E.residentRequests(s), []);
    assert.equal(E.acceptResidentRequest(s, "seeds"), false);
  }
  const s = completedMainStory();
  assert.ok(E.startMission(s, "supply-run"));
  assert.equal(E.acceptResidentRequest(s, "seeds"), false);
  E.advance(s, s.lastAt + s.mission.seconds * 1000);
  assert.equal(E.acceptResidentRequest(s, "seeds"), false);
  E.claimMission(s);
  assert.ok(E.acceptResidentRequest(s, "seeds"));
  assert.equal(E.completeResidentRequest(s, "seeds", "shared"), false);
  assert.equal(E.acceptResidentRequest(s, "chart"), false);
  assert.ok(E.startMission(s, "belt"));
  E.advance(s, s.lastAt + s.mission.seconds * 1000);
  E.claimMission(s);
  assert.equal(s.afterword.ready, false, "unrelated return does not complete delivery");
});
test("all endings and resident replies keep old rewards unchanged and award each collection only once", () => {
  for (const ending of D.ENDINGS) for (const option of [0, 1]) {
    let s = completedMainStory(ending.id);
    const old = JSON.stringify([s.epilogue, s.lore, s.chapter, s.rescue]);
    for (const request of D.RESIDENT_REQUESTS) {
      assert.ok(E.acceptResidentRequest(s, request.id));
      assert.equal(s.automation.dispatch, false);
      assert.ok(E.startMission(s, "supply-run"));
      const active = structuredClone(s.mission);
      s = E.sanitize(s, s.lastAt);
      assert.deepEqual(s.mission, active);
      E.advance(s, s.lastAt + 8 * 3600_000, { offline: true });
      assert.equal(s.afterword.ready, false, "offline time does not make a reply");
      assert.ok(E.claimMission(s));
      assert.equal(s.afterword.ready, true);
      const resources = [s.dust, s.samples, s.cores, s.totalCores];
      const reply = request.replies[option].id;
      assert.ok(E.completeResidentRequest(s, request.id, reply));
      assert.deepEqual([s.dust, s.samples, s.cores, s.totalCores], resources);
      assert.equal(E.completeResidentRequest(s, request.id, reply), false);
      assert.equal(E.acceptResidentRequest(s, request.id), false);
      s = E.sanitize(s, s.lastAt);
    }
    assert.equal(s.afterword.completed.length, 3);
    assert.equal(JSON.stringify([s.epilogue, s.lore, s.chapter, s.rescue]), old);
    const before = JSON.stringify(s);
    const offers = E.residentRequests(s); offers[0].replies[0].text = "changed";
    assert.equal(JSON.stringify(s), before, "reading is observational");
    s.run.dust = D.PRESTIGE_DUST;
    assert.ok(E.prestige(s));
    assert.equal(E.sanitize(s, s.lastAt).afterword.completed.length, 3);
  }
});
test("resident progress sanitizes unknown and duplicate replies, and legacy v3.9 saves gain only the optional field", () => {
  for (const old of [ready(), fifthChapterReady(), completedMainStory()]) {
    delete old.afterword;
    assert.deepEqual(E.sanitize(old, old.lastAt), { ...old, afterword: { active: null, ready: false, completed: [] } });
  }
  let s = completedMainStory();
  s.afterword = { active: "seeds", ready: true, completed: [{id:"seeds",reply:"shared"},{id:"seeds",reply:"season"},{id:"chart",reply:"bad"},{id:"bad",reply:"shared"}] };
  assert.deepEqual(E.sanitize(s, s.lastAt).afterword, { active: null, ready: false, completed: [{ id: "seeds", reply: "shared" }] });
  s = ready(); s.afterword = { active: "chart", ready: true, completed: [{id:"seeds",reply:"shared"}] };
  assert.deepEqual(E.sanitize(s, s.lastAt).afterword, { active: null, ready: false, completed: [] });
});
test("reading preferences survive reload independently, reject malformed values, and never damage game records", () => {
  const storage = memory({ [S.KEY]: JSON.stringify(ready()) });
  const before = storage.getItem(S.KEY);
  assert.ok(S.saveReading(storage, { size: "larger", anchor: "story-hospital", offset: 80, open: { lore: true, "archive-chapter-1": true } }));
  assert.deepEqual(S.reading(storage), { size: "larger", anchor: "story-hospital", offset: 80, open: { lore: true, "archive-chapter-1": true } });
  assert.ok(S.saveReading(storage, {size:"larger",anchor:"story-hospital",offset:-5000,open:{lore:true}}));
  assert.equal(S.reading(storage).offset,-5000,"long transcript position is retained");
  storage.setItem(S.UI_KEY, '{"size":"huge","anchor":"<script>","offset":99999,"open":{"bad<script>":true,"lore":"yes"}}');
  assert.deepEqual(S.reading(storage), {size:"normal",anchor:null,offset:600,open:{}});
  storage.setItem(S.UI_KEY, "broken");
  assert.equal(S.reading(storage).size, "normal");
  assert.equal(storage.getItem(S.KEY), before);
  assert.equal(S.saveReading({ setItem() { throw Error("full"); } }, {}), false);
});
test("v3.11 restore inspection is read-only, bounded, and does not simulate offline rewards", () => {
  const s = ready();
  assert.ok(E.startMission(s, "wreck"));
  const original = JSON.stringify(s);
  const preview = S.inspect(original, s.lastAt + 8 * 3600 * 1000);
  assert.deepEqual(preview.state, s);
  assert.equal(preview.summary.mission, "wreck");
  assert.equal(preview.summary.dust, s.dust);
  assert.equal(JSON.stringify(s), original);
  for (const text of ["{broken", '{"schema":"salvage-orbit","version":99}', "x".repeat(S.MAX_TEXT_BYTES + 1)])
    assert.throws(() => S.inspect(text));
});
test("v3.11 manual and automatic slots rotate independently without touching primary, v2 or reading records", () => {
  const s = ready(), original = JSON.stringify(s);
  const store = memory({ [S.KEY]: original, [S.LEGACY_KEY]: "v2", [S.UI_KEY]: "reading" });
  for (let i = 0; i < 5; i++) S.checkpoint(store, original, "manual", `节点-${i}`, i < 3 ? 1000 : 500);
  for (let i = 0; i < 7; i++) S.checkpoint(store, original, "auto", "", 2000 + i);
  const entries = S.backups(store, 4000).entries;
  assert.equal(entries.length, 6);
  assert.deepEqual(entries.filter(entry => entry.kind === "manual").map(entry => entry.label), ["节点-4", "节点-3", "节点-2"]);
  assert.equal(entries.filter(entry => entry.kind === "auto").length, 3);
  assert.ok(entries.every(entry => entry.valid && entry.text === original));
  assert.equal(store.getItem(S.KEY), original);
  assert.equal(store.getItem(S.LEGACY_KEY), "v2");
  assert.equal(store.getItem(S.UI_KEY), "reading");
  assert.throws(() => S.readBackup(store, "../v2"), /未知/);
});
test("v3.11 periodic backups keep the preceding primary snapshot and only rotate every five minutes", () => {
  const store = memory(), s = ready();
  S.save(store, s, 1000);
  const first = S.backups(store, 1000).entries[0].text;
  s.dust += 10;
  S.save(store, s, 2000);
  assert.equal(S.backups(store, 2000).entries.length, 1);
  const previous = store.getItem(S.KEY);
  s.dust += 20;
  S.save(store, s, 1000 + S.BACKUP_INTERVAL);
  assert.deepEqual(S.backups(store, 1000 + S.BACKUP_INTERVAL).entries.map(entry => entry.text), [previous, first]);
});
test("v3.11 backup quota failures do not stop ordinary saving, but restore and reset require verified backups", () => {
  const original = JSON.stringify(ready()), target = JSON.stringify(E.createState(1000));
  for (const failure of ["history", "previous", "primary", "silent"]) {
    const store = memory({ [S.KEY]: original }), set = store.setItem;
    store.setItem = (key, value) => {
      if (failure === "silent" && key.startsWith(S.BACKUP_PREFIX)) return;
      if ((failure === "history" && key.startsWith(S.BACKUP_PREFIX)) || (failure === "previous" && key === S.BACKUP) || (failure === "primary" && key === S.KEY)) throw Error("QuotaExceededError");
      set(key, value);
    };
    assert.throws(() => S.restore(store, target, 2000), /Quota|校验/);
    assert.equal(store.getItem(S.KEY), original);
    assert.throws(() => S.reset(store, 2000), /Quota|校验/);
    assert.equal(store.getItem(S.KEY), original);
  }
  const store = memory({ [S.KEY]: original }), set = store.setItem;
  const writes = [];
  store.setItem = (key, value) => { writes.push(key); if (key.startsWith(S.BACKUP_PREFIX)) throw Error("full"); set(key, value); };
  const s = ready(); s.dust += 50;
  assert.match(S.save(store, s, 2000).backupError, /full/);
  assert.equal(JSON.parse(store.getItem(S.KEY)).dust, s.dust);
  assert.equal(writes[0], S.KEY, "primary gets available quota before optional backups");
});
test("v3.11 damaged and future backups remain exportable and a successful recovery preserves the damaged source", () => {
  const good = JSON.stringify(ready());
  for (const bad of ["{broken", '{"schema":"salvage-orbit","version":99}']) {
    const store = memory({ [S.KEY]: bad, [S.BACKUP]: good, [S.BACKUP_PREFIX + "kept-0"]: "{bad envelope" });
    const entries = S.backups(store, 2000).entries;
    assert.equal(entries.find(entry => entry.id === "previous").valid, true);
    assert.equal(entries.find(entry => entry.id === "kept-0").text, "{bad envelope");
    assert.equal(entries.find(entry => entry.id === "kept-0").valid, false);
    const restored = S.restore(store, good, 2000, { expected: bad });
    assert.equal(restored.dust, ready().dust);
    assert.equal(store.getItem(S.BACKUP), bad);
    assert.ok(S.backups(store, 2000).entries.some(entry => entry.text === bad && !entry.valid));
  }
});
test("v3.11 expected-source guards reject a changed primary, including changes during backup writes", () => {
  const original = JSON.stringify(ready()), incoming = JSON.stringify(E.createState(1000)), newer = "another window";
  for (const operation of [store => S.save(store, ready(), 2000, { expected: original }), store => S.restore(store, incoming, 2000, { expected: original }), store => S.reset(store, 2000, { expected: original })]) {
    const store = memory({ [S.KEY]: newer });
    assert.throws(() => operation(store), /窗口|变化/);
    assert.equal(store.getItem(S.KEY), newer);
    assert.equal(S.backups(store).entries.length, 0);
  }
  for (const operation of [store => S.save(store, ready(), 2000), store => S.restore(store, incoming, 2000), store => S.reset(store, 2000)]) {
    const store = memory({ [S.KEY]: original }), set = store.setItem;
    store.setItem = (key, value) => { set(key, value); if (key.startsWith(S.BACKUP_PREFIX)) set(S.KEY, newer); };
    assert.throws(() => operation(store), /窗口/);
    assert.equal(store.getItem(S.KEY), newer);
  }
});
test("v3.11 restoring keeps the latest in-memory snapshot as well as the exact primary original", () => {
  const s = ready(), original = JSON.stringify(s), store = memory({ [S.KEY]: original });
  E.advance(s, 6000);
  const snapshot = JSON.stringify(s);
  const target = E.createState(1000);
  const restored = S.restore(store, JSON.stringify(target), 10000, { expected: original, snapshot });
  assert.deepEqual(restored, { ...target, lastAt: 10000 });
  assert.equal(store.getItem(S.BACKUP), original);
  assert.ok(S.backups(store, 10000).entries.some(entry => entry.text === snapshot && entry.kind === "restore"));
  assert.deepEqual(S.readBackup(store, "previous", 10000).text, original);
});
test("v3.11 restart preserves v2, original migration backup, preferences and the recoverable prior voyage", () => {
  const original = JSON.stringify(ready()), store = memory({ [S.KEY]: original, [S.LEGACY_KEY]: "v2", [S.LEGACY_BACKUP]: "first", [S.UI_KEY]: "reading" });
  const fresh = S.reset(store, 5000, { expected: original });
  assert.deepEqual(fresh, E.createState(5000));
  assert.ok(S.backups(store, 5000).entries.some(entry => entry.kind === "reset" && entry.text === original));
  assert.equal(store.getItem(S.LEGACY_KEY), "v2");
  assert.equal(store.getItem(S.LEGACY_BACKUP), "first");
  assert.equal(store.getItem(S.UI_KEY), "reading");
});
test("v3.11 backup listing handles unavailable storage and keeps the historical single-backup entry without duplication", () => {
  const unavailable = { getItem() { throw Error("unavailable"); } };
  assert.match(S.backups(unavailable).error, /unavailable/);
  const original = JSON.stringify(ready()), store = memory({ [S.BACKUP]: original });
  assert.equal(S.backups(store).entries[0].id, "previous");
  S.checkpoint(store, original, "restore", "", 2000);
  assert.equal(S.backups(store).entries.length, 1);
  assert.equal(D.VERSION, 32);
});
test("v3.11 a failed recovery never rotates away its chosen oldest or historical single-backup source", () => {
  const current = JSON.stringify(ready()), target = JSON.stringify(E.createState(1000));
  for (const source of ["kept-0", "previous"]) {
    const store = memory({ [S.KEY]: current });
    for (let i = 0; i < 3; i++) S.checkpoint(store, source === "kept-0" && i === 0 ? target : current, "manual", `记录-${i}`, 1000 + i);
    if (source === "previous") store.setItem(S.BACKUP, target);
    const selected = S.readBackup(store, source, 2000).text;
    const set = store.setItem;
    store.setItem = (key, value) => { if (key === S.KEY) throw Error("QuotaExceededError"); set(key, value); };
    assert.throws(() => S.restore(store, selected, 2000, { expected: current }), /Quota/);
    assert.equal(store.getItem(S.KEY), current);
    assert.ok(S.backups(store, 2000).entries.some(entry => entry.valid && entry.text === target), source);
  }
});
test("v3.12 progressive guide derives completion from existing progress and never restarts veterans", () => {
  const s = E.createState(0);
  assert.equal(E.onboarding(s).completed, 0);
  E.scan(s); assert.equal(E.onboarding(s).completed, 1);
  s.dust = 12; E.buy(s, "drone"); assert.equal(E.onboarding(s).completed, 2);
  E.chooseRoute(s, "explore"); assert.equal(E.onboarding(s).completed, 3);
  s.discoveries = 1; assert.equal(E.onboarding(s).completed, 4);
  s.rebirths = 1; assert.equal(E.onboarding(s), null);
  assert.equal(E.onboarding(E.sanitize(s, s.lastAt)), null);
});
test("v3.12 core-loop objectives point to route, voyage and report controls", () => {
  const s = ready(); s.run.routeChosen = false;
  assert.equal(E.nextGoal(s).focus, "route-choices");
  E.chooseRoute(s, "explore"); s.research = ["laser"];
  assert.equal(E.nextGoal(s).focus, "mission-wreck");
  E.startMission(s, "wreck"); assert.equal(E.nextGoal(s).focus, "research-panels");
  const spare = [s.dust, s.research]; s.dust = 0; s.research = D.RESEARCH.map((r) => r.id);
  assert.equal(E.nextGoal(s).focus, "active-mission"); [s.dust, s.research] = spare;
  E.advance(s, s.lastAt + s.mission.seconds * 1000);
  assert.equal(E.nextGoal(s).focus, "report");
});
test("port chatter: residents appear with progress and say the line that fits the moment", () => {
  const s = ready();
  s.starport = 0;
  assert.deepEqual(E.portChatter(s), []);
  s.starport = 1;
  assert.deepEqual(E.portChatter(s).map((p) => p.id), ["home"]);
  assert.equal(E.portChatter(s)[0].line.id, "first-light");
  s.starport = 2; assert.equal(E.portChatter(s)[0].line.id, "docking");
  s.starport = 3; s.chapter = ["relay"];
  assert.deepEqual(E.portChatter(s).map((p) => p.id), ["home", "ayao"]);
  assert.equal(E.portChatter(s)[1].line.id, "first-voice");
  s.chapter = ["relay", "nursery", "lighthouse"];
  s.lore.push({ story: "observations", choice: "x" });
  const people = E.portChatter(s);
  assert.deepEqual(people.map((p) => p.id), ["home", "ayao", "grower", "qiyue"]);
  assert.deepEqual(people.map((p) => p.line.id), ["hub", "lighthouse", "lighthouse", "two-lights"]);
  s.mission = { id: "wreck" };
  assert.deepEqual(E.portChatter(s).map((p) => p.line.id), ["mission", "mission", "lighthouse", "mission"]);
  const before = JSON.stringify(s);
  E.portChatter(s);
  assert.equal(JSON.stringify(s), before, "chatter never changes the save");
  for (const c of D.PORT_CHATTER) {
    assert.equal(c.lines.at(-1).when, "always", `${c.id} always has a line`);
    assert.ok(D.PORT_REGIONS.some((r) => r.id === c.node), `${c.id} stands on a real node`);
  }
});

test("resident asks: one at a time, counted from acceptance, rewarded once and kept in the save", () => {
  const s = ready();
  s.starport = 0;
  assert.equal(E.residentAsk(s, "home"), null, "no ask before the resident is in port");
  s.starport = 3; s.chapter = ["relay"]; s.discoveries = 7; s.rebirths = 2;
  const first = E.residentAsk(s, "home");
  assert.equal(first.state, "offer"); assert.equal(first.id, "readings"); assert.equal(first.kind, "explore");
  assert.equal(E.claimAsk(s), 0); assert.equal(E.dropAsk(s), false);
  const save = JSON.stringify(s);
  E.residentAsk(s, "home"); E.residentAsk(s, "ayao");
  assert.equal(JSON.stringify(s), save, "reading an ask never changes the save");
  assert.ok(E.acceptAsk(s, "home"));
  assert.deepEqual(s.continuation.asks.active, { person: "home", id: "readings", base: 7, need: 2 });
  assert.equal(E.acceptAsk(s, "home"), false, "an accepted ask is not accepted twice");
  assert.equal(E.residentAsk(s, "ayao").state, "busy");
  assert.equal(E.acceptAsk(s, "ayao"), false, "only one ask at a time");
  assert.equal(E.residentAsk(s, "home").progress, 0, "earlier discoveries do not count");
  s.discoveries = 8;
  assert.equal(E.residentAsk(s, "home").state, "active");
  assert.equal(E.claimAsk(s), 0, "unfinished asks pay nothing");
  s.discoveries = 12;
  const done = E.residentAsk(s, "home");
  assert.equal(done.state, "ready"); assert.equal(done.progress, 2, "progress stops at the need");
  const samples = s.samples;
  assert.equal(E.claimAsk(s), done.reward);
  assert.equal(s.samples, samples + done.reward);
  assert.equal(E.claimAsk(s), 0, "a claimed ask pays once");
  assert.deepEqual(s.continuation.asks, { active: null, done: ["home:readings"] });
  const next = E.residentAsk(s, "home");
  assert.equal(next.id, "echo"); assert.equal(next.kind, "jump"); assert.equal(next.done, 1);
  assert.ok(E.acceptAsk(s, "home")); assert.equal(s.continuation.asks.active.base, 2);
  s.discoveries = 20; assert.equal(E.residentAsk(s, "home").state, "active", "jump asks ignore exploration");
  assert.ok(E.dropAsk(s)); assert.equal(s.continuation.asks.active, null);
  assert.deepEqual(s.continuation.asks.done, ["home:readings"], "dropping keeps finished asks");
  assert.ok(E.acceptAsk(s, "ayao"));
  s.rebirths = 3;
  const restored = E.sanitize(s, s.lastAt);
  assert.deepEqual(restored.continuation.asks, s.continuation.asks, "active asks survive a reload");
  assert.deepEqual(E.sanitize(restored, restored.lastAt), restored);
  const forged = JSON.parse(JSON.stringify(s));
  forged.continuation.asks = { active: { person: "ayao", id: "static", base: 999, need: 0 }, done: ["home:readings", "home:readings", "home:nope", "toString:x", 4] };
  const cleaned = E.sanitize(forged, forged.lastAt).continuation.asks;
  assert.deepEqual(cleaned, { active: null, done: ["home:readings"] }, "future baselines, duplicates and unknown asks are dropped");
  forged.continuation.asks = { active: { person: "home", id: "readings", base: 1, need: 0 }, done: ["home:readings"] };
  assert.equal(E.sanitize(forged, forged.lastAt).continuation.asks.active, null, "a finished ask cannot be active again");
  const fresh = ready();
  assert.equal(Object.hasOwn(E.sanitize(fresh, fresh.lastAt).continuation, "asks"), false, "saves without asks keep their old shape");
  for (const [person, list] of Object.entries(D.RESIDENT_ASKS)) {
    assert.ok(D.PORT_CHATTER.some((c) => c.id === person), `${person} is a port resident`);
    assert.equal(list.length, 3);
    for (const a of list) {
      assert.ok(["explore", "jump"].includes(a.kind)); assert.ok(a.need >= 1);
      assert.equal(a.reward, a.kind === "jump" ? 6 : a.need + 2, `${person}:${a.id} follows the reward rule: explore need + 2, jump 6`);
      assert.ok(a.text && a.thanks);
    }
  }
});
test("resident trust: each finished ask raises trust, opens a letter and finally a new line, without new save fields", () => {
  const s = ready();
  s.starport = 3; s.chapter = ["relay"]; s.discoveries = 0; s.rebirths = 0;
  assert.deepEqual(E.residentTrust(s, "home"), { person: "home", level: 0, total: 3, letters: [] });
  assert.equal(E.residentTrust(s, "nobody"), null);
  const finish = (person) => {
    const ask = E.residentAsk(s, person);
    assert.ok(E.acceptAsk(s, person));
    if (ask.kind === "jump") s.rebirths += ask.need; else s.discoveries += ask.need;
    assert.ok(E.claimAsk(s));
  };
  finish("home");
  let trust = E.residentTrust(s, "home");
  assert.equal(trust.level, 1); assert.deepEqual(trust.letters.map((l) => l.level), [1]);
  assert.equal(E.residentTrust(s, "ayao").level, 0, "trust belongs to one person");
  assert.match(s.journal[0].text, /来信/);
  finish("home"); finish("home");
  trust = E.residentTrust(s, "home");
  assert.equal(trust.level, 3); assert.equal(trust.letters.length, 3);
  assert.equal(E.residentAsk(s, "home").state, "done");
  assert.equal(E.portChatter(s).find((p) => p.id === "home").line.id, "trusted");
  s.mission = { id: "wreck" };
  assert.equal(E.portChatter(s).find((p) => p.id === "home").line.id, "mission", "the moment still comes first");
  s.mission = null;
  const save = JSON.stringify(s);
  E.residentTrust(s, "home");
  assert.equal(JSON.stringify(s), save, "reading trust never changes the save");
  assert.deepEqual(Object.keys(s.continuation.asks).sort(), ["active", "done"], "trust is derived from finished asks");
  assert.deepEqual(E.residentTrust(E.sanitize(s, s.lastAt), "home"), trust);
  for (const [person, letters] of Object.entries(D.RESIDENT_TRUST)) {
    assert.equal(letters.length, D.RESIDENT_ASKS[person].length, `${person} has one letter per ask`);
    assert.ok(D.PORT_CHATTER.find((c) => c.id === person).lines.some((l) => l.when === `trust:${person}/3`), `${person} has a trusted line`);
  }
});
test("resident trust: a full set of letters lights one harbor lamp, derived from the save and worth no numbers", () => {
  const s = ready();
  s.starport = 3; s.chapter = ["relay"]; s.discoveries = 0; s.rebirths = 0;
  const finish = (person) => {
    const ask = E.residentAsk(s, person);
    assert.ok(E.acceptAsk(s, person));
    if (ask.kind === "jump") s.rebirths += ask.need; else s.discoveries += ask.need;
    return E.claimAsk(s);
  };
  assert.equal(E.trustLamp(s, "home"), false);
  assert.equal(E.trustLamp(s, "nobody"), false);
  const rewards = [finish("home"), finish("home")];
  assert.equal(E.trustLamp(s, "home"), false, "two letters are not enough");
  assert.ok(!s.journal.some((l) => /港灯/.test(l.text)));
  const before = { dust: s.dust, cores: s.cores, buildings: JSON.stringify(s.buildings), modules: JSON.stringify(s.modules) };
  rewards.push(finish("home"));
  assert.equal(E.trustLamp(s, "home"), true, "the third letter lights the lamp");
  assert.equal(E.trustLamp(s, "ayao"), false, "the lamp belongs to one person");
  assert.match(s.journal[0].text, /归航的岗位旁，港灯亮了/);
  assert.deepEqual(rewards, D.RESIDENT_ASKS.home.map((a) => a.reward), "only the ask's own samples are paid");
  assert.deepEqual({ dust: s.dust, cores: s.cores, buildings: JSON.stringify(s.buildings), modules: JSON.stringify(s.modules) }, before, "the lamp adds no dust, cores, ships or modules");
  const save = JSON.stringify(s);
  E.trustLamp(s, "home");
  assert.equal(JSON.stringify(s), save, "reading the lamp never changes the save");
  assert.equal(E.trustLamp(E.sanitize(JSON.parse(save), s.lastAt), "home"), true, "the lamp survives a reload");
  const total = Object.values(D.RESIDENT_ASKS).flat().reduce((n, a) => n + a.reward, 0);
  assert.equal(total, 68, "all twelve asks together pay 68 samples");
});
test("version bump stays in step: update notes and every cache-busting query match GAME_VERSION", () => {
  const fs = require("node:fs"), path = require("node:path");
  assert.equal(D.RELEASE_NOTES.version, D.GAME_VERSION);
  assert.ok(D.RELEASE_NOTES.title && D.RELEASE_NOTES.items.length >= 1);
  for (const item of D.RELEASE_NOTES.items) assert.ok(typeof item === "string" && item.length <= 120 && !/[<>]/.test(item), item);
  const html = fs.readFileSync(path.join(__dirname, "../v3/index.html"), "utf8");
  const versions = [...html.matchAll(/\?v=([^"']+)/g)].map((m) => m[1]);
  assert.ok(versions.length >= 10, "index.html loads its scripts and styles with ?v=");
  assert.deepEqual([...new Set(versions)], [D.GAME_VERSION], "browsers fetch this version's files, not a cached older build");
});
test("chapter music: storyChapter names the same chapter as the archive at every stage, without changing the save", () => {
  const stages = [[E.createState(1000, 42), 1], [chapterReady(), 2], [thirdChapterReady(), 3], [fourthChapterReady(), 4], [fifthChapterReady(), 5], [sixthChapterReady(), 6], [completedMainStory(), 6]];
  for (const [s, expected] of stages) {
    const save = JSON.stringify(s);
    assert.equal(E.storyChapter(s), expected);
    assert.equal(E.routeArchive(s).chapter, expected, "music and the archive agree on the chapter");
    assert.equal(JSON.stringify(s), save, "reading the chapter never changes the save");
  }
});
console.log(`v3 gameplay ok: ${checks} behavioral checks`);
