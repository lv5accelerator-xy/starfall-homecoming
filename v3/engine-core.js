/* 星骸归航规则引擎 · 规则引擎的底层：公用小工具、新存档、日志、产出与价格、扫描、购买、研究、航线配置，以及时间推进 tick / advance。
   拆自原来的 engine.js，玩法不变。各部分共用一个内部对象 X：本文件定义的函数直接调用，
   别的部分定义的函数写成 X.名字。只读 SalvageData，不碰 DOM、存储和计时器。 */
(function (root, part) {
  if (typeof module === "object" && module.exports) module.exports = part;
  else (root.SalvageEngineParts = root.SalvageEngineParts || {}).core = part;
})(typeof globalThis !== "undefined" ? globalThis : this, function (D, X) {
  "use strict";
  const byId = (items, id) => items.find((item) => item.id === id);
  const bounded = (value, max = D.MAX_NUMBER) =>
    Math.min(max, Math.max(0, Number(value) || 0));
  const integer = (value, max = 10000) => Math.floor(bounded(value, max));
  const clone = (value) => JSON.parse(JSON.stringify(value));
  const milestone = (count) =>
    2 ** D.MILESTONES.filter((n) => count >= n).length;
  const has = (s, id) => s.research.includes(id);
  const equipped = (s, id) =>
    s.equipped.includes(id) ? s.modules[id] || 0 : 0;
  const storyMission = (m) => m.campaign || m.council || m.rescue;
  const missionTrack = (s, m) =>
    m.rescue ? s.rescue : m.council ? s.council : s.campaign;
  const unlocked = (s, item) =>
    s.run.dust >= item.unlock || s.buildings[item.id] > 0;
  function freshTiming(clock = 0, late = false) {
    return {
      sinceClock: clock,
      late,
      foregroundSeconds: 0,
      offlineSeconds: 0,
      events: {},
    };
  }
  function recordTiming(s, event, source = "manual") {
    if (!s.timing) s.timing = freshTiming(s.clock, true);
    if (s.timing.events[event]) return;
    s.timing.events[event] = {
      elapsedSeconds: s.clock - s.timing.sinceClock,
      foregroundSeconds: s.timing.foregroundSeconds,
      offlineSeconds: s.timing.offlineSeconds,
      run: s.rebirths + 1,
      source,
    };
  }
  function createState(now = Date.now(), seed = 0x51a7c0de) {
    return {
      schema: "salvage-orbit",
      version: D.VERSION,
      createdAt: now,
      lastAt: now,
      carryMs: 0,
      clock: 0,
      dust: 0,
      lifetimeDust: 0,
      cores: 0,
      totalCores: 0,
      rebirths: 0,
      samples: 0,
      buildings: Object.fromEntries(D.BUILDINGS.map((b) => [b.id, 0])),
      research: [],
      run: {
        startedClock: 0,
        dust: 0,
        route: "industry",
        routeChosen: false,
        choices: 0,
      },
      automation: {
        enabled: false,
        policy: "balanced",
        reserve: 0,
        research: false,
        dispatch: false,
      },
      modules: {},
      equipped: [],
      loadouts: { production: null, voyage: null },
      mission: null,
      result: null,
      repeatId: "belt",
      lore: [],
      journal: [],
      discoveries: 0,
      atlas: { priority:null, serial:0, claimed:0, active:null, nodes:[] },
      expeditions:{serial:0,settled:0,active:null,completed:{},collections:[],records:[],archives:{},best:{},dust:0,samples:0},
      continuation: X.freshContinuation(),
      encounters: { serial: 0, settled: 0, nextAt: 0, rng: (Number(seed) ^ 0x3e72a1) >>> 0 || 1, pending: null, history: [], catalog: [] },
      starport: 0,
      chapter: [],
      campaign: { completed: [], preparation: null },
      council: { completed: [], priority: null, preparation: null },
      rescue: {
        completed: [],
        energy: null,
        berth: false,
        checks: null,
        preparation: null,
        protocol: false,
      },
      epilogue: { confirmed: [], ending: null },
      afterword: { active: null, ready: false, completed: [] },
      management: { focus: "production", cycle: 0, active: null, projects: {}, counts: {},
        stats: { deliveries: 0, voyages: 0, dustSpent: 0, samplesSpent: 0 }, history: [], collections: [] },
      records: [],
      beacon: { nextAt: 45, expiresAt: 0 },
      burstUntil: 0,
      lastScanClock: -1,
      rng: Number(seed) >>> 0 || 1,
      legacyArchive: null,
      timing: freshTiming(),
    };
  }
  function log(s, text) {
    s.journal.unshift({ clock: s.clock, text });
    s.journal = s.journal.slice(0, 12);
  }
  function random(s) {
    let n = s.rng >>> 0;
    n ^= n << 13;
    n ^= n >>> 17;
    n ^= n << 5;
    s.rng = n >>> 0;
    return s.rng / 4294967296;
  }
  function addDust(s, amount) {
    const gain = bounded(amount);
    s.dust = bounded(s.dust + gain);
    s.lifetimeDust = bounded(s.lifetimeDust + gain);
    s.run.dust = bounded(s.run.dust + gain);
    return gain;
  }
  function costFactor(s) {
    return (
      (has(s, "compact") ? 0.9 : 1) *
      Math.max(0.65, 0.96 ** Math.min(s.rebirths, 20))
    );
  }
  function buildingCost(s, id, count = 1) {
    const b = byId(D.BUILDINGS, id);
    if (!b || count < 1 || count > 50 || s.buildings[id] + count > 10000)
      return Infinity;
    const total =
      ((b.cost * b.growth ** s.buildings[id] * (b.growth ** count - 1)) /
        (b.growth - 1)) *
      costFactor(s);
    return Number.isFinite(total) && total <= D.MAX_NUMBER
      ? Math.ceil(total - 1e-9)
      : Infinity;
  }
  function rawRate(s) {
    let rate = 0;
    for (const b of D.BUILDINGS) {
      let factor = milestone(s.buildings[b.id]);
      if (s.run.route === "industry" && s.buildings[b.id] >= 25) factor *= 1.25;
      if (b.id === "sail") factor *= 1 + equipped(s, "solar") * 0.3;
      rate += b.rate * s.buildings[b.id] * factor;
    }
    if (s.run.route === "industry")
      rate *= 1 + Math.min(5, Math.floor(s.buildings.drone / 10)) * 0.08;
    rate *= (has(s, "panels") ? 1.2 : 1) * (has(s, "network") ? 1.35 : 1);
    rate *= 1 + Math.sqrt(s.totalCores) * D.CORE_BOOST;
    rate *= 1 + equipped(s, "battery") * 0.12 + equipped(s, "medbay") * 0.1;
    if (s.chapter?.includes("relay")) rate *= 1.05;
    return bounded(rate);
  }
  function reviewBusy(s) { return s.continuation?.reviews?.active; }
  function travel(s) { return s.mission || (reviewBusy(s) && s.clock<reviewBusy(s).end ? reviewBusy(s) : null) || (s.expeditions.active?.leg && s.clock<s.expeditions.active.leg.end?s.expeditions.active.leg:null) || (s.atlas.active && s.clock < s.atlas.active.end ? s.atlas.active : null); }
  function productionRate(s) {
    return bounded(
      rawRate(s) *
        (travel(s) ? 1 - travel(s).diversion : 1) *
        (s.clock < s.burstUntil ? 2 : 1),
    );
  }
  function scanValue(s) {
    const value = 2 * (has(s, "laser") ? 2 : 1) + rawRate(s) * 0.12;
    return bounded(
      value *
        (s.run.route === "reclaim" ? 3 : 1) *
        (1 + equipped(s, "scanner") * 0.25),
    );
  }
  // Read-only previews include milestone, route, research and equipped-module effects.
  function purchaseImpact(s, id, count = 1) {
    const cost = buildingCost(s, id, count);
    if (!Number.isFinite(cost))
      return { count: 0, cost, delta: 0, payback: null, wait: null };
    const after = {
      ...s,
      buildings: { ...s.buildings, [id]: s.buildings[id] + count },
    };
    const delta = Math.max(0, productionRate(after) - productionRate(s));
    const steadyDelta =
      Math.max(0, rawRate(after) - rawRate(s)) *
      (travel(s) ? 1 - travel(s).diversion : 1);
    return {
      count,
      cost,
      delta,
      payback: steadyDelta > 0 ? Math.ceil(cost / steadyDelta) : null,
      wait: incomeEta(s, Math.max(0, cost - s.dust)),
    };
  }
  function purchasePreview(s, id, requested = 1) {
    const b = byId(D.BUILDINGS, id);
    if (!b || !unlocked(s, b))
      return { count: 0, cost: Infinity, delta: 0, payback: null, wait: null };
    let count = Math.min(
      requested === "max" ? 50 : integer(requested, 50),
      10000 - s.buildings[id],
    );
    if (count < 1)
      return { count: 0, cost: Infinity, delta: 0, payback: null, wait: null };
    while (count > 1 && buildingCost(s, id, count) > s.dust) count--;
    return purchaseImpact(s, id, count);
  }
  // Fixed-fleet estimate; ongoing diversion and a temporary beacon burst expire normally.
  // Future purchases, research, scans and unclaimed rewards are not assumed.
  function incomeEta(s, missing) {
    if (missing <= 0) return 0;
    const base = rawRate(s);
    if (!Number.isFinite(missing) || base <= 0) return null;
    const missionEnd = travel(s)
      ? Math.max(s.clock + 1, travel(s).end)
      : s.clock;
    const ends = [
      ...new Set([missionEnd, s.burstUntil].filter((t) => t > s.clock)),
    ].sort((a, b) => a - b);
    let at = s.clock,
      left = missing;
    const rateAt = (t) =>
      base *
      (travel(s) && t < missionEnd ? 1 - travel(s).diversion : 1) *
      (t < s.burstUntil ? 2 : 1);
    for (const end of ends) {
      const rate = rateAt(at),
        seconds = end - at;
      if (left <= rate * seconds) return Math.ceil(at - s.clock + left / rate);
      left -= rate * seconds;
      at = end;
    }
    return Math.ceil(at - s.clock + left / base);
  }
  function scan(s) {
    if (s.clock - s.lastScanClock < 1) return 0;
    s.lastScanClock = s.clock;
    return addDust(s, scanValue(s));
  }
  function buy(s, id, requested = 1, budget = s.dust, source = "manual") {
    const b = byId(D.BUILDINGS, id);
    if (!b || !unlocked(s, b)) return 0;
    const limit = Math.min(
      50,
      requested === "max" ? 50 : integer(requested, 50),
    );
    let count = limit;
    const available = Math.min(s.dust, bounded(budget));
    while (count > 0 && buildingCost(s, id, count) > available) count--;
    if (!count) return 0;
    const previous = s.buildings[id];
    const spent = buildingCost(s,id,count);
    s.dust = Math.max(0, s.dust - spent);
    X.creditHarborWork(s,spent);
    s.buildings[id] += count;
    if (id === "drone") recordTiming(s, "drone", source);
    for (const level of D.MILESTONES)
      if (previous < level && s.buildings[id] >= level)
        log(s, `${b.name}达到 ${level} 艘，本设施产量翻倍。`);
    if (previous === 0) log(s, `${b.name}启动，航线开始向更远处延伸。`);
    return count;
  }
  function research(s, id, budget = s.dust, source = "manual") {
    const item = byId(D.RESEARCH, id);
    if (
      !item ||
      has(s, id) ||
      s.run.dust < item.unlock ||
      Math.min(s.dust, budget) < item.cost
    )
      return false;
    s.dust -= item.cost;
    X.creditHarborWork(s,item.cost);
    s.research.push(id);
    recordTiming(s, "research", source);
    log(s, `完成研究：${item.name}。`);
    return true;
  }
  function chooseRoute(s, id) {
    if (s.run.routeChosen || s.buildings.drone === 0 || !byId(D.ROUTES, id))
      return false;
    s.run.route = id;
    s.run.routeChosen = true;
    log(s, `本航次选择${byId(D.ROUTES, id).name}。跃迁后可以重新选择。`);
    return true;
  }
  function capability(s, id) {
    return s.rebirths >= (byId(D.CAPABILITIES, id)?.run || Infinity);
  }
  function configure(s, patch) {
    if (typeof patch.enabled === "boolean" && capability(s, "autoBuy"))
      s.automation.enabled = patch.enabled;
    if (capability(s, "planning")) {
      if (["balanced", "milestone", "advanced"].includes(patch.policy))
        s.automation.policy = patch.policy;
      if (patch.reserve !== undefined)
        s.automation.reserve = bounded(patch.reserve);
    }
    if (typeof patch.research === "boolean" && capability(s, "autoResearch"))
      s.automation.research = patch.research;
    if (typeof patch.dispatch === "boolean" && capability(s, "autoDispatch"))
      s.automation.dispatch = patch.dispatch;
  }
  function affordableBest(s, policy = "balanced", reserve = 0) {
    const before = rawRate(s);
    const list = [];
    for (const b of D.BUILDINGS) {
      const cost = buildingCost(s, b.id);
      if (!unlocked(s, b) || cost > Math.max(0, s.dust - reserve)) continue;
      s.buildings[b.id]++;
      const delta = Math.max(0.0001, rawRate(s) - before);
      s.buildings[b.id]--;
      let score = cost / delta;
      if (policy === "milestone") {
        const next = D.MILESTONES.find((n) => n > s.buildings[b.id]);
        if (next && next - s.buildings[b.id] <= 3) score *= 0.45;
      }
      if (policy === "advanced") score /= 1 + D.BUILDINGS.indexOf(b) * 0.35;
      list.push({ id: b.id, score, cost });
    }
    list.sort((a, b) => a.score - b.score || a.cost - b.cost);
    return list[0] || null;
  }
  function tick(s, offline, active, activity) {
    // Income uses the previous second's state. Completion and purchases affect the next second.
    const produced = addDust(s, productionRate(s));
    if (s.epilogue.ending && s.management.active) {
      const task = s.management.active;
      task.produced = Math.min(task.productionGoal, bounded(task.produced + produced));
    }
    const community=s.continuation.community.active;
    if(community) community.produced=Math.min(community.productionGoal,bounded(community.produced+produced));
    s.clock++;
    if (s.epilogue.ending) { X.updateArrivals(s); X.updateTides(s); X.updateRegulars(s); X.updateDrift(s); }
    if (offline) s.timing.offlineSeconds++;
    else if (active) s.timing.foregroundSeconds++;
    const returning = Boolean(s.mission && s.clock >= s.mission.end);
    X.completeMission(s);
    X.settleEncounter(s);
    if (activity && returning) activity.missionsCompleted++;
    if (s.beacon.expiresAt && s.clock >= s.beacon.expiresAt)
      s.beacon.expiresAt = 0;
    if (s.clock >= s.beacon.nextAt) {
      s.beacon.expiresAt = offline ? 0 : s.clock + 15;
      s.beacon.nextAt = s.clock + 120 + Math.floor(random(s) * 120);
    }
    const reserve = capability(s, "planning") ? s.automation.reserve : 0;
    if (
      capability(s, "autoResearch") &&
      s.automation.research &&
      s.clock % 5 === 0
    ) {
      const candidate = D.RESEARCH.find(
        (r) =>
          !has(s, r.id) && s.run.dust >= r.unlock && s.dust - reserve >= r.cost,
      );
      if (candidate) {
        const beforeDust = s.dust;
        research(
          s,
          candidate.id,
          Math.max(0, s.dust - reserve),
          offline ? "offline" : "auto",
        );
        if (activity) activity.spentDust += Math.max(0, beforeDust - s.dust);
      }
    }
    if (capability(s, "autoBuy") && s.automation.enabled) {
      const candidate = affordableBest(
        s,
        capability(s, "planning") ? s.automation.policy : "balanced",
        reserve,
      );
      if (candidate) {
        const beforeDust = s.dust;
        buy(
          s,
          candidate.id,
          1,
          Math.max(0, s.dust - reserve),
          offline ? "offline" : "auto",
        );
        if (activity) activity.spentDust += Math.max(0, beforeDust - s.dust);
      }
    }
    if (capability(s, "autoDispatch") && s.automation.dispatch && !s.atlas.active && !s.expeditions.active) {
      if (s.result && !s.result.story) {
        const claimed = X.claimMission(
          s,
          undefined,
          offline ? "offline" : "auto",
        );
        if (activity && claimed) activity.reportsClaimed++;
      }
      const newStory =
        X.missionOptions(s).some(
          (m) =>
            (m.chapter || storyMission(m)) &&
            !s.lore.some((r) => r.story === m.story),
        ) ||
        (X.rescueUnlocked(s) && !s.rescue.protocol);
      if (!s.result && !s.mission && !newStory) {
        const candidate =
          X.missionOptions(s).find(
            (m) =>
              m.id === s.repeatId &&
              m.chance === 1 &&
              !m.chapter &&
              !m.campaign &&
              !m.council &&
              !m.rescue,
          ) || D.MISSIONS.find((m) => m.id === "belt");
        X.startMission(s, candidate.id);
      }
    }
  }
  function advance(s, now, options = {}) {
    const snapshot = options.report ? X.progressSnapshot(s) : null;
    const activity = options.report
      ? { spentDust: 0, missionsCompleted: 0, reportsClaimed: 0 }
      : null;
    const elapsedMs = Math.max(0, Number(now) - s.lastAt);
    if (!Number.isFinite(elapsedMs))
      return { seconds: 0, dust: 0, capped: false };
    if (Number(now) < s.lastAt) return { seconds: 0, dust: 0, capped: false };
    const capped = elapsedMs > D.OFFLINE_SECONDS * 1000;
    const total = Math.min(elapsedMs, D.OFFLINE_SECONDS * 1000) + s.carryMs;
    const seconds = Math.floor(total / 1000),
      before = s.lifetimeDust;
    s.carryMs = total % 1000;
    s.lastAt = Number(now);
    if (!s.timing) s.timing = freshTiming(s.clock, true);
    for (let i = 0; i < seconds; i++)
      tick(s, options.offline === true, options.active === true, activity);
    const totals = {
      seconds,
      dust: Math.max(0, s.lifetimeDust - before),
      capped,
    };
    return snapshot
      ? X.returnReport(s, snapshot, { ...totals, ...activity })
      : totals;
  }
  Object.assign(X, {
    byId, bounded, integer, clone, milestone, has, equipped, storyMission, missionTrack, unlocked,
    freshTiming, recordTiming, createState, log, random, addDust, buildingCost, rawRate, reviewBusy,
    productionRate, scanValue, purchaseImpact, purchasePreview, incomeEta, scan, buy, research, chooseRoute,
    capability, configure, affordableBest, advance,
  });
});
