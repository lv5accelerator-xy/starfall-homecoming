/* 星骸归航规则引擎 · 主线故事：剧情文本、战役、议会、救援、尾声与结局，以及玩家当前所在的章节。
   拆自原来的 engine.js，玩法不变。各部分共用一个内部对象 X：本文件定义的函数直接调用，
   别的部分定义的函数写成 X.名字。只读 SalvageData，不碰 DOM、存储和计时器。 */
(function (root, part) {
  if (typeof module === "object" && module.exports) module.exports = part;
  else (root.SalvageEngineParts = root.SalvageEngineParts || {}).story = part;
})(typeof globalThis !== "undefined" ? globalThis : this, function (D, X) {
  "use strict";
  function storyText(s, id) {
    const story = D.STORIES[id];
    if (!story) return "";
    const prior =
      story.continuity &&
      s.lore.find((r) => r.story === story.continuity.story);
    const context = prior && story.continuity.choices[prior.choice];
    const mission = D.MISSIONS.find((m) => X.storyMission(m) && m.story === id);
    const record =
      mission &&
      (s.result?.id === mission.id
        ? s.result
        : X.missionTrack(s, mission).completed.find((r) => r.id === mission.id));
    const preparation = record && X.byId(D.EXPEDITION_PLANS, record.plan)?.report;
    const focus =
      mission?.requiresPortFocus && X.byId(D.PORT_FOCUSES, s.council.priority);
    const energy =
      mission?.rescue && X.byId(D.RESCUE_ENERGY, s.rescue.energy)?.text;
    return [context, preparation, focus && focus.text, energy, story.text]
      .filter(Boolean)
      .join(" ");
  }
  function campaignMission(s) {
    return (
      D.MISSIONS.filter((m) => m.campaign)[s.campaign.completed.length] || null
    );
  }
  function storyScene(s, id, { preview = false } = {}) {
    // Scenes are read from existing progress; reading never writes a save or claims a reward.
    const scene = Object.hasOwn(D.NARRATIVE_SCENES, id)
      ? D.NARRATIVE_SCENES[id]
      : null;
    if (!scene) return null;
    const story = D.STORIES[id];
    const record =
      story &&
      s.lore.find((r) => r.story === id && X.byId(story.choices, r.choice));
    const pending =
      story &&
      s.result?.story === id &&
      s.result.succeeded === true &&
      X.byId(D.MISSIONS, s.result.id)?.story === id;
    const project = D.PROJECTS.find((p) => `${p.id}-built` === id);
    const portFocus = D.PORT_FOCUSES.find((p) => `port-${p.id}-built` === id);
    const handoff = D.EPILOGUE_HANDOFFS.find((h) => `epilogue-${h.id}` === id);
    const ending = D.ENDINGS.find((e) => `ending-${e.id}` === id);
    const finalChapter = epilogueUnlocked(s);
    const lateMilestone =
      id === "rescue-power" ? rescueUnlocked(s) && Boolean(s.rescue.energy)
      : id === "backup-berth" ? rescueUnlocked(s) && s.rescue.berth
      : id === "keeper-signed" ? s.rescue.protocol || (preview && rescueUnlocked(s) && s.rescue.completed.length === D.RESCUE_MISSIONS.length)
      : id === "future-meeting" ? finalChapter
      : handoff ? finalChapter && (s.epilogue.confirmed.includes(handoff.id) || preview)
      : ending ? finalChapter && (s.epilogue.ending === ending.id || (preview && s.epilogue.confirmed.length === D.EPILOGUE_HANDOFFS.length))
      : false;
    const milestone =
      id === "awakening"
        ? s.buildings.drone > 0 || s.rebirths > 0 || s.lore.length > 0
        : id === "port-lit"
          ? s.starport === D.PORT.length
          : project
            ? s.chapter.includes(project.id)
            : portFocus &&
              s.council.priority === portFocus.id &&
              s.council.completed[0]?.id === "port-council";
    if (!record && !pending && !milestone && !lateMilestone) return null;
    const echoes = [];
    const prior =
      story?.continuity &&
      s.lore.find((r) => r.story === story.continuity.story);
    const context = prior && story.continuity.choices[prior.choice];
    if (context) echoes.push({ speaker: "航线回响", text: context });
    const mission = D.MISSIONS.find((m) => X.storyMission(m) && m.story === id);
    const voyage =
      mission &&
      (record
        ? X.missionTrack(s, mission).completed.find((r) => r.id === mission.id)
        : pending
          ? s.result
          : null);
    const plan = voyage && X.byId(D.EXPEDITION_PLANS, voyage.plan);
    if (plan)
      echoes.push({
        speaker: "航前方案",
        text: `${plan.name}：${plan.report}`,
      });
    const focus =
      mission?.requiresPortFocus && X.byId(D.PORT_FOCUSES, s.council.priority);
    if (focus)
      echoes.push({
        speaker: "港务回响",
        text: `${focus.name}：${focus.text}`,
      });
    // Supply cannot change after confirmation. Old completed voyages may lack
    // an energy snapshot, but retain their confirmed shared supply arrangement.
    const energy = X.byId(D.RESCUE_ENERGY,
      mission?.rescue ? voyage?.energy || s.rescue.energy
      : id === "rescue-power" ? s.rescue.energy : null);
    if (energy)
      echoes.push({ speaker: "供电记录", text: `${energy.name}：${energy.text}` });
    if (mission?.rescue && voyage?.confirmations)
      echoes.push({ speaker: "出航应答", text: voyage.confirmations.map((key) => X.byId(D.RESCUE_CONFIRMATIONS, key).name).join("、") });
    if (id === "future-meeting" || handoff || ending)
      echoes.push({ speaker: "共同交接", text: epilogueContext(s) });
    for (const echo of scene.echoes || []) {
      const earlier = s.lore.find((r) => r.story === echo.story);
      if (earlier && Object.hasOwn(echo.choices, earlier.choice))
        echoes.push({
          speaker: "航线回响",
          text: echo.choices[earlier.choice],
        });
    }
    const copyLines = (lines) =>
      lines.map((line) => ({ speaker: line.speaker, text: line.text }));
    return {
      id,
      title: scene.title,
      location: scene.location,
      pending: Boolean(pending && !record),
      choice: record ? X.byId(story.choices, record.choice).name : null,
      lines: copyLines([...echoes, ...scene.lines]),
      response: copyLines(record ? scene.responses?.[record.choice] || [] : []),
    };
  }
  function prepareMission(s, id, plan) {
    const m = campaignMission(s) || councilMission(s) || rescueMission(s);
    if (
      !m ||
      m.id !== id ||
      X.missionLock(s, id) ||
      s.mission ||
      s.result ||
      !X.byId(D.EXPEDITION_PLANS, plan)
    )
      return false;
    X.missionTrack(s, m).preparation = { id, plan };
    return true;
  }
  function councilMission(s) {
    if (campaignMission(s) || !s.chapter.includes("lighthouse")) return null;
    return D.COUNCIL_MISSIONS[s.council.completed.length] || null;
  }
  function rescueUnlocked(s) {
    return (
      s.chapter.includes("lighthouse") &&
      !campaignMission(s) &&
      s.council.completed.length === D.COUNCIL_MISSIONS.length &&
      Boolean(s.council.priority)
    );
  }
  function rescueMission(s) {
    return rescueUnlocked(s)
      ? D.RESCUE_MISSIONS[s.rescue.completed.length] || null
      : null;
  }
  function rescueEnergyOffer(s, id) {
    const energy = X.byId(D.RESCUE_ENERGY, id);
    if (!energy) return null;
    const reason = !rescueUnlocked(s)
      ? "先完成两港接续演练"
      : s.rescue.energy
        ? "供电方案已安排，所有救援航路仍开放"
        : s.mission || s.result
          ? "先处理当前航程与报告"
          : s.buildings.drone < (energy.drones || 0)
            ? `需要 ${energy.drones} 艘无人机，或选择无需资源的轮换方案`
            : s.samples < energy.samples
              ? `需要 ${energy.samples} 份样本，或选择无需资源的轮换方案`
              : "";
    return { ...energy, available: !reason, reason };
  }
  function arrangeRescueEnergy(s, id) {
    const offer = rescueEnergyOffer(s, id);
    if (!offer?.available) return false;
    s.samples -= offer.samples;
    s.rescue.energy = id;
    X.log(s, `救援供电：${offer.name}。${offer.text}`);
    return true;
  }
  function confirmBackupBerth(s) {
    if (
      rescueMission(s)?.requiresBackupBerth !== true ||
      !s.rescue.energy ||
      s.rescue.berth ||
      s.mission ||
      s.result
    )
      return false;
    s.rescue.berth = true;
    X.log(s, "第二队已安排在核验过的备用泊位。等待没有期限；离线不会失去船队。");
    return true;
  }
  function confirmedRescue(s, id) {
    const checks = s.rescue.checks;
    return (
      checks?.id === id &&
      D.RESCUE_CONFIRMATIONS.every((c) => checks.confirmed.includes(c.id))
    );
  }
  function validRescueSnapshot(s, m, r) {
    return (
      !m.rescue ||
      (r.energy === s.rescue.energy &&
        X.byId(D.RESCUE_ENERGY, r.energy) &&
        (!m.requiresBackupBerth || s.rescue.berth) &&
        Array.isArray(r.confirmations) &&
        r.confirmations.length === D.RESCUE_CONFIRMATIONS.length &&
        D.RESCUE_CONFIRMATIONS.every((c) => r.confirmations.includes(c.id)))
    );
  }
  function confirmRescue(s, id, confirmation) {
    const m = rescueMission(s);
    if (
      !m ||
      m.id !== id ||
      !X.byId(D.RESCUE_CONFIRMATIONS, confirmation) ||
      !s.rescue.energy ||
      (m.requiresBackupBerth && !s.rescue.berth) ||
      s.mission ||
      s.result
    )
      return false;
    if (s.rescue.checks?.id !== id) s.rescue.checks = { id, confirmed: [] };
    if (s.rescue.checks.confirmed.includes(confirmation)) return false;
    s.rescue.checks.confirmed.push(confirmation);
    return true;
  }
  function adoptKeeperProtocol(s) {
    if (
      !rescueUnlocked(s) ||
      rescueMission(s) ||
      s.rescue.protocol ||
      s.mission ||
      s.result
    )
      return false;
    s.rescue.protocol = true;
    X.log(
      s,
      "两港居民与抵达船长共同确认新守灯协议。三队全部抵达，等待名单清空；轮班人员能够继续维护航路。",
    );
    return true;
  }
  function portFocusOffer(s, id) {
    const focus = X.byId(D.PORT_FOCUSES, id);
    if (!focus) return null;
    const unlocked =
      !campaignMission(s) && s.council.completed[0]?.id === "port-council";
    return {
      ...focus,
      unlocked,
      built: s.council.priority === id,
      available: unlocked && !s.council.priority && s.samples >= focus.samples,
    };
  }
  function buildPortFocus(s, id) {
    const offer = portFocusOffer(s, id);
    if (!offer?.available) return false;
    s.samples -= offer.samples;
    s.council.priority = id;
    X.log(s, `${offer.name}建成：${offer.text} 永久保留；所有救援航路仍然开放。`);
    return true;
  }
  function epilogueUnlocked(s) {
    return rescueUnlocked(s) && s.rescue.protocol && !rescueMission(s);
  }
  function confirmEpilogue(s, id) {
    if (
      !epilogueUnlocked(s) ||
      s.epilogue.ending ||
      !X.byId(D.EPILOGUE_HANDOFFS, id) ||
      s.epilogue.confirmed.includes(id)
    )
      return false;
    s.epilogue.confirmed.push(id);
    X.log(s, `${X.byId(D.EPILOGUE_HANDOFFS, id).title}：交接记录已永久保存。`);
    return true;
  }
  function endingOffer(s, id) {
    const ending = X.byId(D.ENDINGS, id);
    if (!ending) return null;
    return {
      ...ending,
      available:
        epilogueUnlocked(s) &&
        !s.epilogue.ending &&
        D.EPILOGUE_HANDOFFS.every((h) => s.epilogue.confirmed.includes(h.id)),
    };
  }
  function chooseEnding(s, id) {
    if (!endingOffer(s, id)?.available) return false;
    s.epilogue.ending = id;
    X.log(
      s,
      `第六章完成 · ${X.byId(D.ENDINGS, id).title}。结局永久归档，生产、补给与下一航次继续开放。`,
    );
    return true;
  }
  function epilogueContext(s) {
    const hospital = s.lore.find((r) => r.story === "hospital")?.choice;
    const garden = s.lore.find((r) => r.story === "garden")?.choice;
    const memories = [
      {
        scrap:
          "曾经拆解的医院船材料，如今由接班人维护；船体编号与核验记录没有被删掉。",
        repair:
          "曾经修复的同源备用电源，仍在中继工作；禾留下的记录交由家属确认。",
        preserve:
          "曾经保存的平安讯息，如今由阿遥决定保存与展示方式，来源与时间继续保留。",
      }[hospital],
      {
        scrap:
          "曾经回收的温室构件继续发挥作用，原地培育记录与下一季种苗仍有地址。",
        repair: "曾经修复的集光阵，仍按植物需要提供光照。",
        preserve: "曾经带回的幼苗，已经能够分株，留下了下一季的种子。",
      }[garden],
      {
        reception: "接待员先提出共同星港的方案。",
        archive: "独立审核员先提出守望港的方案。",
        ecology: "园丁先提出携种远航的方案。",
      }[s.council.priority],
      "提案顺序来自你先前的建设；所有三种未来仍然开放，由这次会议明确选择。",
    ];
    return memories.filter(Boolean).join(" ");
  }
  function epilogueGoal(s) {
    if (!epilogueUnlocked(s) || s.epilogue.ending || !X.reachable(s, "explore"))
      return null;
    const handoff = D.EPILOGUE_HANDOFFS.find(
      (h) => !s.epilogue.confirmed.includes(h.id),
    );
    return {
      title: handoff ? handoff.title : "为星港选择一个未来",
      detail: handoff
        ? "听完居民的后续安排，记录交接。无需资源，不会改变正在进行的补给。"
        : "三份交接已经保存。公开阅读三个尾声，再明确确认一个永久结局。",
      action: "explore",
      label: handoff ? "查看居民交接" : "查看三个结局",
      focus: handoff ? `epilogue-${handoff.id}` : "ending-choices",
      value: s.epilogue.confirmed.length,
      target: 3,
      eta: 0,
    };
  }
  // The main-story chapter the player is in, 1–6. Cheap enough to call on every render.
  function storyChapter(s) {
    return s.starport < D.PORT.length
      ? 1
      : s.chapter.length < D.PROJECTS.length
        ? 2
        : campaignMission(s)
          ? 3
          : councilMission(s)
            ? 4
            : s.rescue.protocol
              ? 6
              : 5;
  }
  Object.assign(X, {
    storyText, campaignMission, storyScene, prepareMission, councilMission, rescueUnlocked, rescueMission,
    rescueEnergyOffer, arrangeRescueEnergy, confirmBackupBerth, confirmedRescue, validRescueSnapshot,
    confirmRescue, adoptKeeperProtocol, portFocusOffer, buildPortFocus, epilogueUnlocked, confirmEpilogue,
    endingOffer, chooseEnding, epilogueContext, epilogueGoal, storyChapter,
  });
});
