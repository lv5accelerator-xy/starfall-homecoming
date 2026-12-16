"use strict";
// Numbers and lists the game copies from firestore.rules. If either side changes alone,
// saves or ratings would be refused by the server with no error the player can act on.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const C = require("../v3/cloud-core.js");

const rules = fs.readFileSync(path.join(__dirname, "..", "firestore.rules"), "utf8");
let checks = 0;
const ok = (name) => console.log(`ok ${++checks} - ${name}`);

const snapshotLimits = [...rules.matchAll(/snapshot\.size\(\)\s*<=\s*(\d+)/g)].map((m) => Number(m[1]));
assert.ok(snapshotLimits.length >= 2, "both save collections limit the snapshot size");
for (const limit of snapshotLimits) assert.equal(limit, C.MAX_SNAPSHOT_CHARS, "cloud-core.js MAX_SNAPSHOT_CHARS matches firestore.rules");
ok(`snapshot limit ${C.MAX_SNAPSHOT_CHARS} matches every rule (${snapshotLimits.length})`);

const quick = rules.slice(rules.indexOf("match /quickFeedback/"));
const prompts = /promptId in \[([^\]]+)\]/.exec(quick);
assert.ok(prompts, "quickFeedback rule lists its prompt ids");
assert.deepEqual(JSON.parse(`[${prompts[1]}]`), [...C.RATING_PROMPTS]);
const versionLimit = Number(/gameVersion\.size\(\)\s*<=\s*(\d+)/.exec(quick)[1]);
const sent = C.ratingPayload({ promptId: C.RATING_PROMPTS[0], value: 3, gameVersion: "9".repeat(versionLimit + 30) }, "u1");
assert.equal(sent.gameVersion.length, versionLimit, "rating gameVersion is cut to the rule's limit");
ok("rating prompt ids and version length match the quickFeedback rule");

const summaryLimit = Number(/summary\.size\(\)\s*<=\s*(\d+)/.exec(rules)[1]);
const full = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`k${i}`, i]));
Object.assign(full, { savedAt: 1, chapter: 1, starport: 1, rebirths: 1, cores: 1, samples: 1, dust: 1 });
assert.ok(Object.keys(C.summaryFields(full)).length <= summaryLimit, "save summary stays within the rule's key limit");
ok(`save summary keeps at most ${summaryLimit} keys`);

console.log(`1..${checks}`);
