'use strict';
// The game's own scripts, read from the <script> tags in v3/index.html so the checks
// can never miss a newly added file. Every .js file in v3/ must also be loaded there.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');

function shippedScripts() {
  const html = fs.readFileSync(path.join(root, 'v3', 'index.html'), 'utf8');
  const found = [];
  for (const match of html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)) {
    const src = match[1].split(/[?#]/)[0];
    if (/^[a-z]+:|^\/\/|^\.\.?\//i.test(src) || src.includes('/')) continue; // CDN, shared config
    found.push(`v3/${src}`);
  }
  if (!found.length) throw new Error('v3/index.html loads no game scripts');
  const loaded = new Set(found);
  if (loaded.size !== found.length) throw new Error(`v3/index.html loads a script twice: ${found.join(', ')}`);
  const missing = found.filter(file => !fs.existsSync(path.join(root, file)));
  if (missing.length) throw new Error(`v3/index.html loads missing files: ${missing.join(', ')}`);
  const unused = fs.readdirSync(path.join(root, 'v3')).filter(file => file.endsWith('.js') && !loaded.has(`v3/${file}`));
  if (unused.length) throw new Error(`v3/ has scripts that index.html never loads: ${unused.join(', ')}`);
  return Object.freeze(found);
}

module.exports = shippedScripts;
