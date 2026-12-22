(function () {
  "use strict";
  const D = globalThis.SalvageData,
    E = globalThis.SalvageEngine,
    S = globalThis.SalvageStorage,
    V = globalThis.SalvageVisuals,
    M = globalThis.SalvageMotion;
  const $ = (selector) => document.querySelector(selector);
  const escape = (text) =>
    String(text).replace(
      /[&<>"']/g,
      (char) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[char],
    );
  const number = (value) => {
    if (!Number.isFinite(value)) return "—";
    if (value >= 1e15) return value.toExponential(2).replace("+", "");
    if (value < 1000)
      return value.toLocaleString("zh-CN", {
        maximumFractionDigits: value < 10 ? 1 : 0,
      });
    for (const [size, label] of [
      [1e12, "万亿"],
      [1e8, "亿"],
      [1e4, "万"],
      [1e3, "千"],
    ])
      if (value >= size)
        return `${(value / size).toLocaleString("zh-CN", { maximumFractionDigits: 1 })}${label}`;
    return value.toExponential(1);
  };
  const duration = (seconds) =>
    seconds >= 3600
      ? `${Math.floor(seconds / 3600)} 小时 ${Math.floor((seconds % 3600) / 60)} 分`
      : seconds >= 60
        ? `${Math.floor(seconds / 60)} 分 ${Math.ceil(seconds % 60)} 秒`
        : `${Math.ceil(seconds)} 秒`;
  const icon = (name) => {
    const shapes = {
      home: '<path d="m3 11 9-8 9 8v10h-6v-7H9v7H3z"/>',
      fleet: '<path d="m12 2 8 19-8-5-8 5zM12 2v14"/>',
      explore: '<circle cx="12" cy="12" r="9"/><path d="m16 8-3 5-5 3 3-5z"/>',
      jump: '<path d="M20 9a8 8 0 0 0-14-3M4 15a8 8 0 0 0 14 3M6 2v4H2m20 12h-4v4"/><circle cx="12" cy="12" r="3"/>',
      voyage: '<path d="M3 18h18M4 14l4-8h8l4 8zM12 6V2"/>',
      residents: '<circle cx="8" cy="8" r="3"/><circle cx="17" cy="9" r="2"/><path d="M2 22v-5a6 6 0 0 1 12 0v5M16 14a5 5 0 0 1 6 5v3"/>',
      archive: '<path d="M4 3h16v18H4zM8 7h8M8 11h8M8 15h5"/>',
      scan: '<path d="M8 8a6 6 0 0 0 0 8m8-8a6 6 0 0 1 0 8M5 4a11 11 0 0 0 0 16M19 4a11 11 0 0 1 0 16"/><circle cx="12" cy="12" r="2"/>',
    };
    return `<svg aria-hidden="true" viewBox="0 0 24 24">${shapes[name] || shapes.home}</svg>`;
  };
  const action = (name, id = "") =>
    `data-action="${name}" data-id="${id}" data-focus="${name}-${id}"`;
  let storage;
  try {
    storage = window.localStorage;
  } catch (error) {
    storage = {
      getItem() {
        throw error;
      },
      setItem() {
        throw error;
      },
    };
  }
  const loaded = S.load(storage);
  const reading = S.reading(storage);
  document.documentElement.dataset.readingSize = reading.size;
  let state = loaded.state,
    blocked = Boolean(loaded.error),
    persistedText = loaded.source,
    conflicted = false,
    backupWarningShown = false,
    page = "home",
    buyMode = "1",
    signature = "",
    rebuilding = false,
    recentStory = null,
    portBuilt = null,
    projectBuilt = null,
    jumpKeep = null,
    jumpQuote = "",
    chatWith = null,
    heard = null,
    askThanks = null,
    portLit = null,
    lastReturnReport = loaded.report?.seconds >= 60 ? loaded.report : null,
    absence = null,
    toastTimer,
    dialogOrigin,
    wasVisible = !document.hidden,
    lastPaintClock = -1;
  const dialog = $("#dialog");
  let readingTimer;
  function rememberReading() {
    const archive = $("#route-archive");
    if (!archive?.open) return;
    const visible = [...archive.querySelectorAll("[data-read-anchor]")].filter((el) => el.getClientRects().length && el.getBoundingClientRect().top < innerHeight && el.getBoundingClientRect().bottom > 0);
    const anchor = visible.findLast((el) => el.getBoundingClientRect().top <= 160) || visible[0];
    if (!anchor) return;
    reading.anchor = anchor.id;
    reading.offset = Math.min(600, Math.max(-100000, anchor.getBoundingClientRect().top));
    S.saveReading(storage, reading);
  }
  document.addEventListener("toggle", (event) => {
    const el = event.target;
    if (rebuilding || !el.matches?.("#route-archive, #route-archive details[data-details-key]")) return;
    if (el._readingOpen === el.open) return;
    el._readingOpen = el.open;
    reading.open[el.dataset.detailsKey] = el.open;
    if (el.open && el.id) { reading.anchor = el.id; reading.offset = 100; }
    S.saveReading(storage, reading);
  }, true);
  window.addEventListener("scroll", () => {
    clearTimeout(readingTimer);
    readingTimer = setTimeout(rememberReading, 200);
  }, { passive: true });
  function toast(message) {
    $("#toast").dataset.tone = /未能|失败|超过|请/.test(message) ? "warn" : "ok";
    $("#toast").textContent = message;
    $("#toast").classList.add("visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(
      () => $("#toast").classList.remove("visible"),
      3200,
    );
  }
  function save() {
    if (blocked) return false;
    try {
      const result = S.save(storage, state, Date.now(), { expected: persistedText });
      persistedText = JSON.stringify(state);
      $("#save-label").textContent = result.backupError ? "已保存 · 备份未更新" : "自动保存";
      window.SalvageCloud?.saved();
      if (result.backupError && !backupWarningShown) {
        backupWarningShown = true;
        toast("当前进度已保存，但自动备份未能更新。请导出记录留存。");
      }
      return true;
    } catch (error) {
      blocked = true;
      $("#save-label").textContent = "保存未完成";
      toast("本机未能保存进度，请在设置里导出记录。");
      return false;
    }
  }
  function openDialog(title, body) {
    if (!dialog.open) dialogOrigin = document.activeElement;
    dialog.dataset.presentation = /回信|居民来信/.test(title)?"letter":/启航/.test(title)?"jump":title==="归航简报"?"return":"standard";
    $("#dialog-title").textContent = title;
    $("#dialog-body").innerHTML = (/回信|居民来信/.test(title)?V.prop("resident-letter","letter-prop"): /启航/.test(title)?`<div class="confirmation-core">${V.orbitmap(state)}</div>`:"") + body;
    if (!dialog.open) dialog.showModal();
    if(title==="归航简报")M.notice("return","归航简报已送达",true);
  }
  function closeDialog() {
    dialog.close();
  }
  dialog.addEventListener("close", () => {
    // Native close is queued; keep focus chosen after dismissal.
    const active = document.activeElement;
    if (dialog.open || (
      active?.isConnected && active !== document.body &&
      active !== document.documentElement && !dialog.contains(active) &&
      !active.disabled && active.getClientRects().length
    )) return;
    const replacement =
      dialogOrigin?.dataset.focus &&
      document.querySelector(
        `[data-focus="${CSS.escape(dialogOrigin.dataset.focus)}"]`,
      );
    const target = dialogOrigin?.isConnected ? dialogOrigin : replacement;
    if (target && !target.disabled) target.focus({ preventScroll: true });
    else $("#main").focus({ preventScroll: true });
  });
  dialog.addEventListener("keydown", (event) => {
    if (event.key !== "Tab") return;
    const controls = [
      ...dialog.querySelectorAll(
        "button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled),textarea:not(:disabled),summary",
      ),
    ].filter((el) => el.getClientRects().length);
    const first = controls[0],
      last = controls.at(-1);
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  });
  $("#dialog-close").addEventListener("click", closeDialog);
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) {
      const r = dialog.getBoundingClientRect();
      if (
        event.clientX < r.left ||
        event.clientX > r.right ||
        event.clientY < r.top ||
        event.clientY > r.bottom
      )
        closeDialog();
    }
  });
  function downloadText(text, name) {
    const link = document.createElement("a"),
      url = URL.createObjectURL(
        new Blob([text], {
          type: "application/json",
        }),
      );
    link.href = url;
    link.download = `${name}-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast("航线记录已导出。");
  }
  function exportSave() { downloadText(JSON.stringify(state, null, 2), "拾荒航线"); }
  const savedDate = (value) => value ? new Date(value).toLocaleString("zh-CN", { hour12: false }) : "时间未记录";
  const endingName = (id) => D.ENDINGS.find(item => item.id === id)?.title || "未确认";
  function backupPanel() {
    const result = S.backups(storage);
    const names = { auto: "自动备份", manual: "手动备份", restore: "恢复前", reset: "重新启航前", previous: "旧备份" };
    return `<section class="backup-panel" aria-labelledby="backup-heading"><h3 id="backup-heading">航线备份</h3>
      <p>每 5 分钟留存一份，保留最近 3 份自动备份；另保留最近 3 份手动／恢复前备份。仅在本机保存，换设备请导出 JSON 后导入。</p>
      <label for="backup-label">备份备注（可选）</label><div class="backup-create"><input id="backup-label" maxlength="40" placeholder="例如：下一次跃迁前"><button ${action("checkpoint")} ${blocked ? "disabled" : ""}>保存手动备份</button></div>
      ${result.error ? `<p class="save-warning">备份暂不可读取：${escape(result.error)}。请先导出当前记录。</p>` : result.entries.length ? `<ol class="backup-list">${result.entries.map(entry => `<li><div><strong>${escape(entry.label || names[entry.kind] || "备份")}</strong><small>${escape(names[entry.kind])} · ${escape(savedDate(entry.createdAt || entry.summary?.savedAt))}</small><p>${entry.valid ? `第 ${entry.summary.chapter} 章 · 跃迁 ${number(entry.summary.rebirths)} 次 · ${entry.summary.lore.length} 份决定${entry.summary.ending ? ` · ${escape(endingName(entry.summary.ending))}` : ""}` : "暂不能接续，原文仍可导出"}</p></div><div class="backup-actions"><button class="outline" ${action("backup", entry.id)} ${!entry.valid || conflicted ? "disabled" : ""}>预览恢复</button><button class="text-button" ${action("backup-export", entry.id)}>导出原文</button></div></li>`).join("")}</ol>` : '<p class="backup-empty">还没有备份。可先保存一份手动备份，或等待下一次自动保存。</p>'}
      <p><small>轮换会替换同组最旧记录；重要节点请另外导出。自动备份不会替换手动备份，旧版航站存档不参与轮换。</small></p></section>`;
  }
  function settings() {
    openDialog(
      "航站设置",
      `<p>进度保存在这台设备。跃迁不会清除舰装、故事、航站修复和永久能力。</p>${blocked ? '<p class="save-warning">自动保存已暂停。请先导出记录，再恢复备份或重新启航。</p>' : ""}
      ${window.SalvageCloud?.panel() || ""}
      ${window.SalvageCloud?.feedbackPanel() || ""}
      <fieldset class="reading-settings"><legend>场景动态</legend><div>${[["auto","跟随设备"],["off","关闭动态"],["full","完整动态"]].map(([id,label])=>`<button class="outline" ${action("motion-mode",id)} aria-pressed="${M.mode()===id}">${label}</button>`).join("")}</div><p>减少动态偏好始终优先；省流或低性能设备自动降级，不改变生产与航时。</p></fieldset>
      ${window.SalvageMusic?.panel() || ""}
      ${window.SalvageHelper?.panel() || ""}
      <fieldset class="reading-settings"><legend>阅读字号</legend><div>${[["normal", "标准"], ["large", "大字"], ["larger", "特大"]].map(([id, label]) => `<button class="outline" ${action("reading-size", id)} aria-pressed="${reading.size === id}">${label}</button>`).join("")}</div><p>仅改变这台设备的显示，航线进度独立保存。</p></fieldset>
      <div class="settings-links"><button ${action("export")}>导出当前航线</button><button ${action("raw-export")}>导出本机原始记录</button><button ${action("import")} ${conflicted ? "disabled" : ""}>导入记录</button><input id="import-file" type="file" accept=".json,application/json" hidden></div>
      ${backupPanel()}
      ${state.legacyArchive ? "<p>继承的旧航站记录已完整封存在这台设备上，导出本机原始记录时会一并带上。</p>" : ""}
      <div class="settings-links"><button ${action("legacy")}>继承本机旧航站</button><button ${action("reset")}>重新启航</button></div>
      <details class="timing-panel"><summary>本机航线用时</summary><p>前台用时按页面可见的秒数记录；航线用时包含已结算的离线时间。${state.timing.late ? "从本版本接续后开始记录，历史用时不补写。" : "记录从这条新航线启航时开始。"} 记录随导出文件保存。</p><p data-timing-total></p><table><caption>${state.timing.late ? "本版本首次记录" : "首次抵达"}</caption><thead><tr><th scope="col">节点</th><th scope="col">前台用时</th><th scope="col">航线用时</th></tr></thead><tbody>${[
        ["drone", "建造无人机"],
        ["research", "完成研究"],
        ["report", "领取报告"],
        ["prestige", "完成跃迁"],
      ]
        .map(
          ([id, label]) =>
            `<tr><th scope="row">${label}<small data-timing-source="${id}"></small></th><td data-timing-active="${id}"></td><td data-timing-elapsed="${id}"></td></tr>`,
        )
        .join("")}</tbody></table></details>
      ${D.RELEASE_NOTES ? `<details class="release-notes" data-details-key="release-notes"><summary>${escape(D.RELEASE_NOTES.version)} 更新内容 · ${escape(D.RELEASE_NOTES.title)}</summary><ul>${D.RELEASE_NOTES.items.map((item) => `<li>${escape(item)}</li>`).join("")}</ul></details>` : ""}
      <p><small>星骸归航 · 拾荒航线 ${D.GAME_VERSION} · 离线结算最多 ${D.OFFLINE_SECONDS / 3600} 小时。故事选择不会自动代选。</small></p>`,
    );
    updateNumbers();
    window.SalvageMusic?.render();
    window.SalvageCloud?.render();
  }
  $("#settings-button").addEventListener("click", settings);
  function navigate(target, focusId) {
    // Keep a dedicated scene when it already owns the requested real control.
    // Older explore callers retain the original aggregate route and focus IDs.
    if (target === "explore" && ["voyage", "residents", "archive"].includes(page) &&
      focusId && $("#main").contains(document.getElementById(focusId))) target = page;
    if (!V.reachable(state, target)) return;
    if (target !== "explore") portBuilt = projectBuilt = null;
    page = target;
    stageMode = desktopStage;
    exploreFocus = target === "explore" ? focusId || null : null;
    signature = "";
    render();
    $("#main").focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: "instant" });
    if (focusId) {
      const destination = document.getElementById(focusId);
      const panel = destination?.closest("[data-explore-panel]");
      if (panel?.hidden) showExploreTab(panel.dataset.explorePanel);
      if (destination?.matches("details")) destination.open = true;
      for (
        let parent = destination?.parentElement;
        parent;
        parent = parent.parentElement
      )
        if (parent.matches("details")) parent.open = true;
      if (destination && !destination.matches("button, input, select, summary, a, [tabindex]")) destination.tabIndex = -1;
      destination?.focus({ preventScroll: true });
      destination?.scrollIntoView({ block: "center", behavior: "instant" });
    }
  }
  // 星港闲谈：打开页面时记下每人当下那句话，之后台词变了才提示「有新话」。
  function chatterPeople() {
    const people = E.portChatter(state);
    if (!heard) heard = Object.fromEntries(people.map((p) => [p.id, p.line.id]));
    const open = people.find((p) => p.id === chatWith);
    if (open) heard[open.id] = open.line.id;
    return people.map((p) => ({ ...p, fresh: heard[p.id] !== p.line.id }));
  }
  function chatterFigures() {
    return chatterPeople().map((p) => {
      const at = D.PORT_REGIONS.find((r) => r.id === p.node);
      const lit = E.trustLamp(state, p.id);
      const lamp = E.residentTrust(state, p.id) ? `<g class="atlas-trust-lamp${lit ? " is-lit" : ""}" transform="translate(${at.x + 56} ${at.y - 36}) scale(1.3)" data-trust-lamp="${p.id}" data-lit="${lit}" aria-hidden="true"><path d="M0 20V2M-5 20h10M-4 2h8"/><circle cy="-4" r="5"/></g>` : "";
      return `<g class="atlas-resident${p.fresh ? " has-news" : ""}${p.id === chatWith ? " is-open" : ""}" transform="translate(${at.x + 34} ${at.y - 30})" data-resident-figure="${p.id}" aria-hidden="true"><circle r="7"/><path d="M-6 15a6 6 0 0 1 12 0"/></g>${lamp}`;
    }).join("");
  }
  function chatterSection() {
    const people = chatterPeople();
    if (!people.length) return "";
    const open = people.find((p) => p.id === chatWith);
    const ready = people.find((p) => E.residentAsk(state, p.id)?.state === "ready");
    const note = (p) => p === ready ? "请求已办成" : p.fresh ? "有新话" : p.role;
    return `<div class="port-chatter" id="port-chatter" tabindex="-1"><h3>在港的人</h3><div class="chatter-people">${people.map((p) => `<button class="chatter-person${p.fresh || p === ready ? " has-news" : ""}" ${action("chat", p.id)} aria-pressed="${p.id === chatWith}" data-resident="${p.id}"><strong>${p.name}</strong><small>${note(p)}</small></button>`).join("")}</div>${open ? `<blockquote class="chatter-line" role="status" data-line="${open.id}-${open.line.id}">${V.portrait(open.id)}<small>${open.name} · ${open.role}</small><p>「${askThanks?.person === open.id ? askThanks.text : open.line.text}」</p></blockquote>${chatterTrust(open)}${chatterAsk(open)}` : ""}</div>`;
  }
  // 信任进度：办完一件请求升一级，并收到一封来信。刚收到的那封自动展开。
  // 局部更新会保留 details 原有的展开状态，所以新信换一个 class，让它作为新节点插入并展开。
  function chatterTrust(person) {
    const trust = E.residentTrust(state, person.id);
    if (!trust) return "";
    const pips = Array.from({ length: trust.total }, (_, i) => `<span class="trust-pip${i < trust.level ? " is-on" : ""}"></span>`).join("");
    const hint = trust.level < trust.total ? `再办成一件请求，${person.name}会写信给你` : `${person.name}把你当成了自己人，星港图上的港灯为你亮着`;
    const fresh = askThanks?.person === person.id && askThanks.letter;
    const letters = trust.letters.length ? `<details class="chatter-letters${fresh ? " is-fresh" : ""}"${fresh ? " open" : ""}><summary>${person.name}的来信 · ${trust.letters.length} 封</summary>${trust.letters.map((l) => `<article data-letter="${person.id}-${l.level}"><h4>${l.title}</h4><p>${l.text}</p></article>`).join("")}</details>` : "";
    return `<div class="chatter-trust" data-trust="${trust.level}"><span>信任</span><span class="trust-pips" role="img" aria-label="信任 ${trust.level} / ${trust.total}">${pips}</span><small>${hint}</small></div>${letters}`;
  }
  // 居民页的人物栏：只列已经在港的人。立绘旁边是信任物件，收到一封信点亮一件。
  function residentRoster() {
    const people = E.portChatter(state);
    if (!people.length) return "";
    return `<section class="resident-roster" id="resident-roster" tabindex="-1" aria-label="在港的人"><h2>在港的人</h2><div class="roster-cards">${people.map((p) => { const trust = E.residentTrust(state, p.id); return `<article class="roster-card" data-resident-card="${p.id}">${V.portrait(p.id, p.name)}<div><h3>${p.name}</h3><small>${p.role}</small>${trust ? `${V.trustObjects(p.id, trust.letters)}<small class="roster-trust">信任 ${trust.level} / ${trust.total}${trust.level ? ` · 最近的信：${trust.letters[trust.letters.length - 1].title}` : ""}${E.trustLamp(state, p.id) ? " · 港灯已亮" : ""}</small>` : ""}<p class="letter-text">「${p.line.text}」</p></div></article>`; }).join("")}</div></section>`;
  }
  // 小请求：接下、看进度、交付或放下，都在对话框下面完成。
  function chatterAsk(person) {
    const ask = E.residentAsk(state, person.id);
    if (!ask) return "";
    const count = `<small>${person.name}的请求 · ${Math.min(ask.done + 1, ask.total)} / ${ask.total}</small>`;
    if (ask.state === "done") return `<div class="chatter-ask is-done" data-ask-state="done"><small>${person.name}的请求 · ${ask.total} / ${ask.total}</small><p>${person.name}托的事都办完了。</p></div>`;
    const body = `${count}<p>${ask.text}</p>`;
    const reward = `回礼 ${ask.reward} 份样本`;
    if (ask.state === "offer") return `<div class="chatter-ask" data-ask-state="offer">${body}<p class="ask-terms">需要${ask.label} ${ask.need} 次，从接下以后算起 · ${reward}</p><button class="primary" ${action("ask-accept", person.id)}>接下</button></div>`;
    if (ask.state === "busy") {
      const other = E.portChatter(state).find((p) => p.id === ask.busyWith);
      return `<div class="chatter-ask" data-ask-state="busy">${body}<p class="ask-terms">一次只接一件。先办完${other ? other.name : "手上"}托的事，或者把它放下。</p></div>`;
    }
    const progress = meter(ask.label, ask.progress, ask.need, ask.kind === "jump" ? "去跃迁页完成一次跃迁" : "去探索页领取成功的探索报告");
    if (ask.state === "ready") return `<div class="chatter-ask is-ready" data-ask-state="ready">${body}${progress}<button class="primary" ${action("ask-claim", person.id)}>交给${person.name} · 收下 ${ask.reward} 份样本</button></div>`;
    return `<div class="chatter-ask" data-ask-state="active">${body}${progress}<button ${action("ask-drop", person.id)}>放下这件事</button></div>`;
  }
  function starportOverview() {
    if (!state.starport) return "";
    const focus = D.PORT_FOCUSES.find((p) => p.id === state.council.priority);
    const facilities = E.portFacilities(state), nodes = facilities.filter(n => n.kind === "core"), activity = E.portActivity(state);
    // The region a repair just lit plays its light-up once, the next time this map is drawn.
    if (portLit && portLit.drawnAt && Date.now() - portLit.drawnAt > 6000) portLit = null;
    if (portLit) portLit.drawnAt ||= Date.now();
    const lit = portLit ? portLit.id : null;
    const fresh = (id) => (id === lit ? " is-new" : "");
    return `<section class="starport-overview" id="starport-overview" tabindex="-1" aria-label="星港总览"><div class="section-title"><h2>归航星港</h2><span>${state.epilogue.ending ? "居民开始新的日常" : `已接回 ${state.rescue.completed.length} / 3 支救援船队`}</span></div><div class="port-atlas${fresh("atlas")}" data-port-focus="${focus?.id || "none"}"><svg viewBox="0 0 600 ${state.epilogue.ending ? 420 : 310}" role="group" aria-label="星港建设示意图，亮起的节点表示已完成建设"><path class="atlas-orbit" d="M110 68 300 160 490 68M110 250 300 160 490 250"/>${nodes.map((n) => `<g transform="translate(${n.x} ${n.y})" class="atlas-node ${n.live ? "is-built" : ""}${fresh(n.id)}" data-port-node="${n.id}" data-built="${n.live}" ${action("port-region", n.id)} role="button" tabindex="0" aria-label="${n.name} · ${n.status}"><title>${n.name} · ${n.status}</title><rect class="map-hit-area" x="-56" y="-56" width="112" height="112" rx="56" style="fill:transparent;stroke:none"/><circle r="42"/><path d="${n.shape}"/></g>`).join("")}${facilities.filter(n => n.kind !== "core").map(n => `<g class="atlas-extension ${n.live ? "is-built" : ""}${fresh(n.id)}" transform="translate(${n.x} ${n.y})" data-facility="${n.id}" data-built="${n.live}" ${action("port-region", n.id)} role="button" tabindex="0" aria-label="${n.name} · ${n.status}"><title>${n.name} · ${n.status}</title><rect class="map-hit-area" x="-56" y="-56" width="112" height="112" rx="56" style="fill:transparent;stroke:none"/><circle r="22"/><path d="${n.shape}"/>${n.kind === "longterm" ? `<text y="36" text-anchor="middle" class="atlas-level">${n.level}/3</text>` : ""}</g>`).join("")}${activity.firstConvoy ? '<g class="atlas-regular-arrival" aria-label="第三章第一支船队已抵达"><path d="M239 235l8-12 8 12-8-3z"/></g>' : ""}${activity.residents ? '<g class="atlas-residents" aria-label="已抵达居民的共同值班"><circle cx="280" cy="191" r="3"/><circle cx="290" cy="195" r="3"/><path d="M280 196v7M290 200v7"/></g>' : ""}${chatterFigures()}<g class="atlas-arrivals" aria-hidden="true">${state.rescue.completed.map((_, i) => `<path d="M${268 + i * 32} 235l8-12 8 12-8-3z"/>`).join("")}</g></svg><div class="atlas-caption"><strong>${focus ? focus.name : "第一束光已接通"}</strong><p>${focus ? focus.id === "reception" ? "轮班接待区与候泊联络围绕中枢展开。" : focus.id === "ecology" ? "两港种植记录在育种舱汇合，灯光按植物需要轮换。" : "每一段航路与交接记录都能找到来源。" : "每一次修复和建设，都会在这张图上留下变化。"}</p></div></div>${chatterSection()}<div class="atlas-legend">${nodes.map((n) => `<button class="text-button" ${action("nav", "explore")} data-goal-focus="${n.live || n.id === "hub" ? n.target : "route-archive"}"><span class="atlas-dot ${n.live ? "is-built" : ""}"></span>${n.name}<small>${n.status || (n.live ? "已建成" : "待建设")}</small></button>`).join("")}</div><div class="facility-controls">${facilities.map(n => `<button class="text-button" ${action("port-region", n.id)}>查看${n.name}状态</button>`).join("")}</div><p class="port-activity">${activity.transport} · 已到港船队 ${Number(activity.firstConvoy) + activity.rescued} 支</p>${state.epilogue.ending ? `<button class="outline" ${action("nav", "explore")} data-goal-focus="resident-requests">看看居民的新委托</button>` : ""}</section>`;
  }
  function showPortRegion(id) {
    const region = E.portFacilities(state).find(n => n.id === id);
    if (!region) return;
    const goal = E.nextGoal(state);
    openDialog(`${region.name} · ${region.status}`, `<p>${escape(region.benefit)}</p><p>已完成建设：${region.live ? escape(region.name) : "本区域尚未完工"}</p><p>对应剧情：${region.record ? escape(region.record.title) : "尚无可归档的已完成记录"}</p><p>下一项可达工作：${escape(goal.title)}。${escape(goal.detail)}</p><div class="dialog-actions"><button ${action("region-go", region.target)}>查看对应工程</button>${region.record ? `<button ${action("region-go", `read-archive-scene-${region.record.id}`)}>重读剧情记录</button>` : ""}<button class="primary" ${action("region-next")}>${goal.label}</button></div>`);
  }
  document.addEventListener("keydown", event => {
    const region = event.target.closest?.('g[data-action="port-region"], g[data-action="sector-select"]');
    if (region && ["Enter", " "].includes(event.key)) { event.preventDefault(); if(region.dataset.action === "sector-select") { E.setSurveyPriority(state,region.dataset.id); save(); render(); } else showPortRegion(region.dataset.id); }
  });
  function quote(id) {
    return E.purchasePreview(
      state,
      id,
      buyMode === "max" ? "max" : Number(buyMode),
    );
  }
  function showReturn(report = lastReturnReport) {
    if (!report) return;
    lastReturnReport = report;
    const pending = state.result;
    const signed = (value) =>
      `${value > 0 ? "+" : value < 0 ? "−" : ""}${number(Math.abs(value))}`;
    const changes = [
      ...(report.continuationChanges || []),
      ...(report.harborChanges || []),
      ...report.buildings.map(
        (b) =>
          `${D.BUILDINGS.find((item) => item.id === b.id).name} +${b.count} 艘`,
      ),
      ...report.research.map(
        (id) => `完成研究：${D.RESEARCH.find((r) => r.id === id).name}`,
      ),
      ...report.modules.map(
        (m) =>
          `${D.MODULES.find((item) => item.id === m.id).name}升至 ${m.level} 级`,
      ),
    ];
    const storyLines = E.returnStory(state, report);
    openDialog(
      "归航简报",
      `${storyLines.length ? `<div class="return-story">${storyLines.map((line) => `<p>${escape(line.replace("{time}", duration(report.seconds)))}</p>`).join("")}</div>` : ""}
      ${storyLines.length ? "" : `<p class="return-meta">离开期间，航站运行了 ${duration(report.seconds)}${report.capped ? "（已达到 8 小时结算上限）" : ""}。</p>`}
      <dl class="return-totals"><div><dt>生产与回收收入</dt><dd>${number(report.dust)} 星尘</dd></div><div><dt>自动建造与研究支出</dt><dd>${number(report.spentDust)} 星尘</dd></div><div><dt>星尘净变化</dt><dd>${signed(report.netDust)} 星尘</dd></div></dl>
      <p>样本 ${signed(report.samples)} 份 · 探索归航 ${report.missionsCompleted} 次 · 自动领取 ${report.reportsClaimed} 次</p>
      ${changes.length ? `<ul class="return-changes">${changes.map((text) => `<li>${text}</li>`).join("")}</ul>` : "<p>舰队按原配置持续运行。</p>"}
      ${pending?.story ? `<p class="return-pending">「${D.STORIES[pending.story].title}」等待你的选择。</p>` : pending ? '<p class="return-pending">一份归航报告等待领取。</p>' : ""}
      <div class="return-ready"><h3>现在可以安排</h3>${E.arrivalTasks(state).map(text => `<p>${escape(text)}</p>`).join("") || "<p>所有已完成内容均已入库。</p>"}<p>推荐：${escape(E.nextGoal(state).title)}</p></div>
      <div class="dialog-actions"><button ${action("cancel")}>留在航站</button><button class="primary" ${action("return-next")}>${state.result ? "处理归航报告" : "查看下一个目标"}</button></div>`,
    );
    signature = "";
    render();
  }
  function addAbsence(report) {
    if (!absence) return;
    for (const key of [
      "seconds",
      "dust",
      "spentDust",
      "missionsCompleted",
      "reportsClaimed",
    ])
      absence.totals[key] += report[key] || 0;
    absence.totals.capped ||= report.capped;
  }
  function tutorialFeedback() {
    const guide = E.onboarding(state);
    return guide ? `<p class="guide-feedback">启航 ${guide.completed} / ${guide.total} · ${guide.feedback}</p>` : "";
  }
  function currentGoal() {
    const g = E.nextGoal(state);
    return `<aside class="current-goal" aria-label="当前主要目标"><div><small>当前目标</small><strong>${g.title}</strong><p data-goal-detail>${g.detail}</p><small data-goal-eta></small></div><button class="outline" ${action("current-goal")}>${g.label}</button></aside>`;
  }
  function harborHome() {
    if (!state.epilogue.ending) return "";
    const h = state.management;
    return `<section class="harbor-home"><h2>星港的这一班</h2><p>已交付 ${h.stats.deliveries} 份需求 · 长期工程 ${Object.values(h.projects).reduce((a, b) => a + b, 0)} / 15 期 · 回信 ${h.collections.length} / 12</p>${h.history.slice(0, 3).map(r => `<p>${D.HARBOR_NEEDS.find(n => n.id === r.id).name}已完成，回信已归档。</p>`).join("") || "<p>居民值班组已经准备好下一轮需求，三个结局均可接续。</p>"}${(w => w ? `<p class="ship-home">${escape(w.name)}已经靠港，停在泊位上等你接待。</p><button class="outline" ${action("nav", "explore")} data-goal-focus="harbor-ships">去接待${escape(w.name)}</button>` : "")(E.harborShips(state)?.waiting)}${(t => t?.waiting ? `<p class="ship-home">潮汐回来了：${escape(t.waiting.name)}。</p><button class="outline" ${action("nav", "explore")} data-goal-focus="harbor-tides">去看${escape(t.waiting.name)}</button>` : t?.active?.ready ? `<p class="ship-home">${escape(t.active.name)}过去了，可以记进潮汐志。</p><button class="outline" ${action("nav", "explore")} data-goal-focus="harbor-tides">去记进潮汐志</button>` : "")(E.harborTides(state))}${(r => r ? `<p class="ship-home">常客${escape(r.name)}靠港了，停在泊位上等你接待。</p><button class="outline" ${action("nav", "explore")} data-goal-focus="harbor-regulars">去接待${escape(r.name)}</button>` : "")(E.harborRegulars(state)?.waiting)}<button class="outline" ${action("nav", "explore")} data-goal-focus="harbor-management">规划港务与查看近期变化</button><button class="outline" ${action("nav","explore")} data-goal-focus="long-voyages">编排长期远航与查看收藏</button></section>`;
  }
  function home() {
    const goal = E.nextGoal(state),
      recent = state.journal.slice(0, 3),
      spots = stageSpots();
    const banner = lastReturnReport ? `<section class="return-banner"><div><strong>上次归航简报</strong><p>${duration(lastReturnReport.seconds)} · 探索归航 ${lastReturnReport.missionsCompleted} 次</p></div><button class="outline" ${action("return-report")}>查看简报</button></section>` : "";
    return `<div class="home-layout"><section class="scene" aria-label="归航航站"><div class="scene-heading"><h1>废船航站</h1><p>扫描信标换星尘，再用星尘修船、造船。</p></div><div class="stage-sheet">${V.media("home",state,{eager:true})}${spots.pins}</div>${spots.legend}
      <button class="beacon-button" ${action("beacon")} ${state.beacon.expiresAt ? "" : "hidden"}>捕获金色信标<small>剩余 <span data-beacon-seconds>15</span> 秒</small></button>
      <div class="scan-area"><button id="scan-control" class="primary scan-button" ${action("scan")}>${icon("scan")}扫描信标 <strong>+<span data-scan-value>2</span> 星尘</strong></button><p>无人机启动后，离线也会继续生产。</p></div></section>
      <div class="home-side">${banner}<aside class="goal-rail"><h2 class="rail-heading">下一个目标</h2>${tutorialFeedback()}<h2 id="next-goal-title">${goal.title}</h2><p data-goal-detail>${goal.detail}</p><p class="goal-eta" data-goal-eta></p><div class="goal-meter"><div><strong data-goal-value>0</strong> / <span>${number(goal.target)}</span></div><div class="progress" role="progressbar" aria-label="下一个目标进度" aria-valuemin="0" aria-valuemax="100" data-goal-progress><span></span></div></div><button class="outline" ${action("nav", goal.action)} data-goal-focus="${goal.focus || ""}">${E.actionCenter(state).primaryRepresented?"查看完整条款与进度":goal.label}</button>
      ${annalsCard()}${driftCard()}<div class="journal"><h3>航站日志</h3>${recent.length ? `<p>${escape(recent[0].text)}</p>${recent.length > 1 ? `<details data-details-key="home-journal"><summary>更早 ${recent.length - 1} 条</summary>${recent.slice(1).map((r) => `<p>${escape(r.text)}</p>`).join("")}</details>` : ""}` : "<p>航站仍在沉默中，但远处的星光从未熄灭。</p><p>每一块漂泊的残骸，都能让航线再向前延伸一点。</p>"}</div></aside>
      ${harborTerminal()}${state.buildings.drone ? `<div class="quick-row"><h3>拾荒无人机</h3><span>${state.buildings.drone} 艘</span><span>基础每艘 +0.8 星尘/秒</span><button class="outline" ${action("buy", "drone")} data-buy-id="drone"></button></div>` : ""}${state.discoveries>=3?`<p><button class="outline" ${action("nav","explore")} data-goal-focus="sector-atlas">查看星区图谱 · ${state.atlas.nodes.length}/9</button></p>`:""}${readyActions()}${starportOverview()}${homeMore()}${sceneRecord(E.storyScene(state, "awakening"), "home-awakening")}</div></div>`;
  }
  // 电脑端一屏布局：左侧固定画面（带入口热点），右侧内容自行滚动。手机与平板保持原样。
  const STAGE_MQ = typeof matchMedia === "function" ? matchMedia("(min-width: 1101px) and (min-height: 640px)") : null;
  let desktopStage = Boolean(STAGE_MQ && STAGE_MQ.matches);
  // 当前页面采用的布局：只在换页时更新，定时刷新不会改变页面结构。
  let stageMode = desktopStage;
  // 跨越断点时不重绘（重绘会替换正在操作的元素）；下一次换页时才采用新布局，期间由 CSS 保持旧结构可用。
  if (STAGE_MQ && STAGE_MQ.addEventListener) STAGE_MQ.addEventListener("change", (event) => { desktopStage = event.matches; });
  // 画面入口：图上只放编号小圆点（不压住图纸），名称和状态写在图下的图例里。
  // 每项：[操作属性, 名称, 状态, x%, y%, 需要处理]。图例是键盘入口；图上的圆点只给鼠标用，不重复进入读屏与 Tab 顺序。
  function stageParts(items, label) {
    if (!items.length) return { pins: "", legend: "" };
    const pins = items.map(([attrs, title, status, x, y, hot], i) => `<button type="button" class="stage-spot${hot ? " is-hot" : ""}" style="--x:${x};--y:${y}" data-i="${i + 1}" tabindex="-1" aria-hidden="true" title="${escape(title)} · ${escape(status)}" ${attrs.replace('data-focus="', 'data-focus="pin-')}><span class="spot-pin">${i + 1}</span></button>`).join("");
    const legend = items.map(([attrs, title, status, , , hot], i) => `<li><button type="button" class="stage-key${hot ? " is-hot" : ""}" data-i="${i + 1}" ${attrs}><span class="key-no" aria-hidden="true">${i + 1}</span><strong>${title}</strong><small>${status}</small></button></li>`).join("");
    return { pins, legend: `<ol class="stage-legend" aria-label="${label}">${legend}</ol>` };
  }
  function staged(cls, kind, spots, body) {
    if (!stageMode) return `<div class="page ${cls}">${body}</div>`;
    const list = spots.filter(([target]) => body.includes(target.startsWith("tab:") ? `id="explore-tab-${target.slice(4)}"` : `id="${target}"`));
    const parts = stageParts(list.map(([target, title, status, x, y, hot]) => [target.startsWith("tab:") ? action("explore-tab", target.slice(4)) : action("spot-focus", target), title, status, x, y, hot]), "画面入口");
    return `<div class="page ${cls} has-stage"><div class="page-stage"><div class="stage-sheet">${V.media(kind, state, { eager: true })}${list.length ? `<div class="stage-spots" style="--ratio:${16 / 9}" aria-hidden="true">${parts.pins}</div>` : ""}</div>${parts.legend}</div><div class="page-side">${body}</div></div>`;
  }
  function focusSection(id) {
    const el = document.getElementById(id);
    if (!el) return;
    const panel = el.closest("[data-explore-panel]");
    if (panel && panel.hidden) showExploreTab(panel.dataset.explorePanel);
    if (el.tagName === "DETAILS") el.open = true;
    el.scrollIntoView({ block: "start", behavior: document.documentElement.dataset.motion === "on" ? "smooth" : "auto" });
    if (el.hasAttribute("tabindex")) el.focus({ preventScroll: true });
    M.flag(el, "data-spot-flash", "true", 1600);
  }
  // 航站画面上的热点：把可点的入口放在图片里对应的位置（电脑端显示，手机端由港务终端承担）。
  // 航站首屏的入口热点：落在星港剖面图（16:9，整张放进画面）对应的舱段上。
  const STAGE_SPOTS = {
    blueprint: { ar: "16 / 9", ratio: 16 / 9, spots: { fleet: [20, 40], explore: [66, 36], voyage: [84, 19], residents: [55, 76], works: [46, 63], archive: [30, 80], jump: [18, 21] } },
  };
  function stageSpots() {
    const can = (p) => V.reachable(state, p);
    const art = STAGE_SPOTS.blueprint;
    const mission = state.mission && D.MISSIONS.find((m) => m.id === state.mission.id);
    const requests = can("residents") ? (E.residentRequests(state) || []).length : 0;
    const gain = can("jump") ? E.prestigeGain(state) : 0;
    const list = [
      can("fleet") && ["fleet", "fleet", "", "舰队", `+${number(E.productionRate(state))} 星尘/秒`, false],
      can("explore") && ["explore", "explore", state.result ? "report" : mission ? "active-mission" : "", "探索调度", state.result ? "回报待领" : mission ? `${mission.name} · 探索中` : "待派遣", Boolean(state.result)],
      can("voyage") && ["voyage", "voyage", "", "长期远航", "查看航程", false],
      can("residents") && ["residents", "residents", requests ? "resident-requests" : "", "居民", requests ? `${requests} 项委托待处理` : "暂无新委托", requests > 0],
      can("explore") && state.starport >= D.PORT.length && ["works", "explore", "harbor-management", "星港建造", "扩建与维护", false],
      can("explore") && state.starport < D.PORT.length && ["works", "explore", "port-panel", "修复星港", `港区 ${state.starport}/${D.PORT.length}`, false],
      can("archive") && ["archive", "archive", "", "航线档案", "人物与航线记录", false],
      can("jump") && ["jump", "jump", "", "跃迁", gain > 0 ? `可得 ${number(gain)} 星核` : "积累中", gain > 0],
    ].filter(Boolean);
    // 与港务终端一致：新档只保留最少的入口，至少解锁两个区域后才在画面上放热点。
    if (list.length < 2) return { pins: "", legend: "" };
    const parts = stageParts(list.map(([key, page, focus, title, status, hot]) => { const [x, y] = art.spots[key]; return [action("spot", page) + (focus ? ` data-terminal-focus="${focus}"` : ""), title, status, x, y, hot]; }), "星港入口");
    return { pins: `<div class="stage-spots" data-art="blueprint" style="--ar:${art.ar};--ratio:${art.ratio}" aria-hidden="true">${parts.pins}</div>`, legend: parts.legend };
  }
  // 港务终端：航站首页的总览台。只读状态、只负责跳转，不改规则。
  function harborTerminal() {
    const can = (p) => V.reachable(state, p);
    const pages = ["fleet", "explore", "voyage", "residents", "archive", "jump"].filter(can);
    if (pages.length < 2) return "";
    const ratio = (a, b) => (b ? Math.min(1, a / b) : 0);
    const parts = [ratio(state.starport, D.PORT.length), ratio(state.chapter.length, D.PROJECTS.length), ratio(state.atlas.nodes.length, 9), ratio(state.continuation.reviews.earned.length, D.REVIEWS.length), ratio(state.continuation.honors.claimed.length, D.HONORS.length)];
    const percent = Math.floor((parts.reduce((a, b) => a + b, 0) / parts.length) * 100);
    const go = (page, focus) => `${action("terminal", page)}${focus ? ` data-terminal-focus="${focus}"` : ""}`;
    const mission = state.mission && D.MISSIONS.find((m) => m.id === state.mission.id);
    const survey = state.result ? ["回报待领", "探索船已归航，等待清点。", true] : mission ? [`${mission.name} · 探索中`, `剩余 <span data-terminal-mission-time>${duration(Math.max(0, state.mission.end - state.clock))}</span>`, false] : ["待派遣", `已发现 ${state.discoveries} 处残骸，航线等待安排。`, false];
    const atlas = Array.from({ length: 9 }, (_, i) => `<i class="${i < state.atlas.nodes.length ? "on" : ""}"></i>`).join("");
    const counts = D.BUILDINGS.map((b) => [b.name, state.buildings[b.id] || 0]);
    const top = Math.max(1, ...counts.map(([, n]) => n));
    const bars = counts.map(([name, n], i) => `<span title="${name} ${n} 艘" style="--h:${Math.max(6, Math.round((n / top) * 100))}%;--d:${(0.9 + i * 0.23).toFixed(2)}s"></span>`).join("");
    const requests = can("residents") ? (E.residentRequests(state) || []).length : 0;
    const gain = can("jump") ? E.prestigeGain(state) : 0;
    const card = (cls, page, focus, zh, en, body, glyph, hot) => `<button type="button" class="terminal-card ${cls}${hot ? " is-hot" : ""}" ${go(page, focus)}><span class="terminal-glyph" aria-hidden="true">${glyph}</span><span class="terminal-title"><strong>${zh}</strong><small lang="en">${en}</small></span>${body}</button>`;
    const g = {
      survey: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 3v4M12 17v4M3 12h4M17 12h4"/><circle cx="12" cy="12" r="2"/></svg>`,
      fleet: `<svg viewBox="0 0 24 24"><path d="M3 15l9-10 9 10-9 4z"/><path d="M12 5v14"/></svg>`,
      residents: `<svg viewBox="0 0 24 24"><circle cx="8" cy="9" r="3"/><circle cx="16" cy="9" r="3"/><path d="M3 20c1-4 9-4 10 0M11 20c1-4 9-4 10 0"/></svg>`,
      voyage: `<svg viewBox="0 0 24 24"><path d="M4 18c4-8 12-12 16-12"/><circle cx="20" cy="6" r="2"/><path d="M4 18h6"/></svg>`,
      port: `<svg viewBox="0 0 24 24"><path d="M4 20V9l8-5 8 5v11"/><path d="M9 20v-6h6v6"/></svg>`,
      archive: `<svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16"/><path d="M8 9h8M8 13h8M8 17h5"/></svg>`,
      jump: `<svg viewBox="0 0 24 24"><path d="M12 3l3 6 6 1-4.5 4 1 6-5.5-3-5.5 3 1-6L3 10l6-1z"/></svg>`,
    };
    const lower = [
      can("explore") && state.starport >= D.PORT.length ? card("terminal-strip", "explore", "harbor-management", "星港建造", "Harbor works", "", g.port, false) : "",
      can("archive") ? card("terminal-strip", "archive", "", "航线档案", "Route archive", "", g.archive, false) : "",
      can("jump") ? card("terminal-strip", "jump", "", "跃迁", "Jump", gain > 0 ? `<em>可得 ${number(gain)} 星核</em>` : "", g.jump, gain > 0) : "",
    ].filter(Boolean);
    const ticker = [`星尘 ${number(state.dust)}`, `${number(E.productionRate(state))}/秒`, `样本 ${number(state.samples)}`, `发现 ${state.discoveries}`, `设施 ${counts.reduce((a, [, n]) => a + n, 0)}`];
    return `<section class="harbor-terminal" aria-labelledby="terminal-title">
      <h2 id="terminal-title" class="visually-hidden">港务终端</h2>
      <div class="terminal-dial" role="img" aria-label="归航进度 ${percent}%">
        <svg class="dial-ring" viewBox="0 0 120 120" aria-hidden="true"><circle class="dial-track" cx="60" cy="60" r="50"/><circle class="dial-fill" cx="60" cy="60" r="50" pathLength="100" style="--p:${percent}"/><path class="dial-ticks" d="M60 4v6M60 110v6M4 60h6M110 60h6"/></svg>
        <div class="dial-core" aria-hidden="true"><b style="--n:${percent}">${percent}</b><small>%</small></div>
        <span class="dial-arc-label" aria-hidden="true">归航进度</span>
        <div class="dial-tags" aria-hidden="true"><span>港区 ${Math.min(state.starport, D.PORT.length)}/${D.PORT.length}</span><span>主线 ${Math.min(state.chapter.length, D.PROJECTS.length)}/${D.PROJECTS.length}</span></div>
      </div>
      ${can("explore") ? card("terminal-feature", "explore", state.result ? "report" : mission ? "active-mission" : "", "探索调度", "Survey dispatch", `<span class="terminal-status"><b>${survey[0]}</b><span>${survey[1]}</span></span>${mission && !state.result ? `<span class="terminal-radar" aria-hidden="true"><i></i></span>` : `<span class="terminal-atlas" aria-label="星区图谱 ${state.atlas.nodes.length}/9">${atlas}</span>`}`, g.survey, survey[2]) : ""}
      <div class="terminal-grid">
        ${card("terminal-tile", "fleet", "", "舰队", "Fleet", `<span class="terminal-bars" aria-hidden="true">${bars}</span><span class="terminal-metric">+${number(E.productionRate(state))}<small>星尘/秒</small></span>`, g.fleet, false)}
        ${can("residents") ? card("terminal-tile", "residents", requests ? "resident-requests" : "", "居民", "Residents", `${requests ? `<span class="terminal-badge" aria-hidden="true">${requests}</span>` : ""}<span class="terminal-metric">${requests ? `${requests}<small>项委托待处理</small>` : "<small>暂无新委托</small>"}</span>`, g.residents, requests > 0) : ""}
        ${can("voyage") ? card("terminal-tile", "voyage", "", "长期远航", "Long voyage", `<span class="terminal-metric"><small>查看航程与补给</small></span>`, g.voyage, false) : ""}
        ${lower.join("")}
      </div>
      <p class="terminal-ticker" aria-hidden="true">${ticker.map((t) => `<span>${t}</span>`).join("")}</p>
    </section>`;
  }
  function routePanel() {
    const route = D.ROUTES.find((r) => r.id === state.run.route);
    if (state.run.routeChosen)
      return `<details class="route-active" data-details-key="active-route"><summary>${route.name} · ${route.subtitle}</summary><p>${route.detail} 跃迁后可以重选。</p></details>`;
    if (!state.buildings.drone) return "";
    return `<div class="section-title"><h2>这一航次，向哪里去？</h2><small>只选一次</small></div><div class="route-choices" id="route-choices" tabindex="-1">${D.ROUTES.map((r) => `<div class="route-option"><h3>${r.name}</h3><p>${r.detail}</p><button class="outline" ${action("route", r.id)}>选择</button></div>`).join("")}</div>`;
  }
  function automation() {
    if (!E.capability(state, "autoBuy"))
      return `<p class="empty">第一次跃迁后，会有无人机替你继续购买设施。</p>`;
    return `<section class="automation"><h3>舰队自动化</h3><div class="control-row"><label><input type="checkbox" data-config="enabled" data-focus="config-enabled" ${state.automation.enabled ? "checked" : ""}>自动购买 · 每秒购买 1 艘</label></div>
      ${E.capability(state, "planning") ? `<div class="control-row"><label>购买策略 <select data-config="policy" data-focus="config-policy"><option value="balanced" ${state.automation.policy === "balanced" ? "selected" : ""}>产量回本优先</option><option value="milestone" ${state.automation.policy === "milestone" ? "selected" : ""}>接近里程碑优先</option><option value="advanced" ${state.automation.policy === "advanced" ? "selected" : ""}>高级设施优先</option></select></label><label>保留星尘 <input data-config="reserve" data-focus="config-reserve" type="number" min="0" max="1000000000000" step="100" value="${state.automation.reserve}"></label></div>` : "<p><small>第二次跃迁后可设置购买优先级与保留预算。</small></p>"}
      ${E.capability(state, "autoResearch") ? `<div class="control-row"><label><input type="checkbox" data-config="research" data-focus="config-research" ${state.automation.research ? "checked" : ""}>自动研究 · 每 5 秒完成一项可负担科技</label></div>` : ""}
      ${E.capability(state, "autoDispatch") ? `<div class="control-row"><label><input type="checkbox" data-config="dispatch" data-focus="config-dispatch" ${state.automation.dispatch ? "checked" : ""}>重复派遣${D.MISSIONS.find((m) => m.id === state.repeatId).name} · 新故事出现时暂停</label></div>` : ""}</section>`;
  }
  function fleet() {
    return staged("fleet-page", "dock", [["fleet-build", "设施建造", "无人机与产线", 30, 32], ["dock-console", "生产控制台", "航线与预算", 88, 76], ["fleet-research", "航站研究", "本航次有效", 84, 22], ["fleet-production", "自动化生产线", "回收，再制造", 11, 65]], `<div class="page-header"><div><h1>船坞</h1><p>每种设施到 10、25、50 艘时产量翻倍。研究和路线决定它们怎么配合。</p></div><div class="buy-modes" aria-label="每次购买上限">${[
      ["1", "1 艘"],
      ["10", "最多 10"],
      ["max", "最大"],
    ]
      .map(
        ([value, label]) =>
          `<button ${action("mode", value)} aria-pressed="${buyMode === value}" class="${buyMode === value ? "selected" : ""}">${label}</button>`,
      )
      .join("")}</div></div>
      <div class="dock-layout">${stageMode ? "" : V.media("dock",state,{eager:true})}<aside class="dock-console" id="dock-console" tabindex="-1"><h2>生产控制台</h2>${routePanel()}<p>设施、研究与预算均采用当前航次的实际配置。</p></aside></div><section class="manufacturing-floor" id="fleet-build" tabindex="-1" aria-label="生产设施">${D.BUILDINGS.filter(
        (b) => state.run.dust >= b.unlock || state.buildings[b.id],
      )
        .map(
          (b) =>
            `<div class="building-row" id="building-${b.id}" tabindex="-1">${V.prop("power-module","equipment-thumb")}<div><h3>${b.name}</h3><p>${b.detail}</p><div class="milestone-track">${D.MILESTONES.map((n) => `<span class="${state.buildings[b.id] >= n ? "achieved" : ""}">${n} 艘 ×2</span>`).join("")}</div></div><div class="building-stats"><strong>${state.buildings[b.id]} 艘</strong><small>本设施基础 ${number(b.rate * state.buildings[b.id] * E.milestone(state.buildings[b.id]))} / 秒</small></div><div class="row-action"><button class="outline" ${action("buy", b.id)} data-buy-id="${b.id}"></button><small class="purchase-gain" data-buy-effect="${b.id}"></small><small data-buy-payback="${b.id}"></small><small data-buy-wait="${b.id}"></small><small>下个里程碑 ${D.MILESTONES.find((n) => n > state.buildings[b.id]) || "已完成"}</small></div></div>`,
        )
        .join(
          "",
        )}</section><p class="estimate-note">增产包含路线、研究、舰装和里程碑；回本按常态产量估算。等待时间按现有舰队估算，自动购买与研究会使用星尘，实际等待会变化。</p>
      ${
        state.run.dust >= 40
          ? `<section id="fleet-research" tabindex="-1"><div class="section-title"><h2>航站研究</h2><small>本航次有效</small></div>${D.RESEARCH.filter(
              (r) => state.run.dust >= r.unlock,
            )
              .map(
                (r) =>
                  `<div class="research-row ${state.research.includes(r.id)?"is-researched":""}" id="research-${r.id}" tabindex="-1"><div><h3>${r.name}</h3><p>${r.detail}</p></div><small>${number(r.cost)} 星尘</small><div class="row-action"><button ${action("research", r.id)} ${state.research.includes(r.id) ? "disabled" : `data-min-dust="${r.cost}"`}>${state.research.includes(r.id) ? "已完成" : "研究"}</button></div></div>`,
              )
              .join("")}</section>`
          : ""
      }
      <div class="production-band" id="fleet-production" tabindex="-1">${V.media("production",state)}<div><h2>回收，再制造。</h2><p>每一次实际建造，都让这条产线继续运转。</p>${automation()}</div></div>`);
  }
  function sceneLines(lines) {
    return `<div class="scene-transcript">${lines.map((line) => `<div class="scene-line"><strong>${escape(line.speaker)}</strong><p>${escape(line.text)}</p></div>`).join("")}</div>`;
  }
  function sceneRecord(scene, key) {
    if (!scene) return "";
    return `<details class="story-scene" data-details-key="${key}"><summary data-focus="${key}">展开通信记录 · ${escape(scene.title)}</summary><p class="scene-location">${escape(scene.location)}</p>${sceneLines(scene.lines)}${scene.response.length ? `<h4>你的选择 · ${escape(scene.choice)}</h4>${sceneLines(scene.response)}` : ""}</details>`;
  }
  function sceneAfterword() {
    if (!recentStory || state.mission || state.result) return "";
    const scene = E.storyScene(state, recentStory);
    if (!scene?.response.length) return "";
    const goal = E.nextGoal(state);
    return `<section class="scene-afterword" aria-label="选择回响"><span class="scene-location">选择回响 · ${escape(scene.choice)}</span><h2>${escape(scene.title)}</h2>${sceneLines(scene.response)}<div class="scene-actions"><button class="outline" ${action("nav", goal.action)} data-goal-focus="${goal.focus || ""}">${goal.label}</button><button class="text-button" ${action("scene-read", scene.id)}>重读完整通信</button><button class="text-button" ${action("scene-dismiss")}>收起回响</button></div></section>`;
  }
  function missionReport() {
    if (!state.result) return sceneAfterword();
    const r = state.result,
      story = r.story && D.STORIES[r.story];
    const text = story ? E.storyText(state, r.story) : r.succeeded ? "探索船安全归航，回收物已经送达。" : "裂隙干扰超出预期，探索船安全撤回，带回 1 份样本。";
    const summary = text.split(/(?<=[。！？])/)[0];
    return `<section class="report" id="report" tabindex="-1" aria-label="归航报告">${story?V.media(r.story==="garden"?"greenhouse":"wreck",state):V.prop("salvage-tug","report-prop")}<h2>${story ? story.title : D.MISSIONS.find((m) => m.id === r.id).name + " · 归航报告"}</h2><p class="report-summary">${escape(summary)}</p><p class="report-reward">回收 ${number(r.dust)} 星尘 · ${r.samples} 份样本${r.module ? ` · 舰装「${D.MODULES.find((m) => m.id === r.module).name}」` : ""}</p><p class="report-next">${story ? "下一步：阅读发现并选择回应，领取后永久记录。" : state.afterword.active && r.id === "supply-run" ? "下一步：领取补给，再回居民委托留下回信。" : "下一步：领取回收物，继续当前航线。"}</p>${story ? `<details class="report-discovery" data-details-key="report-discovery-${r.story}"><summary>阅读完整发现</summary><p>${escape(text)}</p></details>` : ""}
      ${story ? sceneRecord(E.storyScene(state, r.story), `report-scene-${r.story}`) : ""}${story ? story.choices.map((c) => `<button class="story-choice" ${action("claim", c.id)}><strong>${c.name}</strong><small>${c.detail}</small></button>`).join("") : `<button class="primary" ${action("claim")}>收取回收物</button>`}</section>`;
  }
  function projectStock(p, offer, known) {
    const reason = !known ? "先完成这个星域的首次探索，听完它的故事。" : !offer.unlocked ? "先建成上一处工程。" : "";
    return `<div class="port-meters">${meter("星核", state.cores, p.cores, "跃迁获得")}${meter("样本", state.samples, p.samples, "探索带回")}</div><p class="port-unlock"><span>建成后</span>${p.detail}</p>${reason ? `<small class="project-reason">${reason}</small>` : ""}<button class="${offer.available ? "primary" : "outline"}" ${action("project", p.id)} ${offer.available ? "" : "disabled"}>${offer.available ? `动工 · ${p.name}` : reason ? "还不能动工" : "材料还不够"}</button>`;
  }
  function projectDone() {
    const p = projectBuilt && D.PROJECTS.find((item) => item.id === projectBuilt);
    if (!p || !state.chapter.includes(p.id)) return "";
    return `<div class="port-built" role="status"><span class="port-progress">完工 · 永久建设 ${state.chapter.indexOf(p.id) + 1} / ${D.PROJECTS.length}</span><h3>${p.name}</h3><p>${p.text}</p><p class="port-unlock">已生效：${p.detail}</p><button class="text-button" ${action("nav", "home")} data-goal-focus="starport-overview">去航站看星港</button></div>`;
  }
  function chapterMap() {
    if (state.starport < D.PORT.length) return "";
    const complete = state.chapter.length === D.PROJECTS.length;
    const sector = (p) => {
      const i = D.PROJECTS.indexOf(p);
      const m = D.MISSIONS.find((item) => item.id === p.mission),
        lock = E.missionLock(state, m.id);
      const preview = E.missionPreview(state, m.id),
        offer = E.projectOffer(state, p.id);
      const known = state.lore.some((r) => r.story === p.story);
      return `<article class="sector ${offer.built ? "connected" : "current-sector"}" id="mission-${m.id}" tabindex="-1"><span class="sector-status">0${i + 1} · ${offer.built ? "已连通" : lock ? "等待航路条件" : known ? "故事已记录" : "信号已定位"}</span><h3>${m.name}</h3><p>${m.detail}</p><p class="sector-metrics">${duration(preview.seconds)} · 分流 ${Math.round(preview.diversion * 100)}%<br>安全回收 ${number(preview.dust)} 星尘 · ${preview.samples} 份样本</p>${lock ? `<p class="blueprint-lock">${lock}</p>${prerequisiteButton(m.id)}` : ""}${voyageComparison(m.id)}<button class="outline" ${action("mission", m.id)} ${lock || state.mission || state.result || state.atlas.active || state.expeditions.active || state.continuation.reviews.active || state.run.dust < 600 ? "disabled" : ""}>${known ? "再次安全探索" : "安全派遣"}</button><div class="sector-project${offer.available ? " is-ready" : ""}" id="project-${p.id}" tabindex="-1"><h4>${p.name}${offer.built ? " · 已建成" : ""}</h4>${offer.built ? `<p>${p.detail}</p><small>永久效果已生效 · 跃迁保留</small>` : projectStock(p, offer, known)}</div></article>`;
    };
    const remaining = D.PROJECTS.filter((p) => !state.chapter.includes(p.id));
    const completed = D.PROJECTS.filter((p) => state.chapter.includes(p.id));
    return `<section class="chapter-map" aria-label="远航星图"><div class="section-title"><div><small>第二章${complete ? " · 已完成" : " · 当前航段"}</small><h2>远航星图</h2></div><span>永久建设 ${state.chapter.length} / ${D.PROJECTS.length}</span></div>${projectDone()}
      ${remaining.length ? `<p>先接续当前星域。所有旧选择都能继续这条航线。</p>${sector(remaining[0])}` : ""}
      ${remaining
        .slice(1)
        .map(
          (p) =>
            `<details data-details-key="sector-${p.id}"><summary data-focus="sector-${p.id}">后续星域 · ${D.MISSIONS.find((m) => m.id === p.mission).name}</summary>${sector(p)}</details>`,
        )
        .join("")}
      ${completed.length ? `<details class="completed-sectors" data-details-key="completed-sectors"><summary data-focus="completed-sectors">已连通星域 · ${completed.length} / 3 · 展开重访</summary><div class="sector-grid">${completed.map(sector).join("")}</div></details>` : ""}
      ${complete ? `<p class="chapter-complete">${D.PROJECTS.at(-1).text} ${E.campaignMission(state) ? "白噪声海的第一支来船正在等待交接。" : "两港补给线已经连通。"}</p>` : ""}</section>`;
  }
  function prerequisiteButton(id) {
    const goal = E.missionPrerequisite(state, id);
    return goal && E.reachable(state, goal.action)
      ? `<button class="outline prerequisite-link" ${action("nav", goal.action)} data-goal-focus="${goal.focus}">${goal.label} · ${goal.title}</button>`
      : "";
  }
  function campaignPanel() {
    if (!state.chapter.includes("lighthouse")) return "";
    const m = E.campaignMission(state),
      count = state.campaign.completed.length;
    const header = `<div class="section-title"><div><small>第三章 · ${m ? "当前航段" : "已完成"}</small><h2>白噪声海</h2></div><span>交接 ${count} / 3</span></div>`;
    const archiveLink = `<button class="outline" ${action("nav", "explore")} data-goal-focus="route-archive">查看航线与人物档案</button>`;
    if (!m)
      return `<details class="campaign-panel campaign-complete" aria-label="白噪声海" data-details-key="chapter-three"><summary data-focus="chapter-three">第三章已完成 · 展开白噪声海交接记录</summary>${header}<h3>第一支船队已经安全进港。</h3><p>两港补给线永久开放，可手动探索，也可重复派遣。阿遥开始第一班值守，祁岳交出了能接班的记录。</p><p>第三章的来信与选择已经归档。第四章将一起核对接待、生态与航路记录，为仍在等待的三支船队准备。</p>${archiveLink}</details>`;
    const stages = D.MISSIONS.filter((item) => item.campaign);
    return `<section class="campaign-panel" aria-label="白噪声海">${header}<ol class="campaign-stages">${stages.map((item, i) => `<li ${i === count ? 'aria-current="step"' : ""}>${i < count ? "✓" : `0${i + 1}`} ${item.name}</li>`).join("")}</ol>${preparedVoyage(m, state.campaign)}</section>`;
  }
  function preparedVoyage(m, track) {
    const archiveLink = `<button class="outline" ${action("nav", "explore")} data-goal-focus="route-archive">查看航线与人物档案</button>`;
    const lock = state.mission?.id === m.id ? "" : E.missionLock(state, m.id),
      busy = Boolean(state.mission || state.result || state.atlas.active || state.expeditions.active || state.continuation.reviews.active);
    const selected = track.preparation?.id === m.id && track.preparation.plan;
    return `<article id="mission-${m.id}" tabindex="-1"><h3>${m.name}</h3><p>${m.detail}</p><p>所有方案都是安全航程。派遣前比较准备方案；没有倒计时惩罚，归航后等你决定。</p>${lock ? `<p class="blueprint-lock">${lock}</p>${prerequisiteButton(m.id)}` : ""}
      ${voyageComparison(m.id)}<div class="preparation-grid" aria-label="航前准备方案">${D.EXPEDITION_PLANS.map(
        (plan) => {
          const p = E.missionPreview(state, m.id, plan.id);
          return `<button class="preparation-option" ${action("prepare", plan.id)} data-mission="${m.id}" aria-pressed="${selected === plan.id}" ${lock || busy ? "disabled" : ""}><strong>${plan.name}</strong><span>${plan.detail}</span><span>${duration(p.seconds)} · 分流 ${Math.round(p.diversion * 1000) / 10}%</span><span>${number(p.dust)} 星尘 · ${p.samples} 样本</span></button>`;
        },
      ).join("")}</div>
      <p id="preparation-status" role="status">${selected ? `已准备：${D.EXPEDITION_PLANS.find((p) => p.id === selected).name}。派遣时锁定航程与回收，刷新保留。` : busy ? "当前探索与报告处理后，再安排这一段航程。" : "先选择一种准备方案，再派遣。"}</p>
      <div class="campaign-actions"><button class="primary" ${action("mission", m.id)} ${lock || busy || !selected || state.run.dust < 600 ? "disabled" : ""}>派遣${m.name}</button>${archiveLink}</div></article>`;
  }
  function councilPanel() {
    if (E.campaignMission(state) || !state.chapter.includes("lighthouse"))
      return "";
    const m = E.councilMission(state),
      focus = D.PORT_FOCUSES.find((p) => p.id === state.council.priority),
      count = state.council.completed.length + (focus ? 1 : 0);
    const header = `<div class="section-title"><div><small>第四章 · ${m ? "当前安排" : "已完成"}</small><h2>谁的归航权</h2></div><span>准备 ${count} / 4</span></div>`;
    const archiveLink = `<button class="outline" ${action("nav", "explore")} data-goal-focus="route-archive">重读两港记录与人物来信</button>`;
    if (!m)
      return `<details class="campaign-panel council-panel council-complete campaign-complete" aria-label="谁的归航权" data-details-key="chapter-four"><summary data-focus="chapter-four">第四章已完成 · 展开两港准备记录</summary>${header}<h3>把承诺交给下一班。</h3><p>${focus.name}已建成。双向中继、备用泊位与暂停条件完成演练，所有记录永久保留。</p><p>第五章《没有唯一灯塔》的救援已开放，可以逐队确认并接引。你可以继续生产与两港补给，离线不会导致剧情失败。</p>${archiveLink}</details>`;
    const phases = [
      "双港会议与离港日志",
      "港口建设重点",
      "旧观测站修复",
      "分段接续演练",
    ];
    const building = m.requiresPortFocus && !focus;
    const focusStatus = focus
      ? `<div class="port-focus-built" id="port-focus" tabindex="-1"><strong>永久建设 · ${focus.name}</strong><p>${focus.detail}</p><small>以下预览已包含建设效果，所有救援方向都能继续。</small></div>`
      : "";
    const construction = `<article id="port-focus" tabindex="-1"><h3>先把承诺建起来</h3><p>三种方向均使用 18 份样本。选择一项永久建设，跃迁后保留；所有方向都能完成救援和抵达终章。</p><p>当前 ${number(state.samples)} 份样本${state.samples < 18 ? " · 可通过两港补给收集" : ""}</p><div class="port-focus-grid">${D.PORT_FOCUSES.map(
      (p) => {
        const offer = E.portFocusOffer(state, p.id),
          preview = E.missionPreview(
            { ...state, council: { ...state.council, priority: p.id } },
            m.id,
            "relay",
          );
        return `<div class="port-focus-option"><h4>${p.name}</h4><p>${p.detail}</p><p class="focus-example">下一段采用分段接续：${duration(preview.seconds)} · 分流 ${Math.round(preview.diversion * 1000) / 10}% · ${preview.samples} 样本</p><button class="outline" ${action("port-focus", p.id)} ${offer.available ? "" : "disabled"}>建设 · ${p.samples} 样本</button></div>`;
      },
    ).join(
      "",
    )}</div>${state.samples < 18 ? prerequisiteButton(m.id) : ""}</article>`;
    return `<section class="campaign-panel council-panel" aria-label="谁的归航权">${header}<ol class="campaign-stages">${phases.map((p, i) => `<li ${i === count ? 'aria-current="step"' : ""}>${i < count ? "✓" : `0${i + 1}`} ${p}</li>`).join("")}</ol>${focusStatus}${building ? construction : preparedVoyage(m, state.council)}</section>`;
  }
  function rescuePanel() {
    if (!E.rescueUnlocked(state)) return "";
    const m = E.rescueMission(state),
      count = state.rescue.completed.length,
      energy = D.RESCUE_ENERGY.find((e) => e.id === state.rescue.energy),
      busy = Boolean(state.mission || state.result || state.atlas.active || state.expeditions.active || state.continuation.reviews.active);
    const header = `<div class="section-title"><div><small>第五章 · ${state.rescue.protocol ? "已完成" : m ? "当前接引" : "协议核对"}</small><h2>没有唯一灯塔</h2></div><span>安全抵达 ${count} / 3</span></div>`;
    const stages = `<ol class="campaign-stages">${D.RESCUE_MISSIONS.map((item, i) => `<li ${i === count ? 'aria-current="step"' : ""}>${i < count ? "✓" : `0${i + 1}`} ${item.name}</li>`).join("")}</ol>`;
    const archive = `<button class="outline" ${action("nav", "explore")} data-goal-focus="route-archive">重读救援记录与人物来信</button>`;
    if (!m) {
      const body = `${header}${stages}<article id="keeper-protocol" tabindex="-1"><h3>${state.rescue.protocol ? "新守灯协议 · 已共同签署" : "最后一项：共同核对守灯协议"}</h3><p>先前抵达的船队结束这一班值守，等待名单上的三队全部安全入港。</p><p>${D.KEEPER_PROTOCOL}</p>${sceneRecord(E.storyScene(state, "keeper-signed", { preview: true }), "keeper-scene")}${state.rescue.protocol ? `<p class="protocol-signed">✓ 等待名单已清空，交接记录永久归档。</p><p>第六章《给未来一个地址》已开放。听完居民交接，再公开选择一个未来；所有建港方向均可抵达三种结局。</p>${archive}` : `<p>核对后由两港居民和抵达船长共同签署，不消耗资源。</p><button class="primary" ${action("keeper-protocol")} ${busy ? "disabled" : ""}>共同确认新守灯协议</button>`}</article>`;
      return state.rescue.protocol
        ? `<details class="campaign-panel rescue-panel rescue-complete campaign-complete" aria-label="没有唯一灯塔" data-details-key="chapter-five"><summary data-focus="chapter-five">第五章已完成 · 展开三队救援与协议</summary>${body}</details>`
        : `<section class="campaign-panel rescue-panel rescue-complete" aria-label="没有唯一灯塔">${body}</section>`;
    }
    const power = energy
      ? `<div class="port-focus-built" id="rescue-energy" tabindex="-1"><strong>救援供电 · ${energy.name}</strong><p>${energy.detail}</p>${sceneRecord(E.storyScene(state, "rescue-power"), "rescue-power-scene")}</div>`
      : `<article id="rescue-energy" tabindex="-1"><h3>先安排救援供电</h3><p>三种方案只作用于本章救援，确认后保留。轮换照明无需资源，所有方向都能接回三队。</p><div class="port-focus-grid">${D.RESCUE_ENERGY.map(
          (e) => {
            const offer = E.rescueEnergyOffer(state, e.id),
              preview = E.missionPreview(
                { ...state, rescue: { ...state.rescue, energy: e.id } },
                m.id,
                "relay",
              );
            return `<div class="port-focus-option"><h4>${e.name}</h4><p>${e.detail}</p><p class="focus-example">第一队 · 分段接续：${duration(preview.seconds)} · ${preview.samples} 样本</p>${offer.reason ? `<small>${offer.reason}</small>` : ""}<button class="outline" ${action("rescue-energy", e.id)} ${offer.available ? "" : "disabled"}>安排 · ${e.samples ? `${e.samples} 样本` : "无需资源"}</button></div>`;
          },
        ).join("")}</div></article>`;
    const berth = m.requiresBackupBerth
      ? `<article class="rescue-wait" id="rescue-berth" tabindex="-1"><h3>窗口关闭时，先给等待一个地址</h3><p>第二队停在核验过的备用泊位，由阿遥与轮班队照看。等待没有期限，离线不会导致失败。</p>${state.rescue.berth ? `<p>✓ 备用泊位和接班人已确认。核验下一窗口后再出发。</p>${sceneRecord(E.storyScene(state, "backup-berth"), "backup-berth-scene")}` : `<button class="outline" ${action("rescue-berth")} ${!energy || busy ? "disabled" : ""}>确认备用泊位与接班人</button>`}</article>`
      : "";
    const checks =
      state.rescue.checks?.id === m.id ? state.rescue.checks.confirmed : [];
    const confirmations = `<article id="rescue-checks" tabindex="-1"><h3>每队出发前，三方重新确认</h3><p>通信中断时停在已核验的位置。收到明确应答后再选择航前准备。</p><div class="rescue-confirmations">${D.RESCUE_CONFIRMATIONS.map((c) => `<div class="rescue-confirmation"><strong>${c.name}</strong><p>${c.detail}</p><button class="outline" ${action("rescue-check", c.id)} data-mission="${m.id}" ${!energy || busy || (m.requiresBackupBerth && !state.rescue.berth) || checks.includes(c.id) ? "disabled" : ""}>${checks.includes(c.id) ? "✓ 已确认" : "记录确认"}</button></div>`).join("")}</div><p role="status">本队三方应答：${checks.length} / 3 · 各队分别核对</p></article>`;
    return `<section class="campaign-panel rescue-panel" aria-label="没有唯一灯塔">${header}${stages}${power}${berth}${confirmations}${preparedVoyage(m, state.rescue)}</section>`;
  }
  function endingText(ending, context = "epilogue") {
    return `${ending.paragraphs.map((p) => `<p>${escape(p)}</p>`).join("")}<blockquote class="ending-quote">${escape(ending.quote)}</blockquote>${sceneRecord(E.storyScene(state, `ending-${ending.id}`, { preview: true }), `${context}-ending-${ending.id}`)}`;
  }
  function epiloguePanel() {
    if (!E.epilogueUnlocked(state)) return "";
    const selected = D.ENDINGS.find((e) => e.id === state.epilogue.ending);
    const supplyFocus = state.result
      ? "report"
      : state.mission
        ? "active-mission"
        : "mission-supply-run";
    const supplyLabel = state.result
      ? "查看归航报告"
      : state.mission
        ? "查看补给进度"
        : "继续两港补给";
    const endings = [...D.ENDINGS].sort(
      (a, b) =>
        Number(b.proposal === state.council.priority) -
        Number(a.proposal === state.council.priority),
    );
    const choices = `<article id="ending-choices" tabindex="-1"><h3>${selected ? "公开尾声 · 可以重读，不会改写选择" : "这次会议，由你明确选择"}</h3><p>三个结局无需资源。先阅读尾声，再二次确认；确认后永久保留，不自动选择、不重复发奖。${selected ? "未选择的尾声仅供预览。" : "先前建设只影响提案顺序，所有选择均开放。"}</p><div class="ending-grid">${endings.map((e) => `<div class="ending-option"><small>${e.id === state.epilogue.ending ? "✓ 已选择" : e.proposal === state.council.priority ? "居民先提出的方案 · 不是默认选择" : "公开提案"}</small><h4>${e.title}</h4><p>${e.summary}</p><button class="outline" ${action("ending-preview", e.id)} ${!selected && !E.endingOffer(state, e.id).available ? "disabled" : ""}>${selected ? "重读尾声" : "阅读尾声与选择"}</button></div>`).join("")}</div></article>`;
    const residents = `<div class="epilogue-handoffs">${D.EPILOGUE_HANDOFFS.map((h) => `<details id="epilogue-${h.id}" tabindex="-1" data-details-key="epilogue-${h.id}" ${!state.epilogue.confirmed.includes(h.id) ? "open" : ""}><summary>${state.epilogue.confirmed.includes(h.id) ? "✓ " : ""}${h.title}</summary>${h.paragraphs.map((p) => `<p>${escape(p)}</p>`).join("")}${sceneRecord(E.storyScene(state, `epilogue-${h.id}`, { preview: true }), `epilogue-scene-${h.id}`)}${state.epilogue.confirmed.includes(h.id) ? "<small>交接已保存 · 重读不发奖</small>" : `<button class="outline" ${action("epilogue-confirm", h.id)}>${h.label}</button>`}</details>`).join("")}</div>`;
    return `<section class="campaign-panel epilogue-panel" aria-label="给未来一个地址"><div class="section-title"><div><small>第六章 · ${selected ? "主线已完成" : "共同交接"}</small><h2>给未来一个地址</h2></div><span>居民交接 ${state.epilogue.confirmed.length} / 3</span></div>${selected ? `<article class="ending-record" id="ending-record" tabindex="-1"><small>你的永久结局</small><h3>${selected.title}</h3>${endingText(selected)}<p class="protocol-signed">✓ 六章主线已完成。生产、舰装、自由探索与跃迁继续开放；结局与全部建设跨航次保留。</p><div class="ending-actions"><button class="primary" ${action("nav", "fleet")}>继续扩建舰队</button><button class="outline" ${action("nav", "explore")} data-goal-focus="${supplyFocus}">${supplyLabel}</button><button class="outline" ${action("nav", "explore")} data-goal-focus="route-archive">回顾完整航线</button></div></article>` : D.EPILOGUE_INTRO.map((p) => `<p>${escape(p)}</p>`).join("")}<p class="epilogue-context">${escape(E.epilogueContext(state))}</p>${sceneRecord(E.storyScene(state, "future-meeting"), "future-meeting-scene")}${residents}${choices}</section>`;
  }
  function loadoutPanel() {
    if (!Object.values(state.modules).some((n) => n > 0)) return "";
    let m =
      E.campaignMission(state) ||
      E.councilMission(state) ||
      E.rescueMission(state) ||
      D.MISSIONS.find((m) => m.id === state.repeatId);
    if (
      (state.mission || state.result)?.id === m.id &&
      (m.campaign || m.council || m.rescue)
    ) {
      const stages = [
        ...D.MISSIONS.filter((m) => m.campaign),
        ...D.COUNCIL_MISSIONS,
        ...D.RESCUE_MISSIONS,
      ];
      m =
        stages[stages.findIndex((item) => item.id === m.id) + 1] ||
        D.MISSIONS.find((m) => m.id === state.repeatId);
    }
    const names = (items) =>
      items.length
        ? items
            .map(
              (id) =>
                `${D.MODULES.find((m) => m.id === id).name} ${state.modules[id]} 级`,
            )
            .join("、")
        : "空槽";
    return `<section class="loadout-panel" id="loadouts" tabindex="-1" aria-label="装备方案"><div class="section-title"><h2>装备方案</h2><small>一键切换 · 跃迁保留</small></div><p>当前装备：${names(state.equipped)}。先在随舰装备中选好，再保存到对应方案。</p><p>预览用于下一段「${m.name}」，未选择航前方案时按基础航程比较。切换会改变当前生产；已出发航程按派遣时的时间、分流和回收结算。</p><div class="loadout-grid">${D.LOADOUTS.map(
      (loadout) => {
        const items = state.loadouts[loadout.id],
          preview = E.loadoutPreview(state, loadout.id, m.id),
          matched =
            items &&
            items.length === state.equipped.length &&
            items.every((id) => state.equipped.includes(id));
        return `<article class="loadout-option"><h3>${loadout.name}${matched ? " · 使用中" : ""}</h3><p>${items ? names(items) : "尚未保存"}</p>${preview ? `<p class="loadout-metrics">常态产量 ${number(preview.rate)} / 秒<br>下一段 ${duration(preview.mission.seconds)} · 分流 ${Math.round(preview.mission.diversion * 1000) / 10}%<br>${number(preview.mission.dust)} 星尘 · ${preview.mission.samples} 样本</p>${preview.lock ? `<small>${preview.lock}</small>` : "<small>满足本航段进入条件</small>"}` : ""}<div class="loadout-actions"><button class="outline" ${action("loadout-save", loadout.id)}>保存当前装备</button><button ${action("loadout-apply", loadout.id)} ${!preview || matched ? "disabled" : ""}>使用${loadout.name}</button></div></article>`;
      },
    ).join("")}</div></section>`;
  }
  function routeArchive() {
    const archive = E.routeArchive(state);
    const sender = (id) => D.CHARACTERS.find((c) => c.id === id).name;
    const entry = (r) => `<details class="lore-entry" id="story-${r.story}" tabindex="-1" data-details-key="story-${r.story}"><summary data-focus="story-${r.story}">${r.title} · ${r.decision}</summary>${r.plan ? `<p>航前准备：${r.plan}</p>` : ""}<p>${escape(r.text)}</p>${r.scene ? `<p class="scene-location">${escape(r.scene.location)}</p>${sceneLines(r.scene.lines)}<h4>选择回响 · ${escape(r.decision)}</h4>${sceneLines(r.scene.response)}` : ""}<p>你的选择：${r.decision}。奖励已结算，重读保留原记录。</p></details>`;
    const letter = (l) => `<details data-details-key="letter-${l.id}"><summary data-focus="letter-${l.id}">${l.title} · ${sender(l.from)}</summary><p>${escape(l.text)}</p></details>`;
    const chapters = archive.chapters.map((c) => {
      const milestones = c.milestones.filter((scene) => !scene.id.startsWith("epilogue-") && !scene.id.startsWith("ending-"));
      const finale = c.number === 6
        ? `${archive.epilogueContext ? `<p>${escape(archive.epilogueContext)}</p>` : ""}${archive.handoffs.map((h) => `<details data-details-key="archive-handoff-${h.id}"><summary data-focus="archive-handoff-${h.id}">${h.title} · 已记录</summary>${h.paragraphs.map((p) => `<p>${escape(p)}</p>`).join("")}${sceneRecord(E.storyScene(state, `epilogue-${h.id}`), `handoff-dialogue-archive-${h.id}`)}</details>`).join("")}${archive.ending ? `<article class="ending-record"><h3>永久结局 · ${archive.ending.title}</h3>${endingText(archive.ending, "archive")}<p>只读回顾，不消耗资源、不改写结局。</p></article>` : ""}`
        : "";
      return `<details class="archive-chapter" id="archive-chapter-${c.number}" tabindex="-1" data-details-key="archive-chapter-${c.number}" ${c.current ? "open" : ""}><summary data-focus="archive-chapter-${c.number}">第${c.number}章 · ${c.title}<small>${c.entries.length + c.milestones.length} 份记录 · ${c.letters.length} 封来信${c.current ? " · 当前" : ""}</small></summary>${c.entries.map(entry).join("")}${milestones.map((scene) => sceneRecord(scene, `archive-scene-${scene.id}`)).join("")}${finale}${c.letters.length ? `<h3>本章人物来信</h3>${c.letters.map(letter).join("")}` : ""}${!c.entries.length && !c.milestones.length ? '<p class="empty">本章已归档记录会显示在这里。待领取通信请先在归航报告中阅读。</p>' : ""}</details>`;
    }).join("");
    return `<details class="route-archive" id="route-archive" tabindex="-1" data-details-key="lore"><summary data-focus="details-lore">航线与人物档案 · ${state.lore.length} 段故事</summary><div class="archive-reading-actions"><button class="outline" ${action("archive-current")}>返回当前章节</button><button class="text-button" ${action("archive-resume")}>继续上次阅读</button></div>
      <p class="archive-current">当前：第${archive.chapter}章 · ${archive.title}${archive.complete ? ` · 主线完成 · ${archive.ending.title}` : ""}</p>
      <p>第一章 · 星港 ${state.starport} / 3　第二章 · 建设 ${state.chapter.length} / 3　第三章 · 交接 ${state.campaign.completed.length} / 3　第四章 · 准备 ${state.council.completed.length + (state.council.priority ? 1 : 0)} / 4　第五章 · 救援 ${archive.rescued} / 3</p>${archive.priority ? `<p>永久建设方向：${archive.priority}。所有救援与结局入口保留。</p>` : ""}
      <div class="archive-nav" role="navigation" aria-label="章节档案">${archive.chapters.map((c) => `<button class="outline" ${action("nav", "explore")} data-goal-focus="archive-chapter-${c.number}">第${c.number}章${c.current ? " · 当前" : ""}</button>`).join("")}</div>
      <details class="archive-people" data-details-key="archive-people"><summary data-focus="archive-people">已联系的人物 · ${archive.characters.length}</summary>${archive.characters.map((c) => `<article class="character-file"><h4>${c.name} <small>${c.role}</small></h4><p>${escape(c.text)}</p></article>`).join("") || '<p class="empty">回应远方讯息后，人物档案逐渐开放。</p>'}</details>
      ${chapters}</details>`;
  }
  function residentPanel() {
    const requests = E.residentRequests(state);
    if (!requests.length) return "";
    const ending = D.ENDINGS.find((e) => e.id === state.epilogue.ending);
    return `<section class="resident-requests" id="resident-requests" tabindex="-1" aria-label="居民委托"><div class="section-title"><h2>星港的下一封信</h2><span>收藏 ${state.afterword.completed.length} / ${requests.length}</span></div><p>${ending.title}之后，日常继续。接下委托、完成一趟两港安全补给，再亲手留下回信。没有期限，收藏与回复跨航次保留。</p>${requests.map((r) => {
      const reply = r.record && r.replies.find((x) => x.id === r.record.reply);
      return `<article class="resident-request" id="resident-${r.id}"><div><small>${r.from}</small><h3>${r.title}</h3><p>${r.record ? escape(reply.text) : r.ready ? r.arrival : r.brief}</p></div><div class="resident-request-actions">${r.record ? `<p class="resident-collection">已收藏 · ${r.collection}</p><details data-details-key="resident-letter-${r.id}"><summary>重读回信</summary><p>${escape(reply.label)}</p><p>${escape(reply.text)}</p><small>你的星港 · ${ending.title}；${D.PORT_FOCUSES.find((p) => p.id === state.council.priority)?.name || "共同建设"}</small></details>` : r.ready ? r.replies.map((x) => `<button class="outline" ${action("resident-reply", r.id)} data-reply="${x.id}">${x.label}</button>`).join("") : r.active ? `<p>已接下 · ${state.mission ? "等待本次补给归航" : "请派遣两港补给并领取报告"}</p><button class="outline" ${action("nav", "explore")} data-goal-focus="${state.result ? "report" : state.mission ? "active-mission" : "mission-supply-run"}">前往补给交接</button>` : `<button class="outline" ${action("resident-accept", r.id)} ${r.available ? "" : "disabled"}>接下委托</button><small>同一时间接一份；先处理当前航程。接下后暂停自动派遣。</small>`}</div></article>`;
    }).join("")}</section>`;
  }
  function voyageComparison(id) {
    const fit = E.missionFit(state, id), current = E.missionPreview(state, id);
    const names = items => items.length ? items.map(id => `${D.MODULES.find(m => m.id === id).name} ${state.modules[id]}级`).join("、") : "空槽";
    const alternate = D.LOADOUTS.find(l => state.loadouts[l.id] && state.loadouts[l.id].join(",") !== state.equipped.join(","));
    const other = alternate && E.loadoutPreview(state, alternate.id, id);
    const signed = n => `${n > 0 ? "+" : ""}${Math.round(n * 10) / 10}`;
    return `<div class="voyage-comparison"><small>当前装备：${names(state.equipped)}</small><p>${fit.labels.length ? fit.labels.join("；") : "此组合无额外任务适配，使用基础回收与既有舰装效果。"}</p>${other ? `<small>对比「${alternate.name}」：航程 ${signed(other.mission.seconds - current.seconds)}秒 · 分流 ${signed((other.mission.diversion - current.diversion) * 100)}个百分点 · 星尘 ${signed(other.mission.dust - current.dust)} · 样本 ${signed(other.mission.samples - current.samples)}${other.lock ? ` · 条件：${other.lock}` : ""}</small><button class="text-button" ${action("loadout-quick", alternate.id)}>切换${alternate.name}</button>` : `<small>在装备方案中保存另一套配置后，可在此对比实际差异。</small>`}</div>`;
  }
  function deepComparison(id,choice,context='main') {
    const p=E.voyagePreview(state,id,choice),names=items=>items.map(x=>D.MODULES.find(m=>m.id===x).name).join('、')||'空槽';
    const other=D.LOADOUTS.find(l=>state.loadouts[l.id]&&state.loadouts[l.id].join(',')!==state.equipped.join(','));
    const rows=E.longVoyageComparison(state,id,choice),signed=n=>`${n>0?'+':''}${number(n)}`;
    const env=p.condition&&D.VOYAGE_CONDITIONS.find(d=>d.id===p.condition),schedule=p.schedule&&D.VOYAGE_SCHEDULES.find(d=>d.id===p.schedule);
    return `${env?`<p class="condition-preview"><strong>本次环境：${env.name}</strong> · ${env.detail}</p><p>${schedule.name}：${schedule.detail} 下次环境在本次完整归航后轮换；无失效日期。</p>`:''}${p.support?`<p>本次首段许可：${escape(reviewSupportLabel(p.support))}</p>`:''}<p>当前编成：${names(p.equipment)}</p><p>${duration(p.seconds)} · 分流 ${Math.round(p.diversion*1000)/10}% · 支出 ${number(p.dustCost)} 星尘 / ${p.costSamples} 样本</p><p>预计随船净变化 ${signed(p.dust-p.dustCost)} 星尘 / ${signed(p.samples-p.costSamples)} 样本；港内生产另计。</p><p>随船回收 ${number(p.dust)} 星尘 / ${p.samples} 样本<br>补给 ${p.suppliesBefore} → ${p.suppliesAfter} · 调查 ${p.insightBefore} → ${p.insightAfter}</p><details data-details-key="long-fits-${id}-${choice}-${context}"><summary>对比两套已保存编成与当前方案</summary><p>各项分别比较；航时、分流、费用和样本会有取舍。储能减少长航分流，集光阵减少费用，医疗设备强化居民信标，透镜强化货运回收和科研取样，导航缩短航程。出发后可以调整港内生产编成，随船回收保持出发快照。</p><div class="long-fit-comparison">${rows.map(row=>row.legal?`<article data-long-fit="${row.id}"><h4>${row.name} · ${names(row.equipment)}</h4><p>${duration(row.seconds)} · 分流 ${Math.round(row.diversion*1000)/10}%</p><p>费用 ${number(row.dustCost)} 星尘 / ${row.costSamples} 样本；随船净变化 ${signed(row.netDust)} 星尘 / ${signed(row.netSamples)} 样本</p><small>相对当前：航时 ${signed(row.seconds-p.seconds)} 秒，分流 ${signed((row.diversion-p.diversion)*100)} 个百分点，费用 ${signed(row.dustCost-p.dustCost)} 星尘；港内分流折合 ${duration(Math.round(row.portDiversionSeconds))} 满产秒数（收入随港内实际编成另计）。${escape(row.reason)}</small></article>`:`<p>${row.name}尚未保存合法双槽方案。</p>`).join('')}</div></details>${other?`<button class="text-button" ${action('deep-loadout',other.id)}>切换${other.name}</button>`:''}<small>${escape(p.reason)}</small>`;
  }
  const itineraryDrafts = {};
  let lastItineraryClock = -1;
  function planDraft(id) {
    const saved = itineraryDrafts[id] || state.continuation.plans[id]?.steps;
    return (saved || Array.from({length:4}, () => ({choice:'secure', equipment:[...state.equipped]}))).map(p => ({choice:p.choice, equipment:[...p.equipment], ...(p.preset?{preset:p.preset}:{})}));
  }
  function planEditor(id) {
    if (!state.expeditions.completed[id]) return '';
    const draft = planDraft(id), offer = E.itineraryOffer(state,id,draft), saved=state.continuation.plans[id];
    const current = saved && E.itineraryOffer(state,id,saved.steps);
    const def=D.VOYAGES.find(v=>v.id===id), same=(a,b)=>JSON.stringify([...a].sort())===JSON.stringify([...b].sort());
    const first=saved?.steps[0], firstOffer=first&&E.voyagePreview(state,id,first.choice);
    const canStart=current?.available && firstOffer.available && !state.expeditions.active && !state.encounters.pending && same(state.equipped,first.equipment);
    return `<details class="itinerary-editor" data-details-key="itinerary-${id}"><summary>四段重访安排${saved?' · 已保存':' · 首航后开放'}</summary><p>先比较四段，再保存。每次领取可按安排接续一次；离线不派遣下一段，不自动选择剧情。资源缺口按全程费用保守计算，未假设未来生产。</p>
      <button class="outline" ${action("plan-copy-first",id)}>把首段处置与编成填入其余三段草稿</button>
      ${draft.map((p,i)=>{const key=p.preset||D.LOADOUTS.find(x=>state.loadouts[x.id]&&same(state.loadouts[x.id],p.equipment))?.id || 'current';return `<fieldset><legend>${i+1} · ${def.stages[i]}</legend><label>处置<select data-plan-route="${id}" data-plan-stage="${i}" data-plan-field="choice" data-focus="plan-${id}-${i}-choice">${D.VOYAGE_METHODS.map(m=>`<option value="${m.id}" ${m.id===p.choice?'selected':''}>${m.name}</option>`).join('')}</select></label><label>编成<select data-plan-route="${id}" data-plan-stage="${i}" data-plan-field="equipment" data-focus="plan-${id}-${i}-equipment"><option value="current" ${key==='current'?'selected':''}>编辑时的当前编成</option>${D.LOADOUTS.map(l=>`<option value="${l.id}" ${key===l.id?'selected':''} ${state.loadouts[l.id]?'':'disabled'}>${l.name}</option>`).join('')}</select></label><small>${p.equipment.map(x=>D.MODULES.find(m=>m.id===x)?.name).join('、')||'空槽'} · ${offer?duration(offer.quotes[i].seconds):'请重新选择合法编成'}</small></fieldset>`;}).join('')}
      ${offer?`<p>四段合计 ${duration(offer.seconds)} · 星尘费用 ${number(offer.dustCost)} / 随船回收 ${number(offer.dust)} · 样本费用 ${offer.costSamples} / 回收 ${offer.samples}</p><p data-itinerary-gap="${id}">全程保守缺口 ${number(offer.dustGap)} 星尘 / ${offer.sampleGap} 样本；实际每段分别扣费。</p><p>${escape(offer.reason)}</p>`:''}
      <button class="outline" ${action('plan-save',id)} ${offer?.available?'':'disabled'}>保存四段安排</button>
      ${saved?`<p>${escape(current?.reason||(state.encounters.pending?'先处理等待你决定的动态发现':firstOffer?.reason)||'首段按当前条件执行，后续每次由你确认。')}</p><button class="text-button" ${action('plan-equip',id)}>套用首段编成</button><button class="primary" ${action('plan-start',id)} ${canStart?'':'disabled'}>按已保存安排开始并派遣首段</button>`:''}</details>`;
  }
  function planControls() {
    const q=E.itineraryStatus(state),a=state.expeditions.active;
    if(!q || !a) return '';
    return `<div class="itinerary-controls"><p>本次重访按已确认的四段安排接续 · ${q.paused?'已暂停':'每次接续由你确认'}</p><p>${escape(q.reason)}</p>
      ${q.ready&&!q.paused?`<button class="primary" ${action('plan-next',String(a.token))} data-stage="${a.stage}">${a.stage===3?'领取末段并归航入库':'领取本段并按安排接续'}</button>`:''}
      <button class="outline" ${action(q.paused?'plan-resume':'plan-pause',String(a.token))}>${q.paused?'恢复本次安排':'本次归航后暂停接续'}</button>${q.stage<4?`<button class="text-button" ${action('plan-restore',String(a.token))}>恢复已确认的下一段编成</button>`:''}<button class="text-button" ${action('plan-stop',String(a.token))}>改为逐段手动安排</button></div>`;
  }
  function residentLinks() {
    if(!state.epilogue.ending)return '';
    const h=state.continuation.links||{earned:[],records:[],active:null},a=E.linkStatus(state);
    const reply=r=>{const d=D.RESIDENT_LINKS.find(d=>d.id===r.id),ending=D.ENDINGS.find(d=>d.id===r.ending).title;return `<p>${escape(r.choice==='share'?d.shared:d.cared)}</p><p>这封回信属于「${ending}」之后的共同值班；正式结局没有改变。</p>`;};
    if(h.earned.length>=D.RESIDENT_LINKS.length&&!a) return `<details class="panel resident-links done-fold" id="resident-links" tabindex="-1" data-details-key="resident-link-stories"><summary>发现与居民的回响 · 六封回信都已寄出</summary><div class="link-records">${D.RESIDENT_LINKS.map(d=>{const q=E.linkOffer(state,d.id);return `<article id="link-${d.id}" tabindex="-1"><h3>✓ ${d.name}</h3>${q.record?reply(q.record):''}</article>`;}).join('')}</div></details>`;
    return `<section class="panel resident-links" id="resident-links" tabindex="-1"><div class="section-title"><h2>发现与居民的回响</h2><span>永久回信 ${h.earned.length}/6</span></div><p>接下一份协作，完成一份居民需求或一趟完整远航后，选一种用途寄出回信。没有期限。</p>
      ${a?`<article class="harbor-active"><h3>${D.RESIDENT_LINKS.find(d=>d.id===a.id).name}</h3><p>${escape(a.reason)}</p><button class="outline" ${action('nav','explore')} data-goal-focus="harbor-management">接续居民需求</button><button class="outline" ${action('nav','explore')} data-goal-focus="long-voyages">安排完整远航</button><div class="review-methods">${['share','care'].map(choice=>{const q=E.linkChoiceOffer(state,a.id,choice),d=D.RESIDENT_LINKS.find(d=>d.id===a.id);return `<article><h4>${escape(choice==='share'?d.share:d.care)}</h4><p>交接支出 ${q.dustCost} 星尘 / ${q.costSamples} 样本；一次回收 ${q.dust} 星尘 / ${q.samples} 样本。</p><p>${escape(q.reason)}</p><button class="outline" ${action('link-complete',a.id)} data-link-choice="${choice}" ${q.available?'':'disabled'}>确认此用途并寄出回信</button></article>`;}).join('')}</div></article>`:''}
      <details data-details-key="resident-link-stories" ${a?'open':''}><summary>六份互动与已保存回信</summary>${D.RESIDENT_LINKS.map(d=>{const q=E.linkOffer(state,d.id);return `<article id="link-${d.id}" tabindex="-1"><h3>${q.done?'✓ ':''}${d.name}</h3><p>${escape(d.text)}</p>${q.echo?`<p>${escape(q.echo)}</p>`:''}${q.record?reply(q.record):`<p>${escape(q.reason)}</p>${!q.done?`<button class="outline" ${action('link-accept',d.id)} ${q.available?'':'disabled'}>接下这次协作</button>`:'<p>原始回信损坏，已领取标记保留，不再结算收益。</p>'}`}</article>`;}).join('')}</details></section>`;
  }

  function readyActions() {
    if(!E.reachable(state,'explore'))return '';
    const groups=E.actionCenter(state);
    const row=item=>`<article data-center-key="${item.key}"><strong>${escape(item.title)}</strong><p>${escape(item.detail)}</p><button class="outline" ${action(item.command,item.id)} data-goal-focus="${item.focus}" ${item.stage!==undefined?`data-stage="${item.stage}"`:''}>${item.command==='nav'?'查看操作位置':'确认'+escape(item.title)}</button></article>`;
    return `<section id="arrival-actions" class="arrival-actions action-center" aria-label="智能行动中心"><h2>行动中心</h2><div data-center-ready><h3>现在可以完成</h3>${groups.ready.slice(0,3).map(row).join('')||'<p>当前没有需要领取的报告，按上方目标继续即可。</p>'}</div><details data-details-key="action-center-more"><summary>其他安排 · 准备 ${groups.prepare.length} / 进行 ${groups.ongoing.length} / 稍后 ${groups.later.length}${groups.ready.length>3?` / 其他就绪 ${groups.ready.length-3}`:''}</summary>${groups.ready.length>3?groups.ready.slice(3).map(row).join(''):''}${[['prepare','需要准备'],['ongoing','正在进行'],['later','暂时不重要']].map(([key,title])=>`<h3>${title}</h3>${groups[key].map(row).join('')||'<p>暂无其他安排。</p>'}`).join('')}</details></section>`;
  }

  function longVoyages() {
    if(!state.epilogue.ending) return '';
    const h=state.expeditions,a=h.active,def=a&&D.VOYAGES.find(v=>v.id===a.id);
    const collectionName=id=>D.VOYAGE_COLLECTIONS.find(c=>c.id===id)?.name||id;
    return `<section class="long-voyages" id="long-voyages" tabindex="-1" aria-label="长期远航"><div class="section-title"><h2>长期远航</h2><span>已归航 ${Object.values(h.completed).reduce((n,v)=>n+v,0)} 次 · 纪念 ${h.collections.length}/13</span></div><p>已写完的六章保留在身后。沿图谱验证过的航路分段远航，每段可以换装、回收、调查或保障补给。离线可完成当前阶段；报告、下一段与最终回收始终等待你的确认。</p>
    <details data-details-key="voyage-schedules"><summary>比较三种长期经营调度</summary>${D.VOYAGE_SCHEDULES.map(q=>`<p>${q.name}：${q.detail}</p><button class="outline" ${action('voyage-focus',q.id)} aria-pressed="${state.management.focus===q.id}">采用${q.name}</button>`).join('')}</details>${reviewSupportPicker()}${a?`<article class="voyage-active">${!a.condition?'<p>旧版已编排远航：本次保留原规则与快照；下次新编排才应用环境和长期调度。</p>':''}<h3>${def.name} · 阶段 ${Math.min(4,a.stage+1)}/4</h3><ol class="voyage-stages">${def.stages.map((name,i)=>`<li ${i===a.stage?'aria-current="step"':''}>${i<a.stage?'✓ ':''}${name}</li>`).join('')}</ol><p>随船封存 ${number(a.dust)} 星尘 / ${a.samples} 样本 · 补给 ${a.supplies}/8 · 调查 ${a.insight}/4</p><p>补给为0时下一段耗时增加12%，4份以上减少6%；调查每份缩时3%、减少1个百分点分流。本次远航结束后重新编排。</p>
    ${a.condition?`<p>已锁定航行环境：${D.VOYAGE_CONDITIONS.find(d=>d.id===a.condition).name}</p>`:''}${planControls()}${a.leg?`<div class="harbor-active"><p data-deep-time></p><p>${D.VOYAGE_METHODS.find(m=>m.id===a.leg.choice).name} · 已锁定编成 ${a.leg.equipment.map(x=>D.MODULES.find(m=>m.id===x).name).join('、')||'空槽'} · 分流 ${Math.round(a.leg.diversion*100)}%</p><button class="primary" ${action('deep-claim',String(a.token))} data-stage="${a.stage}" ${state.clock>=a.leg.end?'':'disabled'}>领取阶段报告</button></div>`:a.stage===4?`<p>四段航程已全部完成。${h.completed[a.id]?'再次归航只结算本次回收与新达成的有限纪念。':'首次归航另有6份样本与航线纪念。'}</p><button class="primary" ${action('deep-finish',String(a.token))}>归航入库并封存记录</button>`:`<div class="deep-methods">${D.VOYAGE_METHODS.map(m=>{const p=E.voyagePreview(state,a.id,m.id);return `<article><h4>${m.name}</h4>${deepComparison(a.id,m.id)}<button class="outline" ${action('deep-dispatch',m.id)} data-token="${a.token}" data-stage="${a.stage}" ${p.available?'':'disabled'}>按此方案出发</button></article>`;}).join('')}</div>`}</article>`:`<div class="deep-routes">${D.VOYAGES.map(v=>{const p=E.voyagePreview(state,v.id);return `<article id="deep-route-${v.id}"><h3>${v.name}</h3><p>${v.detail}</p><p>四阶段 · 已归航 ${h.completed[v.id]||0} 次${h.best[v.id]?` · 个人最短航行 ${duration(h.best[v.id])}`:''}</p>${deepComparison(v.id,'secure')}<details data-details-key="deep-plans-${v.id}"><summary>比较三种出航方案与专用舰装</summary>${D.VOYAGE_METHODS.map(m=>`<article><h4>${m.name}</h4>${deepComparison(v.id,m.id,'methods')}</article>`).join('')}</details><button class="outline" ${action('deep-start',v.id)} ${p.available?'':'disabled'}>编排这条远航</button>${planEditor(v.id)}<button class="text-button" ${action('nav','explore')} data-goal-focus="sector-atlas">查看对应图谱</button></article>`;}).join('')}</div>`}
    <details data-details-key="deep-collections"><summary>永久远航纪念与居民来信 · ${h.collections.length}/13</summary>${h.collections.map(id=>`<article><h4>${collectionName(id)}</h4><p>${escape(D.VOYAGE_COLLECTIONS.find(c=>c.id===id).text)}</p></article>`).join('')||'<p>每条航线首次归航，以及不同的回收、调查与补给安排，留下有限纪念。收集不叠永久倍率。</p>'}</details>
    <details data-details-key="deep-first-archives"><summary>永久首航档案 · ${Object.keys(h.archives).length}/3 条航线</summary>${Object.values(h.archives).map(r=>`<article><h4>${D.VOYAGES.find(v=>v.id===r.id).name}</h4><p>首航回收 ${number(r.dust)} 星尘 / ${r.samples} 样本；首航6份样本已领取。</p>${ledgerView(r)}${r.legs.map(l=>`<p>${D.VOYAGES.find(v=>v.id===r.id).stages[l.stage]} · ${D.VOYAGE_METHODS.find(m=>m.id===l.choice).name} · ${l.equipment.map(x=>D.MODULES.find(m=>m.id===x).name+' '+l.levels[x]+'级').join('、')||'空槽'} · ${l.schedule?D.VOYAGE_SCHEDULES.find(d=>d.id===l.schedule).name+' · ':''}${duration(l.seconds)} · ${number(l.dust)} 星尘 / ${l.samples} 样本</p>`).join('')}</article>`).join('')||'<p>首次完成每条航线后，四阶段原始记录永久保存在这里，不参与近期列表轮换。</p>'}</details>
    <details data-details-key="deep-records"><summary>远航档案 · 最近 ${h.records.length}/12 次</summary><p>累计回收 ${number(h.dust)} 星尘 / ${number(h.samples)} 样本；三条航线完成次数、个人最短航行与纪念永久保留。</p>${h.records.map(r=>`<article><h4>${D.VOYAGES.find(v=>v.id===r.id).name} · 第${r.token}航行</h4><p>最终回收 ${number(r.dust)} 星尘 / ${r.samples} 样本${r.firstBonus?` + 首航${r.firstBonus}样本`:''}</p>${ledgerView(r)}${r.legs.map(l=>`<p>${D.VOYAGES.find(v=>v.id===r.id).stages[l.stage]}：${D.VOYAGE_METHODS.find(m=>m.id===l.choice).name} · ${l.equipment.map(x=>D.MODULES.find(m=>m.id===x).name+' '+l.levels[x]+'级').join('、')||'空槽'} · ${l.schedule?D.VOYAGE_SCHEDULES.find(d=>d.id===l.schedule).name+' · ':''}${duration(l.seconds)} · ${number(l.dust)} 星尘 / ${l.samples} 样本</p>`).join('')}</article>`).join('')}</details></section>`;
  }

  function reviewSupportLabel(id) {
    const d=D.REVIEWS.find(x=>x.id===id);return d?`${d.name} · ${d.kind==='time'?'首段航时-5%':d.kind==='cost'?'首段星尘费用-5%':'首段额外1样本'}`:'';
  }
  function reviewSupportPicker() {
    const h=state.continuation.reviews;
    if(!h.earned.length)return '';
    return `<div class="review-support"><label>航前支援许可<select data-review-support="true" data-focus="review-support" ${state.expeditions.active?'disabled':''}><option value="">本次不使用许可</option>${h.earned.filter(id=>!h.used.includes(id)).map(id=>({id})).map(r=>`<option value="${r.id}" ${h.selected===r.id?'selected':''}>${reviewSupportLabel(r.id)}</option>`).join('')}</select></label><p>每份仅能用一次，只作用于对应航线首段；未匹配航线不会消耗。${h.aid?'本次已预留：'+escape(reviewSupportLabel(h.aid.id)):''}</p></div>`;
  }
  function ledgerView(record) {
    const q=E.voyageLedger(record);if(!q)return '';
    const signed=n=>`${n>0?'+':''}${number(n)}`;
    return `<div class="voyage-ledger">${record.condition?`<p>原始航行环境：${D.VOYAGE_CONDITIONS.find(d=>d.id===record.condition).name}；调度按各段出发时锁定。</p>`:''}<p>实际航行 ${duration(q.seconds)} · 平均分流 ${Math.round(q.diversion*1000)/10}%</p><p>航段支出 ${number(q.dustCost)} 星尘 / ${q.costSamples} 样本；随船回收 ${number(q.dust)} 星尘 / ${q.samples} 样本${q.firstBonus?`，首航另 ${q.firstBonus} 样本`:''}。</p><strong>随船净变化 ${signed(q.netDust)} 星尘 / ${signed(q.netSamples)} 样本</strong><small>港内生产另计，不把挂机收入当作随船回收。分流按实际航行时长加权；停港等待不计入航时。</small></div>`;
  }
  function honorsPanel() {
    if(!state.epilogue.ending) return '';
    const claimed=state.continuation.honors.claimed,next=D.HONORS.map(d=>E.honorOffer(state,d.id)).find(q=>!q.claimed),changes=E.recentHarborChanges(state),last=state.expeditions.records[0];
    const nextStory=D.COMMUNITY_STORIES.find(d=>!state.continuation.community.completed.includes(d.id)),terms=nextStory&&D.HARBOR_FOCUSES.map(f=>({...E.communityTerms(state,nextStory.id,f.id),name:f.name}));
    return `<section class="panel" id="long-term-honors" tabindex="-1"><div class="section-title">${V.prop("orbit-honor","collection-prop")}<h2>星港长期荣誉</h2><span>陈列 ${claimed.length}/12</span></div><p>十二项有限纪念，由永久记录证明，手动陈列。没有货币、倍率、每日任务或失效日期。${next?`下一项：${next.name}（${next.value}/${next.target}）。`: '全部已陈列；仍可重访自己的航行纪录。'}</p>
      <div class="honor-showcase" aria-label="已陈列的长期荣誉">${claimed.length?claimed.map(id=>`<span>${D.HONORS.find(d=>d.id===id).name}</span>`).join(''):'第一份纪念等待你亲手放上陈列架。'}</div>
      ${last?`<details data-details-key="latest-voyage-ledger"><summary>最近完整归航 · ${D.VOYAGES.find(v=>v.id===last.id).name}收支</summary>${ledgerView(last)}</details>`:''}
      ${changes.length?`<details data-details-key="recent-harbor-changes"><summary>近期星港变化 · 最近 ${changes.length} 项</summary><ul>${changes.map(c=>`<li>${escape(c.text)}</li>`).join('')}</ul></details>`:''}
      ${terms?`<details data-details-key="management-advice"><summary>下一份协作的经营取舍</summary><p>缺星尘时考虑生产；样本少且愿意预装时考虑接待；主动安排补给时考虑探索。以下采用「${nextStory.name}」的真实报价，只供规划，不自动切换方向。</p><div class="review-methods">${terms.map(q=>`<p>${q.name}：${number(q.dustCost)} 星尘 / ${q.samplesCost} 样本；筹备 ${duration(q.workSeconds)}，或 ${q.tripsRequired} 次补给。</p>`).join('')}</div></details>`:''}
      <div class="honor-groups">${[['budget','航海收支'],['care','补给保障'],['proof','证据收藏'],['life','居民协作']].map(([group,name])=>`<details data-details-key="honors-${group}"><summary>${name} · ${D.HONORS.filter(d=>d.group===group&&claimed.includes(d.id)).length}/3</summary>${D.HONORS.filter(d=>d.group===group).map(d=>{const q=E.honorOffer(state,d.id),focus=d.focus==='sector-reviews'&&!D.SECTORS.some(c=>E.surveyCount(state,c.id)===3)?'sector-atlas':d.focus;return `<article id="honor-${d.id}" tabindex="-1"><h3>${q.claimed?'✓ ':''}${q.name}</h3><p>${q.detail}</p><p>${q.value}/${q.target} · 只保存有限纪念</p><div class="harbor-actions"><button class="outline" ${action('honor-claim',d.id)} ${q.available?'':'disabled'}>${q.claimed?'已经陈列':'亲手陈列这份纪念'}</button><button class="text-button" ${action('nav','explore')} data-goal-focus="${focus}">${focus!==d.focus?'先完成图谱调查':'查看实际进度'}</button></div></article>`;}).join('')}</details>`).join('')}</div></section>`;
  }

  // 港口公告板：一次一份漂流委托，不过期，做完马上换下一份。
  function driftCard() {
    const d = E.drift(state);
    if (!d) return "";
    const next = d.goals.find((g) => !g.done && g.kind !== "dust");
    return `<section class="drift-board" id="drift-board" tabindex="-1" aria-label="港口公告板"><h2 class="rail-heading">港口公告板 · 漂流委托第 ${d.serial} 份</h2><p class="drift-note">${escape(d.note)}</p><ul class="annal-goals">${d.goals.map((g) => `<li class="${g.done ? "is-done" : ""}" data-drift-goal="${g.kind}"><span>${g.done ? "✓ " : ""}${escape(g.label)}</span><span>${number(g.value)} / ${number(g.target)} ${g.unit}</span></li>`).join("")}</ul>${d.ready ? `<button class="primary" ${action("drift-claim", String(d.serial))}>交上委托 · 收到 ${d.cores} 星核</button>` : `<p class="annal-reward">做完能收到 ${d.cores} 星核。没有期限，下一份会在交上以后挂出来。</p>${next && E.reachable(state, "explore") ? `<button class="outline" ${action("nav", "explore")} data-goal-focus="${next.focus}">去${escape(next.label)}</button>` : ""}`}</section>`;
  }
  // 星港年表：结局以后的主线，放在下一个目标下面。一次只看当前这一卷。
  function annalsCard() {
    const a = E.annals(state);
    if (!a) return "";
    const written = a.volumes.filter((v) => v.claimed);
    const book = written.length ? `<details class="annals-written" data-details-key="annals-written"><summary>已写下 ${written.length} 卷</summary>${written.map((v) => `<article><h4>第 ${v.index + 1} 卷「${escape(v.title)}」</h4><p>${escape(v.text)}</p></article>`).join("")}</details>` : "";
    if (a.complete) return `<section class="port-annals" id="port-annals" tabindex="-1" aria-label="星港年表"><h2 class="rail-heading">星港年表 · ${a.total} 卷都已写下</h2><p>年表写满了。之后的日子不用再记，港还在。</p>${book}</section>`;
    const v = a.current, next = v.goals.find((g) => !g.done);
    return `<section class="port-annals" id="port-annals" tabindex="-1" aria-label="星港年表"><h2 class="rail-heading">星港年表 · 第 ${v.index + 1} / ${a.total} 卷</h2><h3>「${escape(v.title)}」</h3><ul class="annal-goals">${v.goals.map((g) => `<li class="${g.done ? "is-done" : ""}" data-annal-goal="${g.kind}"><span>${g.done ? "✓ " : ""}${escape(g.label)}</span><span>${number(g.value)} / ${number(g.target)} ${g.unit}</span></li>`).join("")}</ul>${v.ready ? `<button class="primary" ${action("annals-claim", v.id)}>写下这一卷 · 收到 ${v.cores} 星核</button>` : `<p class="annal-reward">写下这一卷能收到 ${v.cores} 星核。</p>${E.reachable(state, "explore") ? `<button class="outline" ${action("nav", "explore")} data-goal-focus="${next.focus}">去${escape(next.label)}</button>` : ""}`}${book}</section>`;
  }
  // 结局以后首页只留下一个目标、行动中心和星港图；街区、值班记录和纪念陈列收进「星港近况」，想看再展开。
  function homeMore() {
    const parts = `${V.districts(state)}${communityScene()}${honorsHome()}`;
    if (!state.epilogue.ending || !parts) return parts;
    return `<details class="home-more" data-details-key="home-port-more"><summary>星港近况 · 街区、值班记录与纪念陈列</summary>${parts}</details>`;
  }
  function honorsHome() {
    if(!state.epilogue.ending)return '';
    const ready=D.HONORS.map(d=>E.honorOffer(state,d.id)).filter(q=>q.available),claimed=state.continuation.honors.claimed;
    return `<section class="honors-home"><h3>长期纪念陈列 ${claimed.length}/12</h3><p>${ready.length?`${ready.length} 份有限荣誉已达成，等待你亲手陈列。`:'按自己的节奏继续航行与接班；已陈列纪念永久保留。'}</p><button class="outline" ${action('nav','explore')} data-goal-focus="long-term-honors" ${E.reachable(state,'explore')?'':'disabled'}>查看荣誉、收支与近期变化</button>${E.reachable(state,'explore')?'':'<small>本航次累计获得600星尘后开放探索页。</small>'}</section>`;
  }

  function communityScene() {
    if(!state.epilogue.ending) return '';
    const h=state.continuation.community;
    return `<section class="community-scene" aria-label="居民值班区"><h3>星港里的下一班</h3><svg viewBox="0 0 360 116" role="img" aria-label="居民工作牌与已归档值班记录">${D.COMMUNITY_GROUPS.map((g,i)=>{const level=state.management.projects[g.project]||0,count=D.COMMUNITY_STORIES.filter(d=>d.group===g.id&&h.completed.includes(d.id)).length,x=i*120;return `<g transform="translate(${x},0)"><rect class="${level?'is-built':''}" x="8" y="12" width="104" height="70" rx="8"/><text x="60" y="34" text-anchor="middle">${g.id==='meals'?'食堂':g.id==='workshop'?'维修':'通信'} · 工程${level}期</text>${[0,1,2].map(n=>`<rect class="${n<count?'is-built':''}" x="${26+n*23}" y="49" width="15" height="18" rx="3"/>`).join('')}<text x="60" y="105" text-anchor="middle">值班记录 ${count}/3</text></g>`;}).join('')}</svg><p>设施轮廓来自已建工程，点亮的工作牌来自已确认居民回信。通信联络保留原有地址。${E.reachable(state,'explore')?'':'本航次累计获得600星尘后可打开探索页，已有回信继续保留。'}</p><div class="link-markers" aria-label="居民选择留下的星港变化">${(state.continuation.links?.records||[]).map(r=>{const d=D.RESIDENT_LINKS.find(d=>d.id===r.id);return `<span data-link-marker="${r.id}">${escape(r.choice==='share'?d.shared:d.cared)}</span>`;}).join('')}</div><div class="harbor-actions">${D.COMMUNITY_GROUPS.map(g=>`<button class="outline" ${action('nav','explore')} data-goal-focus="community-group-${g.id}" ${E.reachable(state,'explore')?'':'disabled'}>${g.name}</button>`).join('')}</div></section>`;
  }
  function communityPanel() {
    if(!state.epilogue.ending) return '';
    const h=state.continuation.community,a=E.communityStatus(state),missionName=id=>D.MISSIONS.find(m=>m.id===id).name;
    const route=a&&(a.routes.find(id=>!E.missionLock(state,id))||a.routes[0]);
    const supply=a&&(state.result?{action:'explore',focus:'report',label:'处理归航报告'}:state.mission?{action:'explore',focus:'active-mission',label:'查看在途探索'}:state.expeditions.active?E.voyageGoal(state):state.atlas.active?E.surveyGoal(state):state.continuation.reviews.active?E.reviewGoal(state):E.missionPrerequisite(state,route)||{action:'explore',focus:`mission-${route}`,label:'安排匹配补给'});
    const ending=state.epilogue.ending==='city'?'在归航星港接续公共生活。':state.epilogue.ending==='watch'?'值班仍以既有灯塔与安全港联络。':'两处地址各有值班，运输按既有记录交接。';
    return `<section class="panel" id="community-life" tabindex="-1"><div class="section-head"><h2>居民生活与接班</h2><span>回信 ${h.completed.length}/9</span></div><p>${ending}没有期限，挂机生产和实际补给都能推进。</p>${communityScene()}
      ${a?`<article class="harbor-active" id="community-${D.COMMUNITY_STORIES.find(d=>d.id===a.id).group}" tabindex="-1"><h3>${D.COMMUNITY_STORIES.find(d=>d.id===a.id).name}</h3><p>${D.COMMUNITY_STORIES.find(d=>d.id===a.id).detail}</p><p>已锁定${D.HARBOR_FOCUSES.find(f=>f.id===a.mode).name}：${number(a.dustCost)} 星尘 / ${a.samplesCost} 样本。已预装 ${number(a.packedDust)} / ${a.packedSamples}；余款交接时扣除。</p><div class="harbor-actions">${['production','exploration'].map(path=>`<button class="outline" ${action('community-path',path)} data-serial="${a.serial}" aria-pressed="${a.path===path}">${path==='production'?'选择港内筹备':'选择实际补给'}</button>`).join('')}</div><p>港内工作量 <span data-community-produced>${number(a.produced)}</span> / ${number(a.productionGoal)} · <span data-community-time></span></p><progress data-community-progress aria-label="居民协作工作量" max="${a.productionGoal}" value="${a.produced}"></progress><p>匹配补给 ${a.trips}/${a.tripsRequired} 次：${a.routes.map(missionName).join('、')}，或${D.VOYAGES.find(v=>v.id===D.COMMUNITY_GROUPS.find(g=>g.id===D.COMMUNITY_STORIES.find(d=>d.id===a.id).group).voyage).name}完整归航；仅接下后出发并确认的航程计入。</p><p data-community-reason>${escape(a.reason||'准备完成，可以确认交接')}</p><div class="harbor-actions">${a.mode==='reception'?`<button class="outline" ${action('community-pack',String(a.serial))} ${a.dustLeft||a.samplesLeft?'':'disabled'}>预装当前可用资源</button>`:''}<button class="primary" ${action('community-deliver',String(a.serial))} ${a.available?'':'disabled'}>完成协作并阅读回信</button><button class="outline" ${action('nav',supply.action)} data-community-supply data-goal-focus="${supply.focus}">${supply.label}</button></div></article>`:''}
      ${!a?`<div class="community-focus"><p>下一份协作采用当前经营方向；接下后不因方向切换改变条件。</p>${D.HARBOR_FOCUSES.map(f=>`<button class="outline" ${action('community-focus',f.id)} aria-pressed="${state.management.focus===f.id}">${f.name}</button>`).join('')}</div>`:''}
      ${D.COMMUNITY_GROUPS.map(g=>{const next=D.COMMUNITY_STORIES.find(d=>d.group===g.id&&!h.completed.includes(d.id));const records=D.COMMUNITY_STORIES.filter(d=>d.group===g.id&&h.completed.includes(d.id));return `<details id="community-group-${g.id}" tabindex="-1" data-details-key="community-${g.id}" ${a&&D.COMMUNITY_STORIES.find(d=>d.id===a.id).group===g.id?'open':''}><summary>${g.name} · ${records.length}/3</summary>${next&&!a?(()=>{const p=E.communityOffer(state,next.id);return `<article id="community-${g.id}" tabindex="-1"><h3>${next.name}</h3><p>${next.detail}</p><div class="review-methods">${D.HARBOR_FOCUSES.map(f=>{const q=E.communityOffer(state,next.id,f.id);return `<p>${f.name}：${number(q.dustCost)} 星尘 / ${q.samplesCost} 样本；筹备 ${duration(q.workSeconds)}，或 ${q.tripsRequired} 次补给${f.id==='reception'?'；全预装后筹备缩短':''}${f.id==='exploration'?'；可用残骸带与补给线替代':''}。</p>`;}).join('')}</div><p>${escape(p.reason||'现在可以接下；交接时扣除资源')}</p><div class="harbor-actions"><button class="outline" ${action('community-accept',next.id)} data-serial="${p.serial}" ${p.available?'':'disabled'}>接下这份居民协作</button>${p.reason?`<button class="text-button" ${action('nav','explore')} data-goal-focus="harbor-project-${g.project}">查看对应工程与港务需求</button>`:''}</div></article>`;})():''}${records.map(d=>{const r=h.records.find(r=>r.id===d.id);return `<article><h3>✓ ${d.name}</h3><p>${d.letter}</p><small>${r?`${r.path==='production'?'港内筹备':'实际补给'}交接 · ${D.HARBOR_FOCUSES.find(f=>f.id===r.mode).name}`:'首次交接标记保留；原始回信收据不可读'}</small></article>`;}).join('')}</details>`;}).join('')}</section>`;
  }

  function reviewsPanel() {
    if(!D.SECTORS.some(c=>E.surveyCount(state,c.id)===3))return '';
    const h=state.continuation.reviews,a=h.active;
    return `<section id="sector-reviews" class="sector-reviews" tabindex="-1" aria-label="星区证据复查"><div class="section-title"><h2>星区证据复查</h2><span>档案 ${h.earned.length}/9 · 已用许可 ${h.used.length}/9</span></div><p>保留原九节点，复核发现的来源。没有旧发现也能由本次安全观测补录，不必等随机事件。首次归档获得有限回信和一份首段支援；演练不重复发奖。</p>
      ${a?`<article class="harbor-active"><h3>${D.REVIEWS.find(d=>d.id===a.id).name}${a.practice?' · 无奖励演练':''}</h3><p data-review-time></p><p>分流 ${Math.round(a.diversion*100)}% · 已锁定回收 ${number(a.dust)} 星尘 / ${a.samples} 样本</p><div class="progress" role="progressbar" aria-label="证据复查进度" aria-valuemin="0" aria-valuemax="100" data-review-progress><span></span></div><button class="primary" ${action('review-claim',String(a.token))} ${state.clock>=a.end?'':'disabled'}>归档复查与回信</button></article>`:''}
      <div class="review-chains">${D.SECTORS.map(chain=>`<details data-details-key="reviews-${chain.id}" ${D.REVIEWS.find(d=>d.id===(a?.id||h.records.at(-1)?.id))?.chain===chain.id?'open':''}><summary>${chain.name} · ${D.REVIEWS.filter(d=>d.chain===chain.id&&E.reviewDone(state,d.id)).length}/3</summary>${D.REVIEWS.filter(d=>d.chain===chain.id).map(def=>{
        const record=h.records.find(r=>r.id===def.id),done=E.reviewDone(state,def.id),p=E.reviewPreview(state,def.id,'safe');
        return `<article id="review-${def.id}" tabindex="-1"><h3>${done?'✓ ':''}${def.name}</h3><p>${def.detail}</p><p>关联发现：${def.events.map(id=>D.ENCOUNTERS.find(e=>e.id===id).name).join('、')}</p>${done?`<p>${def.letter}</p><small>核验来源：${record?(record.evidence.length?'实际已收藏的相关发现':'本次直接实测补录'):'原始快照不可读，首次结算标记保留'} · ${reviewSupportLabel(def.id)} · ${h.used.includes(def.id)?'许可已使用':'许可可在终章后航前选择'}</small><button class="text-button" ${action('review-start','safe')} data-review-id="${def.id}" data-serial="${h.serial+1}" ${p.available?'':'disabled'}>无奖励安全演练</button>`:
        `<div class="review-methods">${D.REVIEW_METHODS.map(method=>{const q=E.reviewPreview(state,def.id,method.id);return `<div><h4>${method.name}</h4><p>${duration(q.seconds)} · 分流 ${Math.round(q.diversion*100)}%</p><p>费用 ${number(q.dustCost)} 星尘 / ${q.costSamples} 样本；回收 ${number(q.dust)} 星尘 / ${q.samples} 样本</p><small>${q.evidence.length?'旧发现对照缩短15%核验时间':'缺失来源由本次直接观测补齐'} · ${escape(q.reason)}</small><button class="outline" ${action('review-start',method.id)} data-review-id="${def.id}" data-serial="${h.serial+1}" ${q.available?'':'disabled'}>按此方法复查</button></div>`;}).join('')}</div>`}</article>`;
      }).join('')}</details>`).join('')}</div></section>`;
  }

  function sectorAtlas() {
    if(state.discoveries < 3) return '';
    const a=state.atlas, active=a.active;
    return `<section id="sector-atlas" class="sector-atlas" tabindex="-1" aria-label="星区探索图谱"><div class="section-title"><h2>星区探索图谱</h2><span>已调查 ${a.nodes.length} / 9 处</span></div><p>三份归航报告确认了调查入口。选择优先线索，再沿安全短线逐处核验。动态发现可缩短相关调查；所有路径都能安全完成。</p>
    <div class="atlas-space">${V.media("sector",state,{plain:true})}<svg viewBox="0 0 600 400" role="group" aria-label="三条连续调查航线">${D.SECTORS.map((c,i)=>{const n=E.surveyCount(state,c.id);return `${[0,1].map(j=>`<path class="atlas-route ${j+1<n?"is-charted":""}" style="--segment:${i*2+j}" d="M${100+j*200} ${75+i*125}h200"/>`).join("")}${c.nodes.map((name,j)=>`<g class="sector-node ${j<n?'is-complete':''}" role="button" tabindex="0" ${action('sector-select',c.id)} transform="translate(${100+j*200} ${75+i*125})" aria-label="${c.name} · ${name} · ${j<n?'已完成':j===n?'待调查':'待前序线索'}"><rect class="map-hit-area" x="-50" y="-50" width="100" height="100" rx="50" style="fill:transparent;stroke:none"/><circle r="18"/><text text-anchor="middle" y="5">${j<n?'✓':j+1}</text></g>`).join('')}`;}).join('')}</svg></div>
    <div class="sector-chains">${D.SECTORS.map(c=>{const count=E.surveyCount(state,c.id);return `<article><h3>${c.name} · ${count}/3</h3><p>${count===3?`已发现：${c.discovery} · 纪念品「${c.collection}」 · ${c.route}`:`下一项：${c.nodes[count]}`}</p><button class="outline" ${action('sector-select',c.id)} aria-pressed="${a.priority===c.id}">${count===3?'重读发现档案':'优先调查此线'}</button></article>`;}).join('')}</div>
    ${active?`<article class="harbor-active"><h3>${D.SECTORS.find(c=>c.id===active.chain).nodes[active.node]}</h3><p data-survey-time></p><p>锁定收益 ${number(active.dust)} 星尘 + ${active.samples} 样本 · 分流 ${Math.round(active.diversion*100)}%</p><button class="primary" ${action('survey-claim',String(active.token))} ${state.clock>=active.end?'':'disabled'}>归档本次调查</button></article>`:a.priority && E.surveyCount(state,a.priority)<3?`<div class="survey-methods">${D.SURVEY_METHODS.map(m=>{const p=E.surveyPreview(state,a.priority,m.id);return `<article><h3>${m.name}</h3><p>${duration(p.seconds)} · 分流 ${Math.round(p.diversion*100)}% · 支出 ${p.costSamples} 样本</p><p>回收 ${number(p.dust)} 星尘 + ${p.samples} 样本 · 事件证据 ${p.evidence} 份</p><button class="outline" ${action('survey-start',m.id)} data-node="${p.node}" ${p.available?'':'disabled'}>安排调查</button><small>${p.reason}</small></article>`;}).join('')}</div>`:''}
    <details data-details-key="sector-records"><summary>已完成节点与发现档案</summary>${a.nodes.map(n=>`<p>${D.SECTORS.find(c=>c.id===n.chain).nodes[n.node]} · ${D.SURVEY_METHODS.find(m=>m.id===n.approach).name} · ${number(n.dust)} 星尘 / ${n.samples} 样本</p>`).join('')||'<p>首份调查归档后，后续坐标将点亮。</p>'}</details></section>`;
  }

  function shipsBlock() {
    const ships = E.harborShips(state);
    if (!ships) return "";
    const w = ships.waiting;
    const card = w
      ? `<article class="harbor-active ship-waiting"><small>${escape(w.kind)} · 来自${escape(w.origin)}</small><h3>${escape(w.name)}靠港</h3><p>${escape(w.text)}</p><p>${escape(w.line)}</p><div class="harbor-actions"><button class="primary" ${action("ship-receive", w.id)} data-ship-mode="welcome">接待并收下来信</button><button class="outline" ${action("ship-receive", w.id)} data-ship-mode="host" ${w.hostAvailable ? "" : "disabled"}>整备接待 · ${number(w.hostDust)} 星尘 + ${w.hostSamples} 样本</button></div><small>${w.hostReason ? `${escape(w.hostReason)}。` : ""}整备接待会多留下「${escape(w.keepsake)}」和一封回信。船会一直停在泊位上，什么时候接待都行。</small></article>`
      : `<p>${ships.complete ? "六艘船都已接待，港口簿已经写满。" : "下一艘船还在路上。靠港后会出现在这里和行动中心，不需要守着。"}</p>`;
    const book = ships.received.length
      ? `<details class="ship-log" data-details-key="ship-log"><summary>港口簿 · ${ships.received.length} 条</summary>${ships.received.slice().reverse().map(r => `<article><h4>${escape(r.ship.name)} · ${r.mode === "host" ? escape(r.ship.keepsake) : "来信"}</h4><p>${escape(r.line)}</p>${r.mode === "host" ? `<p>${escape(r.ship.hostLetter)}</p>` : ""}</article>`).join("")}</details>`
      : "";
    if (ships.complete && !w) return `<details class="harbor-ships done-fold" id="harbor-ships" tabindex="-1" data-details-key="harbor-ships-done"><summary>来港的船 · ${ships.total} 艘都已接待，港口簿写满了</summary>${book}</details>`;
    return `<section class="harbor-ships" id="harbor-ships" tabindex="-1" aria-label="来港的船"><h3>来港的船 <small>已接待 ${ships.received.length} / ${ships.total} 艘</small></h3>${card}${book}</section>`;
  }
  function regularsBlock() {
    const g = E.harborRegulars(state);
    if (!g) return "";
    const w = g.waiting;
    const card = w
      ? `<article class="harbor-active regular-waiting"><small>${escape(w.kind)} · 来自${escape(w.origin)} · 第 ${number(w.visit)} 次常客来港</small><h3>${escape(w.name)}靠港</h3>${w.firstVisit ? `<p>${escape(w.text)}</p>` : ""}<p>${escape(w.line)}</p><div class="harbor-actions"><button class="primary" ${action("regular-receive", w.id)} data-regular-mode="welcome">接待</button>${w.nextKeepsake ? `<button class="outline" ${action("regular-receive", w.id)} data-regular-mode="host" ${w.hostAvailable ? "" : "disabled"}>整备接待 · ${number(w.hostDust)} 星尘 + ${w.hostSamples} 样本</button>` : ""}</div><small>${w.nextKeepsake ? `${w.hostReason ? `${escape(w.hostReason)}。` : ""}整备接待会留下「${escape(w.nextKeepsake.name)}」（${escape(w.name)}第 ${w.have + 1} / 3 件）。` : `${escape(w.hostReason)}，直接接待就好。`}船会一直停在泊位上，什么时候接待都行。</small></article>`
      : `<p>下一位常客还在路上，大约 ${duration(g.nextIn)} 后靠港。靠港后会出现在这里和行动中心，不需要守着。</p>`;
    const album = `<details class="regular-album" data-details-key="regular-album"><summary>常客纪念册 · ${g.collected} / ${g.total} 件</summary>${g.album.map(a => `<article><h4>${escape(a.name)} <small>${escape(a.kind)} · ${a.items.length} / ${a.total}</small></h4>${a.items.map(k => `<p><strong>${escape(k.name)}</strong>：${escape(k.text)}</p>`).join("") || "<p>整备接待这位常客，就能收下第一件。</p>"}</article>`).join("")}</details>`;
    const recent = g.log.length
      ? `<details class="regular-log" data-details-key="regular-log"><summary>最近来港 · ${g.log.length} 条</summary>${g.log.map(e => `<article><h4>${escape(e.name)} · ${e.keepsake ? `留下「${escape(e.keepsake.name)}」` : "接待"}</h4><p>${escape(e.line)}</p></article>`).join("")}</details>`
      : "";
    return `<section class="harbor-regulars" id="harbor-regulars" tabindex="-1" aria-label="常客船"><h3>常客船 <small>已来港 ${number(g.visits)} 次 · 纪念物 ${g.collected} / ${g.total}</small></h3>${card}${album}${recent}</section>`;
  }
  function tidesBlock() {
    const t = E.harborTides(state);
    if (!t) return "";
    const w = t.waiting, a = t.active;
    const optionCard = (w, o) => o.mode === "guide"
      ? `<article><h4>引潮</h4><p>开闸把潮里的东西引进回收槽 · ${duration(o.seconds)}</p><p>${number(o.dust)} 星尘 + ${o.samples} 样本，多捞上「${escape(w.keepsake)}」</p><button class="outline" ${action("tide-start", w.id)} data-tide-mode="guide" ${o.available ? "" : "disabled"}>引潮</button><small>${o.reason ? `${escape(o.reason)}。` : ""}</small></article>`
      : `<article><h4>守潮</h4><p>守住泊位，等潮自己过去 · ${duration(o.seconds)}</p><p>不花资源</p><button class="primary" ${action("tide-start", w.id)} data-tide-mode="hold">守潮</button></article>`;
    const card = w
      ? `<article class="harbor-active tide-waiting"><small>第 ${w.index + 1} 道潮 · 共 ${t.total} 道</small><h3>${escape(w.name)}</h3><p>${escape(w.text)}</p><p>${escape(w.line)}</p><div class="tide-options">${w.options.map(o => optionCard(w, o)).join("")}</div><small>潮会一直等你决定，不会过期。守潮和引潮都不影响星港生产。</small></article>`
      : a
        ? `<article class="harbor-active tide-active"><small>第 ${a.index + 1} 道潮 · ${a.mode === "guide" ? "引潮" : "守潮"}</small><h3>${escape(a.name)}</h3><p>${escape(a.line)}</p><p data-tide-time>${a.ready ? "潮过去了，可以记进潮汐志" : `潮过去还要 ${duration(a.remaining)}`}</p><button class="primary" ${action("tide-claim", a.id)} ${a.ready ? "" : "disabled"}>记进潮汐志</button></article>`
        : `<p>${t.complete ? escape(t.closing) : "潮还没到。潮信来了会出现在这里和行动中心，不需要守着。"}</p>`;
    const book = t.logged.length
      ? `<details class="tide-log" data-details-key="tide-log"><summary>潮汐志 · ${t.logged.length} 条</summary>${t.logged.slice().reverse().map(r => `<article><h4>${escape(r.tide.name)} · ${r.mode === "guide" ? `引潮，捞上「${escape(r.tide.keepsake)}」` : "守潮"}</h4><p>${escape(r.line)}</p><p>${escape(r.tide.after)}</p></article>`).join("")}</details>`
      : "";
    if (t.complete && !w && !a) return `<details class="harbor-tides done-fold" id="harbor-tides" tabindex="-1" data-details-key="harbor-tides-done"><summary>潮汐回来了 · ${t.total} 道潮都已过去</summary><p>${escape(t.closing)}</p>${book}</details>`;
    return `<section class="harbor-tides" id="harbor-tides" tabindex="-1" aria-label="潮汐回来了"><h3>潮汐回来了 <small>已过去 ${t.logged.length} / ${t.total} 道</small></h3>${card}${book}</section>`;
  }
  function harborPanel() {
    if (!state.epilogue.ending) return "";
    const h = state.management, task = E.harborStatus(state), offers = E.harborOffers(state);
    const missionName = id => D.MISSIONS.find(m => m.id === id).name;
    const planText=t=>!t.plan?'原需求条款保留':t.plan.mode==='production'?`建设/研究的实际支出可抵工作量，最多 ${Math.round(t.plan.workshopCap*100)}%，不减交付费用` : t.plan.mode==='reception'?`可分批预装实际资源；全部预装后值班组筹备 ${duration(Math.ceil(t.workSeconds*t.plan.careFactor))} 即可交付`:'普通安全回收或两港补给也可计入指定准备';
    const terms = t => `<p>交付 ${number(t.dustCost)} 星尘 + ${t.samplesCost} 样本</p><small>完成 ${t.tripsRequired} 次「${missionName(t.mission)}」并领取，或港内生产 ${number(t.productionGoal)} 星尘工作量并筹备 ${duration(t.workSeconds)}，两者选一。</small>`;
    const projectCards = D.HARBOR_PROJECTS.map(p => {
      const offer = E.harborProjectOffer(state, p.id);
      return `<article class="harbor-project" id="harbor-project-${p.id}" tabindex="-1"><h3>${p.name} <small>${offer.level} / 3 期</small></h3><p>${p.benefit}</p>${offer.level < 3 ? `<p>下一期 ${number(offer.dustCost)} 星尘 + ${offer.samplesCost} 样本</p><small>${offer.reason || "条件已齐备，可建设"}</small><button class="outline" ${action("harbor-build", p.id)} data-level="${offer.level}" ${offer.available ? "" : "disabled"}>建设第${offer.next}期</button>` : `<p>三期建成 · 永久保存 · 纪念回信已收藏</p>`}</article>`;
    }).join("");
    const letters = h.collections.map(id => {
      const need = D.HARBOR_NEEDS.find(n => `need-${n.id}` === id), project = D.HARBOR_PROJECTS.find(p => `project-${p.id}` === id);
      return `<article><h4>${need ? need.collection : project.name + " · 三期纪念"}</h4><p>${escape((need || project).letter)}</p></article>`;
    }).join("");
    return `<section class="harbor-management" id="harbor-management" tabindex="-1" aria-label="归航星港经营"><div class="section-title"><div><small>六章之后 · 永久结局保留</small><h2>归航星港经营</h2></div><span>已交付 ${h.stats.deliveries} 份需求</span></div><p>接下居民需求，用生产或航线备好，交付后收到回信、推进工程。没有期限，离线也不会失败。</p>${regularsBlock()}${tidesBlock()}${shipsBlock()}
      <div class="harbor-focuses" aria-label="短期经营方向">${D.HARBOR_FOCUSES.map(f => `<button class="outline" ${action("harbor-focus", f.id)} aria-pressed="${h.focus === f.id}"><strong>${f.name}</strong><small>${f.detail}</small></button>`).join("")}</div><p class="harbor-focus-description">${D.HARBOR_FOCUSES.find(f => f.id === h.focus).detail}</p><p><small>可随时调整，已接需求沿用接单时的费用与工作量。工作量计入接单后的被动生产；生产计划另计真实建设和研究支出。扫描、旧报告和事件奖励不计入。</small></p>
      ${task ? `<article class="harbor-active"><small>${task.from} · 第 ${task.serial} 份 · ${D.HARBOR_FOCUSES.find(f => f.id === task.focus).name}</small><h3>${task.name}</h3><p>${task.description}</p>${terms(task)}<p>${planText(task)}</p>${task.plan?.mode==="reception"?`<p>已预装 ${number(task.plan.packedDust)} 星尘 / ${task.plan.packedSamples} 样本</p><button class="outline" ${action("harbor-pack",String(task.serial))} ${task.dustLeft||task.samplesLeft?"":"disabled"}>预装可用交付资源</button>`:""}<p>指定补给 ${task.trips} / ${task.tripsRequired} 次 · 准备工作量 <span data-harbor-production>${number(task.produced)}</span> / ${number(task.productionGoal)}</p><progress data-harbor-progress max="${task.productionGoal}" value="${task.produced}" aria-label="居民需求准备工作量"></progress><p>港内筹备剩余 <strong data-harbor-preparation></strong></p><p data-harbor-reason>${task.reason || "准备完成，可以交付"}</p><div class="harbor-actions"><button class="primary" ${action("harbor-deliver", String(task.serial))} ${task.available ? "" : "disabled"}>完成交付</button><button class="outline" ${action("nav", "explore")} data-goal-focus="${state.result ? "report" : state.mission ? "active-mission" : E.missionLock(state, task.mission) ? "mission-belt" : `mission-${task.mission}`}">规划探索与样本</button><button class="text-button" ${action("nav", "fleet")}>生产与自动购买预算</button><button class="outline" ${action("harbor-reserve")} ${E.capability(state,"planning")?"":"disabled"}>为交付保留自动购买预算</button></div><small>当前探索：${state.mission ? missionName(state.mission.id) + "，完成后手动或自动领取基础报告" : "尚未派遣"}。自动派遣可完成匹配的安全补给，居民交付由你确认。</small></article>` : `<div class="harbor-offers">${offers.map(n => `<article><small>${n.from}</small><h3>${n.name}</h3><p>${n.description}</p>${terms(n.terms)}<p>${planText(n.terms)}</p><button class="outline" ${action("harbor-accept", n.id)} data-serial="${n.terms.serial}">接下这份需求</button></article>`).join("")}</div>`}
      <div id="harbor-schedule" aria-label="资源调度比较"><h3>资源调度</h3><p data-schedule-rate></p><p data-schedule-task></p><div data-schedule-projects></div><small>时间按现有舰队估算，不假定未来扩建。自动购买可能推迟余额准备；缺少样本需要手动领取安全探索。</small></div>
      <details class="harbor-projects" data-details-key="harbor-projects"><summary>长期工程 · ${Object.values(h.projects).reduce((a,b) => a+b,0)} / 15 期 · 五项有限工程</summary><div class="harbor-project-grid">${projectCards}</div></details>
      <details data-details-key="harbor-letters"><summary>居民回信与纪念品 · ${h.collections.length} / 12</summary>${letters || "<p>首次完成不同需求或三期工程后，回信会收录于此。</p>"}</details>
      <details data-details-key="harbor-history"><summary>近期交付记录与经营统计</summary><p>完成需求 ${h.stats.deliveries} 份 · 匹配补给 ${h.stats.voyages} 次 · 交付星尘 ${number(h.stats.dustSpent)} · 样本 ${h.stats.samplesSpent}</p>${h.history.map(r => `<p>第${r.serial}份 · ${D.HARBOR_NEEDS.find(n => n.id === r.id).name} · ${D.HARBOR_FOCUSES.find(f => f.id === r.focus).name}</p>`).join("") || "<p>尚无交付。每份需求都可以慢慢准备。</p>"}<small>保留最近24次交付；统计、七类回信与五项三期纪念永久保留。</small></details></section>`;
  }
  function encounterPanel() {
    const event = E.encounterOffer(state);
    const history = state.encounters.history;
    if (!event && !history.length && !state.encounters.catalog.length) return "";
    return `<section class="encounter-panel" id="encounter-panel" tabindex="-1" aria-label="动态拾荒发现">${event?V.media("wreck",state):V.prop("resident-letter","collection-prop")}<h2>${event ? event.name : "航行发现记录"}</h2><p>永久发现收藏 ${state.encounters.catalog.length} / ${D.ENCOUNTERS.reduce((n, e) => n + e.choices.length, 0)}</p>${event ? `<p>${event.description}</p><p>本次额外发现 · 普通探索收益独立领取 · 无选择期限</p>${event.choice ? `<p>正在处理 · 剩余 <strong data-encounter-time></strong> · 原结果已锁定</p>` : `<div class="event-choices">${event.choices.map(c => `<button class="outline" ${action("encounter", c.id)} data-token="${event.token}" ${c.available ? "" : "disabled"}><strong>${c.name}</strong><small>+${number(c.dust)} 星尘 · +${c.samples} 样本 · ${duration(c.seconds)}${c.costSamples ? ` · 支出 ${c.costSamples} 样本` : ""}</small></button>`).join("")}</div>`}` : ""}${history.length ? `<details data-details-key="encounter-history"><summary>已记录 ${history.length} 次发现（保留最近32次）</summary>${history.map(r => `<p>${escape(D.ENCOUNTERS.find(e => e.id === r.id).choices.find(c => c.id === r.choice).record)}</p>`).join("")}</details>` : ""}<details data-details-key="encounter-catalog"><summary>永久发现收藏</summary>${state.encounters.catalog.map(key => { const e = D.ENCOUNTERS.find(e => key.startsWith(e.id + ":")); const c = e.choices.find(c => `${e.id}:${c.id}` === key); return `<p>${escape(c.record)}</p>`; }).join("")}</details></section>`;
  }
  let exploreTab = "routes", exploreFocus = null;
  const EXPLORE_TABS = [["routes", "航线与主线"], ["port", "星港居民"], ["voyage", "长期远航"], ["archive", "档案"]];
  function exploreBadge(id) {
    if (id === "routes") return state.result ? "回报待领" : state.mission ? "探索中" : "";
    if (id === "port") return E.harborStatus(state)?.available || E.communityStatus(state)?.available ? "可交付" : "";
    return "";
  }
  function showExploreTab(id) {
    exploreTab = id;
    for (const tab of document.querySelectorAll("[data-explore-tab]")) tab.setAttribute("aria-selected", String(tab.dataset.id === id));
    for (const panel of document.querySelectorAll("[data-explore-panel]")) {
      panel.hidden = panel.dataset.explorePanel !== id;
      if (!panel.hidden) M.flag(panel, "data-enter", "true", 400);
    }
  }
  const PORT_UNLOCKS = [
    "航站页出现星港总览，开放「失落温室」航线，探索途中会遇到更多事件。",
    "停泊区亮起，船可以在星港停靠下来。",
    "归航中枢亮起，开放第二章的三处星域和星港工程。",
  ];
  function meter(label, have, need, hint) {
    const pct = need ? Math.min(100, Math.floor((have / need) * 100)) : 100;
    const gap = Math.max(0, need - have);
    return `<div class="port-meter${gap ? "" : " is-ready"}"><div><span>${label}</span><strong>${number(Math.min(have, need))} / ${number(need)}</strong></div><div class="progress" role="progressbar" aria-label="${label}进度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><span style="width:${pct}%"></span></div><small>${gap ? `还差 ${number(gap)} · ${hint}` : "已备齐"}</small></div>`;
  }
  function portPanel() {
    const port = D.PORT[state.starport];
    const done = portBuilt !== null && D.PORT[portBuilt]
      ? `<div class="port-built" role="status"><span class="port-progress">完工 · 第 ${portBuilt + 1} 期</span><h3>${D.PORT[portBuilt].name}</h3><p>${D.PORT[portBuilt].text}</p><p class="port-unlock">${PORT_UNLOCKS[portBuilt]}</p><button class="text-button" ${action("nav", "home")} data-goal-focus="starport-overview">去航站看星港</button></div>`
      : "";
    if (!port)
      return `<section class="port-panel" id="port-panel" tabindex="-1">${done}<span class="port-progress">星港修复 ${state.starport} / ${D.PORT.length}</span><h2>这里终于可以成为家。</h2><p>归航星港已建成。远航星图已经开放，新的回信正在等待。</p></section>`;
    const ready = state.cores >= port.cores && state.samples >= port.samples;
    return `<section class="port-panel${ready ? " is-ready" : ""}" id="port-panel" tabindex="-1">${done}<span class="port-progress">星港修复 ${state.starport} / ${D.PORT.length}</span><h2>${port.name}</h2><div class="port-meters">${meter("星核", state.cores, port.cores, "跃迁获得")}${meter("样本", state.samples, port.samples, "探索带回")}</div><p class="port-unlock"><span>修好后</span>${PORT_UNLOCKS[state.starport]}</p><button class="${ready ? "primary" : "outline"}" ${action("port")} ${ready ? "" : "disabled"}>${ready ? `动工 · ${port.name}` : "材料还不够"}</button></section>`;
  }
  function explore() {
    const port = D.PORT[state.starport];
    const groups = {
      routes: `${missionReport()}${sectorAtlas()}${encounterPanel()}${reviewsPanel()}${state.mission ? `<section class="mission-status" id="active-mission" tabindex="-1"><h3>${D.MISSIONS.find((m) => m.id === state.mission.id).name} · 探索中</h3><p>剩余 <strong data-mission-time></strong> · 当前分流 ${Math.round(state.mission.diversion * 1000) / 10}% 产量${state.mission.plan ? ` · ${D.EXPEDITION_PLANS.find((p) => p.id === state.mission.plan).name}` : ""}</p><div class="progress" role="progressbar" aria-label="探索进度" aria-valuemin="0" aria-valuemax="100" data-mission-progress><span></span></div>${state.automation.dispatch ? `<button class="outline" ${action("dispatch-stop")}>本次归航后暂停派遣</button>` : ""}</section>` : ""}${epiloguePanel()}${rescuePanel()}${councilPanel()}${campaignPanel()}${chapterMap()}
      <section aria-label="探索航线" id="mission-list" tabindex="-1">${E.missionOptions(state)
        .filter((m) => !m.chapter && !m.campaign && !m.council && !m.rescue)
        .map((m) => {
          const p = E.missionPreview(state, m.id);
          return `<div class="mission-row" id="mission-${m.id}" tabindex="-1"><div><h3>${m.name}</h3><p>${m.detail}</p></div><div class="mission-metrics"><small>${duration(p.seconds)} · 分流 ${Math.round(p.diversion * 100)}%</small><p>成功率 ${Math.round(p.chance * 100)}%<br>成功回收 ${number(p.dust)} 星尘<br>${p.samples} 份样本</p></div><div class="row-action">${voyageComparison(m.id)}<button class="${m.chance < 1 ? "" : "outline"}" ${action("mission", m.id)} ${state.mission || state.result || state.atlas.active || state.expeditions.active || state.continuation.reviews.active ? "disabled" : ""}>${m.chance < 1 ? "风险派遣" : "安全派遣"}</button></div></div>`;
        })
        .join("")}</section>
      ${portPanel()}
<section><div class="section-title"><h2>随舰装备</h2><small>${state.equipped.length} / 2 槽位 · 跃迁保留</small></div>${
        D.MODULES.filter((m) => state.modules[m.id])
          .map((m) => {
            const offer = E.moduleOffer(state, m.id);
            return `<div class="module-row" id="module-${m.id}" tabindex="-1" data-module-id="${m.id}"><div>${V.prop("power-module","module-thumb")}<h3>${m.name}</h3><p>${m.detail}</p></div><small>${state.modules[m.id]} / ${D.MODULE_MAX_LEVEL} 级</small><div class="row-action"><button ${action("equip", m.id)} ${!state.equipped.includes(m.id) && state.equipped.length >= 2 ? "disabled" : ""}>${state.equipped.includes(m.id) ? "卸下" : "装备"}</button>${offer.level < D.MODULE_MAX_LEVEL ? `<button class="outline" ${action("module", m.id)} ${offer.available ? "" : "disabled"}>升级 · ${offer.samples} 样本</button>` : "<small>已达到最高等级</small>"}</div></div>`;
          })
          .join("") ||
        '<p class="empty">回应医院船的信号，或进入裂隙寻找第一件舰装。</p>'
      }</section>
      ${workshop()}`,
      port: `${harborPanel()}${residentPanel()}${residentLinks()}${communityPanel()}${honorsPanel()}`,
      voyage: `${longVoyages()}${loadoutPanel()}`,
      archive: `${routeArchive()}`,
    };
    const tabs = EXPLORE_TABS.filter(([id]) => groups[id].trim());
    // 目标跳转：渲染时就选中目标所在分区，不依赖渲染后的 DOM 切换。
    if (exploreFocus) {
      const owner = tabs.find(([id]) => groups[id].includes(`id="${exploreFocus}"`));
      if (owner) exploreTab = owner[0];
      exploreFocus = null;
    }
    if (!tabs.some(([id]) => id === exploreTab)) exploreTab = tabs[0][0];
    const bar = tabs.length > 1 ? `<div class="explore-tabs" role="tablist" aria-label="探索分区">${tabs.map(([id, name]) => { const badge = exploreBadge(id); return `<button type="button" role="tab" id="explore-tab-${id}" aria-controls="explore-panel-${id}" aria-selected="${id === exploreTab}" ${action("explore-tab", id)} data-explore-tab>${name}${badge ? `<small>${badge}</small>` : ""}</button>`; }).join("")}</div>` : "";
    const mission = state.mission && D.MISSIONS.find((m) => m.id === state.mission.id);
    return staged("exploration-page", "sector", [["report", "归航回报", "等待清点", 55, 43, true], ["active-mission", "探索中", mission ? mission.name : "", 55, 43], ["mission-list", "派遣航线", "安全与风险探索", 77, 34], ["sector-atlas", "星区图谱", `已调查 ${state.atlas.nodes.length}/9`, 22, 34], ["tab:port", "星港居民", "经营与委托", 44, 58, Boolean(exploreBadge("port"))], ["tab:voyage", "长期远航", "航程与装备", 50, 88], ["tab:archive", "档案", "航线与人物", 91, 88]], `<div class="page-header"><div><h1>深空图谱</h1><p>安全探索只分走一部分产量。风险探索要你自己选，派出前能看到预期回收。</p></div></div>${bar}
      ${tabs.map(([id, name]) => `<div class="explore-panel" id="explore-panel-${id}" data-explore-panel="${id}" ${tabs.length > 1 ? `role="tabpanel" aria-labelledby="explore-tab-${id}"` : ""} ${id === exploreTab ? "" : "hidden"}>${groups[id]}</div>`).join("")}`);
  }
  function workshop() {
    const missing = D.MODULES.filter((m) => !state.modules[m.id]);
    return `<details class="workshop" data-details-key="workshop"><summary data-focus="details-workshop">舰装工坊 · ${number(state.samples)} 份样本</summary><p>探索样本可以装配缺少的舰装，也可以将已有舰装升至 ${D.MODULE_MAX_LEVEL} 级。处理过故事的任意选择，都能开放对应图纸。装配后可在上方替换装备，最多同时装备 2 件。</p>${
      missing
        .map((m) => {
          const offer = E.moduleOffer(state, m.id);
          return `<div class="module-row" id="module-${m.id}" tabindex="-1" data-module-id="${m.id}"><div><h3>${m.name}</h3><p>${m.detail}</p>${offer.unlocked ? "" : `<p class="blueprint-lock">${offer.reason}</p>`}</div><small>${offer.unlocked ? `${offer.samples} 份样本` : "图纸未开放"}</small><div class="row-action">${offer.unlocked ? `<button class="outline" ${action("module", m.id)} ${offer.available ? "" : "disabled"}>装配舰装</button>` : ""}</div></div>`;
        })
        .join("") ||
      '<p class="empty">所有舰装均已装配。可以继续升级已有舰装。</p>'
    }</details>`;
  }
  function voyage() {
    return staged("bridge-page", "bridge", [["long-voyages", "长期远航", "航段与补给", 62, 30], ["loadouts", "装备方案", "随舰配置", 18, 62]], `<header class="page-header"><div><h1>远航舰桥</h1><p>每一段都等你确认才出发，出发后编成不会变。</p></div></header>${stageMode ? "" : V.media("bridge", state,{eager:true})}${longVoyages()}${loadoutPanel()}`);
  }
  function residents() {
    return staged("residents-page", "habitat", [["resident-reading", "居民来信", "来自抵达的居民", 18, 64], ["community-life", "居民生活与接班", "值守与协作", 46, 74], ["harbor-management", "星港经营", "需求与设施", 82, 40], ["greenhouse-wing", "生态温室", "永久育种舱", 62, 22]], `<header class="page-header"><div><h1>居民区</h1><p>居民的来信、委托和值班安排都在这里。</p></div></header><div class="habitat-layout">${stageMode ? "" : V.media("habitat",state,{eager:true})}<div class="resident-reading" id="resident-reading" tabindex="-1">${residentRoster()}${residentPanel() || '<h2>第一支船队已安全抵达</h2><p>继续两港交接，居民的下一封信会在主线终章后开放。</p>'}${residentLinks()}</div></div>${state.chapter.includes("nursery")?`<section class="greenhouse-wing" id="greenhouse-wing" tabindex="-1">${V.media("greenhouse",state)}<div><h2>一座温室，留住新的日出。</h2><p>永久育种舱已建成，旧光照记录由新的种植者接续。</p></div></section>`:""}${communityPanel()}${harborPanel()}`);
  }
  function archive() {
    return staged("archive-page", "wreck", [["exhibit-intro", "航行记忆陈列馆", `已归档 ${state.lore.length} 段`, 74, 48], ["route-archive", "航线与人物档案", "重读不会重复结算", 40, 49], ["long-term-honors", "长期荣誉", `${state.continuation.honors.claimed.length}/12`, 20, 84], ["encounter-panel", "航行发现记录", "永久收藏", 30, 29]], `<header class="page-header"><div><h1>航线档案</h1><p>看过的故事和收藏都留在这里，重读不会再拿一次奖励。</p></div></header><div class="exhibit-intro" id="exhibit-intro" tabindex="-1">${stageMode ? "" : V.media("wreck",state,{eager:true})}<div><h2>航行记忆陈列馆</h2><p>已归档 ${state.lore.length} 段决定 · 永久荣誉 ${state.continuation.honors.claimed.length}/12</p><button class="outline" ${action("archive-open")}>打开航线与人物档案</button></div></div><div class="archive-wall" aria-label="航行收藏陈列"><figure>${V.prop("resident-letter")}<figcaption><strong>留存的通信</strong><small>${state.lore.length} 段原始决定</small></figcaption></figure>${Object.values(state.modules).some(Boolean)?`<figure>${V.prop("power-module")}<figcaption><strong>随舰的旧设备</strong><small>${Object.values(state.modules).filter(Boolean).length} 种已获得舰装</small></figcaption></figure>`:""}${state.continuation.honors.claimed.length?`<figure>${V.prop("orbit-honor")}<figcaption><strong>星港的纪念</strong><small>${state.continuation.honors.claimed.length}/12 份永久荣誉</small></figcaption></figure>`:'<div class="museum-vacancy"><h3>留给下一段航程</h3><p>达成荣誉后，可在下方亲手陈列。</p></div>'}</div>${routeArchive()}${honorsPanel()}${encounterPanel()}`);
  }
  function jump() {
    const gain = E.prestigeGain(state);
    return staged("jump-page", "jump", [["jump-console", "星核跃迁", gain > 0 ? `可得 ${number(gain)} 星核` : "积累星尘中", 42, 42, gain > 0], ["jump-history", "最近的航次", `${state.records.length} 条记录`, 16, 50]], `<div class="page-header"><div><h1>星核跃迁</h1><p>用这一航次的积累换星核和永久能力。舰装、故事、样本、修好的星港和远航建设都会保留。</p></div></div>${stageMode ? "" : V.media("jump",state,{eager:true})}<div class="jump-layout" id="jump-console" tabindex="-1"><div><div class="jump-number">${gain || 4} <small>星核${gain ? "可获得" : "起"}</small></div><p>本航次收集 <strong data-run-dust>${number(state.run.dust)}</strong> / ${number(D.PRESTIGE_DUST)} 星尘</p><div class="progress" role="progressbar" aria-label="跃迁进度" aria-valuemin="0" aria-valuemax="100" data-jump-progress><span></span></div><p>星核带来的全舰队产量：×${number(1 + Math.sqrt(state.totalCores) * D.CORE_BOOST)}。这项加成按累计拿到的星核算，花掉星核修复航站或换装扮都不会让它变少。</p><p><small>新航次从 1 艘无人机与 12 星尘开始。临时设施与研究需要重新建设。</small></p>${state.mission || state.result || state.atlas.active || state.expeditions.active || state.continuation.reviews.active ? '<p class="save-warning">请先等待探索或调查归航，并处理报告。</p>' : ""}<button class="primary" ${action("jump")} ${gain && !state.mission && !state.result && !state.atlas.active && !state.expeditions.active ? "" : "disabled"}>${gain ? "开启下一航次" : "尚在积累能量"}</button></div><div><h2>每次都能解锁新工作</h2>${D.CAPABILITIES.map((c) => `<div class="capability-row ${E.capability(state, c.id) ? "unlocked" : ""}"><span>${E.capability(state, c.id) ? "已解锁" : `第 ${c.run} 次跃迁`}</span><div><h3>${c.name}</h3><p>${c.detail}</p></div></div>`).join("")}</div></div><section id="jump-history" tabindex="-1"><h2>最近的航次</h2>${state.records.map((r, i) => `<div class="history-row"><span>${D.ROUTES.find((route) => route.id === r.route).name}</span><span>${duration(r.seconds)}</span><span>+${number(r.gain)} 星核</span></div>`).join("") || '<p class="empty">第一条航线正在由你写下。</p>'}</section>${jumpKeepSection()}${wardrobeSection()}`);
  }
  function updateNumbers() {
    $("#dust-value").textContent = number(state.dust);
    $("#rate-value").textContent = `+${number(E.productionRate(state))} / 秒`;
    $("#core-resource").hidden = state.rebirths === 0 && !state.totalCores;
    $("#core-value").textContent = number(state.cores);
    $("#run-label").textContent = `第 ${state.rebirths + 1} 航次`;
    $("#route-label").textContent = D.ROUTES.find(
      (r) => r.id === state.run.route,
    ).name;
    document.querySelectorAll("[data-buy-id]").forEach((button) => {
      const p = quote(button.dataset.buyId);
      const label = p.count
        ? `建造${p.count > 1 ? ` ×${p.count}` : ""} · ${number(p.cost)} 星尘`
        : "建造已达上限";
      if (button.textContent !== label) {
        if (button.childNodes.length === 1 && button.firstChild.nodeType === Node.TEXT_NODE) button.firstChild.nodeValue = label;
        else button.textContent = label;
      }
      button.disabled = !p.count || p.cost > state.dust;
      const field = (name, text) => {
        const el = $(`[data-buy-${name}="${button.dataset.buyId}"]`);
        if (el) el.textContent = text;
      };
      field("effect", p.count ? `增产 +${number(p.delta)} / 秒` : "");
      field(
        "payback",
        p.payback === null ? "" : `回本约 ${duration(p.payback)}`,
      );
      field(
        "wait",
        !p.count || p.wait === 0
          ? ""
          : p.wait === null
            ? "扫描信标积累星尘"
            : `还需约 ${duration(p.wait)}`,
      );
    });
    document.querySelectorAll("[data-min-dust]").forEach((button) => {
      button.disabled = state.dust < Number(button.dataset.minDust);
    });
    document.querySelectorAll("[data-scan-value]").forEach((el) => {
      el.textContent = number(E.scanValue(state));
    });
    const scanButton = $('[data-action="scan"]');
    if (scanButton) scanButton.disabled = state.clock - state.lastScanClock < 1;
    document.querySelectorAll("[data-run-dust]").forEach((el) => {
      el.textContent = number(state.run.dust);
    });
    const goal = E.nextGoal(state);
    document.querySelectorAll("[data-goal-detail]").forEach(el => el.textContent !== goal.detail && (el.textContent = goal.detail));
    if ($("[data-goal-eta]"))
      $("[data-goal-eta]").textContent =
        goal.etaHint ||
        (goal.eta === 0
          ? "现在可以处理"
          : goal.eta === null
            ? `还需扫描约 ${Math.ceil(Math.max(0, goal.target - goal.value) / E.scanValue(state))} 次，或先启动生产`
            : !goal.estimate || goal.eta <= 60
              ? `约 ${duration(goal.eta)}`
              : `只按现在的产量约 ${duration(goal.eta)}，边建边等会更快`);
    document.querySelectorAll("[data-goal-value]").forEach((el) => {
      el.textContent = number(Math.min(goal.value, goal.target));
    });
    const progress = (selector, value) => {
      const el = $(selector);
      if (el) {
        const percent = Math.max(0, Math.min(100, value * 100));
        el.setAttribute("aria-valuenow", Math.round(percent));
        el.firstElementChild.style.width = `${percent}%`;
      }
    };
    progress("[data-goal-progress]", goal.value / goal.target);
    progress("[data-jump-progress]", state.run.dust / D.PRESTIGE_DUST);
    const remaining = Math.max(0, state.beacon.expiresAt - state.clock);
    document.querySelectorAll("[data-beacon-seconds]").forEach((el) => {
      el.textContent = remaining;
    });
    if(state.clock!==lastItineraryClock) {
      lastItineraryClock=state.clock;
      document.querySelectorAll('[data-itinerary-gap]').forEach(el=>{
        if(!el.getClientRects().length) return;
        const p=E.itineraryOffer(state,el.dataset.itineraryGap,planDraft(el.dataset.itineraryGap));
        if(p) el.textContent=`全程保守缺口 ${number(p.dustGap)} 星尘 / ${p.sampleGap} 样本；实际每段分别扣费。`;
      });
    }
    const review=state.continuation.reviews.active;
    if(review&&$('[data-review-time]')) {
      $('[data-review-time]').textContent=state.clock>=review.end?'复查已完成，等待手动归档':`复查剩余 ${duration(review.end-state.clock)}`;
      progress('[data-review-progress]',(state.clock-review.start)/review.seconds);
      $('[data-action="review-claim"]').disabled=state.clock<review.end;
    }
    const leg=state.expeditions.active?.leg;
    if(leg && $("[data-deep-time]")) $("[data-deep-time]").textContent=state.clock>=leg.end ? "本阶段已完成，等待手动领取报告" : `本阶段剩余 ${duration(leg.end-state.clock)}`;
    const survey=state.atlas.active;
    if(survey && $("[data-survey-time]")) {
      $("[data-survey-time]").textContent=state.clock>=survey.end ? "调查已完成，等待手动归档" : `剩余 ${duration(survey.end-state.clock)}`;
      $('[data-action="survey-claim"]').disabled=state.clock<survey.end;
    }
    const tide=state.continuation.tides?.active;
    if(tide && $("[data-tide-time]")) {
      $("[data-tide-time]").textContent=state.clock>=tide.end ? "潮过去了，可以记进潮汐志" : `潮过去还要 ${duration(tide.end-state.clock)}`;
      $('[data-action="tide-claim"]').disabled=state.clock<tide.end;
    }
    const schedule=E.harborSchedule(state);
    if(schedule && $("#harbor-schedule")) {
      $("[data-schedule-rate]").textContent=`当前可用生产 ${number(schedule.rate)} 星尘/秒 · 自动购买保留 ${number(state.automation.reserve)} 星尘`;
      const t=schedule.task;
      $("[data-schedule-task]").textContent=t?`交付尚需 ${number(t.dustLeft)} 星尘 / ${t.samplesLeft} 样本；港内生产预计 ${t.productionEta===null?'需先启动生产':duration(t.productionEta)}；指定探索预计 ${duration(t.explorationSeconds)}，单次回收 ${number(t.explorationDust)} 星尘 / ${t.explorationSamples} 样本`:'接下需求后可比较生产与探索准备';
      $("[data-schedule-projects]").textContent=schedule.projects.filter(p=>p.level<3).map(p=>`${D.HARBOR_PROJECTS.find(x=>x.id===p.id).name}：差 ${number(p.dustGap)} 星尘 / ${p.samplesGap} 样本，星尘约 ${p.eta===null?'待生产':duration(p.eta)}`).join('；');
    }
    const harbor = E.harborStatus(state);
    if (harbor && $("[data-harbor-production]")) {
      $("[data-harbor-preparation]").textContent = duration(harbor.preparationLeft);
      $("[data-harbor-production]").textContent = number(harbor.produced);
      $("[data-harbor-progress]").value = harbor.produced;
      $("[data-harbor-reason]").textContent = harbor.reason || "准备完成，可以交付";
      $('[data-action="harbor-deliver"]').disabled = !harbor.available;
    }
    const community=E.communityStatus(state);
    if(community&&$('[data-community-produced]')){
      $('[data-community-produced]').textContent=number(community.produced);$('[data-community-progress]').value=community.produced;
      $('[data-community-time]').textContent=`筹备剩余 ${duration(community.secondsLeft)}`;$('[data-community-reason]').textContent=community.reason||'准备完成，可以确认交接';
      $('[data-action="community-deliver"]').disabled=!community.available;
    }
    if ($('[data-encounter-time]')) $("[data-encounter-time]").textContent = duration(Math.max(0, state.encounters.pending.readyAt - state.clock));
    if (state.mission) {
      const m = state.mission;
      if ($("[data-mission-time]"))
        $("[data-mission-time]").textContent = duration(
          Math.max(0, m.end - state.clock),
        );
      progress("[data-mission-progress]", (state.clock - m.start) / m.seconds);
      if ($("[data-terminal-mission-time]")) $("[data-terminal-mission-time]").textContent = duration(Math.max(0, m.end - state.clock));
    }
    if ($("[data-timing-total]")) {
      $("[data-timing-total]").textContent =
        `累计前台 ${duration(state.timing.foregroundSeconds)} · 离线 ${duration(state.timing.offlineSeconds)}`;
      for (const id of ["drone", "research", "report", "prestige"]) {
        const event = state.timing.events[id];
        $(`[data-timing-active="${id}"]`).textContent = event
          ? duration(event.foregroundSeconds)
          : "待记录";
        $(`[data-timing-elapsed="${id}"]`).textContent = event
          ? duration(event.elapsedSeconds)
          : "待记录";
        $(`[data-timing-source="${id}"]`).textContent = event
          ? `第 ${event.run} 航次 · ${{ manual: "手动", auto: "自动", offline: "离线自动" }[event.source]}`
          : "";
      }
    }
    markLamp();
  }
  // 一屏只留一个实色港灯按钮：首页是扫描按钮，其他页是第一个看得见、能按的主操作。
  // 其余主操作在 blueprint.css 里画成港灯线框。
  function markLamp() {
    const main = $("#main");
    if (!main) return;
    const buttons = Array.from(main.querySelectorAll(".primary"));
    const lamp = main.querySelector(".scan-button") || buttons.find((b) => !b.disabled && b.getClientRects().length) || null;
    for (const b of buttons) if ((b === lamp) !== b.hasAttribute("data-lamp")) b.toggleAttribute("data-lamp", b === lamp);
  }
  // Reconcile native DOM locally by stable identity. Unchanged controls remain
  // connected across automation ticks; focused form drafts are not overwritten.
  function patchContent(parent, html) {
    const template = document.createElement("template");
    template.innerHTML = html;
    const key = (n) => n.nodeType === 1 ? n.id || n.dataset.focus || n.dataset.detailsKey || "" : "";
    const compatible = (a, b) => a.nodeType === b.nodeType && (a.nodeType !== 1 || (a.tagName === b.tagName && key(a) === key(b)));
    function sync(host, fresh) {
      const previous = [...host.childNodes], used = new Set();
      let cursor = host.firstChild;
      for (const next of [...fresh.childNodes]) {
        const id = key(next);
        // SVG className is an SVGAnimatedString object, unlike HTML's string.
        // Compare attribute values so input blur cannot replace a pressed icon
        // and move its label between pointerdown and WebKit's click dispatch.
        const node = previous.find(n => !used.has(n) && compatible(n, next) && (id || n.nodeType !== 1 || (n.getAttribute("class") || "") === (next.getAttribute("class") || "")));
        if (!node) {
          host.insertBefore(next, cursor);
          continue;
        }
        used.add(node);
        if (node !== cursor) host.insertBefore(node, cursor);
        if (node.nodeType !== 1) {
          if (node.nodeValue !== next.nodeValue) node.nodeValue = next.nodeValue;
        } else {
          const editing = node === document.activeElement && node.matches("input,textarea,select");
          const keep = name => (["data-in-view","data-cue"].includes(name) && node.matches(".world-scene,.atlas-space")) || (node.tagName === "DETAILS" && name === "open") || (editing && ["value", "checked", "selected"].includes(name));
          for (const attr of [...node.attributes]) if (!keep(attr.name) && !next.hasAttribute(attr.name)) node.removeAttribute(attr.name);
          for (const attr of [...next.attributes]) if (!keep(attr.name) && node.getAttribute(attr.name) !== attr.value) node.setAttribute(attr.name, attr.value);
          if (!editing && node.matches('input[type="checkbox"]')) node.checked = next.checked;
          // Purchase labels belong to updateNumbers. The authored template is
          // empty; clearing that live text during input blur can cancel WebKit's click.
          if (!node.hasAttribute("data-buy-id")) sync(node, next);
        }
        cursor = node.nextSibling;
      }
      for (const node of previous) if (!used.has(node)) node.remove();
    }
    sync(parent, template.content);
  }
  // 星核装扮：页面上的徽记、配色和小拾外观都跟着存档里换上的那件走。
  const EMBLEMS = {
    "emblem-ring": '<path d="M33.5 14A15 15 0 1 1 26 6.2" /><path class="brand-trail" d="M4 33 17 22" /><circle cx="20" cy="20" r="3" />',
    "emblem-lighthouse": '<path d="M15 35h10l-2.5-19h-5z" /><path d="M16 16h8M17.5 11h5v5h-5z" /><path class="brand-trail" d="M23 12.5 35 8M23 14.5h13" /><circle cx="20" cy="9" r="1.2" />',
    "emblem-seed": '<path d="M20 35c-9-6-10-17 0-29 10 12 9 23 0 29z" /><path class="brand-trail" d="M20 35V17" /><path d="M20 24l-5-4M20 28l5-4" />',
    "emblem-sail": '<path d="M17 5v29" /><path d="M17 7l15 19H17z" /><path class="brand-trail" d="M6 34h28" /><path d="M10 34l3 3h18l3-3" />',
  };
  let emblemShown = "";
  function applyWardrobe() {
    const look = E.wardrobeLook(state), root = document.documentElement;
    root.dataset.palette = look.palette;
    root.dataset.helperLook = look.look;
    if (emblemShown === look.emblem) return;
    const svg = document.querySelector(".brand svg");
    if (svg) svg.innerHTML = EMBLEMS[look.emblem] || EMBLEMS["emblem-ring"];
    emblemShown = look.emblem;
  }
  function wardrobePreview(slot, id) {
    if (slot === "palette") return `<span class="wardrobe-swatch" data-palette-swatch="${id}" aria-hidden="true"><i></i><i></i><i></i></span>`;
    if (slot === "look") return `<span class="wardrobe-drone" data-look="${id}" aria-hidden="true">${window.SalvageHelper?.drone || ""}</span>`;
    return `<span class="wardrobe-emblem" aria-hidden="true"><svg viewBox="0 0 40 40">${EMBLEMS[id] || ""}</svg></span>`;
  }
  // 跃迁行装：结局以后，这次跃迁可以花星核把一种船整队带走。选择只在这次跃迁有效。
  // 确认框里写过的行装和价格。自动购买会在确认框打开时加船，价格变了就要重新确认。
  function jumpKeepQuote() {
    const o = jumpKeep && E.jumpKeepOffer(state, jumpKeep);
    return o?.available ? `${o.id}:${o.cost}` : "";
  }
  function jumpKeepSection() {
    if (!state.epilogue.ending) return "";
    const offers = D.BUILDINGS.map((b) => E.jumpKeepOffer(state, b.id));
    if (jumpKeep && !offers.find((o) => o.id === jumpKeep)?.available) jumpKeep = null;
    return `<section class="jump-keep" id="jump-keep" tabindex="-1" aria-label="跃迁行装"><h2>跃迁行装</h2><p>这次跃迁可以花星核，把一种船带进下一航次，开局更快。越贵的船省下的时间越多。${D.BUILDINGS.filter((b) => D.JUMP_KEEP_SCALE[b.id]).map((b) => { const k = D.JUMP_KEEP_SCALE[b.id]; return `${b.name}超过 ${k.free} 艘后，每多 ${k.per} 艘加 1 星核，最多带 ${k.max} 艘。`; }).join("")}只管这一次，下次跃迁再选。</p><div class="jump-keep-options"><button class="outline" ${action("jump-keep", "")} aria-pressed="${!jumpKeep}">不带，从 1 艘无人机开始</button>${offers.map((o) => `<button class="outline" ${action("jump-keep", o.id)} aria-pressed="${jumpKeep === o.id}" ${o.available ? "" : "disabled"}><strong>带上 ${number(o.keep)} 艘${escape(o.name)}</strong><small>${o.available ? `${o.cost} 星核` : escape(o.reason)}</small></button>`).join("")}</div></section>`;
  }
  function wardrobeSection() {
    const w = E.wardrobe(state);
    if (!w.open)
      return `<section id="jump-wardrobe" class="wardrobe" tabindex="-1"><h2>星核装扮</h2><p class="empty">修好归航星港、建完三项永久工程以后开放。到时候攒下的星核可以换航站配色、小拾外观和航站徽记。装扮只改外观，不影响任何数值。</p></section>`;
    const item = (slot, i) => {
      const button = i.worn
        ? `<button class="outline" disabled>正在使用</button>`
        : i.owned
          ? `<button class="outline" ${action("cosmetic-wear", i.id)}>换上</button>`
          : `<button class="${i.buyable ? "primary" : "outline"}" ${action("cosmetic-buy", i.id)} ${i.buyable ? "" : "disabled"}>${i.buyable ? `用 ${i.cores} 星核换` : `需要 ${i.cores} 星核`}</button>`;
      return `<article class="wardrobe-item${i.worn ? " is-worn" : ""}">${wardrobePreview(slot, i.id)}<div><h4>${escape(i.name)}${i.cores ? "" : " <small>原样</small>"}</h4><p>${escape(i.detail)}</p>${button}</div></article>`;
    };
    return `<section id="jump-wardrobe" class="wardrobe" tabindex="-1"><h2>星核装扮</h2><p>只改外观，不影响产量和任何数值。手上有 ${number(w.cores)} 星核，已经收下 ${w.owned} / ${w.total} 件。</p>${w.slots.map((g) => `<div class="wardrobe-slot"><h3>${escape(g.name)}</h3><div class="wardrobe-items">${g.items.map((i) => item(g.slot, i)).join("")}</div></div>`).join("")}</section>`;
  }
  function render() {
    if (rebuilding) return;
    applyWardrobe();
    window.SalvageCloud?.observe?.(state);
    window.SalvageHelper?.observe?.(state);
    if (!V.reachable(state, page)) page = "home";
    document.documentElement.dataset.surface = page;
    // Chapter music follows the main story; it only changes song when the chapter does.
    window.SalvageMusic?.setChapter?.(E.storyChapter(state));
    const goal = E.nextGoal(state);
    const tiers = [40, 120, 150, 600, 1500, 2400, 15000].map(
      (n) => state.run.dust >= n,
    );
    const next = JSON.stringify([
      page,
      buyMode,
      recentStory,
      tiers,
      state.buildings,
      state.research,
      state.run.route,
      state.run.routeChosen,
      E.reachable(state, "explore"),
      E.reachable(state, "jump"),
      goal.title,
      goal.action, goal.focus, goal.label,
      state.cores,
      state.rebirths,
      state.starport,
      portBuilt,
      projectBuilt,
      chatWith,
      E.portChatter(state).map((p) => p.line.id),
      E.portChatter(state).map((p) => E.residentAsk(state, p.id)),
      askThanks,
      state.chapter,
      state.campaign,
      state.council,
      {...state.continuation,community:{...state.continuation.community,active:state.continuation.community.active?{...state.continuation.community.active,produced:undefined}:null}}, itineraryDrafts,
      E.communityStatus(state)?.available,
      Boolean(state.continuation.reviews.active&&state.clock>=state.continuation.reviews.active.end),
      state.expeditions,
      Boolean(state.expeditions.active?.leg && state.clock>=state.expeditions.active.leg.end),
      D.VOYAGES.map(v=>D.VOYAGE_METHODS.map(m=>E.voyagePreview(state,v.id,m.id).available)),
      state.atlas,
      Boolean(state.atlas.active && state.clock >= state.atlas.active.end),
      state.encounters,
      { ...state.management, active: state.management.active ? { ...state.management.active, produced: undefined } : null },
      E.harborStatus(state)?.available,
      D.HARBOR_PROJECTS.map(p => E.harborProjectOffer(state, p.id).available),
      state.mission?.id,
      state.result,
      state.rescue,
      state.epilogue,
      state.afterword,
      state.loadouts,
      state.samples,
      state.equipped,
      state.modules,
      state.discoveries,
      state.mission,
      state.result,
      state.lore,
      state.records,
      state.journal,
      Boolean(state.beacon.expiresAt),
      state.automation,
      lastReturnReport?.seconds,
    ]);
    if (next !== signature) {
      const active = document.activeElement;
      const focus = active?.dataset.focus;
      const hadMainFocus = $("#main").contains(active);
      const editing = active?.matches('input[data-config][type="number"]')
        ? active.value
        : null;
      const openDetails = new Map(
        Array.from(
          $("#main").querySelectorAll("details[data-details-key]"),
          (el) => [el.dataset.detailsKey, el.open],
        ),
      );
      // Removing a focused input can fire change synchronously. It is still being
      // edited, so preserve it without committing a budget or entering render twice.
      rebuilding = true;
      try {
        patchContent($("#navigation"), [
          ["home", "航站"],
          ["fleet", "舰队"],
          ["explore", "探索"],
          ["voyage", "远航"], ["residents", "居民"], ["archive", "档案"],
          ["jump", "跃迁"],
        ]
          .filter(([id]) => V.reachable(state, id))
          .map(
            ([id, label]) =>
              `<button ${action("nav", id)} class="${page === id ? "active" : ""}" ${page === id ? 'disabled aria-current="page"' : id === "fleet" && !state.buildings.drone && page === "home" ? 'disabled title="从下一个目标启动舰队"' : ""}>${icon(id)}${label}</button>`,
          )
          .join(""));
        patchContent($("#main"), (page === "home" ? "" : currentGoal()) + { home, fleet, explore, voyage, residents, archive, jump }[page]());
        Array.from(
          $("#main").querySelectorAll("details[data-details-key]"),
        ).forEach((el) => {
          const inArchive = el.matches("#route-archive, #route-archive details");
          el.open = openDetails.get(el.dataset.detailsKey) ?? (inArchive ? reading.open[el.dataset.detailsKey] : undefined) ?? el.open;
          if (inArchive) {
            if (!el.id) el.id = `read-${el.dataset.detailsKey}`;
            el.dataset.readAnchor = "";
            el._readingOpen = el.open;
          }
        });
        if (focus && !active?.isConnected) {
          const replacement = document.querySelector(
            `[data-focus="${CSS.escape(focus)}"]`,
          );
          if (replacement && editing !== null) replacement.value = editing;
          if (replacement && !replacement.disabled)
            replacement.focus({ preventScroll: true });
          else if (hadMainFocus) $("#main").focus({ preventScroll: true });
        }
      } finally {
        rebuilding = false;
      }
      signature = next;
      M.observe();
    }
    updateNumbers();
    lastPaintClock=state.clock;
  }
  function importText(text, message = "航线记录已接续，恢复前的记录已备份。") {
    try {
      if (conflicted) throw new Error("另一窗口正在运行，请先接续最新进度。");
      state = S.restore(storage, text, Date.now(), {
        expected: persistedText, ...(!blocked ? { snapshot: JSON.stringify(state) } : {}),
      });
      persistedText = JSON.stringify(state);
      lastReturnReport = null;
      absence = null;
      recentStory = null;
      blocked = false;
      backupWarningShown = false;
      $("#save-label").textContent = "自动保存";
      page = "home";
      signature = "";
      closeDialog();
      render();
      toast(message);
      return true;
    } catch (error) {
      toast(`未能接续：${error.message}`);
      return false;
    }
  }
  function previewRestore(text, source, confirmId = "confirm-import", onDone = null) {
    if (conflicted) throw new Error("另一窗口正在运行，请先接续最新进度。");
    const incoming = S.inspect(text), next = incoming.summary, current = S.summarize(state);
    const warnings = [];
    if (blocked) warnings.push("本机记录未正常载入，下表当前一栏不能代表原记录。原文将先备份，建议另外导出原文。");
    else {
      if (next.savedAt < current.savedAt) warnings.push("所选记录的保存时间更早，之后的进度不会合并。");
      if (next.chapter < current.chapter || next.lore.length < current.lore.length || next.starport < current.starport || next.rebirths < current.rebirths || next.residents < current.residents || next.harborDeliveries < current.harborDeliveries || next.harborProjects < current.harborProjects || next.sectors < current.sectors || next.voyages < current.voyages || next.voyageCollections < current.voyageCollections || next.reviewArchives<current.reviewArchives || next.communityLetters<current.communityLetters || next.honors<current.honors || next.residentLinks<current.residentLinks)
        warnings.push("部分永久进度将回到所选记录，请核对章节、修复、跃迁和回信。");
      if ((current.residentLinks>0&&next.linkChoices!==current.linkChoices) || next.ending !== current.ending || current.lore.some(item => next.lore.some(other => item.story === other.story && item.choice !== other.choice)))
        warnings.push("故事选择或结局与当前记录不同，接续后以所选记录为准。");
    }
    if (incoming.legacy) warnings.push("这是旧版航站记录，将按迁移规则接入；旧版原存档（本机与云端）都不会被改写。");
    const rows = [
      ["保存时间", savedDate(current.savedAt), savedDate(next.savedAt)],
      ["主线章节", `第 ${current.chapter} 章`, `第 ${next.chapter} 章`],
      ["星港修复", `${current.starport} / ${D.PORT.length}`, `${next.starport} / ${D.PORT.length}`],
      ["跃迁 / 决定 / 回信", `${current.rebirths} / ${current.lore.length} / ${current.residents}`, `${next.rebirths} / ${next.lore.length} / ${next.residents}`],
      ["故事结局", endingName(current.ending), endingName(next.ending)],
      ["星区节点 / 远航次数 / 远航纪念", `${current.sectors} / ${current.voyages} / ${current.voyageCollections}`, `${next.sectors} / ${next.voyages} / ${next.voyageCollections}`],
      ["经营交付 / 工程期数 / 发现收藏", `${current.harborDeliveries} / ${current.harborProjects} / ${current.encounters}`, `${next.harborDeliveries} / ${next.harborProjects} / ${next.encounters}`],
      ["复查档案 / 居民回信 / 长期荣誉", `${current.reviewArchives} / ${current.communityLetters} / ${current.honors}`, `${next.reviewArchives} / ${next.communityLetters} / ${next.honors}`],
      ["重访安排 / 接续授权", `${current.itineraryPlans} / ${current.itineraryActive ? "本航次" : "无"}`, `${next.itineraryPlans} / ${next.itineraryActive ? "本航次" : "无"}`],
      ["居民回响 / 用途记录", `${current.residentLinks} / ${current.linkChoices}`, `${next.residentLinks} / ${next.linkChoices}`],
      ["星尘", number(current.dust), number(next.dust)],
      ["样本 / 星核", `${number(current.samples)} / ${number(current.cores)}`, `${number(next.samples)} / ${number(next.cores)}`],
    ];
    openDialog("恢复前预览", `<p>来源：${escape(source)}。预览不会发奖或改写进度。</p>
      <table class="restore-preview"><caption>当前航线与所选记录对照</caption><thead><tr><th scope="col">项目</th><th scope="col">当前${blocked ? "（未载入）" : ""}</th><th scope="col">接续后</th></tr></thead><tbody>${rows.map(([name, before, after]) => `<tr><th scope="row">${escape(name)}</th><td>${blocked ? "—" : escape(before)}</td><td>${escape(after)}</td></tr>`).join("")}</tbody></table>
      ${warnings.length ? `<ul class="restore-warnings">${warnings.map(warning => `<li>${escape(warning)}</li>`).join("")}</ul>` : ""}
      <p>接续会完整替换，不叠加资源。当前记录先经备份校验，备份失败就停止；从确认时刻继续，不补算导入前的离线收益。${next.pending ? "有一份待领取报告，会继续等待手动安排。" : next.mission ? "正在进行的航程按原剩余时间继续。" : ""}</p>
      <div class="dialog-actions"><button ${action("cancel")}>取消</button><button class="primary" id="${confirmId}">确认接续记录</button></div>`);
    const confirm = document.getElementById(confirmId);
    confirm.addEventListener("click", () => {
      confirm.disabled = true;
      const ok = importText(text);
      if (dialog.open) confirm.disabled = false;
      onDone?.(ok);
    });
  }
  document.addEventListener("change", async (event) => {
    const target = event.target;
    if(target.dataset.reviewSupport&&!rebuilding) {E.selectVoyageSupport(state,target.value||null);save();render();return;}
    if (target.dataset.planRoute && !rebuilding) {
      const id=target.dataset.planRoute, stage=Number(target.dataset.planStage), steps=planDraft(id);
      if(!D.VOYAGES.some(v=>v.id===id)||!Number.isInteger(stage)||stage<0||stage>3) return;
      if(target.dataset.planField==='choice') steps[stage].choice=target.value;
      else {steps[stage].equipment=[...(target.value==='current'?state.equipped:state.loadouts[target.value]||[])];steps[stage].preset=target.value;}
      itineraryDrafts[id]=steps; signature=''; render(); return;
    }
    if (target.id === "import-file" && target.files?.[0]) {
      const file = target.files[0];
      if (file.size > 4 * 1024 * 1024) {
        toast("记录超过 4 MB，请检查是否选对文件。");
        return;
      }
      try {
        const text = await file.text();
        previewRestore(text, file.name);
      } catch (error) {
        toast(`文件未能读取：${error.message}`);
      }
    }
    if (target.dataset.config && !rebuilding) {
      E.configure(state, {
        [target.dataset.config]:
          target.type === "checkbox" ? target.checked : target.value,
      });
      signature = "";
      render();
      save();
    }
  });
  document.addEventListener("click", (event) => {
    const button = event.target.closest("[data-action]");
    if (!button || button.disabled) return;
    const { action: kind, id } = button.dataset;
    if (kind === "motion-mode") {
      M.set(id);dialog.querySelectorAll('[data-action="motion-mode"]').forEach(el=>el.setAttribute("aria-pressed",String(el.dataset.id===id)));return;
    }
    if (kind === "archive-open") {
      const archive = $("#route-archive"); archive.open = true; archive.querySelector("summary").focus(); archive.scrollIntoView({block:"start"}); return;
    }
    if (kind === "settings") { settings(); return; }
    if (kind === "reading-size") {
      if (!["normal", "large", "larger"].includes(id)) return;
      reading.size = id;
      document.documentElement.dataset.readingSize = id;
      S.saveReading(storage, reading);
      dialog.querySelectorAll('[data-action="reading-size"]').forEach((el) => el.setAttribute("aria-pressed", String(el.dataset.id === id)));
      return;
    }
    if (kind === "archive-current" || kind === "archive-resume") {
      const anchor = reading.anchor, offset = reading.offset;
      const target = kind === "archive-resume" && anchor && document.getElementById(anchor)?.closest("#route-archive") ? anchor : `archive-chapter-${E.routeArchive(state).chapter}`;
      navigate("explore", target);
      if (kind === "archive-resume" && target === anchor)
        window.scrollBy({ top: document.getElementById(target).getBoundingClientRect().top - offset, behavior: "instant" });
      return;
    }
    if (kind === "scene-read") {
      navigate("explore", `story-${id}`);
      return;
    }
    if (kind === "scene-dismiss") {
      recentStory = null;
      render();
      return;
    }
    if(kind==='honor-claim'){if(E.claimHonor(state,id)){save();render();toast('有限荣誉已陈列，永久保留。');M.notice('honor','新的荣誉已陈列',true);}return;}
    if(kind==='community-focus'){if(E.setHarborFocus(state,id)){save();render();toast('下一份居民协作将按新方向准备。');}return;}
    if(kind==='community-accept'){if(E.acceptCommunity(state,id,button.dataset.serial)){save();render();toast('居民协作已接下，条件已锁定，无交付期限。');}return;}
    if(kind==='community-path'){if(E.setCommunityPath(state,button.dataset.serial,id)){save();render();}return;}
    if(kind==='community-pack'){if(E.packCommunity(state,id)){save();render();toast('可用资源已预装，不会被自动购买花掉。');}return;}
    if(kind==='link-accept'){if(E.acceptLink(state,id))toast('已接下协作。请完成一份新的居民需求或一条完整远航。');save();render();return;}
    if(kind==='link-complete'){
      if(E.completeLink(state,id,button.dataset.linkChoice)){save();render();const d=D.RESIDENT_LINKS.find(d=>d.id===id);openDialog('新的居民回信',`<h3>${escape(d.name)}</h3><p>${escape(button.dataset.linkChoice==='share'?d.shared:d.cared)}</p><p>用途、回信与一次结算已永久归档。</p><button class="primary" ${action('cancel')}>收好回信</button>`);}return;
    }
    if(kind==='plan-copy-first') {
      const draft=planDraft(id);itineraryDrafts[id]=draft.map(()=>({...draft[0],equipment:[...draft[0].equipment]}));
      signature='';render();toast('四段草稿已填好。请检查每段预览，再保存；尚未派遣或花费资源。');return;
    }
    if(kind==='community-deliver'){const task=E.communityStatus(state);if(E.deliverCommunity(state,id)){save();render();const story=D.COMMUNITY_STORIES.find(d=>d.id===task.id);openDialog('居民来信',`<h3>${story.name}</h3><p>${story.letter}</p><p>交接完成，回信与星港工作牌已经保存。</p><button class="primary" ${action('community-read-close')}>收好这封回信</button>`);}return;}
    if(kind==='community-read-close'){closeDialog();return;}
    if(kind==='review-start') {if(E.startReview(state,button.dataset.reviewId,id,button.dataset.serial)) {save();render();toast('复查已出发，证据来源和结果已锁定。');}return;}
    if(kind==='review-claim') {if(E.claimReview(state,id)){save();render();toast('复查已归档，首次回信与许可已保存。');}return;}
    if(kind.startsWith('plan-')) {
      let ok=false;
      if(kind==='plan-save') ok=E.saveItinerary(state,id,planDraft(id));
      if(kind==='plan-equip') ok=E.equipItinerary(state,id);
      if(kind==='plan-start') ok=E.startItinerary(state,id);
      if(kind==='plan-next') ok=E.advanceItinerary(state,id,button.dataset.stage);
      if(kind==='plan-pause'||kind==='plan-resume') ok=E.pauseItinerary(state,id,kind==='plan-resume');
      if(kind==='plan-restore') ok=E.restoreItineraryEquipment(state,id);
      if(kind==='plan-stop') ok=E.stopItinerary(state,id);
      save();render();if(ok&&["plan-start","plan-next"].includes(kind))M.notice("departure","远航安排已接续",true);toast(ok?'远航安排已更新，资源和阶段记录已保存。':E.itineraryStatus(state)?.reason||'条件已变化，请核对编成与费用。');return;
    }
    if(kind === 'deep-loadout') { if(E.applyLoadout(state,id)) {save();render();toast('已换装，已出发的阶段仍沿用原编成。');} return; }
    if(kind === 'deep-start') { if(E.startVoyage(state,id)) {save();render();toast('远航已编排，请选择第一段方案。');} return; }
    if(kind === 'deep-dispatch') { if(E.dispatchVoyageLeg(state,button.dataset.token,button.dataset.stage,id)) {save();render();toast('本阶段已出发，收益与编成已锁定。');M.notice('departure','远航舰队正在离港',true);} return; }
    if(kind === 'deep-claim') { if(E.claimVoyageLeg(state,id,button.dataset.stage)) {save();render();toast('阶段报告已记录，回收物仍随船封存。');} return; }
    if(kind === 'deep-finish') { if(E.finishVoyage(state,id)) {save();render();toast('远航已归航入库，永久档案已保存。');M.notice('arrival','远航归来，回收物已入库',true);} return; }
    if (kind === "sector-select") {
      if(E.setSurveyPriority(state,id)) { save(); render(); }
      return;
    }
    if (kind === "survey-start") {
      if(E.startSurvey(state,state.atlas.priority,id,button.dataset.node)) { save(); render(); toast("调查已出发，结果与编成已锁定。"); }
      return;
    }
    if (kind === "survey-claim") {
      if(E.claimSurvey(state,id)) { save(); render(); toast("调查已归档，下一处线索已更新。"); }
      return;
    }
    if (kind === "harbor-pack") { if(E.packHarborNeed(state,id)) {save();render();toast("预装资源已保留。");} return; }
    if (kind === "harbor-reserve") { if(E.reserveHarborNeed(state)) {save();render();toast("预算已保留，交付仍由你确认。");} return; }
    if (kind === "harbor-focus" || kind === "voyage-focus") {
      if (E.setHarborFocus(state, id)) toast("经营方向已调整；已接需求保留原方案。");
      render(); save(); return;
    }
    if (kind === "harbor-accept") {
      if (E.acceptHarborNeed(state, id, button.dataset.serial)) toast("需求已接下。生产和指定探索均可准备，没有期限。");
      render(); save(); return;
    }
    if (kind === "ship-receive") {
      const host = button.dataset.shipMode === "host";
      if (E.receiveShip(state, id, host ? "host" : "welcome")) toast(host ? "已整备接待，纪念物和回信收进港口簿。" : "已接待，来信收进港口簿。");
      render(); save(); return;
    }
    if (kind === "drift-claim") {
      const d = E.drift(state);
      if (d && E.claimDrift(state, Number(id))) toast(`委托交上了，收到 ${d.cores} 星核。公告板上挂出了下一份。`);
      render(); save(); return;
    }
    if (kind === "annals-claim") {
      const v = E.annals(state)?.claimable;
      if (v && E.claimAnnal(state, id)) openDialog(`星港年表 · 第 ${v.index + 1} 卷`, `<h3>「${escape(v.title)}」</h3><p>${escape(v.text)}</p><p>收到 ${v.cores} 星核，可以在跃迁页的星核装扮里用。</p>`);
      render(); save(); return;
    }
    if (kind === "cosmetic-buy" || kind === "cosmetic-wear") {
      const name = D.WARDROBE.flatMap((g) => g.items).find((i) => i.id === id)?.name || "";
      const done = kind === "cosmetic-buy" ? E.buyCosmetic(state, id) : E.wearCosmetic(state, id);
      if (done) toast(kind === "cosmetic-buy" ? `已经用星核换下「${name}」，现在就换上了。` : `已经换上「${name}」。`);
      render(); save(); return;
    }
    if (kind === "regular-receive") {
      const host = button.dataset.regularMode === "host";
      if (E.receiveRegular(state, id, host ? "host" : "welcome")) toast(host ? "已整备接待，纪念物收进常客纪念册。" : "已接待常客。");
      render(); save(); return;
    }
    if (kind === "tide-start") {
      const guide = button.dataset.tideMode === "guide";
      if (E.startTide(state, id, guide ? "guide" : "hold")) toast(guide ? "已开闸引潮，潮会更快过去。" : "已守住泊位，等潮自己过去。");
      render(); save(); return;
    }
    if (kind === "tide-claim") {
      if (E.claimTide(state, id)) toast("这一道潮过去了，已记进潮汐志。");
      render(); save(); return;
    }
    if (kind === "harbor-deliver") {
      if (E.deliverHarborNeed(state, id)) toast("居民需求已交付，回信与下一轮目标已保存。");
      render(); save(); return;
    }
    if (kind === "harbor-build") {
      if (E.buildHarborProject(state, id, button.dataset.level)) {toast("星港工程已建成一期，总览与后续任务能力已更新。");M.notice("build","永久工程已建成一期",true);}
      render(); save(); return;
    }
    if (kind === "port-region") { showPortRegion(id); return; }
    if (kind === "chat") { chatWith = chatWith === id ? null : id; askThanks = null; signature = ""; render(); return; }
    if (kind === "ask-accept") { if (E.acceptAsk(state, id)) { save(); toast("请求已接下，之后的进度会记在对话里。"); } signature = ""; render(); return; }
    if (kind === "ask-drop") { if (E.dropAsk(state)) { save(); toast("已放下。之后还能再接，进度会重新计算。"); } signature = ""; render(); return; }
    if (kind === "ask-claim") {
      const ask = E.residentAsk(state, id), level = E.residentTrust(state, id)?.level || 0, reward = E.claimAsk(state);
      if (reward) {
        const letter = (E.residentTrust(state, id)?.level || 0) > level;
        askThanks = { person: id, text: ask.thanks, letter };
        save(); toast(letter ? `收下 ${reward} 份样本，还有一封来信。` : `收下 ${reward} 份样本。`);
      }
      signature = ""; render(); return;
    }
    if (kind === "region-go" || kind === "region-next") {
      const goal = E.nextGoal(state);
      closeDialog(); navigate(kind === "region-next" ? goal.action : "explore", kind === "region-next" ? goal.focus : id);
      return;
    }
    if (kind === "current-goal") {
      const goal = E.nextGoal(state);
      navigate(goal.action, goal.focus);
      return;
    }
    if (kind === "spot-focus") {
      focusSection(id);
      return;
    }
    if (kind === "terminal" || kind === "spot") {
      navigate(id, button.dataset.terminalFocus);
      return;
    }
    if (kind === "explore-tab") {
      showExploreTab(id);
      return;
    }
    if (kind === "nav") {
      navigate(id, button.dataset.goalFocus);
      return;
    }
    if (kind === "cancel") {
      closeDialog();
      return;
    }
    if (kind === "return-report") {
      showReturn();
      return;
    }
    if (kind === "return-next") {
      const goal = E.nextGoal(state);
      closeDialog();
      navigate(goal.action, goal.focus);
      dialogOrigin = document.activeElement;
      return;
    }
    if (kind === "scan") {
      const gain = E.scan(state);
      if (gain) {
        button.classList.remove("flash");
        void button.offsetWidth;
        button.classList.add("flash");
        M.notice("scan", `星尘 +${number(gain)}`);
      }
    } else if (kind === "buy") {
      const count = E.buy(
        state,
        id,
        buyMode === "max" ? "max" : Number(buyMode),
      );
      if (count) {
        toast(`建造 ${count} 艘${D.BUILDINGS.find((b) => b.id === id).name}。`);
        M.notice("build","设备已激活");
      }
    } else if (kind === "mode") buyMode = id;
    else if (kind === "route") { if (E.chooseRoute(state, id)) toast("航线已确认，当前目标已更新。"); }
    else if (kind === "research") { if (E.research(state, id)) toast(`研究完成：${D.RESEARCH.find(r => r.id === id).name}。`); M.notice("research","研究节点已点亮"); }
    else if (kind === "beacon") { const gain = E.claimBeacon(state); if (gain) toast(`信标补给 +${number(gain)} 星尘。`); }
    else if (kind === "prepare")
      E.prepareMission(state, button.dataset.mission, id);
    else if (kind === "mission") {
      const mission = D.MISSIONS.find((m) => m.id === id);
      if (mission.chance < 1) {
        const p = E.missionPreview(state, id);
        openDialog(
          "进入裂隙回声？",
          `<p>探索将持续 ${duration(p.seconds)}，分流 ${p.diversion * 100}% 的产量。成功率 ${Math.round(p.chance * 100)}%，成功可带回舰装，失败仍带回 1 份样本。</p><div class="dialog-actions"><button ${action("cancel")}>继续安全回收</button><button class="outline" ${action("risk", id)}>确认风险派遣</button></div>`,
        );
        return;
      }
      if (E.startMission(state, id)) { recentStory = null; M.notice("departure","探索船正在离港",true); toast(`探索已派遣，约 ${duration(state.mission.seconds)} 后归航。`); }
    } else if (kind === "risk") {
      if (E.startMission(state, id)) { recentStory = null; M.notice("departure","探索船正在离港",true); toast(`探索已派遣，约 ${duration(state.mission.seconds)} 后归航。`); }
      closeDialog();
    } else if (kind === "claim") {
      const story = state.result?.story;
      if (E.claimMission(state, id || undefined)) {
        recentStory = E.storyScene(state, story)?.response.length
          ? story
          : null;
        toast(story ? "重要发现已永久归档，故事奖励已入库。" : "探索回收物已入库，当前目标已更新。");
        M.notice(story?"discovery":"arrival",story?"重要发现已永久归档":"回收物已送达",Boolean(story));
      }
    } else if (kind === "encounter") {
      if (E.chooseEncounter(state, button.dataset.token, id)) toast("发现处理方案已确认，结果与航行记录会自动保存。");
    } else if (kind === "resident-accept") E.acceptResidentRequest(state, id);
    else if (kind === "resident-reply") {
      if (E.completeResidentRequest(state, id, button.dataset.reply)) toast("回信与收藏已归档。星港的日常还会继续。");
    } else if (kind === "equip") E.equip(state, id);
    else if (kind === "loadout-save") {
      if (E.saveLoadout(state, id))
        toast(`${D.LOADOUTS.find((p) => p.id === id).name}方案已保存。`);
    } else if (["loadout-apply", "loadout-quick"].includes(kind)) {
      if (E.applyLoadout(state, id))
        toast("装备方案已切换，当前生产按新装备运行；已出发航程保留原准备。");
    } else if (kind === "port-focus") {
      const offer = E.portFocusOffer(state, id);
      if (!offer?.available) return;
      openDialog(
        "确定港口建设重点？",
        `<p>${offer.name}：${offer.detail}</p><p>使用 ${offer.samples} 份样本，建成后永久保留，不能重新选择。三种方向都能继续主线，所有结局均保留入口。</p><div class="dialog-actions"><button ${action("cancel")}>继续比较</button><button class="primary" ${action("confirm-port-focus", id)}>建设${offer.name}</button></div>`,
      );
      return;
    } else if (kind === "confirm-port-focus") {
      if (E.buildPortFocus(state, id)) {
        closeDialog();
        toast(
          `${D.PORT_FOCUSES.find((p) => p.id === id).name}已建成，航程预览已更新。`,
        );
      }
    } else if (kind === "rescue-energy") {
      const offer = E.rescueEnergyOffer(state, id);
      if (!offer?.available) return;
      openDialog(
        "安排本章救援供电？",
        `<p>${offer.name}：${offer.detail}</p><p>本章统一使用此方案，确认后保存，使用 ${offer.samples} 份样本。三队均能安全抵达。</p><div class="dialog-actions"><button ${action("cancel")}>继续比较</button><button class="primary" ${action("confirm-rescue-energy", id)}>确认供电安排</button></div>`,
      );
      return;
    } else if (kind === "confirm-rescue-energy") {
      if (E.arrangeRescueEnergy(state, id)) {
        closeDialog();
        toast("救援供电已安排，每队出发前逐项确认应答。");
      }
    } else if (kind === "rescue-berth") {
      if (E.confirmBackupBerth(state))
        toast("备用泊位与接班人已确认，等待没有期限。");
    } else if (kind === "rescue-check") {
      if (E.confirmRescue(state, button.dataset.mission, id))
        toast(
          `${D.RESCUE_CONFIRMATIONS.find((c) => c.id === id).name}已记录。`,
        );
    } else if (kind === "keeper-protocol") {
      if (E.adoptKeeperProtocol(state))
        toast("新守灯协议已共同签署，等待名单清空。");
    } else if (kind === "epilogue-confirm") {
      if (E.confirmEpilogue(state, id)) toast("居民交接已保存，不消耗资源。");
    } else if (kind === "ending-preview") {
      const offer = E.endingOffer(state, id);
      if (!offer || (!offer.available && !state.epilogue.ending)) return;
      openDialog(
        `${state.epilogue.ending ? "尾声重读" : "结局预览"} · ${offer.title}`,
        `${endingText(offer, "preview")}<p>${state.epilogue.ending ? "此处仅为阅读，不会改写已经确认的结局。" : "这是永久结局，确认后不能改选。无需资源，不重置进度；结局后仍能自由游玩。"}</p><div class="dialog-actions"><button ${action("cancel")}>${state.epilogue.ending ? "返回星港" : "继续比较"}</button>${offer.available ? `<button class="primary" ${action("confirm-ending", id)}>确认结局 · ${offer.title}</button>` : ""}</div>`,
      );
      return;
    } else if (kind === "confirm-ending") {
      if (E.chooseEnding(state, id)) {
        closeDialog();
        toast("六章主线已完成。你的结局永久保留，星港仍然继续运转。");
      }
    } else if (kind === "module") {
      if (E.buildModule(state, id))
        toast(
          `${D.MODULES.find((m) => m.id === id).name}已升至 ${state.modules[id]} 级。${state.equipped.includes(id) ? "舰装效果已生效。" : "可在随舰装备中替换装备。"}`,
        );
    } else if (kind === "port") {
      const stage = state.starport; if (E.repairPort(state)) {portBuilt = stage; portLit = { id: ["atlas", "docking", "hub"][stage], drawnAt: 0 }; toast(`${D.PORT[stage].name}完工。`);M.notice("lights","星港供电已接通",true);}
    } else if (kind === "project") {
      if (E.buildProject(state, id)) {
        projectBuilt = id;
        portLit = { id, drawnAt: 0 };
        toast(`${D.PROJECTS.find((p) => p.id === id).name}已建成，永久效果已生效。`);
        M.notice("build","永久工程已经接通",true);
      }
    } else if (kind === "dispatch-stop") {
      E.configure(state, { dispatch: false });
      toast("本次探索继续。归航后将等待你的下一次安排。");
    } else if (kind === "jump" || (kind === "confirm-jump" && jumpKeepQuote() !== jumpQuote)) {
      if (kind === "confirm-jump") toast("跃迁行装的价格刚刚变了，请再确认一次。");
      jumpQuote = jumpKeepQuote();
      openDialog(
        "开启下一航次？",
        `<p>获得 ${E.prestigeGain(state)} 星核，并解锁${D.CAPABILITIES.find((c) => c.run === state.rebirths + 1)?.name || "新航次"}。</p><p>临时设施、研究和本轮星尘重置。舰装、故事、样本、星核、星港修复与远航建设保留，新航次携带 1 艘无人机与 12 星尘。</p>${(o => o?.available ? `<p>跃迁行装：花 ${o.cost} 星核，带上 ${number(o.keep)} 艘${escape(o.name)}。</p>` : "")(jumpKeep && E.jumpKeepOffer(state, jumpKeep))}<div class="dialog-actions"><button ${action("cancel")}>继续这一航次</button><button class="primary" ${action("confirm-jump")}>启航</button></div>`,
      );
      return;
    } else if (kind === "jump-keep") {
      jumpKeep = id || null;
      signature = "";
    } else if (kind === "confirm-jump") {
      const keep = jumpKeep && E.jumpKeepOffer(state, jumpKeep)?.available ? jumpKeep : null;
      if (E.prestige(state, keep ? { keep } : {})) {
        jumpKeep = null;
        recentStory = null;
        closeDialog();
        page = "fleet";
        toast("新的航次已开始，自动购买已启动。");
        M.notice("jump","能量释放，下一条航线已开启",true);
      }
    } else if (kind === "export") {
      exportSave();
      return;
    } else if (kind === "raw-export" || kind === "backup-export") {
      try {
        const text = kind === "raw-export" ? storage.getItem(S.KEY) : S.readBackup(storage, id)?.text;
        if (text === null || text === undefined) toast("还没有可导出的本机记录。");
        else downloadText(text, kind === "raw-export" ? "拾荒航线-本机原文" : "拾荒航线-备份原文");
      } catch (error) { toast(`未能导出：${error.message}`); }
      return;
    } else if (kind === "checkpoint") {
      if (blocked || !save()) return;
      try {
        S.checkpoint(storage, JSON.stringify(state), "manual", $("#backup-label")?.value || "");
        settings();
        toast("手动备份已保存并通过写入校验。");
      } catch (error) { toast(`备份未能完成：${error.message}。当前进度未被替换。`); }
      return;
    } else if (kind === "import") {
      $("#import-file").click();
      return;
    } else if (kind === "reset") {
      openDialog(
        "重新从寂静航站出发？",
        `<p>当前航线会先备份，再从零开始。旧版航站记录会保留。</p><div class="dialog-actions"><button ${action("cancel")}>留下</button><button ${action("confirm-reset")}>重新启航</button></div>`,
      );
      return;
    } else if (kind === "confirm-reset") {
      try {
        if (conflicted) throw new Error("另一窗口正在运行");
        state = S.reset(storage, Date.now(), { expected: persistedText, ...(!blocked ? { snapshot: JSON.stringify(state) } : {}) });
        persistedText = JSON.stringify(state);
        lastReturnReport = null;
        absence = null;
        recentStory = null;
        blocked = false;
        page = "home";
        closeDialog();
      } catch (_) {
        toast("备份未能完成，当前记录已保留。");
        return;
      }
    } else if (kind === "backup") {
      try {
        const entry = S.readBackup(storage, id || "previous");
        if (entry) previewRestore(entry.text, entry.label || "本机备份", "confirm-backup");
        else toast("这份备份已变化，请重新打开设置。");
      } catch (error) {
        toast(error.message);
      }
      return;
    } else if (kind === "legacy") {
      try {
        const text = storage.getItem(S.LEGACY_KEY);
        if (!text) {
          toast("这台设备上还没有旧航站记录。");
          return;
        }
        previewRestore(text, "本机旧航站（完整旧记录仍会封存）", "confirm-legacy");
      } catch (error) {
        toast(`旧记录未能读取：${error.message}`);
      }
      return;
    }
    render();
    if (!["scan", "mode"].includes(kind)) save();
  });
  chatterPeople();
  render();
  if (loaded.error) {
    $("#save-label").textContent = "保存已暂停";
    openDialog(
      "记录暂未能接续",
      `<p>${escape(loaded.error)}</p><p>原记录仍保留在本机，自动保存已经暂停。可先导出原文，再进入设置检查备份或导入记录。</p><div class="dialog-actions"><button ${action("raw-export")}>导出本机原始记录</button><button ${action("settings")}>查看备份与设置</button></div>`,
    );
  } else if (loaded.legacy)
    openDialog(
      "选择你的启航方式",
      `<p>这台设备上已有旧航站记录。可以继承星尘、星核和匹配舰队，也可以从一艘新无人机开始体验航线。</p><p>旧研究、远征和未领取奖励会完整封存，旧存档本身不会被改写。</p><div class="dialog-actions"><button ${action("cancel")}>从零启航</button><button class="primary" ${action("legacy")}>继承旧航站</button></div>`,
    );
  else if (lastReturnReport) showReturn();
  if (loaded.report?.seconds > 0 && !blocked) save();
  setInterval(() => {
    if(document.hidden || !wasVisible)return;
    const offline = !wasVisible || Date.now() - state.lastAt > 30000;
    const report = E.advance(state, Date.now(), {
      offline,
      active: !offline,
      report: Boolean(absence) || offline,
    });
    if (absence) addAbsence(report);
    else if (offline && report.seconds >= 60 && !blocked) {
      lastReturnReport = report;
      save();
      if (!dialog.open) showReturn(report);
    }
    if(state.clock!==lastPaintClock)render();
  }, 250);
  setInterval(() => { if(!document.hidden&&wasVisible)save(); }, 5000);
  function syncVisibility(visible) {
    if (visible === wasVisible) { save(); return; }
    rememberReading();
    state.beacon.expiresAt = 0;
    const report = E.advance(state, Date.now(), {
      offline: !wasVisible,
      active: wasVisible,
      report: !wasVisible,
    });
    if (!wasVisible && absence) {
      addAbsence(report);
      const summary = E.returnReport(state, absence.before, absence.totals);
      absence = null;
      if (summary.seconds >= 60 && !blocked) {
        lastReturnReport = summary;
        if (!dialog.open) showReturn(summary);
      }
    }
    wasVisible = visible;
    document.documentElement.dataset.paused = String(!visible);
    if (!wasVisible)
      absence = {
        before: E.progressSnapshot(state),
        totals: {
          seconds: 0,
          dust: 0,
          spentDust: 0,
          missionsCompleted: 0,
          reportsClaimed: 0,
          capped: false,
        },
      };
    save();
    render();
  }
  document.addEventListener("visibilitychange", () => syncVisibility(!document.hidden));
  window.addEventListener("pagehide", () => syncVisibility(false));
  window.addEventListener("pageshow", (event) => {
    if (event.persisted || !wasVisible) syncVisibility(!document.hidden);
  });
  window.addEventListener("beforeunload", () => { rememberReading(); save(); });
  window.addEventListener("storage", (event) => {
    if (event.key !== S.KEY && event.key !== null) return;
    conflicted = true;
    blocked = true;
    $("#save-label").textContent = "另一窗口正在运行";
    openDialog(
      "另一窗口接续了航线",
      `<p>自动保存已暂停，避免覆盖另一窗口的进度。你可以导出当前记录，或接续最新的航线。</p><div class="dialog-actions"><button ${action("export")}>导出当前记录</button><button class="primary" id="reload-game">接续最新进度</button></div>`,
    );
    $("#reload-game").addEventListener("click", () => location.reload(), {
      once: true,
    });
  });
  // Optional cloud save: sees saves only through these calls and restores only through
  // the same backup-first paths a player uses for imports.
  window.SalvageCloud?.attach({
    storage,
    bootText: loaded.source ?? null,
    currentText: () => persistedText ?? null,
    blocked: () => blocked || conflicted,
    inspect: (text) => S.inspect(text),
    summary: () => S.summarize(state),
    summaryOf: (text) => S.inspect(text).summary,
    schema: () => `${state.schema}/${state.version}`,
    checkpoint: (text, label) => S.checkpoint(storage, text, "manual", label),
    importText, previewRestore, openDialog, closeDialog, toast, escape, number,
    dialogOpen: () => dialog.open,
    gameVersion: D.GAME_VERSION,
    progressLine: () => {
      const s = S.summarize(state);
      return `进度：第 ${s.chapter} 章 · 跃迁 ${number(s.rebirths)} 次 · 星港修复 ${number(s.starport)}${s.ending ? ` · 结局：${endingName(s.ending)}` : ""}`;
    },
  });
  // Ratings start from what this save already holds, so earlier moments are never asked late.
  window.SalvageCloud?.observe?.(state);
  // 小拾 only reads progress and the next goal; its own record stays outside the save.
  window.SalvageHelper?.attach({
    storage,
    goal: () => E.nextGoal(state),
    navigate: (target, focus) => navigate(target, focus),
    dialogOpen: () => dialog.open,
  });
  window.SalvageHelper?.observe?.(state);
})();
