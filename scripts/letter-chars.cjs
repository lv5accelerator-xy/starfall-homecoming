'use strict';
// 居民来信用的霞鹜文楷子集要覆盖哪些字：只收居民说出口、写下来的文字。
// 用法：node scripts/letter-chars.cjs  打印排好序的字符；测试也直接调用 collect()。
const D = require('../v3/data.js');
const SOURCES = ['PORT_CHATTER', 'RESIDENT_ASKS', 'RESIDENT_TRUST', 'RESIDENT_REQUESTS', 'COMMUNITY_STORIES', 'RESIDENT_LINKS'];
const EXTRA = '，。、；：？！“”「」『』（）《》—…·～0123456789 ';
function walk(value, out) {
  if (typeof value === 'string') { for (const c of value) out.add(c); return; }
  if (Array.isArray(value)) { for (const v of value) walk(v, out); return; }
  if (value && typeof value === 'object') for (const v of Object.values(value)) walk(v, out);
}
function collect() {
  const out = new Set(EXTRA);
  for (const key of SOURCES) walk(D[key], out);
  // 只收汉字、全角标点、数字和空格；英文 id 不需要楷体。
  return [...out].filter(c => c === ' ' || /[0-9]/.test(c) || c.codePointAt(0) > 0x2000).sort().join('');
}
module.exports = { collect, SOURCES };
if (require.main === module) process.stdout.write(collect());
