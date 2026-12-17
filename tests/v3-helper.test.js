"use strict";
const assert = require("node:assert/strict");
const D = require("../v3/data.js");
const H = require("../v3/helper.js");

let checks = 0;
const ok = (name) => console.log(`ok ${++checks} - ${name}`);
const L = D.HELPER;
const fresh = { buildings: { drone: 0 }, rebirths: 0, lifetimeDust: 0 };
const facts = (state, goal) => H.helperFacts(state, goal);
const quiet = { quietMs: H.GAP_MS, stuckMs: 0 };

// data shape
assert.equal(L.name, "小拾");
assert.ok(L.moments.length >= 10);
assert.equal(new Set(L.moments.map((m) => m.id)).size, L.moments.length, "moment ids are unique");
for (const m of L.moments) {
  assert.match(m.when, /^\w+(:\d+)?$/, `${m.id} has a readable trigger`);
  assert.ok(m.text.length > 4 && m.text.length <= 60, `${m.id} is a short line`);
}
for (const key of ["fleet", "explore", "jump", "other"]) assert.match(L.hints[key], /\{goal\}/, `${key} hint names the goal`);
assert.ok(L.idle.length >= 3 && L.poke.length >= 3);
for (const text of [...Object.values(L.hello), ...L.moments.map((m) => m.text), ...Object.values(L.hints), ...L.idle, ...L.poke]) {
  assert.doesNotMatch(text, /[他她]/, "lines never pick a gender for the player");
}
ok("helper lines are complete and short");

// facts read the save without changing it
const save = { buildings: { drone: 3 }, rebirths: 2, lifetimeDust: 900, discoveries: 11, research: ["a", "b"], starport: 1,
  chapter: ["x"], run: { routeChosen: "freight" }, result: { title: "r" }, expeditions: { completed: { a: 2, b: 1 } }, epilogue: { ending: null } };
const before = JSON.stringify(save);
const f = facts(save, { title: "造第四艘", action: "fleet", focus: "buy-drone", eta: 0 });
assert.equal(JSON.stringify(save), before);
assert.deepEqual({ fresh: f.fresh, drones: f.drones, route: f.route, result: f.result, finds: f.finds, research: f.research, port: f.port,
  jumps: f.jumps, projects: f.projects, voyages: f.voyages, ending: f.ending },
{ fresh: false, drones: 3, route: true, result: true, finds: 11, research: 2, port: 1, jumps: 2, projects: 1, voyages: 3, ending: false });
assert.deepEqual(f.goal, { title: "造第四艘", action: "fleet", focus: "buy-drone", now: true });
assert.equal(facts(fresh, null).fresh, true);
assert.equal(facts({}, null).goal, null);
ok("facts come from existing save fields only");

// first meeting
let s = H.helperStep(null, facts(fresh), { quietMs: 0 }, L);
assert.equal(s.say.kind, "hello");
assert.equal(s.say.text, L.hello.fresh);
assert.equal(s.record.seeded, true);
assert.deepEqual(s.record.said, []);
const old = H.helperStep(null, f, { quietMs: 0 }, L);
assert.equal(old.say.text, L.hello.back);
for (const id of ["first-drone", "route", "first-result", "first-find", "finds-10", "first-research", "port-1", "first-jump", "first-project", "first-voyage"]) {
  assert.ok(old.record.said.includes(id), `an old save skips ${id}`);
}
assert.ok(!old.record.said.includes("ending") && !old.record.said.includes("finds-50"));
const offFirst = H.helperStep({ off: true }, facts(fresh), { quietMs: 0 }, L);
assert.equal(offFirst.say, null);
assert.equal(offFirst.record.seeded, true);
ok("first meeting says hello once and skips moments already passed");

// moments: in order, once each, never inside the gap
let rec = s.record;
const progress = { ...fresh, buildings: { drone: 1 }, lifetimeDust: 20 };
assert.equal(H.helperStep(rec, facts(progress), { quietMs: H.GAP_MS - 1 }, L).say, null, "waits out the gap");
s = H.helperStep(rec, facts(progress), quiet, L);
assert.equal(s.say.id, "first-drone");
rec = s.record;
assert.equal(H.helperStep(rec, facts(progress), quiet, L).say, null, "never repeats a moment");
const many = { ...progress, run: { routeChosen: "freight" }, discoveries: 1 };
s = H.helperStep(rec, facts(many), quiet, L);
assert.equal(s.say.id, "route", "earlier moments come first");
s = H.helperStep(s.record, facts(many), quiet, L);
assert.equal(s.say.id, "first-find");
ok("moments speak in order, once, after a gap");

// hint: only for a goal that can be done now, after it has waited, once per goal
rec = s.record;
const waiting = { title: "造第二艘拾荒无人机", action: "fleet", focus: "buy-drone", eta: 30 };
const ready = { ...waiting, eta: 0 };
assert.equal(H.helperStep(rec, facts(many, waiting), { quietMs: H.GAP_MS, stuckMs: H.STUCK_MS * 3 }, L).say, null, "no hint while the goal still needs time");
assert.equal(H.helperStep(rec, facts(many, ready), { quietMs: H.GAP_MS, stuckMs: H.STUCK_MS - 1 }, L).say, null, "no hint before the goal has waited");
s = H.helperStep(rec, facts(many, ready), { quietMs: H.GAP_MS, stuckMs: H.STUCK_MS }, L);
assert.equal(s.say.kind, "hint");
assert.ok(s.say.text.includes("造第二艘拾荒无人机"));
assert.deepEqual(s.say.go, { page: "fleet", focus: "buy-drone" });
assert.equal(H.helperStep(s.record, facts(many, ready), { quietMs: H.IDLE_MS - 1, stuckMs: H.STUCK_MS * 9 }, L).say, null, "one hint per goal");
const other = H.helperStep(rec, facts(many, { title: "去档案室看看", action: "archive", eta: 0 }), { quietMs: H.GAP_MS, stuckMs: H.STUCK_MS }, L);
assert.ok(other.say.text.includes("去档案室看看"), "unknown actions use the general hint");
ok("stuck hints are rare and point at the goal");

// idle chatter, poke, off
rec = s.record;
s = H.helperStep(rec, facts(many), { quietMs: H.IDLE_MS }, L);
assert.equal(s.say.kind, "idle");
assert.doesNotMatch(s.say.text, /\{\w+\}/, "placeholders are filled");
const next = H.helperStep(s.record, facts(many), { quietMs: H.IDLE_MS }, L);
assert.notEqual(next.say.text, s.say.text, "idle lines rotate");
let p = H.pokeLine(rec, L);
const firstPoke = p.say.text;
p = H.pokeLine(p.record, L);
assert.notEqual(p.say.text, firstPoke);
const off = { ...rec, off: true };
assert.equal(H.helperStep(off, facts({ ...many, rebirths: 1 }, ready), { quietMs: H.IDLE_MS, stuckMs: H.STUCK_MS }, L).say, null, "off means silent");
ok("idle lines and pokes rotate, and off stays silent");

// after the ending: ships, tides and regulars
{
  const late = (ships, tides, visits, keep = {}) => ({ buildings: { drone: 9 }, rebirths: 4, lifetimeDust: 1e9, discoveries: 60, research: ["a"], starport: 3,
    chapter: ["x"], run: { routeChosen: "freight" }, result: { title: "r" }, expeditions: { completed: { a: 1 } }, epilogue: { ending: "city" },
    continuation: { ships: { received: Array.from({ length: ships }, () => ({})) }, tides: { logged: Array.from({ length: tides }, () => ({})) },
      ...(visits ? { regulars: { visits, keep } } : {}) } });
  const lf = facts(late(6, 5, 14, { a: 3, b: 2, c: "x", d: -1 }), null);
  assert.deepEqual({ ships: lf.ships, tides: lf.tides, regulars: lf.regulars, keepsakes: lf.keepsakes }, { ships: 6, tides: 5, regulars: 14, keepsakes: 5 });
  assert.deepEqual({ ships: facts({}, null).ships, tides: facts({}, null).tides, regulars: facts({}, null).regulars, keepsakes: facts({}, null).keepsakes },
    { ships: 0, tides: 0, regulars: 0, keepsakes: 0 }, "a save without continuation reads as zero");
  for (const id of ["first-ship", "ships-6", "first-tide", "tides-5", "first-regular", "keepsakes-12", "keepsakes-24"]) assert.ok(L.moments.some((m) => m.id === id), `${id} exists`);
  // A player who reaches the harbor after meeting 小拾 hears each moment in turn.
  let rec2 = H.helperStep(null, facts(late(0, 0, 0)), { quietMs: 0 }, L).record;
  const heard = [];
  for (const stage of [late(1, 0, 0), late(6, 0, 0), late(6, 1, 0), late(6, 5, 0), late(6, 5, 1, { a: 1 })]) {
    const step = H.helperStep(rec2, facts(stage), quiet, L);
    rec2 = step.record;
    if (step.say) heard.push(step.say.id);
  }
  assert.deepEqual(heard, ["first-ship", "ships-6", "first-tide", "tides-5", "first-regular"]);
  ok("harbor moments follow the ships, the tides and the regulars");

  // A record from before this update stays quiet about harbor moments already passed.
  const legacy = { seeded: true, said: L.moments.filter((m) => !/ship|tide|regular|keepsake/.test(m.id)).map((m) => m.id) };
  const caught = H.helperStep(legacy, facts(late(6, 5, 30, { a: 3, b: 3, c: 3, d: 3 })), quiet, L);
  assert.notEqual(caught.say?.kind, "moment", "no catch-up line for progress made before the update");
  assert.ok(["first-ship", "tides-5", "keepsakes-12"].every((id) => caught.record.said.includes(id)));
  assert.equal(caught.record.known.length, L.moments.length);
  const midway = H.helperStep({ seeded: true, said: legacy.said }, facts(late(6, 2, 0)), quiet, L);
  assert.equal(midway.say?.kind === "moment", false);
  const later = H.helperStep(midway.record, facts(late(6, 5, 0)), quiet, L);
  assert.equal(later.say?.id, "tides-5", "moments reached after the update are still said");
  ok("an older helper record skips harbor moments the player already passed");

  // Idle talk after the ending is about the harbor.
  assert.ok(L.lateIdle.length >= 3);
  for (const text of L.lateIdle) assert.doesNotMatch(text, /[他她]/);
  const done = { ...rec2, said: L.moments.map((m) => m.id), known: L.moments.map((m) => m.id) };
  const idleLate = H.helperStep(done, facts(late(6, 5, 2, { a: 2 })), { quietMs: H.IDLE_MS }, L);
  assert.ok(L.lateIdle.map((x) => x.replace("{keepsakes}", "2")).includes(idleLate.say.text));
  const idleEarly = H.helperStep(done, facts({ buildings: { drone: 2 }, rebirths: 1, lifetimeDust: 9 }), { quietMs: H.IDLE_MS }, L);
  assert.ok(!L.lateIdle.some((x) => x.replace("{keepsakes}", "0") === idleEarly.say.text));
  ok("idle lines after the ending talk about the harbor");
}

// storage
const store = new Map();
const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
assert.deepEqual(H.loadHelper(storage), H.normalizeHelper(null));
assert.equal(H.saveHelper(storage, { ...rec, off: true, said: [...rec.said, 5] }), true);
const loaded = H.loadHelper(storage);
assert.equal(loaded.off, true);
assert.ok(loaded.said.every((x) => typeof x === "string"));
store.set(H.KEY, "{not json");
assert.deepEqual(H.loadHelper(storage), H.normalizeHelper(null));
assert.equal(H.saveHelper({ setItem() { throw new Error("full"); } }, rec), false);
assert.equal(H.normalizeHelper({ goals: Array.from({ length: 90 }, (_, i) => `g${i}`) }).goals.length, 40);
assert.ok(!H.KEY.includes("save") && H.KEY !== "stellarOutpostIdle_v3");
ok("helper record lives in its own key and survives bad storage");

console.log(`1..${checks}`);
