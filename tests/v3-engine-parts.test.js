"use strict";
// The engine is split into parts that index.html must load before engine.js, in the order engine.js assembles them.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
let checks = 0;
const ok = (name) => console.log(`ok ${++checks} - ${name}`);

const engineSrc = fs.readFileSync(path.join(root, "v3/engine.js"), "utf8");
const names = JSON.parse(engineSrc.match(/const names = (\[[^\]]*\]);/)[1]);
const files = fs.readdirSync(path.join(root, "v3")).filter((f) => /^engine-.+\.js$/.test(f)).sort();
assert.deepEqual(files, names.map((n) => `engine-${n}.js`).sort(), "every engine part file is assembled, and every assembled part exists");
const html = fs.readFileSync(path.join(root, "v3/index.html"), "utf8");
const scripts = [...html.matchAll(/<script\b[^>]*\bsrc="([^"?]+)/g)].map((m) => m[1]);
const at = scripts.indexOf("engine.js");
assert.deepEqual(scripts.slice(at - names.length, at), names.map((n) => `engine-${n}.js`), "index.html loads the parts in order, right before engine.js");
assert.ok(scripts.indexOf("data.js") < at - names.length, "data.js loads before the engine parts");
ok("index.html loads every engine part in the assembled order");

// Each part only registers itself; the public engine comes from engine.js alone.
const E = require("../v3/engine.js");
assert.ok(Object.isFrozen(E) && typeof E.createState === "function" && typeof E.sanitize === "function");
for (const n of names) {
  const part = require(`../v3/engine-${n}.js`);
  assert.equal(typeof part, "function", `engine-${n}.js exports its part`);
}
const X = {};
const D = require("../v3/data.js");
for (const n of names) require(`../v3/engine-${n}.js`)(D, X);
assert.deepEqual(Object.keys(E).filter((k) => typeof X[k] !== typeof E[k]), [], "every public function is defined by one of the parts");
ok("engine.js assembles the parts and exposes the same functions");

// In a browser the parts register on the page and engine.js picks them up; a missing part is a clear error.
const vm = require("node:vm");
const load = (skip) => {
  const ctx = { console };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(root, "v3/data.js"), "utf8"), ctx);
  for (const n of names) if (n !== skip) vm.runInContext(fs.readFileSync(path.join(root, `v3/engine-${n}.js`), "utf8"), ctx);
  vm.runInContext(engineSrc, ctx);
  return ctx;
};
const page = load();
assert.equal(typeof page.SalvageEngine.createState, "function");
assert.deepEqual(Object.keys(page.SalvageEngine).sort(), Object.keys(E).sort());
const inPage = page.SalvageEngine.createState(1e12), inNode = E.createState(1e12);
page.SalvageEngine.scan(inPage); E.scan(inNode);
page.SalvageEngine.advance(inPage, 3600); E.advance(inNode, 3600);
assert.equal(JSON.stringify(inPage), JSON.stringify(inNode), "the page engine plays the same as the Node engine");
assert.throws(() => load("port"), /engine-port\.js/);
ok("in the page, the parts register before engine.js and a missing part names its file");

console.log(`1..${checks}`);
