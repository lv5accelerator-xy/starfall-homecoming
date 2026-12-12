/* Presentation only: read existing engine state; never write progress or game time. */
(function (root, factory) {
  const api = factory(typeof module === 'object' && module.exports ? require('./engine.js') : root.SalvageEngine);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SalvageVisuals = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (E) {
  'use strict';
  const labels = { home: '归航航站', dock: '轨道舰队船坞', production: '自动化生产线', sector: '深空星区探索', bridge: '远航舰桥', wreck: '星际残骸调查', habitat: '星港居民生活区', greenhouse: '生态温室', jump: '星核跃迁' };
  function model(s) {
    const fleet = Object.values(s.buildings).reduce((a, b) => a + b, 0);
    return { repair: s.starport, fleet, ships: Math.min(5, fleet), residents: E.portActivity(s).residents,
      facilities: E.portFacilities(s).filter(n => n.live).map(n => ({id:n.id, level:n.level || 1, name:n.name})),
      nodes: s.atlas.nodes.length, stage: s.expeditions.active?.stage ?? null,
      traveling: Boolean(s.mission || s.atlas.active || s.expeditions.active?.leg), ending: s.epilogue.ending };
  }
  function reachable(s, page) {
    if (page === 'voyage') return Boolean(s.epilogue.ending);
    if (page === 'residents') return E.portActivity(s).residents;
    if (page === 'archive') return s.lore.length > 0;
    return E.reachable(s, page);
  }
  const ART = { dock:'orbital-dock', production:'production-line', sector:'sector-nebula', bridge:'voyage-bridge', wreck:'wreck-investigation', habitat:'resident-habitat', greenhouse:'ecology-greenhouse', jump:'starcore-jump' };
  function picture(id, eager = false, alt = '', css = '') {
    return `<picture class="scene-picture ${css}"><source media="(max-width:600px)" srcset="assets/${id}-mobile.webp"><img data-game-art src="assets/${id}.webp" width="1280" height="720" alt="${alt}" loading="${eager?'eager':'lazy'}" decoding="async" fetchpriority="${eager?'high':'low'}"></picture>`;
  }
  function prop(id, css = '') {
    return `<img class="illustrated-prop ${css}" data-game-art src="assets/${id}.webp" width="120" height="100" alt="" loading="lazy" decoding="async">`;
  }
  function overlay(m, kind) {
    if (!['home','dock'].includes(kind)) return '';
    return `<div class="living-overlay" aria-hidden="true"><svg class="port-light-layer" viewBox="0 0 720 280">${[0,1,2].map(i=>`<g style="--light:${i}" class="port-light ${i<m.repair?'is-lit':''}" transform="translate(${70+i*290} 120)"><path d="M0 0v75m-7-67h14M-4 76h8"/><circle cy="8" r="5"/></g>`).join('')}</svg><div class="docked-ships" data-scene-ships="${m.ships}">${Array.from({length:m.ships},()=>prop('salvage-tug')).join('')}</div></div>`;
  }
  function districts(s) {
    const facilities=E.portFacilities(s).filter(f=>f.kind==='longterm'&&f.live);
    const scenes={'habitat':'resident-habitat','repair-dock':'production-line','route-station':'voyage-bridge','public-berths':'orbital-dock','supply-network':'orbital-dock'};
    return facilities.length?`<section class="finished-districts" aria-label="已建成的星港街区"><h2>灯光延伸的地方</h2><div>${facilities.map(f=>`<figure data-scene-facility="${f.id}" data-level="${f.level}"><picture class="scene-picture district-picture"><img data-game-art src="assets/${scenes[f.id]||'resident-habitat'}-thumb.webp" width="320" height="180" alt="" loading="lazy" decoding="async"></picture><figcaption><strong>${f.name}</strong><span>已建成 ${f.level}/3 期</span></figcaption></figure>`).join('')}</div></section>`:'';
  }
  // 航站首屏：星港剖面图（方向「灯下图纸」）。线稿是整座星港的图纸，
  // 只有真实建成的部分才描实线、亮港灯；没建的保持虚线。只读状态，不改规则。
  function blueprint(s, m) {
    const live = Object.fromEntries(E.portFacilities(s).map(f => [f.id, f]));
    const on = id => Boolean(live[id] && live[id].live);
    const level = id => (on(id) ? Math.max(1, Math.min(3, live[id].level || 1)) : 0);
    const mod = (id, built, body) => `<g class="bp-module" data-module="${id}" data-built="${built}">${body}</g>`;
    const ship = (x, y) => `<path class="bp-ship" transform="translate(${x} ${y})" d="M-24 0l10-9h28l10 9-10 9h-28zM-14-9v18M4-4h8"/>`;
    const slots = [[290, 312], [350, 312], [410, 312], [290, 408], [350, 408]];
    const decks = [300, 345, 390].map((y, i) => `<g class="bp-deck${i < m.repair ? ' is-lit' : ''}"><path class="bp-shape" d="M${560 + (i === 0 ? 20 : 0)} ${y}h${160 - (i === 0 ? 40 : 0)}"/>${[0, 1, 2, 3, 4].map(n => `<rect class="bp-window" x="${588 + n * 22}" y="${y + 8}" width="14" height="14"/>`).join('')}</g>`).join('');
    const pods = (id, x, y, dx, dy) => { const n = level(id); return mod(id, n > 0, [0, 1, 2].map(i => `<rect class="bp-shape${i < n ? ' bp-lit' : ''}" x="${x + i * dx}" y="${y + i * dy}" width="22" height="22"/>`).join('')); };
    return `<svg class="port-blueprint" viewBox="0 0 1280 720" preserveAspectRatio="xMidYMid meet" role="img" aria-label="星港剖面图：修复 ${m.repair}/3">`
      + `<g class="bp-spine"><path class="bp-shape" d="M150 350H1130M150 370H1130"/><path class="bp-dim" d="${Array.from({ length: 24 }, (_, i) => `M${150 + i * 40} 350l20 20l20-20`).join('')}"/></g>`
      + mod('core', reachable(s, 'jump'), `<path class="bp-dim" d="M230 196V350"/><circle class="bp-shape" cx="230" cy="150" r="46"/><circle class="bp-shape" cx="230" cy="150" r="28"/><path class="bp-dim" d="M230 96v108M176 150h108"/><circle class="bp-lamp" cx="230" cy="150" r="10"/>`)
      + mod('docking', on('docking'), `<path class="bp-shape" d="M255 350v-58h190v58M255 370v58h130v-58"/><path class="bp-dim" d="M255 280h190M255 274v12M445 274v12"/><g data-scene-ships="${m.ships}">${slots.slice(0, m.ships).map(([x, y]) => ship(x, y)).join('')}</g>`)
      + pods('public-berths', 160, 268, 0, 26) + pods('repair-dock', 466, 268, 0, 26)
      + mod('records', reachable(s, 'archive'), `<path class="bp-dim" d="M390 370v130"/><rect class="bp-shape" x="335" y="500" width="110" height="78"/><path class="bp-dim" d="M347 522h86M347 540h86M347 558h86"/><rect class="bp-lamp" x="347" y="516" width="${Math.min(86, 10 + (s.lore || []).length * 8)}" height="6"/>`)
      + mod('hub', m.repair > 0, `<path class="bp-shape bp-hull" d="M750 360L695 455H585L530 360L585 265H695Z"/>${decks}<path class="bp-dim" d="M530 470h220M530 464v12M750 464v12"/>`)
      + mod('focus', on('focus'), `<path class="bp-shape" d="M640 265V205h70M700 205v22"/><path class="bp-dim" d="M640 225l20-20"/>`)
      + mod('nursery', on('nursery'), `<path class="bp-dim" d="M640 455V500"/><path class="bp-shape" d="M572 562A68 68 0 0 1 708 562Z"/><path class="bp-lamp-line" d="M606 560v-22M626 560v-34M646 560v-28M666 560v-36M686 560v-20"/>`)
      + pods('habitat', 494, 540, 26, 0)
      + mod('relay', on('relay'), `<path class="bp-shape" d="M850 350V262M812 230Q850 292 888 230M850 260V214"/><path class="bp-lamp-line" d="M836 200a20 20 0 0 1 28 0M826 188a34 34 0 0 1 48 0"/>`)
      + mod('berth', on('berth'), `<path class="bp-dim" d="M920 370v118"/><path class="bp-shape" d="M870 500h100M870 516h100M876 500v34M964 500v34"/><rect class="bp-lamp" x="910" y="486" width="20" height="10"/>`)
      + pods('route-station', 1000, 400, 0, 26)
      + mod('lighthouse', on('lighthouse'), `<path class="bp-shape" d="M1066 350L1072 172H1088L1094 350M1066 172h28V140h-28z"/><path class="bp-beam" d="M1096 150L1268 104M1096 156L1268 156M1096 162L1268 208"/><rect class="bp-lamp" x="1072" y="146" width="16" height="20"/>`)
      + pods('supply-network', 1140, 350, 40, 0)
      + `<g class="bp-titleblock"><path class="bp-dim" d="M1040 640h220v60h-220zM1040 668h220M1160 640v60"/><text x="1052" y="660">归航星港 · 剖面</text><text x="1052" y="690">修复 ${m.repair}/3</text><text x="1172" y="660">舰队</text><text x="1172" y="690">${m.fleet.toLocaleString('zh-CN')}</text></g>`
      + `</svg>`;
  }
  function media(kind, s, options = {}) {
    const m = model(s), title = labels[kind], id = ART[kind];
    return `<figure class="world-scene world-scene--${kind}" data-scene="${kind}" data-repair="${m.repair}" data-residents="${m.residents}"><div class="art-stage">${kind==='home'?blueprint(s,m):picture(id,Boolean(options.eager),title)+overlay(m,kind)}<div class="scene-performance" aria-hidden="true">${prop("salvage-tug","performing-ship")}<span class="energy-release"></span></div>${kind==="production"?'<svg class="machine-rotor" aria-hidden="true" viewBox="0 0 100 100"><circle cx="50" cy="50" r="30"/><path d="M50 10v80M10 50h80M22 22l56 56M22 78l56-56"/></svg>':kind==="sector"?'<span class="scan-ripple" aria-hidden="true"></span>':kind==="jump"?'<span class="jump-field" aria-hidden="true"></span>':""}</div><figcaption><strong>${title}</strong><span>${kind==='home'||kind==='dock'||kind==='production'?`舰队 ${m.fleet.toLocaleString('zh-CN')} 艘 · 修复 ${m.repair}/3`:kind==='sector'?`已归档 ${m.nodes}/9 处坐标`:kind==='habitat'?m.residents?'居民已抵达':'等待船队抵达':kind==='bridge'?m.stage===null?'港内整备':`阶段 ${Math.min(4,m.stage+1)}/4`:kind==='jump'?'永久记录将随你启航':'已确认的航行记录'}</span></figcaption></figure>`;
  }
  return { model, reachable, media, picture, prop, ART, districts, blueprint };
});
