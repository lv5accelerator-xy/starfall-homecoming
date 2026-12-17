/* 小拾：航站的拾荒无人机。纯逻辑（helperFacts / helperStep）在 Node 里也能跑；
   浏览器里另有一层很薄的界面。只说话：不给奖励、不挡操作、不写进存档。 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.SalvageHelper = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function (root) {
  "use strict";
  const KEY = "stellarOutpostIdle_v3_helper";
  const GAP_MS = 45000; // 两次冒泡至少隔这么久
  const STUCK_MS = 120000; // 能做的目标停了这么久才提醒
  const IDLE_MS = 480000; // 这么久没说话才闲聊一句
  const SHOW_MS = 9000;
  const HINT_SHOW_MS = 15000;
  const GOALS_KEPT = 40;

  function normalizeHelper(raw) {
    const r = raw && typeof raw === "object" ? raw : {};
    const list = (v, n) => (Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(-n) : []);
    return {
      seeded: r.seeded === true,
      off: r.off === true,
      said: list(r.said, 64),
      goals: list(r.goals, GOALS_KEPT),
      known: list(r.known, 64),
      idle: Number.isInteger(r.idle) && r.idle >= 0 ? r.idle : 0,
      poke: Number.isInteger(r.poke) && r.poke >= 0 ? r.poke : 0,
    };
  }
  function loadHelper(storage) {
    try { return normalizeHelper(JSON.parse(storage.getItem(KEY) || "null")); } catch (_) { return normalizeHelper(null); }
  }
  function saveHelper(storage, record) {
    try { storage.setItem(KEY, JSON.stringify(normalizeHelper(record))); return true; } catch (_) { return false; }
  }

  // 只读存档里已经有的字段，不改存档。
  function helperFacts(state, goal) {
    const s = state || {};
    const completed = s.expeditions?.completed || {};
    const c = s.continuation || {};
    const count = (v) => (Array.isArray(v) ? v.length : 0);
    return {
      fresh: !(s.buildings?.drone > 0) && !(s.rebirths > 0) && !(s.lifetimeDust > 0),
      drones: s.buildings?.drone || 0,
      route: Boolean(s.run?.routeChosen),
      result: Boolean(s.result),
      finds: (s.discoveries || 0),
      research: Array.isArray(s.research) ? s.research.length : 0,
      port: s.starport || 0,
      jumps: s.rebirths || 0,
      projects: Array.isArray(s.chapter) ? s.chapter.length : 0,
      voyages: Object.values(completed).reduce((a, n) => a + (Number(n) || 0), 0),
      ending: Boolean(s.epilogue?.ending),
      ships: count(c.ships?.received),
      tides: count(c.tides?.logged),
      regulars: Number.isInteger(c.regulars?.visits) && c.regulars.visits > 0 ? c.regulars.visits : 0,
      keepsakes: Object.values(c.regulars?.keep || {}).reduce((a, n) => a + (Number.isInteger(n) && n > 0 ? n : 0), 0),
      goal: goal ? { title: String(goal.title || ""), action: String(goal.action || ""), focus: goal.focus ? String(goal.focus) : "", now: goal.eta === 0 } : null,
    };
  }
  function reached(when, f) {
    const [key, n] = String(when).split(":");
    if (n === undefined) return Boolean(f[key]);
    return (Number(f[key]) || 0) >= Number(n);
  }
  const fill = (text, values) => String(text).replace(/\{(\w+)\}/g, (_, k) => (values[k] ?? ""));

  // 返回新的记录和这一刻要说的话（没有就是 null）。ctx.quietMs：离上次说话多久；
  // ctx.stuckMs：当前这个“现在就能做”的目标已经停了多久（只算页面可见的时间）。
  function helperStep(raw, facts, ctx, lines) {
    const r = normalizeHelper(raw);
    const quiet = Number(ctx?.quietMs) || 0;
    if (!r.seeded) {
      r.seeded = true;
      // 老存档：已经走过的时刻不再补说，只打个招呼。
      if (!facts.fresh) for (const m of lines.moments) if (reached(m.when, facts)) r.said.push(m.id);
      r.known = lines.moments.map((m) => m.id);
      if (r.off) return { record: r, say: null };
      return { record: r, say: { id: "hello", kind: "hello", text: facts.fresh ? lines.hello.fresh : lines.hello.back } };
    }
    // 新版本加的时刻：玩家早已走过的，不再一句接一句地补说。
    for (const m of lines.moments) {
      if (r.known.includes(m.id)) continue;
      r.known.push(m.id);
      if (reached(m.when, facts) && !r.said.includes(m.id)) r.said.push(m.id);
    }
    if (r.off || quiet < GAP_MS) return { record: r, say: null };
    const moment = lines.moments.find((m) => !r.said.includes(m.id) && reached(m.when, facts));
    if (moment) {
      r.said.push(moment.id);
      return { record: r, say: { id: moment.id, kind: "moment", text: moment.text } };
    }
    const g = facts.goal;
    if (g && g.now && g.title && !r.goals.includes(g.title) && (Number(ctx?.stuckMs) || 0) >= STUCK_MS) {
      r.goals = [...r.goals, g.title].slice(-GOALS_KEPT);
      const text = fill(lines.hints[g.action] || lines.hints.other, { goal: g.title });
      return { record: r, say: { id: "hint", kind: "hint", text, go: { page: g.action, focus: g.focus } } };
    }
    // 结局之后换一组闲聊：说港口、来港的船和潮汐，不再数无人机。
    const pool = facts.ending && lines.lateIdle?.length ? lines.lateIdle : lines.idle;
    if (quiet >= IDLE_MS && pool.length) {
      const text = fill(pool[r.idle % pool.length], { drones: facts.drones, dronesPlusOne: facts.drones + 1, keepsakes: facts.keepsakes });
      r.idle += 1;
      return { record: r, say: { id: "idle", kind: "idle", text } };
    }
    return { record: r, say: null };
  }
  function pokeLine(raw, lines) {
    const r = normalizeHelper(raw);
    const text = lines.poke[r.poke % lines.poke.length];
    r.poke += 1;
    return { record: r, say: { id: "poke", kind: "poke", text } };
  }

  const core = { KEY, GAP_MS, STUCK_MS, IDLE_MS, SHOW_MS, HINT_SHOW_MS, normalizeHelper, loadHelper, saveHelper, helperFacts, helperStep, pokeLine };
  if (typeof document === "undefined") return Object.freeze(core);

  // ——— 界面 ———
  const DRONE = `<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false"><g class="helper-rotors"><ellipse cx="17" cy="14" rx="9" ry="2"/><ellipse cx="47" cy="14" rx="9" ry="2"/></g><path class="helper-arm" d="M17 16v4l7 6M47 16v4l-7 6"/><path class="helper-antenna" d="M32 20v-6"/><circle class="helper-tip" cx="32" cy="12.5" r="1.8"/><circle class="helper-body" cx="32" cy="35" r="14"/><path class="helper-seam" d="M19 32h26"/><rect class="helper-patch" x="35.5" y="37" width="8" height="6" rx="1"/><path class="helper-stitch" d="M37 36v2M40 36v2M37 42v2M40 42v2"/><circle class="helper-lens" cx="27" cy="33" r="5.5"/><circle class="helper-pupil" cx="28" cy="33" r="2.2"/><path class="helper-hook" d="M32 49v5a3.2 3.2 0 1 0 3.2 3.2"/><circle class="helper-halo" cx="32" cy="12.5" r="4.6"/><path class="helper-scarf" d="M22.5 46c5.5 3 13.5 3 19 0M38.5 48l2.5 6.5M41 48.5l3.5 5"/></svg>`;
  let bridge = null, state = null, record = null, el = null, timer = null, hideTimer = null;
  let quietMs = 0, stuckMs = 0, goalKey = "", started = false;
  const lines = () => root.SalvageData?.HELPER;
  const visible = () => !document.hidden;
  function store() { if (bridge) saveHelper(bridge.storage, record); }
  function mount() {
    if (el || !document.body) return;
    el = document.createElement("aside");
    el.className = "helper";
    el.dataset.helper = "";
    el.setAttribute("aria-label", "小助手小拾");
    el.innerHTML = `<div class="helper-bubble" data-helper-bubble role="status" aria-live="polite" hidden><p data-helper-text></p><div class="helper-actions"><button type="button" class="outline" data-helper-action="go" hidden></button><button type="button" class="text-button" data-helper-action="close">收起</button></div></div><button type="button" class="helper-drone" data-helper-action="poke" aria-label="小拾，航站的拾荒无人机。点一下和它说话">${DRONE}</button>`;
    document.body.append(el);
  }
  function hide() {
    clearTimeout(hideTimer);
    const bubble = el?.querySelector("[data-helper-bubble]");
    if (bubble) bubble.hidden = true;
    if (el) delete el.dataset.speaking;
  }
  function blocked() {
    return bridge?.dialogOpen?.() || Boolean(document.querySelector("[data-quick-rating]:not([hidden])"));
  }
  function show(say) {
    if (!el || !say) return;
    const bubble = el.querySelector("[data-helper-bubble]");
    el.querySelector("[data-helper-text]").textContent = say.text;
    const go = el.querySelector('[data-helper-action="go"]');
    go.hidden = !say.go;
    if (say.go) { go.textContent = lines().go; go.dataset.page = say.go.page; go.dataset.focus = say.go.focus || ""; }
    bubble.hidden = false;
    bubble.dataset.kind = say.kind;
    el.dataset.speaking = say.kind;
    quietMs = 0;
    clearTimeout(hideTimer);
    hideTimer = setTimeout(hide, say.go ? HINT_SHOW_MS : SHOW_MS);
  }
  function apply() {
    if (!el || !record) return;
    el.hidden = record.off;
    if (record.off) hide();
  }
  function step() {
    if (!state || !record || !lines()) return;
    const goal = bridge.goal?.() || null;
    const facts = helperFacts(state, goal);
    const key = facts.goal && facts.goal.now ? facts.goal.title : "";
    if (key !== goalKey) { goalKey = key; stuckMs = 0; }
    if (blocked()) return;
    const next = helperStep(record, facts, { quietMs, stuckMs }, lines());
    record = next.record;
    if (next.say) { store(); show(next.say); }
  }
  function tick() {
    if (!visible()) return;
    quietMs += 1000;
    if (goalKey) stuckMs += 1000;
    if (el && !el.querySelector("[data-helper-bubble]").hidden && blocked()) hide();
    step();
  }
  document.addEventListener("click", (event) => {
    const button = event.target.closest("[data-helper-action]");
    // 玩家点了别处，说明在忙自己的事：先收起气泡。
    if (!button) { if (el?.dataset.speaking && !event.target.closest("[data-helper]")) hide(); return; }
    if (!record) return;
    const act = button.dataset.helperAction;
    if (act === "close") { hide(); return; }
    if (act === "go") { const { page, focus } = button.dataset; hide(); bridge?.navigate?.(page, focus || undefined); return; }
    if (act === "poke") {
      const bubble = el.querySelector("[data-helper-bubble]");
      if (!bubble.hidden) { hide(); return; }
      const next = pokeLine(record, lines());
      record = next.record; store(); show(next.say);
      return;
    }
    if (act === "on" || act === "off") {
      record = { ...record, off: act === "off" };
      store(); apply();
      document.querySelectorAll("[data-helper-action='on'],[data-helper-action='off']").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.helperAction === act)));
    }
  });
  document.addEventListener("keydown", (event) => { if (event.key === "Escape" && el?.dataset.speaking) hide(); });

  return Object.freeze({
    ...core,
    drone: DRONE,
    attach(b) {
      bridge = b;
      record = loadHelper(b.storage);
      mount(); apply();
      if (!started) { started = true; timer = setInterval(tick, 1000); }
    },
    // 每次重绘都会调用：只记下最新进度，真正说话在计时器里。
    observe(s) {
      state = s;
      if (record && !record.seeded) step();
    },
    panel() {
      const off = record?.off === true;
      return `<fieldset class="reading-settings helper-settings"><legend>小助手小拾</legend><div><button type="button" class="outline" data-helper-action="on" aria-pressed="${!off}">陪着我</button><button type="button" class="outline" data-helper-action="off" aria-pressed="${off}">先关掉</button></div><p>小拾偶尔说一句：新手指路、卡住时提醒、遇到好东西时开心一下。它不给奖励，也不挡操作，设置只存在这台设备。</p></fieldset>`;
    },
    record: () => (record ? normalizeHelper(record) : null),
    stop() { clearInterval(timer); started = false; },
  });
});
