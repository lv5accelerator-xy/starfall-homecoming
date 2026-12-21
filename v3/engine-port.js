/* 星骸归航规则引擎 · 结局后的星港：港务经营、来港的船、潮汐、常客、居民委托，以及在港的人物闲谈、小请求和信任。
   拆自原来的 engine.js，玩法不变。各部分共用一个内部对象 X：本文件定义的函数直接调用，
   别的部分定义的函数写成 X.名字。只读 SalvageData，不碰 DOM、存储和计时器。 */
(function (root, part) {
  if (typeof module === "object" && module.exports) module.exports = part;
  else (root.SalvageEngineParts = root.SalvageEngineParts || {}).port = part;
})(typeof globalThis !== "undefined" ? globalThis : this, function (D, X) {
  "use strict";
  function creditHarborWork(s, spent) {
    const task=s.management.active, plan=task?.plan;
    if(!plan || plan.mode!=='production') return;
    const credit=Math.min(Math.max(0,task.productionGoal*plan.workshopCap-plan.credit),spent);
    plan.credit+=credit; task.produced=Math.min(task.productionGoal,task.produced+credit);
  }
  function packHarborNeed(s,serial) {
    const task=s.management.active, plan=task?.plan;
    if(!plan || plan.mode!=='reception' || task.serial!==Number(serial)) return false;
    const dust=Math.min(s.dust,Math.max(0,task.dustCost-plan.packedDust));
    const samples=Math.min(s.samples,Math.max(0,task.samplesCost-plan.packedSamples));
    if(!dust && !samples) return false;
    s.dust-=dust;s.samples-=samples;plan.packedDust+=dust;plan.packedSamples+=samples;
    X.log(s,'值班组把这批物资先收进了库房，自动购买不会动它。');return true;
  }
  function reserveHarborNeed(s) {
    const t=harborStatus(s);
    if(!t || !X.capability(s,'planning')) return false;
    X.configure(s,{reserve:Math.max(s.automation.reserve,t.dustLeft)});return true;
  }
  function harborSchedule(s) {
    if(!s.epilogue.ending) return null;
    const task=harborStatus(s), rate=X.productionRate(s);
    let productionEta=task ? Math.max(task.preparationLeft,X.incomeEta(s,Math.max(0,task.productionGoal-task.produced)) ?? Infinity,X.incomeEta(s,Math.max(0,task.dustLeft-s.dust)) ?? Infinity) : 0;
    if(task?.plan?.mode==="reception" && task.dustLeft===0 && task.samplesLeft===0) productionEta=Math.min(productionEta,task.preparationLeft);
    const mission=task && !X.missionLock(s,task.mission) ? X.missionPreview(s,task.mission) : X.missionPreview(s,'belt');
    return {rate,task:task ? {id:task.id,dustLeft:task.dustLeft,samplesLeft:task.samplesLeft,productionEta:Number.isFinite(productionEta)?productionEta:null,
      explorationSeconds:mission.seconds*Math.max(0,task.tripsRequired-task.trips),explorationDust:mission.dust,explorationSamples:mission.samples} : null,
      projects:D.HARBOR_PROJECTS.map(p=>{const o=harborProjectOffer(s,p.id);return {id:p.id,level:o.level,dustGap:Math.max(0,o.dustCost-s.dust),samplesGap:Math.max(0,o.samplesCost-s.samples),eta:X.incomeEta(s,Math.max(0,o.dustCost-s.dust)),reason:o.reason};})};
  }
  function harborTerms(s, id) {
    const need = X.byId(D.HARBOR_NEEDS, id), focus = X.byId(D.HARBOR_FOCUSES, s.management.focus);
    if (!s.epilogue.ending || !need) return null;
    const tier = Math.min(3, Math.floor(s.management.cycle / 7));
    const level = id => s.management.projects[id] || 0;
    const dustCost = Math.ceil(need.dust * (1 + tier * .25) * focus.dust * (id === "repair" ? 1 - level("repair-dock") * .04 : 1));
    const samplesCost = Math.max(1, need.samples + focus.samples + Math.min(1, tier) - (["food", "reception"].includes(id) ? level("habitat") : 0));
    const work = need.seconds * focus.work * (["food", "energy", "cargo"].includes(id) ? 1 - level("supply-network") * .1 : 1);
    return { id, serial: s.management.cycle + 1, focus: focus.id, acceptedClock: s.clock,
      dustCost, samplesCost, workSeconds: Math.max(30, Math.ceil(work)), productionGoal: Math.min(250000, Math.max(600, Math.ceil(X.rawRate(s) * work))), produced: 0,
      plan:{mode:focus.id,credit:0,packedDust:0,packedSamples:0,
        alternates:focus.id === "exploration" ? ["belt", "supply-run"] : [],
        careFactor:Math.max(.35,.6-(level("public-berths")+level("habitat"))*.025),
        workshopCap:Math.min(.5,.35+level("repair-dock")*.05)},
      mission: need.mission, tripsRequired: Math.max(1, (tier > 0 ? 2 : 1) + focus.trips - (["routes", "comms"].includes(id) && level("route-station") >= 2 ? 1 : 0)), trips: 0 };
  }
  function harborOffers(s) {
    if (!s.epilogue.ending || s.management.active || s.management.cycle >= 1e9) return [];
    const focus = X.byId(D.HARBOR_FOCUSES, s.management.focus), count = s.management.projects["public-berths"] ? 4 : 3;
    return Array.from({ length: count }, (_, i) => D.HARBOR_NEEDS[(s.management.cycle + focus.offset + i * 2) % D.HARBOR_NEEDS.length])
      .map(need => ({ ...X.clone(need), terms: harborTerms(s, need.id) }));
  }
  function setHarborFocus(s, id) {
    if (!s.epilogue.ending || !X.byId(D.HARBOR_FOCUSES, id)) return false;
    s.management.focus = id;
    return true;
  }
  function acceptHarborNeed(s, id, serial) {
    if (Number(serial) !== s.management.cycle + 1 || !harborOffers(s).some(n => n.id === id)) return false;
    s.management.active = harborTerms(s, id);
    X.log(s, `接下居民需求「${X.byId(D.HARBOR_NEEDS, id).name}」。探索带回或港内生产都能交付，没有期限。`);
    return true;
  }
  function harborStatus(s) {
    const task = s.management.active;
    if (!s.epilogue.ending || !task) return null;
    const dustLeft=Math.max(0,task.dustCost-(task.plan?.packedDust || 0)), samplesLeft=Math.max(0,task.samplesCost-(task.plan?.packedSamples || 0));
    const prepacked=task.plan?.mode==="reception" && dustLeft===0 && samplesLeft===0;
    const preparationLeft=Math.max(0,task.acceptedClock+Math.ceil(task.workSeconds*(prepacked?task.plan.careFactor:1))-s.clock);
    const careReady=task.plan?.mode === "reception" && dustLeft===0 && samplesLeft===0 && s.clock>=task.acceptedClock+Math.ceil(task.workSeconds*task.plan.careFactor);
    const workReady = careReady || (task.produced >= task.productionGoal && preparationLeft === 0) || task.trips >= task.tripsRequired;
    const reason = !workReady ? `完成指定补给，或港内生产与筹备（还需 ${preparationLeft} 秒筹备）`
      : s.samples < samplesLeft ? `还需 ${samplesLeft - s.samples} 份样本，可安全探索取得`
      : s.dust < dustLeft ? `还需 ${Math.ceil(dustLeft - s.dust)} 星尘；自动购买预算可保留交付费用` : "";
    return { ...X.clone(task), ...X.clone(X.byId(D.HARBOR_NEEDS, task.id)), preparationLeft, workReady, dustLeft, samplesLeft, careReady, available: !reason, reason };
  }
  function deliverHarborNeed(s, serial) {
    const task = harborStatus(s);
    if (!task?.available || task.serial !== Number(serial)) return false;
    s.dust -= task.dustLeft; s.samples -= task.samplesLeft;
    const h = s.management;
    h.cycle++; h.stats.deliveries++;
    h.stats.dustSpent = X.bounded(h.stats.dustSpent + task.dustCost);
    h.stats.samplesSpent = X.bounded(h.stats.samplesSpent + task.samplesCost);
    h.counts[task.id] = X.integer((h.counts[task.id] || 0) + 1, 1e9);
    h.history.unshift({ serial: task.serial, id: task.id, focus: task.focus, clock: s.clock });
    h.history = h.history.slice(0, 24);
    if (!h.collections.includes(`need-${task.id}`)) h.collections.push(`need-${task.id}`);
    h.active = null;
    X.log(s, `${task.name}已交付，居民回信「${task.collection}」已记录。下一轮需求开放。`);
    return true;
  }
  function harborProjectOffer(s, id) {
    const project = X.byId(D.HARBOR_PROJECTS, id);
    if (!project) return null;
    const level = s.management.projects[id] || 0, next = level + 1;
    const dustCost = project.dust * next, samplesCost = project.samples + (next - 1) * 3;
    const reason = !s.epilogue.ending ? "确认任一正式结局后开放"
      : level >= 3 ? "三期已完成，永久保留"
      : !s.management.counts[project.need] ? `先完成一次${X.byId(D.HARBOR_NEEDS, project.need).name}`
      : s.management.stats.deliveries < D.HARBOR_STAGE_DELIVERIES[level] ? `累计交付 ${D.HARBOR_STAGE_DELIVERIES[level]} 份居民需求后开放`
      : s.dust < dustCost || s.samples < samplesCost ? `需要 ${dustCost} 星尘与 ${samplesCost} 样本` : "";
    return { ...X.clone(project), level, next, dustCost, samplesCost, available: !reason, reason };
  }
  function buildHarborProject(s, id, expectedLevel) {
    const offer = harborProjectOffer(s, id);
    if (!offer?.available || offer.level !== Number(expectedLevel)) return false;
    s.dust -= offer.dustCost; s.samples -= offer.samplesCost;
    s.management.projects[id] = offer.next;
    if (offer.next === 3 && !s.management.collections.includes(`project-${id}`)) s.management.collections.push(`project-${id}`);
    X.log(s, `${offer.name}第${offer.next}期建成。${offer.benefit}`);
    return true;
  }
  function freshShips(nextAt) { return { nextAt, waiting: null, received: [] }; }
  function cleanShips(raw, s) {
    const h = freshShips(s.clock + D.SHIP_FIRST_DELAY);
    if (!s.epilogue.ending || !raw || typeof raw !== "object") return h;
    const list = Array.isArray(raw.received) ? raw.received : [];
    for (const [i, ship] of D.HARBOR_SHIPS.entries()) {
      const r = list[i];
      if (r?.id !== ship.id || !["welcome", "host"].includes(r.mode)) break;
      h.received.push({ id: ship.id, mode: r.mode, clock: Math.min(s.clock, Math.floor(X.bounded(r.clock))) });
    }
    const next = D.HARBOR_SHIPS[h.received.length];
    h.waiting = next && raw.waiting === next.id ? next.id : null;
    if (Number.isFinite(raw.nextAt)) h.nextAt = Math.min(Math.max(0, Math.floor(raw.nextAt)), s.clock + D.SHIP_INTERVAL);
    return h;
  }
  function updateArrivals(s) {
    if (!s.continuation.ships) s.continuation.ships = freshShips(s.clock + D.SHIP_FIRST_DELAY);
    const h = s.continuation.ships;
    if (h.waiting || h.received.length >= D.HARBOR_SHIPS.length || s.clock < h.nextAt) return;
    const ship = D.HARBOR_SHIPS[h.received.length];
    h.waiting = ship.id;
    X.log(s, `${ship.name}靠港，停在泊位上等你接待，不会离开。`);
  }
  function harborShips(s) {
    if (!s.epilogue.ending) return null;
    const h = s.continuation.ships || freshShips(s.clock + D.SHIP_FIRST_DELAY), ship = X.byId(D.HARBOR_SHIPS, h.waiting);
    const index = ship ? D.HARBOR_SHIPS.indexOf(ship) : -1, hostDust = ship ? D.SHIP_HOST_DUST[index] : 0, hostSamples = ship ? D.SHIP_HOST_SAMPLES[index] : 0;
    const complete = h.received.length >= D.HARBOR_SHIPS.length;
    const hostReason = s.samples < hostSamples ? `还需 ${hostSamples - s.samples} 份样本` : s.dust < hostDust ? `还需 ${Math.ceil(hostDust - s.dust)} 星尘` : "";
    return {
      waiting: ship ? { ...X.clone(ship), index, line: ship.endings[s.epilogue.ending], hostDust, hostSamples,
        hostAvailable: !hostReason, hostReason } : null,
      nextIn: ship || complete ? null : Math.max(0, h.nextAt - s.clock),
      received: h.received.map((r) => ({ ...X.clone(r), ship: X.clone(X.byId(D.HARBOR_SHIPS, r.id)), line: X.byId(D.HARBOR_SHIPS, r.id).endings[s.epilogue.ending] })),
      total: D.HARBOR_SHIPS.length, complete,
    };
  }
  function receiveShip(s, id, mode) {
    const h = s.continuation.ships, ship = X.byId(D.HARBOR_SHIPS, id);
    if (!s.epilogue.ending || !h || !ship || h.waiting !== id || !["welcome", "host"].includes(mode)) return false;
    const index = D.HARBOR_SHIPS.indexOf(ship), cost = D.SHIP_HOST_DUST[index], samples = D.SHIP_HOST_SAMPLES[index];
    if (mode === "host") {
      if (s.dust < cost || s.samples < samples) return false;
      s.dust -= cost; s.samples -= samples;
    }
    h.received.push({ id, mode, clock: s.clock });
    h.waiting = null;
    h.nextAt = s.clock + D.SHIP_INTERVAL;
    X.log(s, mode === "host" ? `已整备接待${ship.name}，「${ship.keepsake}」收进港口簿。` : `已接待${ship.name}，来信收进港口簿。`);
    if (h.received.length >= D.HARBOR_SHIPS.length) X.log(s, "六艘来港的船都已接待，港口簿已经写满。");
    return true;
  }
  const shipsDone = (h) => Boolean(h && h.received.length >= D.HARBOR_SHIPS.length);
  function freshTides(nextAt) { return { nextAt, waiting: null, active: null, logged: [] }; }
  function tideTerms(i, mode) {
    return mode === "guide"
      ? { mode, seconds: D.TIDE_GUIDE_SECONDS[i], dust: D.TIDE_GUIDE_DUST[i], samples: D.TIDE_GUIDE_SAMPLES[i] }
      : { mode: "hold", seconds: D.TIDE_HOLD_SECONDS[i], dust: 0, samples: 0 };
  }
  function cleanTides(raw, s) {
    const h = freshTides(s.clock + D.TIDE_FIRST_DELAY);
    if (!raw || typeof raw !== "object") return h;
    const list = Array.isArray(raw.logged) ? raw.logged : [];
    for (const [i, tide] of D.TIDES.entries()) {
      const r = list[i];
      if (r?.id !== tide.id || !["hold", "guide"].includes(r.mode)) break;
      h.logged.push({ id: tide.id, mode: r.mode, clock: Math.min(s.clock, Math.floor(X.bounded(r.clock))) });
    }
    const next = D.TIDES[h.logged.length], i = h.logged.length, a = raw.active;
    if (next && a && a.id === next.id && ["hold", "guide"].includes(a.mode) && Number.isFinite(a.start) && Number.isFinite(a.end)) {
      const start = Math.min(s.clock, Math.max(0, Math.floor(a.start)));
      h.active = { id: next.id, mode: a.mode, start, end: Math.min(Math.max(start, Math.floor(a.end)), start + tideTerms(i, a.mode).seconds) };
    } else h.waiting = next && raw.waiting === next.id ? next.id : null;
    if (Number.isFinite(raw.nextAt)) h.nextAt = Math.min(Math.max(0, Math.floor(raw.nextAt)), s.clock + D.TIDE_INTERVAL);
    return h;
  }
  function updateTides(s) {
    if (!shipsDone(s.continuation.ships)) return;
    if (!s.continuation.tides) s.continuation.tides = freshTides(s.clock + D.TIDE_FIRST_DELAY);
    const h = s.continuation.tides;
    if (h.waiting || h.active || h.logged.length >= D.TIDES.length || s.clock < h.nextAt) return;
    const tide = D.TIDES[h.logged.length];
    h.waiting = tide.id;
    X.log(s, `潮汐回来了：${tide.name}。潮会一直等你决定怎么守，不会过期。`);
  }
  function harborTides(s) {
    if (!s.epilogue.ending || !shipsDone(s.continuation.ships)) return null;
    const h = s.continuation.tides || freshTides(s.clock + D.TIDE_FIRST_DELAY), ending = s.epilogue.ending;
    const view = (tide) => ({ ...X.clone(tide), index: D.TIDES.indexOf(tide), line: tide.endings[ending] });
    const waitingTide = X.byId(D.TIDES, h.waiting), activeTide = h.active && X.byId(D.TIDES, h.active.id);
    const complete = h.logged.length >= D.TIDES.length;
    const option = (i, mode) => {
      const t = tideTerms(i, mode);
      const reason = s.samples < t.samples ? `还需 ${t.samples - s.samples} 份样本` : s.dust < t.dust ? `还需 ${Math.ceil(t.dust - s.dust)} 星尘` : "";
      return { ...t, available: !reason, reason };
    };
    return {
      waiting: waitingTide ? { ...view(waitingTide), options: ["hold", "guide"].map((m) => option(D.TIDES.indexOf(waitingTide), m)) } : null,
      active: activeTide ? { ...view(activeTide), mode: h.active.mode, end: h.active.end, remaining: Math.max(0, h.active.end - s.clock), ready: s.clock >= h.active.end } : null,
      nextIn: waitingTide || activeTide || complete ? null : Math.max(0, h.nextAt - s.clock),
      logged: h.logged.map((r) => { const tide = X.byId(D.TIDES, r.id); return { ...X.clone(r), tide: X.clone(tide), line: tide.endings[ending] }; }),
      total: D.TIDES.length, complete, closing: complete ? D.TIDE_CLOSING[ending] : null,
    };
  }
  function startTide(s, id, mode) {
    const h = s.continuation.tides, tide = X.byId(D.TIDES, id);
    if (!s.epilogue.ending || !h || !tide || h.waiting !== id || h.active || !["hold", "guide"].includes(mode)) return false;
    const t = tideTerms(D.TIDES.indexOf(tide), mode);
    if (s.dust < t.dust || s.samples < t.samples) return false;
    s.dust -= t.dust; s.samples -= t.samples;
    h.active = { id, mode, start: s.clock, end: s.clock + t.seconds };
    h.waiting = null;
    X.log(s, mode === "guide" ? `开闸引潮：${tide.name}会更快过去。` : `守住泊位：等${tide.name}自己过去。`);
    return true;
  }
  function claimTide(s, id) {
    const h = s.continuation.tides, tide = X.byId(D.TIDES, id);
    if (!s.epilogue.ending || !h?.active || !tide || h.active.id !== id || s.clock < h.active.end) return false;
    h.logged.push({ id, mode: h.active.mode, clock: s.clock });
    h.active = null;
    h.nextAt = s.clock + D.TIDE_INTERVAL;
    X.log(s, h.logged.at(-1).mode === "guide" ? `${tide.name}过去了，「${tide.keepsake}」收进潮汐志。` : `${tide.name}过去了，记进潮汐志。`);
    if (h.logged.length >= D.TIDES.length) X.log(s, "五道潮都过去了，潮汐志已经写完。");
    return true;
  }
  const tidesDone = (h) => Boolean(h && h.logged.length >= D.TIDES.length);
  const REGULAR_MODES = ["welcome", "host"];
  function freshRegulars(nextAt) { return { nextAt, waiting: null, visits: 0, keep: {}, log: [] }; }
  const regularCollected = (h) => Object.values(h.keep).reduce((a, b) => a + b, 0);
  const regularKeepsakeTotal = () => D.REGULARS.reduce((n, r) => n + r.keepsakes.length, 0);
  function regularHostCost(collected) {
    return { dust: D.REGULAR_HOST_DUST + D.REGULAR_HOST_DUST_STEP * collected, samples: 1 + Math.floor(collected / D.REGULARS.length) };
  }
  // How many times a regular has docked after `visits` arrivals: they come round in a fixed order.
  const regularVisitsOf = (i, visits) => visits > i ? Math.floor((visits - i - 1) / D.REGULARS.length) + 1 : 0;
  const regularLine = (r, visit) => r.lines[Math.floor(visit / D.REGULARS.length) % r.lines.length];
  function cleanRegulars(raw, s) {
    const h = freshRegulars(s.clock + D.REGULAR_FIRST_DELAY);
    if (!raw || typeof raw !== "object") return h;
    h.visits = Number.isFinite(raw.visits) ? Math.min(1e9, Math.max(0, Math.floor(raw.visits))) : 0;
    for (const [i, r] of D.REGULARS.entries()) {
      const n = Number(raw.keep?.[r.id]);
      const k = Number.isFinite(n) ? Math.min(r.keepsakes.length, regularVisitsOf(i, h.visits), Math.max(0, Math.floor(n))) : 0;
      if (k) h.keep[r.id] = k;
    }
    const next = D.REGULARS[h.visits % D.REGULARS.length];
    h.waiting = raw.waiting === next.id ? next.id : null;
    if (Number.isFinite(raw.nextAt)) h.nextAt = Math.min(Math.max(0, Math.floor(raw.nextAt)), s.clock + D.REGULAR_INTERVAL);
    for (const e of Array.isArray(raw.log) ? raw.log.slice(0, 12) : []) {
      const r = X.byId(D.REGULARS, e?.id), visit = Number(e?.visit);
      if (!r || !REGULAR_MODES.includes(e.mode) || !Number.isInteger(visit) || visit < 0 || visit >= h.visits) continue;
      if (D.REGULARS[visit % D.REGULARS.length] !== r) continue;
      const item = e.mode === "host" && Number.isInteger(e.item) && e.item >= 0 && e.item < (h.keep[r.id] || 0) ? e.item : null;
      h.log.push({ id: r.id, mode: e.mode, visit, item, clock: Math.min(s.clock, Math.floor(X.bounded(e.clock))) });
    }
    return h;
  }
  function updateRegulars(s) {
    if (!tidesDone(s.continuation.tides)) return;
    if (!s.continuation.regulars) s.continuation.regulars = freshRegulars(s.clock + D.REGULAR_FIRST_DELAY);
    const h = s.continuation.regulars;
    if (h.waiting || s.clock < h.nextAt || h.visits >= 1e9) return;
    const r = D.REGULARS[h.visits % D.REGULARS.length];
    h.waiting = r.id;
    X.log(s, `常客${r.name}靠港，停在泊位上等你接待，不会离开。`);
  }
  function harborRegulars(s) {
    if (!s.epilogue.ending || !tidesDone(s.continuation.tides)) return null;
    const h = s.continuation.regulars || freshRegulars(s.clock + D.REGULAR_FIRST_DELAY), r = X.byId(D.REGULARS, h.waiting);
    const collected = regularCollected(h), cost = regularHostCost(collected), total = regularKeepsakeTotal();
    let waiting = null;
    if (r) {
      const have = h.keep[r.id] || 0, nextKeepsake = have < r.keepsakes.length ? X.clone(r.keepsakes[have]) : null;
      const hostReason = !nextKeepsake ? `${r.name}的三件纪念物都已收齐` : s.samples < cost.samples ? `还需 ${cost.samples - s.samples} 份样本` : s.dust < cost.dust ? `还需 ${Math.ceil(cost.dust - s.dust)} 星尘` : "";
      waiting = { ...X.clone(r), index: D.REGULARS.indexOf(r), visit: h.visits + 1, line: regularLine(r, h.visits), firstVisit: h.visits < D.REGULARS.length,
        have, nextKeepsake, hostDust: cost.dust, hostSamples: cost.samples, hostAvailable: !hostReason, hostReason };
    }
    return {
      waiting, nextIn: r ? null : Math.max(0, h.nextAt - s.clock), visits: h.visits, collected, total, complete: collected >= total,
      album: D.REGULARS.map((x) => ({ id: x.id, name: x.name, kind: x.kind, items: X.clone(x.keepsakes.slice(0, h.keep[x.id] || 0)), total: x.keepsakes.length })),
      log: h.log.map((e) => { const x = X.byId(D.REGULARS, e.id); return { ...X.clone(e), name: x.name, line: regularLine(x, e.visit), keepsake: e.item === null ? null : X.clone(x.keepsakes[e.item]) }; }),
    };
  }
  function receiveRegular(s, id, mode) {
    const h = s.continuation.regulars, r = X.byId(D.REGULARS, id);
    if (!s.epilogue.ending || !h || !r || h.waiting !== id || !REGULAR_MODES.includes(mode)) return false;
    let item = null;
    if (mode === "host") {
      const have = h.keep[id] || 0, cost = regularHostCost(regularCollected(h));
      if (have >= r.keepsakes.length || s.dust < cost.dust || s.samples < cost.samples) return false;
      s.dust -= cost.dust; s.samples -= cost.samples;
      item = have; h.keep[id] = have + 1;
    }
    h.log.unshift({ id, mode, visit: h.visits, item, clock: s.clock });
    h.log = h.log.slice(0, 12);
    h.visits++;
    h.waiting = null;
    h.nextAt = s.clock + D.REGULAR_INTERVAL;
    X.log(s, item === null ? `已接待常客${r.name}。` : `已整备接待常客${r.name}，「${r.keepsakes[item].name}」收进常客纪念册。`);
    if (item !== null && regularCollected(h) === regularKeepsakeTotal()) X.log(s, "常客纪念册集齐了。常客们还会照常来港。");
    return true;
  }
  function harborGoal(s) {
    if (!s.epilogue.ending || !X.reachable(s, "explore")) return null;
    const task = harborStatus(s);
    const base = { action: "explore", focus: "harbor-management", value: 0, target: 1, eta: 0 };
    if (!task) return { ...base, title: "规划归航星港的下一班", detail: "居民在等下一份需求有人接。接下以后做完交付，就能收到回信，也能推进星港工程。", label: "查看港务经营" };
    if (s.samples < task.samplesLeft) return { ...base, title: `${task.name} · 收集交付样本`, detail: `尚需 ${task.samplesLeft} 份样本，现有 ${s.samples}；普通安全探索可以补足。`, label: "安排安全回收", focus: s.mission ? "active-mission" : "mission-belt", value: s.samples, target: Math.max(1,task.samplesLeft), eta: null, etaHint:"完成安全探索并领取样本；扫描不会增加样本" };
    return { ...base, title: `${task.name} · ${task.available ? "可以交付" : "正在准备"}`, detail: task.reason || (task.available ? "东西都备齐了。交付以后居民会寄来回信，星港工程也离下一期更近。" : "交付以后居民会寄来回信，星港工程也离下一期更近。"), label: task.available ? "完成交付" : "查看需求进度", value: task.workReady ? 1 : task.produced / task.productionGoal, eta: task.workReady ? X.incomeEta(s, Math.max(0, task.dustLeft - s.dust)) : Math.max(task.preparationLeft, X.incomeEta(s, Math.max(0, task.productionGoal - task.produced)) || 0) };
  }
  function residentRequests(s) {
    if (!s.epilogue.ending) return [];
    return D.RESIDENT_REQUESTS.map((request) => {
      const record = s.afterword.completed.find((r) => r.id === request.id);
      return { ...X.clone(request), record: record ? X.clone(record) : null,
        active: s.afterword.active === request.id,
        ready: s.afterword.active === request.id && s.afterword.ready,
        available: !record && !s.afterword.active && !s.mission && !s.result && !s.atlas.active && !s.expeditions.active };
    });
  }
  function acceptResidentRequest(s, id) {
    const offer = residentRequests(s).find((r) => r.id === id);
    if (!offer?.available) return false;
    s.afterword.active = id;
    s.afterword.ready = false;
    // Keep this one return manual, so the player's delivery cannot be auto-claimed.
    s.automation.dispatch = false;
    X.log(s, `${offer.from}的委托：${offer.title}。下次两港补给归航后，再一起留下回信。`);
    return true;
  }
  function completeResidentRequest(s, id, reply) {
    const offer = residentRequests(s).find((r) => r.id === id);
    if (!offer?.ready || !offer.replies.some((r) => r.id === reply)) return false;
    s.afterword.completed.push({ id, reply });
    s.afterword.active = null;
    s.afterword.ready = false;
    X.log(s, `${offer.title}已归档，收藏「${offer.collection}」。`);
    return true;
  }
  function residentGoal(s) {
    if (!s.epilogue.ending || !s.afterword.active) return null;
    const request = X.byId(D.RESIDENT_REQUESTS, s.afterword.active);
    return { title: `${request.from}的委托 · ${request.title}`,
      detail: s.afterword.ready ? "补给已交接。回到居民委托，选择你要留下的回信。" : "完成一次两港补给并领取报告。没有期限，可以继续生产或稍后回来。",
      action: "explore", label: s.afterword.ready ? "留下回信" : s.mission ? "查看补给进度" : "前往两港补给",
      focus: s.afterword.ready ? "resident-requests" : s.mission ? "active-mission" : "mission-supply-run",
      value: s.afterword.ready ? 1 : 0, target: 1, eta: s.afterword.ready ? 0 : s.mission ? Math.max(0, s.mission.end - s.clock) : null };
  }
  function portFacilities(s) {
    const focus = X.byId(D.PORT_FOCUSES, s.council.priority);
    return D.PORT_REGIONS.map(region => {
      const live = region.id === "hub" ? s.starport === 3
        : region.id === "docking" ? s.starport >= 2
        : region.id === "berth" ? s.rescue.berth
        : region.id === "focus" ? Boolean(focus) : s.chapter.includes(region.id);
      const sceneId = region.id === "hub" ? "port-lit"
        : region.id === "docking" ? "port-lit"
        : region.id === "berth" ? "backup-berth"
        : region.id === "focus" ? `port-${focus?.id}-built` : `${region.id}-built`;
      const record = X.storyScene(s, sceneId);
      const benefits = { hub: "永久保留修复，星港建成后开放远航星图。", docking: "稳定停泊区与归航接驳已恢复。",
        relay: "全舰队产量 ×1.05。", nursery: "每次成功探索多1份样本。", lighthouse: "所有探索航程 ×0.9。",
        berth: "第二队使用已验证的安全等待泊位；等待没有期限。", focus: focus?.detail || "尚未选择港务建设方向。" };
      return { ...X.clone(region), live, kind: ["docking", "focus"].includes(region.id) ? "extension" : "core",
        name: region.id === "focus" && focus ? focus.name : region.name,
        status: region.id === "hub" ? `修复 ${s.starport}/3` : live ? "已建成" : "待建设",
        benefit: live ? benefits[region.id] : "此区域尚未生效，完成实际工程后才会点亮。",
        record: record ? { id: sceneId, title: record.title } : null,
        target: (region.id === "berth" && s.rescue.completed.length === 3) || (region.id === "focus" && focus) ? "route-archive" : region.target };
    }).concat(!s.epilogue.ending ? [] : D.HARBOR_PROJECTS.map((project, i) => {
      const level = s.management.projects[project.id] || 0;
      return { id: project.id, name: project.name, x: 80 + i * 110, y: 370, shape: "M-14-12h28v24h-28zM-6-4h12v8H-6z" + (level >= 2 ? "M-24-4h10v16h-10zM14-4h10v16H14z" : "") + (level === 3 ? "M-18-16h36M0-26v10M-24 16h48" : ""),
        target: `harbor-project-${project.id}`, live: level > 0, kind: "longterm", level,
        status: `建设 ${level}/3 期`, benefit: level ? project.benefit : "完成居民需求后可分三期建设，无无限等级或永久生产倍率。",
        record: null };
    }));
  }
  function chatterWhen(s, when) {
    const [kind, value] = String(when).split(":");
    if (kind === "always") return true;
    if (kind === "result") return Boolean(s.result);
    if (kind === "mission") return Boolean(s.mission);
    if (kind === "ending") return Boolean(s.epilogue?.ending);
    if (kind === "rescue") return (s.rescue?.completed?.length || 0) > 0;
    if (kind === "port") return s.starport >= Number(value);
    if (kind === "chapter") return Boolean(s.chapter?.includes(value));
    if (kind === "lore") return s.lore.some((r) => r.story === value);
    if (kind === "trust") { const [person, level] = value.split("/"); return (residentTrust(s, person)?.level || 0) >= Number(level); }
    return false;
  }
  // 星港闲谈：在港的人物，以及每人此刻会说的那一句。只读，不改存档。
  function portChatter(s) {
    return D.PORT_CHATTER.filter((c) => chatterWhen(s, c.appears)).map((c) => {
      const line = c.lines.find((l) => chatterWhen(s, l.when));
      return { id: c.id, name: c.name, role: c.role, node: c.node, line: { id: line.id, text: line.text } };
    });
  }
  // 小请求：在港的人一次托你一件小事。进度用接下时的计数做基线，只看之后的成功探索或跃迁。
  function askCounter(s, kind) { return kind === "jump" ? s.rebirths : s.discoveries; }
  function askBook(s) { return s.continuation.asks || { active: null, done: [] }; }
  function askView(person, def) {
    return { person, id: def.id, kind: def.kind, label: def.kind === "jump" ? "跃迁" : "成功探索", text: def.text, thanks: def.thanks, reward: def.reward, need: def.need };
  }
  function residentAsk(s, person) {
    if (!Object.hasOwn(D.RESIDENT_ASKS, person) || !portChatter(s).some((p) => p.id === person)) return null;
    const list = D.RESIDENT_ASKS[person], book = askBook(s), a = book.active;
    if (a && a.person === person) {
      const def = list.find((x) => x.id === a.id), progress = Math.max(0, Math.min(a.need, askCounter(s, def.kind) - a.base));
      return { ...askView(person, def), state: progress >= a.need ? "ready" : "active", progress, done: book.done.filter((k) => k.startsWith(person + ":")).length, total: list.length };
    }
    const def = list.find((x) => !book.done.includes(`${person}:${x.id}`));
    const done = book.done.filter((k) => k.startsWith(person + ":")).length;
    if (!def) return { person, state: "done", done, total: list.length };
    return { ...askView(person, def), state: a ? "busy" : "offer", progress: 0, busyWith: a ? a.person : null, done, total: list.length };
  }
  // 信任进度：由已办完的请求推出来，不另存字段。
  function residentTrust(s, person) {
    if (!Object.hasOwn(D.RESIDENT_TRUST, person)) return null;
    const level = askBook(s).done.filter((k) => k.startsWith(person + ":")).length;
    const letters = D.RESIDENT_TRUST[person];
    return { person, level: Math.min(level, letters.length), total: letters.length,
      letters: letters.filter((l) => l.level <= level).map((l) => ({ ...l })) };
  }
  // 港灯：信任满了以后在星港图上点亮的一盏灯。由信任推出来，不存档，不加数值。
  function trustLamp(s, person) {
    const t = residentTrust(s, person);
    return Boolean(t && t.total && t.level >= t.total);
  }
  function acceptAsk(s, person) {
    const v = residentAsk(s, person);
    if (!v || v.state !== "offer") return false;
    const book = askBook(s);
    s.continuation.asks = { active: { person, id: v.id, base: askCounter(s, v.kind), need: v.need }, done: [...book.done] };
    X.log(s, `接下${X.byId(D.PORT_CHATTER, person).name}的请求：${v.label} ${v.need} 次。`);
    return true;
  }
  function claimAsk(s) {
    const a = s.continuation.asks?.active, v = a && residentAsk(s, a.person);
    if (!v || v.state !== "ready") return 0;
    s.samples = X.bounded(s.samples + v.reward);
    s.continuation.asks.done.push(`${a.person}:${a.id}`);
    s.continuation.asks.active = null;
    X.log(s, `${X.byId(D.PORT_CHATTER, a.person).name}的请求已完成，收下 ${v.reward} 份样本。`);
    const letter = D.RESIDENT_TRUST[a.person]?.find((l) => l.level === residentTrust(s, a.person).level);
    if (letter) X.log(s, `${X.byId(D.PORT_CHATTER, a.person).name}的来信：${letter.title}。`);
    if (letter && trustLamp(s, a.person)) X.log(s, `${X.byId(D.PORT_CHATTER, a.person).name}的岗位旁，港灯亮了。`);
    return v.reward;
  }
  function dropAsk(s) {
    if (!s.continuation.asks?.active) return false;
    s.continuation.asks.active = null;
    return true;
  }
  function cleanAsks(raw, s) {
    const h = { active: null, done: [] };
    if (!raw || typeof raw !== "object") return h;
    const known = (person, id) => Object.hasOwn(D.RESIDENT_ASKS, person) ? D.RESIDENT_ASKS[person].find((x) => x.id === id) : null;
    for (const key of Array.isArray(raw.done) ? raw.done : []) {
      if (typeof key !== "string" || h.done.includes(key)) continue;
      const at = key.indexOf(":");
      if (at > 0 && known(key.slice(0, at), key.slice(at + 1))) h.done.push(key);
    }
    const a = raw.active, def = a && typeof a === "object" ? known(a.person, a.id) : null;
    if (def && !h.done.includes(`${a.person}:${a.id}`) && Number.isInteger(a.base) && a.base >= 0 && a.base <= askCounter(s, def.kind))
      h.active = { person: a.person, id: a.id, base: a.base, need: def.need };
    return h;
  }
  function portActivity(s) {
    const firstConvoy = s.campaign.completed.length === D.MISSIONS.filter(m => m.campaign).length;
    return { firstConvoy, rescued: s.rescue.completed.length,
      residents: firstConvoy || s.rescue.completed.length > 0,
      transport: s.epilogue.ending === "voyage" ? "两处地址保持补给联络" : s.epilogue.ending ? "居民按共同值班表接待来船" : firstConvoy ? "第一支船队参与两港交接" : "等待实际船队抵达" };
  }
  // 星核装扮：只改外观，不改数值。星港修好、三项工程建完后开放；记录只在第一次买下时创建。
  // 星港年表。进度全部按已有玩法的累计数算，不另存；只存已经写下的卷。
  function annalCount(s, kind) {
    const m = s.management, c = s.continuation || {};
    return kind === "deliveries" ? m.stats.deliveries
      : kind === "projects" ? Object.values(m.projects).reduce((a, b) => a + b, 0)
      : kind === "letters" ? c.community?.completed?.length || 0
      : kind === "ships" ? c.ships?.received?.length || 0
      : kind === "tides" ? c.tides?.logged?.length || 0
      : kind === "links" ? c.links?.earned?.length || 0
      : kind === "honors" ? c.honors?.claimed?.length || 0
      : kind === "visits" ? c.regulars?.visits || 0
      : kind === "keepsakes" ? harborRegulars(s)?.collected || 0
      : 0;
  }
  function cleanAnnals(raw) {
    const claimed = Array.isArray(raw?.claimed) ? raw.claimed : [], out = [];
    for (const a of D.ANNALS) { if (claimed[out.length] !== a.id) break; out.push(a.id); }
    return { claimed: out };
  }
  function annals(s) {
    if (!s.epilogue.ending) return null;
    const claimed = s.continuation.annals?.claimed || [];
    const volumes = D.ANNALS.map((a, i) => {
      const goals = a.goals.map(([kind, target]) => { const value = Math.min(target, annalCount(s, kind)); return { kind, target, value, done: value >= target, ...X.clone(D.ANNAL_GOALS[kind]) }; });
      return { ...X.clone(a), index: i, goals, claimed: claimed.includes(a.id), ready: goals.every((g) => g.done) };
    });
    const current = volumes.find((v) => !v.claimed) || null;
    return { volumes, current, claimable: current?.ready ? current : null, written: claimed.length, total: D.ANNALS.length, complete: !current };
  }
  function claimAnnal(s, id) {
    const a = annals(s);
    if (!a?.claimable || a.claimable.id !== id) return false;
    if (!s.continuation.annals) s.continuation.annals = { claimed: [] };
    s.continuation.annals.claimed.push(id);
    s.cores = X.bounded(s.cores + a.claimable.cores);
    X.log(s, `星港年表写下第 ${a.claimable.index + 1} 卷「${a.claimable.title}」，收到 ${a.claimable.cores} 星核。`);
    return true;
  }
  // 漂流委托。进度 = 现在的累计数 − 挂出时记下的起点，所以离线和跃迁都照算，也不会倒退。
  function driftCount(s, kind) {
    const m = s.management;
    return kind === "deliveries" ? m.stats.deliveries
      : kind === "projects" ? Object.values(m.projects).reduce((a, b) => a + b, 0)
      : kind === "visits" ? s.continuation.regulars?.visits || 0
      : kind === "voyages" ? D.VOYAGES.reduce((n, v) => n + (s.expeditions.completed[v.id] || 0), 0)
      : kind === "dust" ? s.lifetimeDust
      : 0;
  }
  function driftKinds(s) {
    const built = Object.values(s.management.projects).reduce((a, b) => a + b, 0);
    return Object.keys(D.DRIFT_KINDS).filter((k) => k !== "projects" || built < D.HARBOR_PROJECTS.length * 3)
      .filter((k) => k !== "visits" || Boolean(harborRegulars(s)))
      .filter((k) => k !== "voyages" || D.VOYAGES.some((v) => s.expeditions.completed[v.id]));
  }
  // 同一个编号总是抽出同一份委托，不动存档里的随机数。
  function driftRoll(serial, n) { let x = (serial * 2654435761 + n * 40503) >>> 0; x ^= x >>> 15; x = Math.imul(x, 2246822519) >>> 0; x ^= x >>> 13; return x >>> 0; }
  function makeDrift(s, serial) {
    const pool = driftKinds(s), picks = [];
    for (let n = 0; picks.length < 2 && pool.length; n++) picks.push(pool.splice(driftRoll(serial, n) % pool.length, 1)[0]);
    const goals = picks.map((kind, i) => {
      const k = D.DRIFT_KINDS[kind], span = k.max - k.min + 1, step = k.min + (driftRoll(serial, 10 + i) % span);
      const target = kind === "dust" ? Math.max(1, Math.round(X.productionRate(s) * step * 60)) : step;
      return { kind, start: driftCount(s, kind), target };
    });
    return { serial, note: driftRoll(serial, 99) % D.DRIFT_NOTES.length, goals, cores: Math.max(...picks.map((k) => D.DRIFT_KINDS[k].cores)), done: 0 };
  }
  function updateDrift(s) {
    if (!s.epilogue.ending || s.continuation.drift) return;
    s.continuation.drift = makeDrift(s, 1);
  }
  function cleanDrift(raw, s) {
    if (!raw || typeof raw !== "object" || !Array.isArray(raw.goals) || !raw.goals.length || raw.goals.length > 2) return null;
    const serial = Math.floor(Number(raw.serial)), done = Math.floor(Number(raw.done)), cores = Math.floor(Number(raw.cores)), note = Math.floor(Number(raw.note));
    if (!(serial >= 1) || !(done >= 0) || !(cores >= 1 && cores <= 2) || !(note >= 0 && note < D.DRIFT_NOTES.length)) return null;
    const goals = [];
    for (const g of raw.goals) {
      if (!D.DRIFT_KINDS[g?.kind] || goals.some((x) => x.kind === g.kind)) return null;
      const target = Number(g.target), start = Number(g.start);
      if (!Number.isFinite(target) || target < 1 || !Number.isFinite(start) || start < 0) return null;
      goals.push({ kind: g.kind, start: Math.min(start, driftCount(s, g.kind)), target: g.kind === "dust" ? Math.ceil(target) : Math.min(10, Math.floor(target)) });
    }
    return { serial, note, goals, cores, done };
  }
  function drift(s) {
    const d = s.epilogue.ending && s.continuation.drift;
    if (!d) return null;
    const goals = d.goals.map((g) => { const value = Math.floor(Math.max(0, Math.min(g.target, driftCount(s, g.kind) - g.start))); return { kind: g.kind, value, target: g.target, done: value >= g.target, ...X.clone(D.DRIFT_KINDS[g.kind]) }; });
    return { serial: d.serial, note: D.DRIFT_NOTES[d.note], goals, cores: d.cores, done: d.done, ready: goals.every((g) => g.done) };
  }
  function claimDrift(s, serial) {
    const d = drift(s);
    if (!d?.ready || d.serial !== serial) return false;
    s.cores = X.bounded(s.cores + d.cores);
    X.log(s, `漂流委托第 ${d.serial} 份完成，收到 ${d.cores} 星核。公告板上挂出了下一份。`);
    const next = makeDrift(s, d.serial + 1);
    next.done = d.done + 1;
    s.continuation.drift = next;
    return true;
  }
  function wardrobeItem(id) {
    for (const g of D.WARDROBE) { const item = g.items.find((i) => i.id === id); if (item) return { ...item, slot: g.slot }; }
    return null;
  }
  function wardrobeOpen(s) { return s.starport === D.PORT.length && D.PROJECTS.every((p) => s.chapter?.includes(p.id)); }
  const freshWardrobe = () => ({ owned: [], wear: {} });
  function cleanWardrobe(raw) {
    const w = freshWardrobe();
    if (!raw || typeof raw !== "object") return w;
    w.owned = [...new Set(Array.isArray(raw.owned) ? raw.owned : [])].filter((id) => wardrobeItem(id)?.cores > 0);
    for (const g of D.WARDROBE) {
      const id = raw.wear?.[g.slot];
      if (wardrobeItem(id)?.slot === g.slot && w.owned.includes(id)) w.wear[g.slot] = id;
    }
    return w;
  }
  function wardrobeLook(s) {
    const w = s.continuation?.wardrobe, look = {};
    for (const g of D.WARDROBE) look[g.slot] = w?.wear?.[g.slot] || g.items[0].id;
    return look;
  }
  function wardrobe(s) {
    const open = wardrobeOpen(s), w = s.continuation?.wardrobe || freshWardrobe(), look = wardrobeLook(s);
    return {
      open,
      cores: s.cores,
      owned: w.owned.length,
      total: D.WARDROBE.reduce((n, g) => n + g.items.filter((i) => i.cores > 0).length, 0),
      slots: D.WARDROBE.map((g) => ({
        slot: g.slot,
        name: g.name,
        wearing: look[g.slot],
        items: g.items.map((i) => {
          const owned = i.cores === 0 || w.owned.includes(i.id);
          return { ...X.clone(i), owned, worn: look[g.slot] === i.id, buyable: open && !owned && s.cores >= i.cores };
        }),
      })),
    };
  }
  function buyCosmetic(s, id) {
    const item = wardrobeItem(id);
    if (!item || item.cores <= 0 || !wardrobeOpen(s) || s.cores < item.cores) return false;
    if (!s.continuation.wardrobe) s.continuation.wardrobe = freshWardrobe();
    const w = s.continuation.wardrobe;
    if (w.owned.includes(id)) return false;
    s.cores -= item.cores;
    w.owned.push(id);
    w.wear[item.slot] = id;
    return true;
  }
  function wearCosmetic(s, id) {
    const item = wardrobeItem(id), w = s.continuation?.wardrobe;
    if (!item || !wardrobeOpen(s)) return false;
    if (item.cores === 0) { if (w) delete w.wear[item.slot]; return true; }
    if (!w?.owned.includes(id)) return false;
    w.wear[item.slot] = id;
    return true;
  }
  Object.assign(X, {
    creditHarborWork, packHarborNeed, reserveHarborNeed, harborSchedule, harborTerms, harborOffers,
    setHarborFocus, acceptHarborNeed, harborStatus, deliverHarborNeed, harborProjectOffer, buildHarborProject,
    cleanShips, updateArrivals, harborShips, receiveShip, shipsDone, cleanTides, updateTides, harborTides,
    startTide, claimTide, tidesDone, cleanRegulars, updateRegulars, harborRegulars, receiveRegular,
    harborGoal, residentRequests, acceptResidentRequest, completeResidentRequest, residentGoal,
    portFacilities, portChatter, residentAsk, residentTrust, trustLamp, acceptAsk, claimAsk, dropAsk,
    cleanAsks, portActivity,
    wardrobeOpen, cleanWardrobe, wardrobeLook, wardrobe, buyCosmetic, wearCosmetic,
    updateDrift, cleanDrift, drift, claimDrift,
    annalCount, cleanAnnals, annals, claimAnnal,
  });
});
