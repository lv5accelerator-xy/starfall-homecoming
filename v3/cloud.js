/* v3 cloud save. Optional: without sign-in nothing loads and the game is unchanged. */
(function () {
  "use strict";
  const C = globalThis.SalvageCloudCore;
  const SDK = "https://www.gstatic.com/firebasejs/12.17.0";
  const LABELS = {
    off: "未登录", connecting: "正在连接", synced: "已同步", pending: "等待同步", syncing: "正在同步",
    choose: "需要你选择", offline: "离线", error: "同步失败", large: "已停止自动同步",
  };
  let bridge = null, adapter = null, unsubscribe = null, meta = C.normalizeMeta(null);
  let uid = null, name = "", status = "off", detail = "登录后可在其他设备继续同一份进度。";
  let timer = null, busy = false, firstCheck = true, interacted = false, stopped = false;
  let choice = null, signingIn = false, lastSyncedAt = 0;
  // Playtest feedback goes to the existing create-only `feedback` collection; its shape must
  // match firestore.rules exactly (no email is sent: the player may leave a contact instead).
  const FEEDBACK_COLLECTION = "feedback";
  const FEEDBACK_CATEGORIES = [
    ["experience", "体验和手感"], ["balance", "数值和节奏"], ["bug", "出了问题"], ["suggestion", "建议"], ["other", "其他"],
  ];
  const FEEDBACK_MIN = 10, FEEDBACK_TEXT_MAX = 1800, FEEDBACK_COOLDOWN = 60000;
  let feedbackBusy = false, feedbackSentAt = 0, feedbackNote = "";
  // One-tap ratings: four moments, each asked once, 1-5. Signed-out scores wait on this device
  // and go with the next sign-in. The rule for /quickFeedback is unchanged.
  const RATING_COLLECTION = "quickFeedback";
  const RATING_TEXT = {
    first_jump: ["第一次跃迁完成了。到这里为止，玩起来怎么样？", "不太好", "很喜欢"],
    first_expedition: ["第一次远征归航了。这段航程玩起来怎么样？", "不太好", "很喜欢"],
    active_day_7: ["这是你打开星骸归航的第 7 天。整体玩下来感觉怎么样？", "不太好", "很喜欢"],
    repeated_failure: ["探索连着几次没成功。现在的难度你觉得怎么样？", "太挫败", "还能接受"],
  };
  const RATING_GAP = 10 * 60 * 1000;
  let rating = C.normalizeRating(null), ratingPrompt = null, ratingStage = "ask", ratingTimer = null;
  let ratingQuietUntil = 0, ratingSending = false, ratingFlush = null;

  function persist() { C.saveMeta(bridge.storage, meta); }
  function setStatus(next, text) {
    status = next;
    if (text !== undefined) detail = text;
    render();
  }
  function time(ms) {
    if (!Number.isFinite(ms) || ms <= 0) return "—";
    const d = new Date(ms), pad = (n) => String(n).padStart(2, "0");
    return `${d.getMonth() + 1}月${d.getDate()}日 ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
  function friendly(error) {
    const code = String(error?.code || "");
    if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") return "登录窗口已关闭。";
    if (code === "auth/popup-blocked") return "浏览器拦截了登录窗口，请允许弹出窗口后重试。";
    if (code === "permission-denied") return "云端拒绝了这次操作，请重新登录后再试。";
    if (code === "unavailable" || code === "auth/network-request-failed" || !navigator.onLine) return "网络不可用，联网后会自动重试。";
    return error?.message ? String(error.message).slice(0, 120) : "未知错误。";
  }
  function offline(error) {
    return !navigator.onLine || ["unavailable", "auth/network-request-failed", "deadline-exceeded"].includes(String(error?.code || ""));
  }

  // ---------- Firebase (loaded only after the player chooses to sign in) ----------
  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const el = document.createElement("script");
      el.src = src; el.onload = resolve; el.onerror = () => reject(new Error("云服务配置未能载入。"));
      document.head.append(el);
    });
  }
  async function firebaseAdapter() {
    if (!globalThis.STELLAR_FIREBASE_CONFIG) await loadScript("../firebase-config.js");
    const config = globalThis.STELLAR_FIREBASE_CONFIG;
    if (!config?.apiKey) throw new Error("云服务尚未配置。");
    const [appApi, authApi, fs] = await Promise.all([
      import(`${SDK}/firebase-app.js`), import(`${SDK}/firebase-auth.js`), import(`${SDK}/firebase-firestore.js`),
    ]);
    // Default app name: shares the Google sign-in the old station already holds on this site.
    const app = appApi.getApps().length ? appApi.getApp() : appApi.initializeApp(config);
    const auth = authApi.getAuth(app), db = fs.getFirestore(app);
    const ref = (id) => fs.doc(db, C.COLLECTION, id);
    return {
      onAuth: (cb) => authApi.onAuthStateChanged(auth, (u) => cb(u ? { uid: u.uid, name: u.displayName || "" } : null)),
      signIn: () => authApi.signInWithPopup(auth, new authApi.GoogleAuthProvider()),
      signOut: () => authApi.signOut(auth),
      async read(id) { const snap = await fs.getDoc(ref(id)); return snap.exists() ? snap.data() : null; },
      commit(id, expected, payload) {
        return fs.runTransaction(db, async (tx) => {
          const snap = await tx.get(ref(id));
          const actual = snap.exists() ? Number(snap.data().revision) || 0 : 0;
          if (actual !== expected) throw Object.assign(new Error("云端已被另一台设备更新。"), { code: "cloud/conflict" });
          tx.set(ref(id), { ...payload, revision: actual + 1, updatedAt: fs.serverTimestamp() });
          return actual + 1;
        });
      },
      remove: (id) => fs.deleteDoc(ref(id)),
      // Create-only: players can never read, change or delete feedback (see firestore.rules).
      sendFeedback: (payload) => fs.addDoc(fs.collection(db, FEEDBACK_COLLECTION), { ...payload, createdAt: fs.serverTimestamp() }),
      sendQuickRating: (payload) => fs.addDoc(fs.collection(db, RATING_COLLECTION), { ...payload, createdAt: fs.serverTimestamp() }),
      // Read-only: v3 never writes the old station's cloud save.
      async readLegacy(id) { const snap = await fs.getDoc(fs.doc(db, C.LEGACY_COLLECTION, id)); return snap.exists() ? snap.data() : null; },
    };
  }
  async function connect(interactive) {
    if (!adapter) {
      setStatus("connecting", "正在连接云服务…");
      try {
        // Browser tests provide an in-memory cloud; production always uses Firebase.
        adapter = globalThis.SalvageCloudTestAdapter || await firebaseAdapter();
      } catch (error) {
        adapter = null;
        setStatus(offline(error) ? "offline" : "error", `云服务未能载入：${friendly(error)}`);
        return;
      }
      unsubscribe = adapter.onAuth(onAuth);
    }
    if (interactive) {
      signingIn = true;
      try { await adapter.signIn(); }
      catch (error) { if (!uid) setStatus("off", friendly(error)); }
      finally { signingIn = false; }
    }
  }
  function onAuth(user) {
    if (!user) {
      uid = null; name = "";
      if (meta.uid) { meta = C.normalizeMeta({ deviceId: meta.deviceId }); persist(); }
      if (!signingIn) setStatus("off", "登录后可在其他设备继续同一份进度。");
      return;
    }
    if (uid === user.uid) return;
    uid = user.uid; name = user.name;
    if (meta.uid !== uid) { meta = C.normalizeMeta({ uid, deviceId: meta.deviceId }); persist(); }
    check();
    flushRatings().then((sent) => { if (sent && ratingStage === "local") closeRating(); });
  }

  // ---------- sync ----------
  async function check() {
    if (!uid || !adapter) return;
    if (busy) { schedule(5000); return; }
    busy = true; clearTimeout(timer); timer = null;
    setStatus("syncing", "正在检查云端记录…");
    try {
      const remote = await adapter.read(uid);
      let remoteText = null;
      if (remote) {
        try { remoteText = await C.decode(remote); bridge.inspect(remoteText); }
        catch (error) { setStatus("error", `云端记录无法读取，本机进度未受影响：${friendly(error)}`); return; }
      }
      // Before the player acts in this session, judge the save this device last left behind.
      const reopening = firstCheck && !interacted;
      const localText = reopening ? bridge.bootText : bridge.currentText();
      firstCheck = false;
      const result = C.decide({ uid, meta, remote, localText, remoteHash: C.hash(remoteText), blocked: bridge.blocked(), reopening });
      if (result.kind === "idle") setStatus("synced", "本机记录未能载入，暂不上传。");
      else if (result.kind === "create") await push(0);
      else if (result.kind === "adopt") { record(remote.revision, remoteText); setStatus("synced", syncedText(remote.clientSavedAt)); }
      else if (result.kind === "synced") { lastSyncedAt = remote.clientSavedAt; setStatus("synced", syncedText(remote.clientSavedAt)); }
      else if (result.kind === "push") await push(remote.revision);
      else if (result.kind === "pull") pull(remote, remoteText);
      else showChoice(remote, remoteText, result.reason);
    } catch (error) {
      setStatus(offline(error) ? "offline" : "error", friendly(error));
      if (offline(error)) schedule(C.RETRY_DELAY, true);
    } finally {
      busy = false;
      render();
    }
  }
  function syncedText(at) {
    lastSyncedAt = Number(at) || Date.now();
    return `云端进度保存于 ${time(lastSyncedAt)}。`;
  }
  function record(revision, text) {
    const p = C.progressOf(text);
    meta = C.normalizeMeta({ uid, revision, syncedHash: C.hash(text), deviceId: meta.deviceId, syncedCreatedAt: p.createdAt, syncedForeground: p.foreground });
    persist();
  }
  async function push(expected) {
    const text = bridge.currentText();
    if (!text || bridge.blocked()) { setStatus("synced", "本机记录未能载入，暂不上传。"); return; }
    if (stopped) return;
    const encoded = await C.encode(text);
    if (!C.fits(encoded)) {
      stopped = true;
      setStatus("large", "存档超过云端上限，已停止自动同步；本机存档不受影响，请在设置里导出备份。");
      return;
    }
    setStatus("syncing", "正在上传本机进度…");
    try {
      const summary = bridge.summary();
      const revision = await adapter.commit(uid, expected, {
        ...encoded, schema: bridge.schema(), gameVersion: bridge.gameVersion, deviceId: meta.deviceId,
        clientSavedAt: Number(summary.savedAt) || Date.now(), summary: C.summaryFields(summary),
      });
      record(revision, text);
      setStatus("synced", syncedText(summary.savedAt));
      // Progress made while uploading goes out with the next round.
      if (C.hash(bridge.currentText()) !== meta.syncedHash) schedule();
    } catch (error) {
      if (error?.code === "cloud/conflict") { busy = false; firstCheck = false; await check(); return; }
      setStatus(offline(error) ? "offline" : "error", friendly(error));
      schedule(C.RETRY_DELAY, true);
    }
  }
  function pull(remote, text) {
    if (!bridge.importText(text, "已载入另一台设备的云端进度，本机原进度已备份。")) {
      setStatus("error", "云端进度未能载入，本机进度未改变。");
      return;
    }
    record(remote.revision, bridge.currentText());
    setStatus("synced", syncedText(remote.clientSavedAt));
  }
  function schedule(delay = C.SYNC_DELAY, force = false) {
    if (!uid || stopped || status === "choose") return;
    if (timer && !force) return;
    clearTimeout(timer);
    timer = setTimeout(flush, delay);
  }
  async function flush() {
    timer = null;
    if (!uid || status === "choose" || stopped) return;
    if (!navigator.onLine) { setStatus("offline", "网络不可用，联网后会自动同步。"); return; }
    if (busy) { schedule(5000); return; }
    if (C.hash(bridge.currentText()) === meta.syncedHash) return;
    busy = true;
    try { await push(meta.revision ?? 0); } finally { busy = false; render(); }
  }
  function saved() {
    if (!uid || status === "choose" || stopped || firstCheck || meta.revision === null) return;
    if (C.hash(bridge.currentText()) === meta.syncedHash) return;
    // Keep an offline/error message visible until the retry settles it.
    if (status === "synced") setStatus("pending", "本机有新进度，稍后自动上传。");
    schedule();
  }

  // ---------- choosing between two saves ----------
  function showChoice(remote, remoteText, reason) {
    choice = { remote, remoteText, reason };
    setStatus("choose", "云端和本机都有新进度，需要你选择保留哪一份。");
    openChoice();
  }
  function openChoice() {
    if (!choice) return;
    const esc = bridge.escape, local = bridge.blocked() ? null : bridge.summary(), cloud = bridge.summaryOf(choice.remoteText);
    const rows = [
      ["保存时间", (s) => time(s.savedAt)], ["主线章节", (s) => `第 ${s.chapter} 章`],
      ["星港修复", (s) => String(s.starport)], ["跃迁次数", (s) => String(s.rebirths)], ["星核", (s) => bridge.number(s.cores)],
    ];
    const intro = choice.reason === "blocked"
      ? "本机记录未能正常载入。可以查看并改用云端进度；本机原文会先备份。"
      : choice.reason === "first"
        ? "这个账号已有云端进度，这台设备也有自己的进度。不会自动合并或覆盖，请选择保留哪一份。"
        : "两台设备在上次同步后都有新进度。不会自动合并或覆盖，请选择保留哪一份。";
    bridge.openDialog("选择要保留的进度", `<p>${esc(intro)}</p>
      <table class="restore-preview"><caption>本机与云端对照</caption><thead><tr><th scope="col">项目</th><th scope="col">这台设备</th><th scope="col">云端</th></tr></thead>
      <tbody>${rows.map(([label, f]) => `<tr><th scope="row">${esc(label)}</th><td>${local ? esc(f(local)) : "未载入"}</td><td>${esc(f(cloud))}</td></tr>`).join("")}</tbody></table>
      <p>未选的一份会存入本机备份，之后可在设置的备份里恢复。</p>
      <div class="dialog-actions">
        <button type="button" data-cloud-action="later">稍后决定</button>
        ${choice.reason === "blocked" ? "" : '<button type="button" data-cloud-action="keep-local">保留这台设备的进度</button>'}
        <button type="button" class="primary" data-cloud-action="use-cloud">查看并使用云端进度</button>
      </div>`);
  }
  function useCloud() {
    const pending = choice;
    if (!pending) return;
    bridge.previewRestore(pending.remoteText, "云端存档", "confirm-cloud", (ok) => {
      if (!ok) return;
      choice = null;
      record(pending.remote.revision, bridge.currentText());
      setStatus("synced", syncedText(pending.remote.clientSavedAt));
    });
  }
  async function keepLocal() {
    const pending = choice;
    if (!pending || busy) return;
    try { bridge.checkpoint(pending.remoteText, "云端进度（选择本机前）"); }
    catch (error) { bridge.toast(`云端进度未能备份，已取消：${error.message}`); return; }
    choice = null;
    bridge.closeDialog();
    busy = true;
    status = "syncing";
    try { await push(pending.remote.revision); } finally { busy = false; render(); }
    if (status === "synced") bridge.toast("已保留这台设备的进度；原云端进度已存入本机备份。");
  }

  // ---------- inheriting the old station's cloud save ----------
  let legacyBusy = false;
  async function inheritLegacyCloud() {
    if (!uid || legacyBusy || status === "choose") return;
    if (typeof adapter?.readLegacy !== "function") { bridge.toast("旧航站云存档暂时无法读取。"); return; }
    legacyBusy = true; render();
    let text = null;
    try { text = C.legacyText(await adapter.readLegacy(uid)); }
    catch (error) { bridge.toast(`旧航站云存档未能读取：${friendly(error)}`); return; }
    finally { legacyBusy = false; render(); }
    // Another device may have produced a conflict while the old record was being read.
    if (status === "choose") { bridge.toast("云端和本机都有新进度，请先选择要保留的进度，再继承旧航站。"); return; }
    if (!text) { bridge.toast("这个账号在云端没有可继承的旧航站记录。"); return; }
    try {
      bridge.inspect(text);
      bridge.previewRestore(text, "云端旧航站（只读取一次，旧版云存档保持不变）", "confirm-legacy-cloud", (ok) => {
        // Stopped (too large) or awaiting a choice: keep that status and its explanation visible.
        if (!ok || stopped || status === "choose") return;
        // The inherited route is new local progress: send it to the v3 cloud save soon.
        if (C.hash(bridge.currentText()) !== meta.syncedHash) { setStatus("pending", "已继承旧航站，稍后自动上传。"); schedule(1500, true); }
      });
    } catch (error) {
      bridge.toast(`旧航站云存档无法继承：${error.message}`);
    }
  }

  // ---------- account actions ----------
  async function signOut() {
    // No final upload: it could meet a newer cloud copy mid-sign-out. Unsynced progress stays
    // on this device and is reconciled at the next sign-in.
    clearTimeout(timer); timer = null; choice = null;
    try { await adapter?.signOut(); } catch (_) { /* local state below is what matters */ }
    uid = null; name = "";
    meta = C.normalizeMeta({ deviceId: meta.deviceId }); persist();
    setStatus("off", "已退出。本机进度照常保存在这台设备。");
  }
  function confirmDelete() {
    bridge.openDialog("删除云存档", `<p>将删除这个账号保存在云端的拾荒航线进度，并退出登录。这台设备上的进度和备份不受影响。其他设备下次登录时会重新上传它们自己的进度。</p>
      <div class="dialog-actions"><button type="button" data-cloud-action="cancel">取消</button><button type="button" class="primary" data-cloud-action="delete-confirm">删除云存档</button></div>`);
  }
  async function deleteCloud() {
    if (!uid || busy) return;
    busy = true; clearTimeout(timer); timer = null;
    try {
      await adapter.remove(uid);
      busy = false;
      bridge.closeDialog();
      await adapter.signOut().catch(() => {});
      uid = null; choice = null; meta = C.normalizeMeta({ deviceId: meta.deviceId }); persist();
      setStatus("off", "云存档已删除并已退出。本机进度不受影响。");
      bridge.toast("云存档已删除。");
    } catch (error) {
      busy = false;
      bridge.toast(`未能删除：${friendly(error)}`);
    }
  }

  // ---------- playtest feedback ----------
  function feedbackValues() {
    const form = document.querySelector("[data-feedback-panel]");
    const value = (sel) => String(form?.querySelector(sel)?.value || "");
    return {
      category: value("[data-feedback-category]"),
      text: value("[data-feedback-text]").trim(),
      name: value("[data-feedback-name]").trim(),
      contact: value("[data-feedback-contact]").trim(),
      progress: Boolean(form?.querySelector("[data-feedback-progress]")?.checked),
    };
  }
  function feedbackMessage(values) {
    const line = values.progress ? bridge.progressLine?.() : "";
    return line ? `${values.text}\n\n——\n${line}` : values.text;
  }
  // Builds the exact document firestore.rules accepts; throws a player-facing message otherwise.
  function feedbackPayload(values, userId) {
    if (!FEEDBACK_CATEGORIES.some(([id]) => id === values.category)) throw new Error("请选择反馈类型。");
    if ([...values.text].length < FEEDBACK_MIN) throw new Error(`请至少写 ${FEEDBACK_MIN} 个字。`);
    if ([...values.text].length > FEEDBACK_TEXT_MAX) throw new Error(`反馈最多 ${FEEDBACK_TEXT_MAX} 字。`);
    if ([...values.contact].length > 120) throw new Error("联系方式最多 120 字。");
    const name = [...(values.name || "试玩玩家")].slice(0, 24).join("");
    return {
      userId, userEmail: "", playerName: name, gameVersion: String(bridge.gameVersion).slice(0, 20),
      category: values.category, message: [...feedbackMessage(values)].slice(0, 2000).join(""),
      contact: values.contact, status: "new",
    };
  }
  async function sendFeedback() {
    if (!uid || !adapter || feedbackBusy) return;
    const wait = feedbackSentAt + FEEDBACK_COOLDOWN - Date.now();
    if (wait > 0) { bridge.toast(`刚提交过一条，请 ${Math.ceil(wait / 1000)} 秒后再提交。`); return; }
    let payload;
    try { payload = feedbackPayload(feedbackValues(), uid); }
    catch (error) { feedbackNote = error.message; render(); bridge.toast(error.message); return; }
    if (typeof adapter.sendFeedback !== "function") { bridge.toast("反馈暂时无法提交，可以先复制文字。"); return; }
    feedbackBusy = true; feedbackNote = "正在提交…"; render();
    try {
      await adapter.sendFeedback(payload);
      feedbackSentAt = Date.now();
      feedbackNote = "已收到，谢谢你的反馈。";
      const text = document.querySelector("[data-feedback-panel] [data-feedback-text]");
      if (text) text.value = "";
      bridge.toast("反馈已提交，谢谢。");
    } catch (error) {
      feedbackNote = `没能提交：${friendly(error)} 文字还在框里，可以稍后再试或复制下来。`;
      bridge.toast("反馈没能提交，文字还在框里。");
    } finally {
      feedbackBusy = false;
      render();
    }
  }
  async function copyFeedback() {
    const values = feedbackValues();
    if (!values.text) { bridge.toast("先写下想说的话，再复制。"); return; }
    const label = FEEDBACK_CATEGORIES.find(([id]) => id === values.category)?.[1] || "反馈";
    const text = `【星骸归航 ${bridge.gameVersion} · ${label}】\n${feedbackMessage(values)}`;
    try { await navigator.clipboard.writeText(text); bridge.toast("反馈文字已复制。"); }
    catch (_) { bridge.toast("浏览器没有允许复制，请手动选中文字复制。"); }
  }
  function feedbackActions() {
    const esc = bridge?.escape || String;
    const note = feedbackNote ? `<p data-feedback-note>${esc(feedbackNote)}</p>` : "";
    if (!uid) {
      return `<button type="button" class="outline" data-cloud-action="sign-in" ${status === "connecting" ? "disabled" : ""}>使用 Google 登录后提交</button>
        <button type="button" class="outline" data-cloud-action="feedback-copy">复制反馈文字</button>
        <p>提交需要先登录，和云存档用同一个账号。不想登录也可以复制文字，用别的方式发给开发者。</p>${note}`;
    }
    return `<button type="button" class="primary" data-cloud-action="feedback-send" ${feedbackBusy ? "disabled" : ""}>提交反馈</button>
      <button type="button" class="outline" data-cloud-action="feedback-copy">复制反馈文字</button>${note}`;
  }
  function feedbackPanel() {
    return `<fieldset class="reading-settings feedback-settings" data-feedback-panel>
      <legend>试玩反馈</legend>
      <p>玩得卡住、觉得慢、看不懂，或者哪里让你喜欢，都可以写在这里。开发者会逐条看。</p>
      <label for="feedback-category">反馈类型</label>
      <select id="feedback-category" data-feedback-category>${FEEDBACK_CATEGORIES.map(([id, label]) => `<option value="${id}">${label}</option>`).join("")}</select>
      <label for="feedback-text">想说的话</label>
      <textarea id="feedback-text" data-feedback-text rows="5" maxlength="${FEEDBACK_TEXT_MAX}" placeholder="例如：第二章找不到下一步该做什么，在港口来回点了好几分钟。"></textarea>
      <label class="feedback-check"><input type="checkbox" data-feedback-progress checked> 附上当前进度（章节、跃迁次数、星港修复）</label>
      <div class="feedback-fields">
        <span><label for="feedback-name">怎么称呼你（可选）</label><input id="feedback-name" data-feedback-name maxlength="24" placeholder="试玩玩家"></span>
        <span><label for="feedback-contact">联系方式（可选）</label><input id="feedback-contact" data-feedback-contact maxlength="120" placeholder="想收到回复再填"></span>
      </div>
      <div class="feedback-actions" data-feedback-actions>${feedbackActions()}</div>
      <p>只发送你写的内容、可选的称呼和联系方式、游戏版本，以及勾选时的进度；不发送邮箱。提交后无法在游戏里修改或删除。</p>
      <label class="feedback-check"><input type="checkbox" data-rating-toggle ${rating.off ? "" : "checked"}> 在第一次跃迁、第一次远征等几个时刻请我打 1–5 分</label>
      <p>每个时刻只问一次，可以跳过。登录后只发送分数、是哪个时刻和游戏版本。</p>
    </fieldset>`;
  }

  // ---------- one-tap ratings ----------
  function today() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }
  function saveRatingRecord() { if (bridge) C.saveRating(bridge.storage, rating); }
  // Called by the game on every redraw; reads only jumps, finished voyages and the last result.
  function observe(state) {
    if (!bridge) return;
    const before = JSON.stringify(rating);
    const step = C.ratingStep(rating, C.ratingFacts(state), today());
    rating = step.record;
    if (JSON.stringify(rating) !== before) saveRatingRecord();
    if (step.due && !ratingPrompt && Date.now() >= ratingQuietUntil && !bridge.dialogOpen?.()) {
      ratingPrompt = step.due; ratingStage = "ask"; drawRating();
    }
  }
  function ratingHost() {
    let el = document.querySelector("[data-quick-rating]");
    if (!el) {
      el = document.createElement("section");
      el.className = "quick-rating"; el.dataset.quickRating = ""; el.hidden = true;
      el.setAttribute("aria-label", "一键评分");
      document.body.append(el);
    }
    return el;
  }
  function drawRating() {
    const el = ratingHost();
    if (!ratingPrompt) { el.hidden = true; el.innerHTML = ""; delete el.dataset.prompt; return; }
    const [question, low, high] = RATING_TEXT[ratingPrompt];
    const close = '<button type="button" class="outline" data-cloud-action="rate-close">知道了</button>';
    el.hidden = false; el.dataset.prompt = ratingPrompt; el.dataset.stage = ratingStage;
    el.innerHTML = ratingStage === "ask"
      ? `<p class="quick-rating-question">${question}</p>
        <div class="quick-rating-scale" role="group" aria-label="1 到 5 分，1 是${low}，5 是${high}">${[1, 2, 3, 4, 5].map((n) =>
          `<button type="button" data-cloud-action="rate" data-rate-value="${n}" aria-label="${n} 分">${n}</button>`).join("")}</div>
        <div class="quick-rating-ends" aria-hidden="true"><span>1 ${low}</span><span>5 ${high}</span></div>
        <div class="quick-rating-foot"><button type="button" class="outline" data-cloud-action="rate-skip">跳过</button></div>`
      : ratingStage === "thanks" ? `<p class="quick-rating-question" role="status">谢谢，已经记下了。</p>`
      : ratingStage === "local" ? `<p class="quick-rating-question" role="status">谢谢，分数先存在这台设备上，登录 Google 后会一起发给开发者。不登录也不影响游戏。</p>
        <div class="quick-rating-foot"><button type="button" class="outline" data-cloud-action="sign-in">使用 Google 登录</button>${close}</div>`
      : `<p class="quick-rating-question" role="status">谢谢。分数这次没发出去，下次登录时会再发。</p><div class="quick-rating-foot">${close}</div>`;
  }
  function closeRating() {
    clearTimeout(ratingTimer); ratingTimer = null;
    if (ratingPrompt) ratingQuietUntil = Date.now() + RATING_GAP;
    ratingPrompt = null; drawRating();
  }
  function flushRatings() {
    if (ratingFlush) return ratingFlush;
    if (!uid || typeof adapter?.sendQuickRating !== "function" || !rating.pending.length) return Promise.resolve(Boolean(uid) && !rating.pending.length);
    ratingFlush = (async () => {
      while (rating.pending.length && uid) {
        try { await adapter.sendQuickRating(C.ratingPayload(rating.pending[0], uid)); }
        catch (_) { return false; }
        rating.pending = rating.pending.slice(1); saveRatingRecord();
      }
      return !rating.pending.length;
    })().finally(() => { ratingFlush = null; });
    return ratingFlush;
  }
  async function rate(value) {
    if (!ratingPrompt || ratingStage !== "ask" || ratingSending || !Number.isInteger(value) || value < 1 || value > 5) return;
    rating.asked.push(ratingPrompt);
    rating.pending = [...rating.pending, { promptId: ratingPrompt, value, gameVersion: String(bridge.gameVersion).slice(0, 20) }].slice(-C.RATING_PENDING_MAX);
    saveRatingRecord();
    if (!uid) { ratingStage = "local"; drawRating(); return; }
    ratingSending = true;
    const sent = await flushRatings();
    ratingSending = false;
    if (!ratingPrompt) return;
    ratingStage = sent ? "thanks" : "retry"; drawRating();
    if (sent) ratingTimer = setTimeout(closeRating, 2500);
  }
  function skipRating() {
    if (!ratingPrompt) return;
    if (ratingStage === "ask") { rating.asked.push(ratingPrompt); saveRatingRecord(); }
    closeRating();
  }
  function setRatingOn(on) {
    rating.off = !on; saveRatingRecord();
    if (!on && ratingPrompt && ratingStage === "ask") { ratingPrompt = null; drawRating(); }
  }

  // ---------- settings panel ----------
  function inner() {
    const esc = bridge?.escape || String;
    const buttons = !uid
      ? `<button type="button" class="outline" data-cloud-action="sign-in" ${status === "connecting" ? "disabled" : ""}>使用 Google 登录</button>`
      : `${status === "choose" ? '<button type="button" class="primary" data-cloud-action="resolve">选择要保留的进度</button>' : `<button type="button" class="outline" data-cloud-action="sync" ${busy || stopped ? "disabled" : ""}>立即同步</button>`}
         <button type="button" class="outline" data-cloud-action="legacy-cloud" ${legacyBusy || status === "choose" ? "disabled" : ""}>继承云端旧航站</button>
         <button type="button" class="outline" data-cloud-action="sign-out">退出登录</button>
         <button type="button" class="outline" data-cloud-action="delete">删除云存档</button>`;
    return `<legend>云存档</legend>
      <p data-cloud-status data-state="${status}"><strong>${LABELS[status]}</strong>${uid && name ? ` · ${esc(name)}` : ""}<br>${esc(detail)}</p>
      <div>${buttons}</div>
      <p>可选。不登录也能完整游玩；登录后进度自动上传，换设备时提示接续。只保存游戏进度与一个随机设备编号。</p>`;
  }
  function panel() { return `<fieldset class="reading-settings cloud-settings" data-cloud-panel>${inner()}</fieldset>`; }
  function render() {
    const active = document.activeElement, focusedAction = active?.dataset?.cloudAction;
    const home = focusedAction ? active.closest("[data-cloud-panel],[data-feedback-actions]") : null;
    // The cloud panel and the feedback buttons are redrawn; the feedback fields never are,
    // so typing is never lost to a sync status change.
    for (const el of document.querySelectorAll("[data-cloud-panel]")) el.innerHTML = inner();
    for (const el of document.querySelectorAll("[data-feedback-actions]")) el.innerHTML = feedbackActions();
    if (home) home.querySelector(`[data-cloud-action="${focusedAction}"]`)?.focus();
  }

  document.addEventListener("click", (event) => {
    const button = event.target.closest?.("[data-cloud-action]");
    if (!button || !bridge || button.disabled) return;
    const act = button.dataset.cloudAction;
    if (act === "sign-in") connect(true);
    else if (act === "sync") { if (uid) { clearTimeout(timer); timer = null; check(); } }
    else if (act === "sign-out") signOut();
    else if (act === "delete") confirmDelete();
    else if (act === "delete-confirm") deleteCloud();
    else if (act === "cancel" || act === "later") bridge.closeDialog();
    else if (act === "resolve") openChoice();
    else if (act === "use-cloud") useCloud();
    else if (act === "keep-local") keepLocal();
    else if (act === "legacy-cloud") inheritLegacyCloud();
    else if (act === "feedback-send") sendFeedback();
    else if (act === "feedback-copy") copyFeedback();
    else if (act === "rate") rate(Number(button.dataset.rateValue));
    else if (act === "rate-skip") skipRating();
    else if (act === "rate-close") closeRating();
  });
  document.addEventListener("change", (event) => {
    if (event.target?.matches?.("[data-rating-toggle]") && bridge) setRatingOn(event.target.checked);
  });
  const markInteracted = () => { interacted = true; };
  document.addEventListener("pointerdown", markInteracted, { once: true, capture: true });
  document.addEventListener("keydown", markInteracted, { once: true, capture: true });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden" && timer) { clearTimeout(timer); flush(); }
  });
  window.addEventListener("online", () => { if (uid && status !== "choose") check(); });

  function attach(api) {
    if (bridge) return;
    bridge = api;
    meta = C.loadMeta(bridge.storage);
    rating = C.loadRating(bridge.storage);
    if (!meta.deviceId) {
      const random = globalThis.crypto?.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
      meta.deviceId = random.toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 64);
      persist();
    }
    // Reconnect only for players who signed in before; everyone else loads nothing.
    if (meta.uid) connect(false);
  }

  globalThis.SalvageCloud = Object.freeze({
    attach, saved, panel, feedbackPanel, render, observe,
    state: () => ({ status, uid, revision: meta.revision, synced: meta.syncedHash, choice: Boolean(choice), stopped, lastSyncedAt, busy, scheduled: Boolean(timer) }),
    rating: () => ({ prompt: ratingPrompt, stage: ratingStage, ...JSON.parse(JSON.stringify(rating)) }),
  });
})();
