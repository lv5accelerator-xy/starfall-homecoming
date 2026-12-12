/* Presentation only: read existing engine state; never write progress or game time. */
(function (root, factory) {
  const isNode = typeof module === 'object' && module.exports;
  const api = factory(isNode ? require('./engine.js') : root.SalvageEngine, isNode ? require('./data.js') : root.SalvageData);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SalvageVisuals = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (E, D) {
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
  // 航站、居民区、探索、远航、跃迁、档案都改为图纸线稿；船坞、产线、温室保留插画。
  const ART = { dock:'orbital-dock', production:'production-line', greenhouse:'ecology-greenhouse' };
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
  // 居民立绘：同一套图纸线稿，半身、不分性别，靠手里的东西认人：阿遥的耳机、照料者的苗、
  // 祁岳的复核板和灯位徽章。归航是调度程序，画成终端。
  const BUST = '<circle class="bp-shape" cx="60" cy="46" r="20"/><path class="bp-shape" d="M50 64v8M70 64v8M22 132c0-34 14-56 38-56s38 22 38 56"/><path class="bp-dim" d="M48 78l12 14 12-14M60 92v40"/>';
  const PORTRAIT_BODY = {
    home: '<rect class="bp-shape" x="22" y="28" width="76" height="56"/><path class="bp-dim" d="M30 36h60v40H30z"/><path class="bp-lamp-line" d="M40 58h40"/><circle class="bp-lamp" cx="60" cy="47" r="3"/><path class="bp-shape" d="M52 84v20h16V84M34 132l8-28h36l8 28z"/><path class="bp-dim" d="M44 118h32"/>',
    ayao: BUST + '<path class="bp-shape" d="M36 48a24 24 0 0 1 48 0"/><rect class="bp-shape" x="32" y="42" width="8" height="14"/><rect class="bp-shape" x="80" y="42" width="8" height="14"/><path class="bp-lamp-line" d="M84 56q0 14-14 16"/><circle class="bp-lamp" cx="68" cy="72" r="2.5"/>',
    grower: BUST + '<path class="bp-shape" d="M44 112h32l-4 20H48z"/><path class="bp-lamp-line" d="M60 112V94M60 102q-10-2-12-12q10 0 12 12M60 98q10-2 12-12q-10 0-12 12"/>',
    qiyue: BUST + '<path class="bp-shape" d="M78 92h26v34H78zM86 88h10v6H86z"/><path class="bp-dim" d="M83 102h16M83 109h16M83 116h10"/><path class="bp-dim" d="M42 108h12v12H42z"/><path class="bp-lamp-line" d="M45 104l3-6 3 6"/><circle class="bp-lamp" cx="48" cy="96" r="2"/>',
  };
  function portrait(id, name = '') {
    const body = PORTRAIT_BODY[id];
    if (!body) return '';
    return `<svg class="resident-portrait" data-portrait="${id}" viewBox="0 0 120 140" ${name ? `role="img" aria-label="${name}的立绘"` : 'aria-hidden="true"'}><path class="bp-dim" d="M6 6h12M6 6v12M114 6h-12M114 6v12M6 134h12M6 134v-12M114 134h-12M114 134v-12"/>${body}</svg>`;
  }
  // 信任物件：每封来信对应一件东西。收到信才描实线、点港灯；没收到的只留虚线空位。
  const OBJECT_SHAPES = {
    page: '<path d="M8 4h18l6 6v22H8zM26 4v6h6M12 16h16M12 22h16M12 28h10"/>',
    lamp: '<path d="M14 30h12M16 30v-6h8v6M12 24l2-14h12l2 14M20 4v4"/>',
    badge: '<path d="M8 8h24v20H8zM8 14h24M14 20h12M14 24h8"/>',
    note: '<path d="M6 8h28v18H18l-6 6v-6H6z"/>',
    dial: '<circle cx="20" cy="18" r="12"/><path d="M20 18l6-6M20 6v3M8 18h3M32 18h-3"/>',
    list: '<path d="M8 4h24v28H8zM12 10h4M18 10h10M12 16h4M18 16h10M12 22h4M18 22h10"/>',
    tag: '<path d="M6 10h20l8 8-8 8H6zM12 18a2 2 0 1 0 0.1 0"/>',
    shell: '<path d="M10 32V14l10-8 10 8v18zM14 20h12M20 6v-2"/>',
    light: '<path d="M20 4l4 10h-8zM20 14v18M14 32h12"/>',
  };
  const TRUST_OBJECTS = { home: ['page', 'lamp', 'badge'], ayao: ['note', 'dial', 'list'], grower: ['list', 'page', 'tag'], qiyue: ['badge', 'shell', 'light'] };
  function trustObjects(id, letters = []) {
    const kinds = TRUST_OBJECTS[id];
    if (!kinds) return '';
    return `<span class="trust-objects" data-trust-objects="${id}">${kinds.map((k, i) => { const l = letters.find(x => x.level === i + 1); return `<svg class="trust-object${l ? ' is-earned' : ''}" data-object="${k}" viewBox="0 0 40 36" role="img" aria-label="${l ? l.title : '还没有收到的信'}">${OBJECT_SHAPES[k]}</svg>`; }).join('')}</span>`;
  }
  // 居民区：生活区剖面图。上层是四位居民各自的岗位，下层是收信室、食堂、宿舍和维修间。
  // 有人在岗才亮灯；收到的信、建成的工程、到港的船队都按真实进度描出来。
  function habitat(s, m) {
    const people = Object.fromEntries(E.portChatter(s).map(p => [p.id, p]));
    const letters = Object.keys(PORTRAIT_BODY).reduce((n, id) => n + (E.residentTrust(s, id)?.letters.length || 0), 0)
      + (s.afterword?.completed?.length || 0) + (s.continuation?.community?.completed?.length || 0);
    const projects = s.management?.projects || {};
    const meals = Math.max(0, Math.min(3, projects.habitat || 0)), repairs = Math.max(0, Math.min(3, projects['repair-dock'] || 0));
    const managed = Object.values(projects).reduce((a, b) => a + Math.max(0, Math.min(3, b || 0)), 0);
    const bunks = Math.min(4, (E.portActivity(s).firstConvoy ? 1 : 0) + s.rescue.completed.length);
    const figure = (x, y) => `<g class="bp-person" transform="translate(${x} ${y})"><circle class="bp-shape" r="9" cy="-30"/><path class="bp-shape" d="M-14 0a14 18 0 0 1 28 0"/></g>`;
    const room = (id, x, y, w, h, label, lit, inner) => `<g class="hab-room${lit ? ' is-lit' : ''}" data-room="${id}" data-lit="${lit}"><rect class="bp-shape hab-wall" x="${x}" y="${y}" width="${w}" height="${h}"/><text x="${x + 14}" y="${y + 26}">${label}</text>${inner}</g>`;
    const post = (id, x, label, inner) => { const p = people[id]; return room(id, x, 220, 240, 140, p ? `${label} · ${p.name}` : label, Boolean(p), (p ? figure(x + 190, 340) : '') + inner); };
    const slots = (x, y, n, total, dx, w = 22, h = 22) => Array.from({ length: total }, (_, i) => `<rect class="bp-shape${i < n ? ' bp-lit' : ''}" x="${x + i * dx}" y="${y}" width="${w}" height="${h}"/>`).join('');
    const dome = s.chapter.includes('nursery');
    return `<svg class="port-blueprint habitat-blueprint" viewBox="0 0 1280 720" preserveAspectRatio="xMidYMid slice" role="img" aria-label="居民生活区剖面图：在岗 ${Object.keys(people).length} 人，来信 ${letters} 封">`
      + `<path class="bp-shape bp-hull" d="M150 220H1130L1170 290V560L1130 600H150L110 560V290Z"/><path class="bp-dim" d="M150 380H1130M110 610h1060M110 604v12M1170 604v12"/>`
      + `<g class="bp-module" data-module="greenhouse-dome" data-built="${dome}"><path class="bp-shape" d="M650 220A110 110 0 0 1 870 220"/><path class="bp-dim" d="M705 220a55 110 0 0 1 110 0M760 110v110"/><path class="bp-lamp-line" d="M700 214v-18M730 214v-30M790 214v-26M820 214v-16"/></g>`
      + post('home', 150, '调度室', '<rect class="bp-dim" x="174" y="268" width="80" height="50"/><path class="bp-lamp-line" d="M186 294h56"/>')
      + post('ayao', 390, '通信室', '<path class="bp-dim" d="M424 320v-50M404 262a28 28 0 0 1 40 0"/><path class="bp-lamp-line" d="M410 252a20 20 0 0 1 28 0"/>')
      + post('grower', 630, '育种舱', slots(654, 300, dome ? 3 : 0, 3, 34, 24, 40))
      + room('office', 870, 220, 260, 140, '经营台', managed > 0, slots(894, 300, Math.min(9, managed), 9, 24, 16, 16))
      + room('mailroom', 150, 380, 240, 220, '收信室', letters > 0, slots(174, 430, Math.min(12, letters), 12, 17, 12, 16) + slots(174, 470, Math.max(0, Math.min(12, letters - 12)), 12, 17, 12, 16))
      + room('mess', 390, 380, 240, 220, '食堂', meals > 0, `<path class="bp-dim" d="M420 520h180M430 520v40M590 520v40"/>${slots(440, 470, meals, 3, 50, 30, 14)}`)
      + room('bunks', 630, 380, 240, 220, '宿舍', m.residents, slots(654, 430, bunks, 4, 52, 40, 22) + '<path class="bp-dim" d="M654 470h196M654 510h196"/>')
      + (() => { const p = people.qiyue; return room('qiyue', 870, 380, 260, 220, p ? `维修间 · ${p.name}` : '维修间', Boolean(p), (p ? figure(1080, 520) : '') + `<path class="bp-dim" d="M896 520h120M904 520l14-40h56l14 40"/>${slots(896, 540, repairs, 3, 40, 28, 14)}`); })()
      + `<g class="bp-titleblock"><path class="bp-dim" d="M1040 640h220v60h-220zM1040 668h220M1160 640v60"/><text x="1052" y="660">居民生活区 · 剖面</text><text x="1052" y="690">在岗 ${Object.keys(people).length} 人</text><text x="1172" y="660">来信</text><text x="1172" y="690">${letters}</text></g>`
      + `</svg>`;
  }
  // 第四步：探索、远航、跃迁、档案四页也改成图纸。全部只读真实状态：
  // 调查过的坐标、走过的航段、留下的航次记录、归档的残骸记忆才会描实线、点港灯。
  const sheet = (cls, aria, body, name, k1, v1, k2, v2) => `<svg class="port-blueprint ${cls}" viewBox="0 0 1280 720" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${aria}">${body}`
    + `<g class="bp-titleblock"><path class="bp-dim" d="M1040 640h220v60h-220zM1040 668h220M1160 640v60"/><text x="1052" y="660">${name}</text><text x="1052" y="690">${k1} ${v1}</text><text x="1172" y="660">${k2}</text><text x="1172" y="690">${v2}</text></g></svg>`;
  const node = (key, built, body) => `<g class="bp-module" ${key} data-built="${built}">${body}</g>`;
  const graticule = (cx, cy) => [120, 240, 360, 480].map(r => `<ellipse class="bp-dim map-ring" cx="${cx}" cy="${cy}" rx="${r}" ry="${r * 0.75}"/>`).join('')
    + `<path class="bp-dim map-ring" d="${Array.from({ length: 12 }, (_, i) => { const a = i * Math.PI / 6; return `M${cx + Math.round(Math.cos(a) * 60)} ${cy + Math.round(Math.sin(a) * 45)}L${cx + Math.round(Math.cos(a) * 520)} ${cy + Math.round(Math.sin(a) * 390)}`; }).join('')}"/>`;
  const homePort = (x, y) => `<path class="bp-shape bp-hull" d="M${x + 18} ${y}l-9 15h-18l-9-15 9-15h18z"/><circle class="bp-lamp" cx="${x}" cy="${y}" r="4"/>`;
  // 探索：星区航图。三条调查航线从航站出发，各三处坐标。
  const CHAIN_ANGLE = { freight: 205, science: 335, quiet: 90 };
  function starmap(s, plain = false) {
    const cx = 640, cy = 360;
    if (plain) return `<svg class="port-blueprint starmap-blueprint is-plain" viewBox="0 0 1280 720" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${graticule(cx, cy)}</svg>`;
    const active = s.atlas.active;
    let total = 0, routes = 0;
    const chains = D.SECTORS.map(c => {
      const n = E.surveyCount(s, c.id), a = (CHAIN_ANGLE[c.id] ?? 0) * Math.PI / 180;
      total += n; if (n === 3) routes += 1;
      const pts = [130, 260, 390].map(r => [Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r * 0.7)]);
      const legs = pts.map(([x, y], i) => { const [px, py] = i ? pts[i - 1] : [cx, cy]; return node(`data-leg="${c.id}-${i + 1}"`, i < n, `<path class="bp-shape" d="M${px} ${py}L${x} ${y}"/>`); }).join('');
      const marks = pts.map(([x, y], i) => node(`data-node="${c.id}-${i + 1}" data-surveyed="${i < n}"`, i < n, `<circle class="bp-shape${i < n ? ' bp-lit' : ''}" cx="${x}" cy="${y}" r="14"/><circle class="bp-lamp" cx="${x}" cy="${y}" r="5"/>${i < n ? `<text class="map-node-name" x="${x}" y="${y - 24}" text-anchor="middle">${c.nodes[i]}</text>` : ''}`)
        + (active && active.chain === c.id && i === n ? `<circle class="bp-lamp-line map-target" cx="${x}" cy="${y}" r="24"/>` : '')).join('');
      const [lx, ly] = pts[2], right = Math.cos(a) >= 0;
      return `<g class="map-chain" data-chain="${c.id}" data-surveyed="${n}">${legs}${marks}<text class="map-label" x="${lx + (right ? 28 : -28)}" y="${ly + 6}" text-anchor="${right ? 'start' : 'end'}">${c.name} ${n}/3</text></g>`;
    }).join('');
    return sheet('starmap-blueprint', `星区航图：已调查 ${total}/9 处坐标`, graticule(cx, cy) + chains + homePort(cx, cy), '星区航图', '已调查', `${total}/9`, '航线', `${routes}/3`);
  }
  // 远航：航线图。从航站到远方的四个阶段；船在路上时画出船的位置。
  function routemap(s) {
    const ex = s.expeditions, active = ex.active, def = active ? D.VOYAGES.find(v => v.id === active.id) : null;
    const stage = active ? Math.max(0, Math.min(4, active.stage || 0)) : 0;
    const q = t => [Math.round((1 - t) ** 2 * 200 + 2 * (1 - t) * t * 640 + t * t * 1080), Math.round((1 - t) ** 2 * 330 + 2 * (1 - t) * t * 90 + t * t * 330)];
    const stops = [0.2, 0.4, 0.6, 0.8].map(q), end = q(1);
    const waypoints = stops.map(([x, y], i) => node(`data-stage="${i + 1}" data-done="${Boolean(active) && i < stage}"`, Boolean(active) && i <= stage, `<rect class="bp-shape${active && i < stage ? ' bp-lit' : ''}" x="${x - 12}" y="${y - 12}" width="24" height="24" transform="rotate(45 ${x} ${y})"/><circle class="bp-lamp" cx="${x}" cy="${y}" r="4"/><text x="${x}" y="${y + 44}" text-anchor="middle">${def ? def.stages[i] : `阶段 ${i + 1}`}</text>`)).join('');
    const [sx, sy] = active?.leg ? stops[Math.min(3, stage)] : [0, 0];
    const ship = active?.leg ? `<path class="bp-ship map-ship" transform="translate(${sx} ${sy - 34})" d="M-24 0l10-9h28l10 9-10 9h-28zM-14-9v18M4-4h8"/>` : '';
    const lanes = D.VOYAGES.map((v, i) => { const n = Math.max(0, ex.completed?.[v.id] || 0), y = 476 + i * 34; return `<g class="map-lane" data-voyage="${v.id}" data-completed="${n}"><text x="200" y="${y + 6}">${v.name}</text><path class="bp-dim" d="M420 ${y}H760"/>${Array.from({ length: 5 }, (_, k) => `<rect class="bp-shape${k < n ? ' bp-lit' : ''}" x="${430 + k * 64}" y="${y - 8}" width="40" height="16"/>`).join('')}</g>`; }).join('');
    const done = D.VOYAGES.reduce((a, v) => a + Math.max(0, ex.completed?.[v.id] || 0), 0);
    return sheet('routemap-blueprint', active ? `远航航线图：${def ? def.name : '远航'}，阶段 ${Math.min(4, stage + 1)}/4` : `远航航线图：港内整备，已完成 ${done} 次远航`,
      `<path class="bp-dim" d="M200 330Q640 90 1080 330"/>${node('data-module="route"', Boolean(active), `<path class="bp-shape map-route" d="M200 330Q640 90 1080 330"/>`)}`
      + homePort(200, 330) + `<text x="200" y="380" text-anchor="middle">归航星港</text>`
      + node('data-module="destination"', Boolean(active) && stage >= 4, `<circle class="bp-shape" cx="${end[0]}" cy="${end[1]}" r="18"/><circle class="bp-lamp" cx="${end[0]}" cy="${end[1]}" r="6"/>`)
      + `<text x="${end[0]}" y="${end[1] + 50}" text-anchor="middle">${def ? def.name : '远方航线'}</text>`
      + waypoints + ship + `<path class="bp-dim" d="M200 440H1080"/>` + lanes,
      '远航航线图', '阶段', active ? `${Math.min(4, stage + 1)}/4` : '整备', '完成', done);
  }
  // 跃迁：轨道图。中间是星核；外圈是本航次积累到跃迁门槛的进度；最近的航次记录排在轨道上。
  function orbitmap(s) {
    const cx = 640, cy = 360, fill = Math.max(0, Math.min(1, (s.run?.dust || 0) / D.PRESTIGE_DUST)), r = 92;
    const end = -Math.PI / 2 + fill * Math.PI * 2, ex = cx + Math.cos(end) * r, ey = cy + Math.sin(end) * r;
    const arc = fill >= 1 ? `<circle class="bp-lamp-line map-charge" cx="${cx}" cy="${cy}" r="${r}"/>` : fill > 0 ? `<path class="bp-lamp-line map-charge" d="M${cx} ${cy - r}A${r} ${r} 0 ${fill > 0.5 ? 1 : 0} 1 ${ex.toFixed(1)} ${ey.toFixed(1)}"/>` : '';
    const orbits = [170, 260, 350, 440].map(rx => `<ellipse class="bp-dim" cx="${cx}" cy="${cy}" rx="${rx}" ry="${Math.round(rx * 0.42)}"/>`).join('');
    const records = (s.records || []).slice(0, 5).map((rec, i) => { const rx = [170, 260, 350, 440, 440][i], a = Math.PI * (0.15 + i * 0.37) + (i === 4 ? Math.PI : 0), x = Math.round(cx + Math.cos(a) * rx), y = Math.round(cy + Math.sin(a) * rx * 0.42); return `<g class="map-record" data-record="${i + 1}"><circle class="bp-shape bp-lit" cx="${x}" cy="${y}" r="9"/><text x="${x + 16}" y="${y + 5}">+${rec.gain}</text></g>`; }).join('');
    const rebirths = Math.max(0, s.rebirths || 0);
    return sheet('orbitmap-blueprint', `星核跃迁轨道图：本航次 ${Math.round(fill * 100)}%，已跃迁 ${rebirths} 次`,
      orbits + `<path class="bp-dim" d="M${cx - 470} ${cy}H${cx + 470}M${cx} ${cy - 210}V${cy + 210}"/><circle class="bp-dim" cx="${cx}" cy="${cy}" r="${r}"/>${arc}`
      + node('data-module="core"', rebirths > 0 || fill >= 1, `<circle class="bp-shape bp-hull" cx="${cx}" cy="${cy}" r="40"/><circle class="bp-shape" cx="${cx}" cy="${cy}" r="22"/><circle class="bp-lamp" cx="${cx}" cy="${cy}" r="8"/>`) + records,
      '星核跃迁 · 轨道', '跃迁', `${rebirths} 次`, '本航次', `${Math.round(fill * 100)}%`);
  }
  // 档案：残骸调查图。一艘断成两截的旧船，每段归档的记忆都是一枚调查标签；下方是十二枚长期荣誉。
  function wreckmap(s) {
    const stories = Object.keys(D.STORIES).length, lore = Math.min(stories, (s.lore || []).length);
    const honors = Math.min(D.HONORS.length, s.continuation?.honors?.claimed?.length || 0);
    const TAG_X = [[300, 400, 500, 600, 700, 890, 980], [350, 450, 550, 650, 730, 910, 990]];
    const tags = Array.from({ length: stories }, (_, i) => { const top = i % 2 === 0, x = TAG_X[top ? 0 : 1][Math.floor(i / 2) % 7] + (i >= 14 ? 20 : 0), y = top ? 210 : 470, hy = top ? 290 : 414; return node(`data-tag="${i + 1}"`, i < lore, `<path class="bp-dim" d="M${x} ${hy}V${top ? y + 12 : y - 12}"/><rect class="bp-shape${i < lore ? ' bp-lit' : ''}" x="${x - 14}" y="${y - 12}" width="28" height="24"/><circle class="bp-lamp" cx="${x}" cy="${y}" r="3"/>`); }).join('');
    const medals = D.HONORS.map((h, i) => node(`data-honor="${h.id}"`, i < honors, `<circle class="bp-shape${i < honors ? ' bp-lit' : ''}" cx="${230 + i * 56}" cy="620" r="14"/><path class="bp-lamp-line" d="M${224 + i * 56} 620l5 5 8-10"/>`)).join('');
    return sheet('wreckmap-blueprint', `残骸调查图：已归档 ${lore}/${stories} 段记忆，长期荣誉 ${honors}/${D.HONORS.length}`,
      `<path class="bp-shape bp-hull" d="M240 352L300 290H760L790 320L770 352L800 384L760 414H300Z"/><path class="bp-dim" d="M300 290V414M400 290V414M520 290V414M640 290V414M300 352H760"/>`
      + node('data-module="stern"', lore >= stories, `<path class="bp-shape bp-hull" d="M840 320L870 290H1010L1060 352L1010 414H870L850 384L830 352Z"/><path class="bp-dim" d="M900 290V414M960 290V414"/>`)
      + `<path class="bp-dim" d="M805 260V444M825 260V444"/>` + tags + `<text x="200" y="580">长期荣誉</text>` + medals,
      '残骸调查 · 陈列', '归档', `${lore}/${stories}`, '荣誉', `${honors}/${D.HONORS.length}`);
  }
  const DRAWN = { home: (s, m) => blueprint(s, m), habitat: (s, m) => habitat(s, m), sector: (s, m, o) => starmap(s, o.plain), bridge: s => routemap(s), jump: s => orbitmap(s), wreck: s => wreckmap(s) };
  function media(kind, s, options = {}) {
    const m = model(s), title = labels[kind], id = ART[kind];
    return `<figure class="world-scene world-scene--${kind}${DRAWN[kind]&&kind!=='home'?' world-scene--drawn':''}" data-scene="${kind}" data-repair="${m.repair}" data-residents="${m.residents}"><div class="art-stage">${DRAWN[kind]?DRAWN[kind](s,m,options):picture(id,Boolean(options.eager),title)+overlay(m,kind)}<div class="scene-performance" aria-hidden="true">${prop("salvage-tug","performing-ship")}<span class="energy-release"></span></div>${kind==="production"?'<svg class="machine-rotor" aria-hidden="true" viewBox="0 0 100 100"><circle cx="50" cy="50" r="30"/><path d="M50 10v80M10 50h80M22 22l56 56M22 78l56-56"/></svg>':""}</div><figcaption><strong>${title}</strong><span>${kind==='home'||kind==='dock'||kind==='production'?`舰队 ${m.fleet.toLocaleString('zh-CN')} 艘 · 修复 ${m.repair}/3`:kind==='sector'?`已归档 ${m.nodes}/9 处坐标`:kind==='habitat'?m.residents?'居民已抵达':'等待船队抵达':kind==='bridge'?m.stage===null?'港内整备':`阶段 ${Math.min(4,m.stage+1)}/4`:kind==='jump'?'永久记录将随你启航':'已确认的航行记录'}</span></figcaption></figure>`;
  }
  return { model, reachable, media, picture, prop, ART, districts, blueprint, habitat, starmap, routemap, orbitmap, wreckmap, portrait, trustObjects };
});
