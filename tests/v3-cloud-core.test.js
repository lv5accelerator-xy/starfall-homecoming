"use strict";
const assert = require("node:assert/strict");
const C = require("../v3/cloud-core.js");
const fixtures = require("./fixtures/v326-saves.json");

let checks = 0;
const ok = (name) => console.log(`ok ${++checks} - ${name}`);

async function main() {
  // hash
  assert.equal(C.hash(null), null);
  assert.equal(C.hash("abc"), C.hash("abc"));
  assert.notEqual(C.hash("abc"), C.hash("abd"));
  assert.notEqual(C.hash("ab"), C.hash("ab\u0000"));
  ok("hash is stable and change-sensitive");

  // meta normalisation
  const empty = { uid: null, revision: null, syncedHash: null, deviceId: null, syncedCreatedAt: null, syncedForeground: null };
  assert.deepEqual(C.normalizeMeta(null), empty);
  assert.deepEqual(C.normalizeMeta({ uid: "u1", revision: 3, syncedHash: "a-1", deviceId: "dev-12345678", syncedCreatedAt: 10, syncedForeground: 5 }),
    { uid: "u1", revision: 3, syncedHash: "a-1", deviceId: "dev-12345678", syncedCreatedAt: 10, syncedForeground: 5 });
  assert.equal(C.normalizeMeta({ uid: "u1", syncedHash: "h", syncedForeground: -3 }).syncedForeground, null);
  assert.equal(C.normalizeMeta({ uid: "u1", syncedForeground: 3 }).syncedForeground, null, "no progress marker without a synced hash");
  assert.deepEqual(C.normalizeMeta({ uid: "", revision: 3, syncedHash: "x" }).revision, null, "no uid, no revision");
  assert.equal(C.normalizeMeta({ uid: "u", revision: -1 }).revision, null);
  assert.equal(C.normalizeMeta({ uid: "u", revision: 1.5 }).revision, null);
  assert.equal(C.normalizeMeta({ uid: "u", revision: "2" }).revision, null);
  assert.equal(C.normalizeMeta({ uid: "u".repeat(129) }).uid, null);
  assert.equal(C.normalizeMeta({ deviceId: "<script>" }).deviceId, null);
  const store = new Map();
  const storage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)) };
  assert.equal(C.loadMeta(storage).uid, null);
  store.set(C.META_KEY, "{bad");
  assert.equal(C.loadMeta(storage).uid, null, "corrupt meta falls back");
  assert.equal(C.saveMeta(storage, { uid: "u1", revision: 2, syncedHash: "h", deviceId: "device-abc1" }), true);
  assert.deepEqual(C.loadMeta(storage), { uid: "u1", revision: 2, syncedHash: "h", deviceId: "device-abc1", syncedCreatedAt: null, syncedForeground: null });
  assert.equal(C.saveMeta({ setItem() { throw new Error("quota"); } }, {}), false);
  ok("meta normalises bad values and survives storage errors");

  // decide: every branch
  const L = "local-save", R = "remote-save";
  const synced = { uid: "u1", revision: 4, syncedHash: C.hash(L), deviceId: "device-abc1" };
  const d = (args) => C.decide({ uid: "u1", meta: synced, remote: { revision: 4 }, localText: L, remoteHash: C.hash(R), ...args });
  assert.deepEqual(d({ remote: null }), { kind: "create" });
  assert.deepEqual(d({ remote: null, blocked: true }), { kind: "idle" }, "never upload a save that failed to load");
  assert.deepEqual(d({ remoteHash: C.hash(L) }), { kind: "adopt" }, "identical content");
  assert.deepEqual(d({ blocked: true }), { kind: "choose", reason: "blocked" });
  assert.deepEqual(d({ localText: null }), { kind: "pull", reason: "empty" });
  assert.deepEqual(d({ meta: { ...synced, uid: "other" } }), { kind: "choose", reason: "first" }, "different account");
  assert.deepEqual(d({ meta: { ...synced, revision: null } }), { kind: "choose", reason: "first" });
  assert.deepEqual(d({ meta: { ...synced, syncedHash: null } }), { kind: "choose", reason: "first" });
  assert.deepEqual(d({}), { kind: "synced" });
  assert.deepEqual(d({ localText: "local-save-more" }), { kind: "push" });
  assert.deepEqual(d({ remote: { revision: 5 } }), { kind: "pull", reason: "remote" });
  assert.deepEqual(d({ remote: { revision: 5 }, localText: "local-save-more" }), { kind: "choose", reason: "both" });
  assert.deepEqual(d({ remote: { revision: 1 }, localText: "local-save-more" }), { kind: "choose", reason: "both" }, "cloud recreated after delete");
  ok("decide covers create/idle/adopt/pull/push/synced/choose");

  // The only automatic overwrites are of an unchanged or empty local save.
  const metas = [synced, { ...synced, uid: "other" }, { uid: null, revision: null, syncedHash: null }];
  const locals = [null, L, "local-save-more"];
  const remotes = [null, { revision: 4 }, { revision: 9 }];
  for (const meta of metas) for (const localText of locals) for (const remote of remotes) for (const blocked of [false, true]) {
    const r = C.decide({ uid: "u1", meta, remote, localText, remoteHash: C.hash(R), blocked });
    if (r.kind === "pull") assert.ok(localText === null || C.hash(localText) === meta.syncedHash, JSON.stringify({ meta, localText, remote, r }));
    if (r.kind === "push") assert.ok(meta.uid === "u1" && remote.revision === meta.revision && !blocked);
    if (blocked) assert.ok(!["push", "create", "pull"].includes(r.kind), "a broken local save never uploads or is silently replaced");
  }
  ok("no automatic overwrite of local progress made since the last sync (54 combinations)");

  // Foreground grace: close-time saves and passive time are not "new progress".
  const save = (createdAt, foreground, extra = 0) => JSON.stringify({ schema: "salvage-orbit", createdAt, lastAt: 1000 + extra, timing: { foregroundSeconds: foreground } });
  const base = save(111, 300);
  const gm = { uid: "u1", revision: 7, syncedHash: C.hash(base), deviceId: "device-abc1", syncedCreatedAt: 111, syncedForeground: 300 };
  const g = (localText, revision, reopening = true) => C.decide({ uid: "u1", meta: gm, remote: { revision }, localText, remoteHash: "other", reopening }).kind;
  assert.deepEqual(C.progressOf(base), { createdAt: 111, foreground: 300 });
  assert.deepEqual(C.progressOf("{bad"), { createdAt: null, foreground: null });
  assert.equal(C.changedSince(gm, base), false);
  assert.equal(C.changedSince(gm, save(111, 300, 99), true), false, "saved on close, no play");
  assert.equal(C.changedSince(gm, save(111, 300, 99)), true, "mid-session: any change counts");
  assert.equal(C.changedSince(gm, save(111, 359, 99), true), false, "59 s of foreground play");
  assert.equal(C.changedSince(gm, save(111, 360, 99), true), true, "60 s of foreground play");
  assert.equal(C.changedSince(gm, save(222, 301, 99), true), true, "different voyage");
  assert.equal(C.changedSince(gm, save(111, 299, 99), true), true, "foreground went backwards");
  assert.equal(C.changedSince({ ...gm, syncedForeground: null }, save(111, 300, 99), true), true, "unknown marker -> changed");
  assert.equal(g(save(111, 330, 5), 8), "pull", "reopened device takes the newer cloud save");
  assert.equal(g(save(111, 400, 5), 8), "choose");
  assert.equal(g(save(111, 330, 5), 7), "synced");
  assert.equal(g(save(111, 400, 5), 7), "push");
  assert.equal(g(save(111, 330, 5), 8, false), "choose", "mid-session conflict always asks");
  ok("on reopening, close-time saves and < 60 s of foreground play are not new progress; mid-session any change is");

  // encode / decode with a real late-game save
  const entries = Array.isArray(fixtures) ? fixtures : Object.values(fixtures);
  const big = entries.map((e) => JSON.stringify(e.state || e.save || e)).sort((a, b) => b.length - a.length)[0];
  assert.ok(big.length > 150000, `fixture ${big.length}`);
  const enc = await C.encode(big);
  assert.equal(enc.encoding, "gzip-base64");
  assert.ok(C.fits(enc));
  assert.ok(enc.snapshot.length < big.length / 3, `compressed ${enc.snapshot.length} of ${big.length}`);
  assert.equal(await C.decode(enc), big);
  const unicode = JSON.stringify({ note: "苇的窗台 ✦ 🌌", n: 1 });
  assert.equal(await C.decode(await C.encode(unicode)), unicode);
  assert.equal(await C.decode({ encoding: "json", snapshot: unicode }), unicode);
  ok(`gzip round-trip of a ${big.length}-char save (${enc.snapshot.length} chars in the cloud)`);

  await assert.rejects(C.encode(""), /没有可上传/);
  await assert.rejects(C.decode(null), /为空/);
  await assert.rejects(C.decode({ encoding: "zip", snapshot: "x" }), /无法识别/);
  await assert.rejects(C.decode({ encoding: "gzip-base64", snapshot: "bm90IGd6aXA=" }));
  assert.equal(C.fits({ snapshot: "x".repeat(C.MAX_SNAPSHOT_CHARS) }), true);
  assert.equal(C.fits({ snapshot: "x".repeat(C.MAX_SNAPSHOT_CHARS + 1) }), false);
  assert.equal(C.fits({ snapshot: "" }), false);
  ok("bad records are rejected; size limit matches firestore.rules");

  assert.deepEqual(C.summaryFields({ savedAt: 5, chapter: 3, cores: Infinity, dust: -1, extra: 9, rebirths: "2" }), { savedAt: 5, chapter: 3, rebirths: 2 });
  assert.ok(Object.keys(C.summaryFields({ savedAt: 1, chapter: 1, starport: 1, rebirths: 1, cores: 1, samples: 1, dust: 1 })).length <= 24);
  ok("summary keeps finite non-negative known fields only");

  // old station's cloud save (read-only inheritance)
  const oldSave = { version: 31, dust: 12, cores: 3, buildings: { drone: 2 } };
  assert.equal(C.LEGACY_COLLECTION, "saves");
  assert.deepEqual(JSON.parse(C.legacyText({ revision: 4, snapshot: JSON.stringify(oldSave) })), oldSave, "JSON text snapshot");
  assert.deepEqual(JSON.parse(C.legacyText({ revision: 1, snapshot: oldSave })), oldSave, "older map snapshot");
  for (const bad of [null, {}, { snapshot: "" }, { snapshot: "{oops" }, { snapshot: "[1,2]" }, { snapshot: [1] }, { snapshot: 5 },
    { snapshot: JSON.stringify({ schema: "salvage-orbit", version: 32 }) }, { snapshot: "x".repeat(C.MAX_SNAPSHOT_CHARS + 1) }])
    assert.equal(C.legacyText(bad), null, JSON.stringify(bad)?.slice(0, 60));
  ok("old station cloud save decodes from text or map; empty, broken and v3 records are refused");

  // one-tap ratings
  const rules = require("node:fs").readFileSync(require("node:path").join(__dirname, "../firestore.rules"), "utf8");
  const ruleIds = rules.match(/match \/quickFeedback[\s\S]*?promptId in \[([^\]]*)\]/)[1].match(/"([^"]+)"/g).map((x) => x.slice(1, -1));
  assert.deepEqual([...C.RATING_PROMPTS].sort(), [...ruleIds].sort(), "prompt ids mirror firestore.rules");
  const facts = (o = {}) => ({ jumped: false, voyaged: false, result: "none", ...o });
  let step = C.ratingStep(null, facts(), "2026-12-15");
  assert.equal(step.due, null);
  assert.deepEqual(step.record.asked, []);
  step = C.ratingStep(step.record, facts({ jumped: true }), "2026-12-15");
  assert.equal(step.due, "first_jump");
  step.record.asked.push("first_jump");
  step = C.ratingStep(step.record, facts({ jumped: true, voyaged: true }), "2026-12-15");
  assert.equal(step.due, "first_expedition");
  ok("first jump and first finished voyage each become due once they happen");

  const veteran = C.ratingStep(null, facts({ jumped: true, voyaged: true, result: "fail" }), "2026-12-15");
  assert.equal(veteran.due, null, "moments passed before ratings existed are never asked late");
  assert.deepEqual(veteran.record.asked, ["first_jump", "first_expedition"]);
  assert.equal(veteran.record.streak, 0, "a result already on screen at first sight is not counted");
  ok("an existing player is not asked about moments already behind them");

  let r = C.ratingStep(null, facts(), "2026-12-01").record;
  for (let i = 0; i < 6; i++) r = C.ratingStep(r, facts(), "2026-12-01").record;
  assert.equal(r.days.length, 1, "the same day counts once");
  for (let d = 2; d <= 6; d++) {
    const st = C.ratingStep(r, facts(), `2026-12-0${d}`);
    assert.equal(st.due, null, `day ${d} is too early`);
    r = st.record;
  }
  assert.equal(C.ratingStep(r, facts(), "2026-12-09").due, "active_day_7");
  ok("the seventh distinct day of play makes active_day_7 due");

  r = C.ratingStep(null, facts(), "2026-12-15").record;
  const play = (seq) => { let due = null; for (const res of seq) { const st = C.ratingStep(r, facts({ result: res }), "2026-12-15"); r = st.record; due = st.due; } return due; };
  assert.equal(play(["fail", "none", "fail", "none", "ok", "none"]), null);
  assert.equal(r.streak, 0, "a success resets the count");
  assert.equal(play(["fail", "fail", "fail"]), null, "one failed result on screen counts once");
  assert.equal(r.streak, 1);
  assert.equal(play(["none", "fail", "none", "fail"]), "repeated_failure");
  assert.equal(r.streak, 3);
  ok("three failed explorations in a row, each counted once, make repeated_failure due");

  const off = C.ratingStep({ ...r, off: true }, facts({ jumped: true }), "2026-12-15");
  assert.equal(off.due, null, "turned off: nothing is asked");
  assert.equal(off.record.off, true);
  const ratingStore = new Map(), ratingStorage = { getItem: (k) => ratingStore.get(k) ?? null, setItem: (k, v) => ratingStore.set(k, v) };
  assert.equal(C.saveRating(ratingStorage, { ...off.record, pending: [{ promptId: "first_jump", value: 4, gameVersion: "3.39.0" }, { promptId: "nope", value: 4, gameVersion: "x" }, { promptId: "first_jump", value: 9, gameVersion: "x" }] }), true);
  assert.deepEqual(C.loadRating(ratingStorage).pending, [{ promptId: "first_jump", value: 4, gameVersion: "3.39.0" }], "only valid scores are kept");
  ratingStorage.setItem(C.RATING_KEY, "{broken");
  assert.equal(C.loadRating(ratingStorage).seeded, false);
  assert.deepEqual(C.ratingPayload({ promptId: "active_day_7", value: 5, gameVersion: "3.39.0-long-version-label" }, "u1"),
    { userId: "u1", promptId: "active_day_7", value: 5, gameVersion: "3.39.0-long-version-" });
  assert.throws(() => C.ratingPayload({ promptId: "active_day_7", value: 0, gameVersion: "x" }, "u1"));
  ok("turning ratings off asks nothing; stored scores and payloads only ever hold what the rules accept");

  console.log(`v3 cloud core ok: ${checks} checks`);
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
