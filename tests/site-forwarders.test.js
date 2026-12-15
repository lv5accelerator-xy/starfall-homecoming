'use strict';
// v2 is retired: the site root and the old v2.html address both lead to v3, and the old saves
// stay reachable only through the v3 settings ("继承本机旧航站" / "继承云端旧航站").
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
let checks = 0;
const test = (name, fn) => { fn(); console.log(`ok ${++checks} - ${name}`); };

test('site root forwards to v3 and no longer links to v2', () => {
  const html = read('site/index.html');
  assert.match(html, /http-equiv="refresh" content="0; url=v3\/"/);
  assert.match(html, /location\.replace\("v3\/"/);
  assert.doesNotMatch(html, /v2\.html/);
});
test('retired v2.html forwards to v3 and says where old progress is inherited', () => {
  const html = read('site/v2.html');
  assert.match(html, /http-equiv="refresh" content="\d+; url=v3\/"/);
  assert.match(html, /location\.replace\("v3\/" \+ location\.search \+ location\.hash\)/);
  assert.match(html, /<a href="v3\/">进入游戏<\/a>/);
  assert.match(html, /继承本机旧航站/);
  assert.match(html, /继承云端旧航站/);
});
test('v3 settings keep both old-save imports and drop the link back to v2', () => {
  const app = read('v3/app.js');
  assert.doesNotMatch(app, /v2\.html/);
  assert.match(app, /继承本机旧航站/);
  assert.match(read('v3/cloud.js'), /继承云端旧航站/);
});
test('deploy publishes the forwarders and none of the removed v2 files', () => {
  const deploy = read('.github/workflows/deploy-pages.yml');
  assert.match(deploy, /cp site\/index\.html _site\/index\.html/);
  assert.match(deploy, /cp site\/v2\.html _site\/v2\.html/);
  for (const gone of ['game.js', 'game-math.js', 'v2-systems.js', 'legacy-systems.js', 'styles.css', 'cloud-save.js']) {
    assert.doesNotMatch(deploy, new RegExp(gone.replace('.', '\\.')), gone);
    assert.equal(fs.existsSync(path.join(root, gone)), false, gone + ' removed');
  }
  assert.equal(fs.existsSync(path.join(root, 'index.html')), false, 'root v2 entry removed');
});
