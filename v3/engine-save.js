/* 星骸归航规则引擎 · 读档：清理与校验存档（sanitize），以及旧版存档迁移。
   拆自原来的 engine.js，玩法不变。各部分共用一个内部对象 X：本文件定义的函数直接调用，
   别的部分定义的函数写成 X.名字。只读 SalvageData，不碰 DOM、存储和计时器。 */
(function (root, part) {
  if (typeof module === "object" && module.exports) module.exports = part;
  else (root.SalvageEngineParts = root.SalvageEngineParts || {}).save = part;
})(typeof globalThis !== "undefined" ? globalThis : this, function (D, X) {
  "use strict";
  function sanitize(raw, now = Date.now()) {
    if (!raw || raw.schema !== "salvage-orbit" || raw.version !== D.VERSION)
      throw new Error("这份记录不属于当前航线版本，原文件已保留。");
    const s = X.createState(now);
    for (const key of [
      "dust",
      "lifetimeDust",
      "cores",
      "totalCores",
      "samples",
      "clock",
      "discoveries",
    ])
      s[key] = X.bounded(raw[key]);
    s.clock = X.integer(s.clock, 1e10);
    s.rebirths = X.integer(raw.rebirths, 1000000);
    s.starport = X.integer(raw.starport, D.PORT.length);
    s.totalCores = Math.max(s.totalCores, s.cores);
    s.createdAt = X.bounded(raw.createdAt || now, Number.MAX_SAFE_INTEGER);
    s.lastAt = Math.min(
      now,
      X.bounded(raw.lastAt ?? now, Number.MAX_SAFE_INTEGER),
    );
    s.carryMs = X.bounded(raw.carryMs, 999);
    s.rng = Number(raw.rng) >>> 0 || 1;
    for (const b of D.BUILDINGS)
      s.buildings[b.id] = X.integer(raw.buildings?.[b.id]);
    s.research = D.RESEARCH.filter(
      (r) => Array.isArray(raw.research) && raw.research.includes(r.id),
    ).map((r) => r.id);
    s.run = {
      dust: X.bounded(raw.run?.dust),
      startedClock: Math.min(s.clock, X.bounded(raw.run?.startedClock)),
      route: X.byId(D.ROUTES, raw.run?.route) ? raw.run.route : "industry",
      routeChosen: raw.run?.routeChosen === true,
      choices: X.integer(raw.run?.choices, 2),
    };
    X.configure(s, raw.automation || {});
    for (const m of D.MODULES)
      if (raw.modules?.[m.id])
        s.modules[m.id] = X.integer(raw.modules[m.id], D.MODULE_MAX_LEVEL);
    s.equipped = [...new Set(Array.isArray(raw.equipped) ? raw.equipped : [])]
      .filter((id) => X.byId(D.MODULES, id) && s.modules[id] > 0)
      .slice(0, 2);
    for (const loadout of D.LOADOUTS)
      if (X.validLoadout(s, raw.loadouts?.[loadout.id]))
        s.loadouts[loadout.id] = [...raw.loadouts[loadout.id]];
    s.lore = (Array.isArray(raw.lore) ? raw.lore : [])
      .filter(
        (r) =>
          typeof r?.story === "string" && Object.hasOwn(D.STORIES, r.story) &&
          X.byId(D.STORIES[r.story].choices, r.choice),
      )
      .filter((r, i, all) => all.findIndex((x) => x.story === r.story) === i)
      .map((r) => ({ story: r.story, choice: r.choice }));
    for (const p of D.PROJECTS) {
      if (
        s.starport !== D.PORT.length ||
        !Array.isArray(raw.chapter) ||
        !raw.chapter.includes(p.id) ||
        !s.lore.some((r) => r.story === p.story)
      )
        break;
      s.chapter.push(p.id);
    }
    // Optional v32 campaign data never changes the original construction array.
    for (const m of D.MISSIONS.filter((item) => item.campaign)) {
      const record = raw.campaign?.completed?.[s.campaign.completed.length];
      if (
        !s.chapter.includes("lighthouse") ||
        record?.id !== m.id ||
        !X.byId(D.EXPEDITION_PLANS, record.plan) ||
        !s.lore.some((r) => r.story === m.story)
      )
        break;
      s.campaign.completed.push({ id: m.id, plan: record.plan });
    }
    s.lore = s.lore.filter((r) => {
      const m = D.MISSIONS.find(
        (item) => item.campaign && item.story === r.story,
      );
      return !m || s.campaign.completed.some((record) => record.id === m.id);
    });
    const preparation = raw.campaign?.preparation;
    if (
      s.chapter.includes("lighthouse") &&
      preparation?.id === X.campaignMission(s)?.id &&
      X.byId(D.EXPEDITION_PLANS, preparation?.plan)
    )
      s.campaign.preparation = { id: preparation.id, plan: preparation.plan };
    // Fourth-chapter records are independent of the original three handoffs.
    for (const m of D.COUNCIL_MISSIONS) {
      const record = raw.council?.completed?.[s.council.completed.length];
      if (
        X.campaignMission(s) ||
        !s.chapter.includes("lighthouse") ||
        record?.id !== m.id ||
        !X.byId(D.EXPEDITION_PLANS, record.plan) ||
        !s.lore.some((r) => r.story === m.story) ||
        (m.requiresPortFocus && !s.council.priority)
      )
        break;
      s.council.completed.push({ id: m.id, plan: record.plan });
      if (
        m.id === "port-council" &&
        X.byId(D.PORT_FOCUSES, raw.council?.priority)
      )
        s.council.priority = raw.council.priority;
    }
    s.lore = s.lore.filter((r) => {
      const m = D.COUNCIL_MISSIONS.find((item) => item.story === r.story);
      return !m || s.council.completed.some((record) => record.id === m.id);
    });
    const councilPreparation = raw.council?.preparation;
    if (
      councilPreparation?.id === X.councilMission(s)?.id &&
      X.byId(D.EXPEDITION_PLANS, councilPreparation?.plan) &&
      (!X.byId(D.MISSIONS, councilPreparation.id).requiresPortFocus ||
        s.council.priority)
    )
      s.council.preparation = {
        id: councilPreparation.id,
        plan: councilPreparation.plan,
      };
    // Optional fifth-chapter progress is a verified prefix, never a replacement for older chapters.
    if (X.rescueUnlocked(s) && X.byId(D.RESCUE_ENERGY, raw.rescue?.energy)) {
      s.rescue.energy = raw.rescue.energy;
      for (const m of D.RESCUE_MISSIONS) {
        const record = raw.rescue?.completed?.[s.rescue.completed.length];
        if (
          record?.id !== m.id ||
          !X.byId(D.EXPEDITION_PLANS, record.plan) ||
          !s.lore.some((r) => r.story === m.story) ||
          (m.requiresBackupBerth && !s.rescue.berth)
        )
          break;
        s.rescue.completed.push({ id: m.id, plan: record.plan });
        if (m.id === "convoy-relay" && raw.rescue?.berth === true)
          s.rescue.berth = true;
      }
      const m = X.rescueMission(s),
        checks = raw.rescue?.checks;
      if (
        m &&
        checks?.id === m.id &&
        Array.isArray(checks.confirmed) &&
        (!m.requiresBackupBerth || s.rescue.berth)
      )
        s.rescue.checks = {
          id: m.id,
          confirmed: [...new Set(checks.confirmed)].filter((id) =>
            X.byId(D.RESCUE_CONFIRMATIONS, id),
          ),
        };
      if (
        m &&
        raw.rescue?.preparation?.id === m.id &&
        X.confirmedRescue(s, m.id) &&
        X.byId(D.EXPEDITION_PLANS, raw.rescue.preparation.plan)
      )
        s.rescue.preparation = { id: m.id, plan: raw.rescue.preparation.plan };
      s.rescue.protocol = !m && raw.rescue?.protocol === true;
    }
    s.lore = s.lore.filter((r) => {
      const m = D.RESCUE_MISSIONS.find((item) => item.story === r.story);
      return !m || s.rescue.completed.some((record) => record.id === m.id);
    });
    // An optional continuation only: old saves retain every existing field and reward.
    if (X.epilogueUnlocked(s)) {
      s.epilogue.confirmed = [
        ...new Set(
          Array.isArray(raw.epilogue?.confirmed) ? raw.epilogue.confirmed : [],
        ),
      ].filter((id) => X.byId(D.EPILOGUE_HANDOFFS, id));
      if (
        D.EPILOGUE_HANDOFFS.every((h) => s.epilogue.confirmed.includes(h.id)) &&
        X.byId(D.ENDINGS, raw.epilogue?.ending)
      )
        s.epilogue.ending = raw.epilogue.ending;
    }
    if (s.epilogue.ending) {
      const records = Array.isArray(raw.afterword?.completed) ? raw.afterword.completed : [];
      for (const request of D.RESIDENT_REQUESTS) {
        const record = records.find((r) => r?.id === request.id && request.replies.some((reply) => reply.id === r.reply));
        if (record) s.afterword.completed.push({ id: request.id, reply: record.reply });
      }
      const active = X.byId(D.RESIDENT_REQUESTS, raw.afterword?.active);
      if (active && !s.afterword.completed.some((r) => r.id === active.id)) {
        s.afterword.active = active.id;
        s.afterword.ready = raw.afterword.ready === true;
      }
    }
    s.journal = (Array.isArray(raw.journal) ? raw.journal : [])
      .filter((r) => typeof r?.text === "string")
      .slice(0, 12)
      .map((r) => ({
        clock: Math.min(s.clock, X.bounded(r.clock)),
        text: r.text.slice(0, 400),
      }));
    s.records = (Array.isArray(raw.records) ? raw.records : [])
      .filter((r) => X.byId(D.ROUTES, r?.route))
      .slice(0, 5)
      .map((r) => ({
        route: r.route,
        seconds: X.bounded(r.seconds),
        gain: X.bounded(r.gain),
      }));
    // Existing v3 saves keep all progress; historical times are never invented.
    s.timing = X.freshTiming(s.clock, true);
    if (raw.timing && typeof raw.timing === "object") {
      s.timing.sinceClock = Math.min(
        s.clock,
        X.integer(raw.timing.sinceClock, 1e10),
      );
      s.timing.late = raw.timing.late === true;
      const span = s.clock - s.timing.sinceClock;
      s.timing.foregroundSeconds = X.integer(raw.timing.foregroundSeconds, span);
      s.timing.offlineSeconds = X.integer(
        raw.timing.offlineSeconds,
        span - s.timing.foregroundSeconds,
      );
      for (const key of ["drone", "research", "report", "prestige"]) {
        const event = raw.timing.events?.[key];
        if (!event || !["manual", "auto", "offline"].includes(event.source))
          continue;
        const elapsedSeconds = X.integer(event.elapsedSeconds, span);
        const foregroundSeconds = X.integer(
          event.foregroundSeconds,
          elapsedSeconds,
        );
        s.timing.events[key] = {
          elapsedSeconds,
          foregroundSeconds,
          offlineSeconds: X.integer(
            event.offlineSeconds,
            elapsedSeconds - foregroundSeconds,
          ),
          run: Math.max(1, X.integer(event.run, s.rebirths + 1)),
          source: event.source,
        };
      }
    }
    s.repeatId = D.MISSIONS.some(
      (m) =>
        m.id === raw.repeatId &&
        m.chance === 1 &&
        !m.chapter &&
        !m.campaign &&
        !m.council &&
        !m.rescue,
    )
      ? raw.repeatId
      : "belt";
    s.beacon = {
      nextAt: X.bounded(raw.beacon?.nextAt || s.clock + 45),
      expiresAt: Math.min(s.clock + 15, X.bounded(raw.beacon?.expiresAt)),
    };
    s.burstUntil = Math.min(s.clock + 20, X.bounded(raw.burstUntil));
    s.lastScanClock = Math.min(s.clock, Number(raw.lastScanClock) || 0);
    const harbor = raw.management;
    if (s.epilogue.ending && harbor && typeof harbor === "object") {
      const h = s.management;
      if (X.byId(D.HARBOR_FOCUSES, harbor.focus)) h.focus = harbor.focus;
      h.cycle = X.integer(harbor.cycle, 1e9);
      h.stats.deliveries = h.cycle;
      h.stats.voyages = X.integer(harbor.stats?.voyages, 1e9);
      h.stats.dustSpent = X.bounded(harbor.stats?.dustSpent);
      h.stats.samplesSpent = X.bounded(harbor.stats?.samplesSpent);
      for (const need of D.HARBOR_NEEDS) if (harbor.counts?.[need.id] > 0) h.counts[need.id] = X.integer(harbor.counts[need.id], h.cycle);
      for (const project of D.HARBOR_PROJECTS) {
        const level = X.integer(harbor.projects?.[project.id], D.HARBOR_STAGE_DELIVERIES.filter(n => h.cycle >= n).length);
        if (level && h.counts[project.need]) h.projects[project.id] = level;
      }
      const records = Array.isArray(harbor.history) ? harbor.history : [], seen = new Set();
      h.history = records.filter(r => {
        if (!X.byId(D.HARBOR_NEEDS, r?.id) || !X.byId(D.HARBOR_FOCUSES, r.focus) || !Number.isInteger(r.serial) || r.serial < 1 || r.serial > h.cycle || seen.has(r.serial)) return false;
        seen.add(r.serial); return true;
      }).slice(0, 24).map(r => ({ serial: r.serial, id: r.id, focus: r.focus, clock: Math.min(s.clock, X.bounded(r.clock)) }));
      h.collections = [...new Set(Array.isArray(harbor.collections) ? harbor.collections : [])].filter(id =>
        D.HARBOR_NEEDS.some(n => `need-${n.id}` === id && h.counts[n.id]) || D.HARBOR_PROJECTS.some(p => `project-${p.id}` === id && h.projects[p.id] === 3));
      const a = harbor.active, def = X.byId(D.HARBOR_NEEDS, a?.id);
      if (def && a.serial === h.cycle + 1 && a.serial <= 1e9 && X.byId(D.HARBOR_FOCUSES, a.focus) && a.mission === def.mission &&
        Number.isFinite(a.dustCost) && a.dustCost >= def.dust * .4 && a.dustCost <= def.dust * 2 &&
        Number.isInteger(a.samplesCost) && a.samplesCost >= 1 && a.samplesCost <= def.samples + 5 &&
        Number.isFinite(a.productionGoal) && a.productionGoal >= 600 && a.productionGoal <= 250000 &&
        (a.workSeconds === undefined || (Number.isFinite(a.workSeconds) && a.workSeconds >= 0 && a.workSeconds <= 500)) &&
        Number.isInteger(a.tripsRequired) && a.tripsRequired >= 1 && a.tripsRequired <= 2 &&
        Number.isFinite(a.acceptedClock) && a.acceptedClock >= 0 && a.acceptedClock <= s.clock)
        h.active = { id: a.id, serial: a.serial, focus: a.focus, acceptedClock: a.acceptedClock, dustCost: a.dustCost, samplesCost: a.samplesCost,
          workSeconds: a.workSeconds ?? 0, productionGoal: a.productionGoal, produced: X.bounded(a.produced, a.productionGoal), mission: a.mission, tripsRequired: a.tripsRequired, trips: X.integer(a.trips, a.tripsRequired) };
    }
    if(s.management.active && raw.management.active.plan) {
      const t=s.management.active, p=raw.management.active.plan;
      if(p.mode===t.focus && Number.isFinite(p.credit) && p.credit>=0 && p.credit<=t.productionGoal*.5 &&
        Number.isFinite(p.packedDust) && p.packedDust>=0 && p.packedDust<=t.dustCost && Number.isInteger(p.packedSamples) && p.packedSamples>=0 && p.packedSamples<=t.samplesCost &&
        Number.isFinite(p.careFactor) && p.careFactor>=.35 && p.careFactor<=.6 && Number.isFinite(p.workshopCap) && p.workshopCap>=.35 && p.workshopCap<=.5 &&
        Array.isArray(p.alternates) && JSON.stringify(p.alternates)===JSON.stringify(p.mode==='exploration'?['belt','supply-run']:[]) &&
        (p.mode==='reception' || (!p.packedDust && !p.packedSamples)) && (p.mode==='production' || !p.credit))
        t.plan={mode:p.mode,credit:p.credit,packedDust:p.packedDust,packedSamples:p.packedSamples,alternates:[...p.alternates],careFactor:p.careFactor,workshopCap:p.workshopCap};
      else s.management.active=null;
    }
    const encounters = raw.encounters;
    if (encounters && typeof encounters === "object") {
      s.encounters.serial = X.integer(encounters.serial, 1e9);
      s.encounters.settled = X.integer(encounters.settled, s.encounters.serial);
      s.encounters.nextAt = Math.min(s.clock + 600, X.bounded(encounters.nextAt));
      s.encounters.rng = Number(encounters.rng) >>> 0 || 1;
      const records = Array.isArray(encounters.history) ? encounters.history : [];
      const seen = new Set();
      s.encounters.history = records.filter(r => {
        const def = X.byId(D.ENCOUNTERS, r?.id);
        if (!def || !X.byId(def.choices, r.choice) || !Number.isInteger(r.token) || r.token < 1 || r.token > s.encounters.settled || seen.has(r.token)) return false;
        seen.add(r.token); return true;
      }).slice(0, 32).map(r => ({ token: r.token, id: r.id, choice: r.choice, clock: Math.min(s.clock, X.bounded(r.clock)) }));
      const catalog = Array.isArray(encounters.catalog) ? encounters.catalog : [];
      s.encounters.catalog = [...new Set([...catalog, ...s.encounters.history.map(r => `${r.id}:${r.choice}`)])].filter(key =>
        D.ENCOUNTERS.some(e => e.choices.some(c => `${e.id}:${c.id}` === key)));
      s.encounters.pending = X.cleanEncounter(encounters.pending, s);
    }
    const validCampaign = (r) => {
      const m = X.byId(D.MISSIONS, r?.id);
      return (
        m &&
        (!X.storyMission(m) ||
          (s.chapter.includes("lighthouse") &&
            (m.rescue
              ? X.rescueMission(s)
              : m.council
                ? X.councilMission(s)
                : X.campaignMission(s)
            )?.id === m.id &&
            (!m.requiresPortFocus || s.council.priority) &&
            r.succeeded === true &&
            X.byId(D.EXPEDITION_PLANS, r.plan) &&
            X.validRescueSnapshot(s, m, r)))
      );
    };
    const limits = (def) => ({
      seconds: Math.ceil(
        def.seconds * 1.1 *
          (def.rescue
            ? Math.max(...D.RESCUE_ENERGY.map((e) => e.seconds))
            : 1) *
          (X.storyMission(def)
            ? Math.max(...D.EXPEDITION_PLANS.map((p) => p.seconds))
            : 1),
      ),
      samples: Math.max(
        4,
        def.samples +
          5 +
          (def.rescue
            ? Math.max(...D.RESCUE_ENERGY.map((e) => e.bonusSamples))
            : 0) +
          (def.council || def.rescue
            ? Math.max(...D.PORT_FOCUSES.map((p) => p.bonusSamples))
            : 0) +
          (X.storyMission(def)
            ? Math.max(...D.EXPEDITION_PLANS.map((p) => p.samples))
            : 0),
      ),
    });
    if (raw.mission && validCampaign(raw.mission)) {
      const m = raw.mission,
        def = X.byId(D.MISSIONS, m.id);
      const max = limits(def);
      s.mission = {
        id: m.id,
        start: Math.min(s.clock, X.bounded(m.start)),
        end: Math.min(s.clock + max.seconds, X.bounded(m.end)),
        seconds: X.bounded(m.seconds, max.seconds),
        diversion: X.bounded(m.diversion, X.storyMission(def) ? 0.5 : 0.4),
        chance: X.bounded(m.chance, 1),
        samples: X.bounded(m.samples, max.samples),
        dust: X.bounded(m.dust),
        succeeded: m.succeeded === true,
        module: X.byId(D.MODULES, m.module) ? m.module : null,
        ...(X.storyMission(def) ? { plan: m.plan } : {}),
        ...(def.rescue
          ? { energy: m.energy, confirmations: [...m.confirmations] }
          : {}),
      };
    }
    if (
      raw.result &&
      validCampaign(raw.result) &&
      (!X.storyMission(X.byId(D.MISSIONS, raw.result.id)) ||
        raw.result.story === X.byId(D.MISSIONS, raw.result.id).story)
    ) {
      const r = raw.result,
        def = X.byId(D.MISSIONS, r.id);
      s.mission = null;
      s.result = {
        id: r.id,
        succeeded: r.succeeded === true,
        dust: X.bounded(r.dust),
        samples: X.bounded(r.samples, limits(def).samples),
        module: X.byId(D.MODULES, r.module) ? r.module : null,
        story:
          r.story === def.story &&
          !s.lore.some((entry) => entry.story === r.story)
            ? r.story || null
            : null,
        ...(X.storyMission(def) ? { plan: r.plan } : {}),
        ...(def.rescue
          ? { energy: r.energy, confirmations: [...r.confirmations] }
          : {}),
      };
    }
    const order = s.management.active;
    for (const [clean, saved] of [[s.mission, raw.mission], [s.result, raw.result]]) {
      if (clean && order && saved?.harborOrder === order.serial && (clean.id === order.mission || order.plan?.alternates.includes(clean.id)) && (!s.mission || s.mission.start >= order.acceptedClock)) clean.harborOrder = order.serial;
    }
    if (s.mission && !s.encounters.pending) {
      const event = X.cleanEncounter(raw.mission?.encounter, s);
      if (event && event.mission === s.mission.id && !event.choice) s.mission.encounter = event;
    }
    if (s.mission || s.result) {
      s.campaign.preparation = null;
      s.council.preparation = null;
      s.rescue.preparation = null;
    }
    if (raw.legacyArchive && typeof raw.legacyArchive === "object")
      s.legacyArchive = X.clone(raw.legacyArchive);
    X.cleanAtlas(raw.atlas,s);
    X.cleanExpeditions(raw.expeditions,s);
    s.continuation = X.cleanContinuation(raw.continuation, s);
    const community=s.continuation.community.active;
    for(const [clean,saved] of [[s.mission,raw.mission],[s.result,raw.result]]) if(clean&&community&&saved?.communityOrder===community.serial&&community.routes.includes(clean.id)&&(!s.mission||s.mission.start>=community.acceptedClock)) clean.communityOrder=community.serial;
    return s;
  }
  function migrateLegacy(raw, now = Date.now()) {
    if (
      !raw ||
      typeof raw !== "object" ||
      Array.isArray(raw) ||
      !raw.buildings ||
      raw.schema
    )
      throw new Error("未识别到旧航站记录。");
    const s = X.createState(now);
    // The full old state is retained byte-for-byte by storage.js and structurally here.
    // Only matching systems participate in v3. No old field is silently discarded.
    s.legacyArchive = X.clone(raw);
    s.dust = X.bounded(raw.dust);
    s.lifetimeDust = Math.max(s.dust, X.bounded(raw.lifetimeDust));
    s.cores = X.bounded(raw.cores);
    s.totalCores = Math.max(s.cores, X.bounded(raw.totalCores));
    s.rebirths = X.integer(raw.rebirths, 1000000);
    s.run.dust = Math.max(s.dust, X.bounded(raw.runDust));
    for (const b of D.BUILDINGS)
      s.buildings[b.id] = X.integer(raw.buildings[b.id]);
    const aliases = {
      gloves: "laser",
      panels: "panels",
      compact: "compact",
      network: "network",
      navigation: "navigation",
    };
    for (const id of Array.isArray(raw.upgrades) ? raw.upgrades : [])
      if (aliases[id] && !s.research.includes(aliases[id]))
        s.research.push(aliases[id]);
    s.automation.enabled = s.rebirths > 0 && raw.autoBuyEnabled === true;
    s.timing = X.freshTiming(s.clock, true);
    X.log(
      s,
      "已继承旧航站。原有远征、奖励与研究记录完整封存，旧存档本身不会被改写。",
    );
    return s;
  }
  Object.assign(X, {
    sanitize, migrateLegacy,
  });
});
