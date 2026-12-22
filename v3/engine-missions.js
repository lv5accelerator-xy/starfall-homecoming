/* 星骸归航规则引擎 · 探索任务：航线档案、任务锁与预览、遭遇、出发与领取、舰装模块、配装、信标、星港修复、工程与跃迁。
   拆自原来的 engine.js，玩法不变。各部分共用一个内部对象 X：本文件定义的函数直接调用，
   别的部分定义的函数写成 X.名字。只读 SalvageData，不碰 DOM、存储和计时器。 */
(function (root, part) {
  if (typeof module === "object" && module.exports) module.exports = part;
  else (root.SalvageEngineParts = root.SalvageEngineParts || {}).missions = part;
})(typeof globalThis !== "undefined" ? globalThis : this, function (D, X) {
  "use strict";
  function routeArchive(s) {
    const chapter = X.storyChapter(s);
    const archive = {
      chapter,
      title: [
        "最后一盏灯",
        "远航星图",
        "白噪声海",
        "谁的归航权",
        "没有唯一灯塔",
        "给未来一个地址",
      ][chapter - 1],
      complete: chapter === 6 && Boolean(s.epilogue.ending),
      ending: X.byId(D.ENDINGS, s.epilogue.ending) || null,
      handoffs: D.EPILOGUE_HANDOFFS.filter((h) =>
        s.epilogue.confirmed.includes(h.id),
      ),
      epilogueContext: X.epilogueUnlocked(s) ? X.epilogueContext(s) : null,
      milestones: [
        "awakening",
        "port-lit",
        ...D.PROJECTS.map((p) => `${p.id}-built`),
        ...D.PORT_FOCUSES.map((p) => `port-${p.id}-built`),
        ...D.ARCHIVE_CHAPTERS.filter((c) => c.number >= 5).flatMap((c) => c.milestones),
      ]
        .map((id) => X.storyScene(s, id))
        .filter(Boolean),
      rescued: s.rescue.completed.length,
      protocol: s.rescue.protocol ? D.KEEPER_PROTOCOL : null,
      priority: X.byId(D.PORT_FOCUSES, s.council.priority)?.name || null,
      characters: D.CHARACTERS.filter((c) =>
        s.lore.some((r) => r.story === c.story),
      ),
      letters: D.LETTERS.filter(
        (l) =>
          s.lore.some((r) => r.story === l.story) &&
          (!l.requiresProtocol || s.rescue.protocol) &&
          (!l.requiresEnding || Boolean(s.epilogue.ending)),
      ).map((l) => {
        const prior =
          l.continuity && s.lore.find((r) => r.story === l.continuity.story);
        return {
          ...l,
          text: [prior && l.continuity.choices[prior.choice], l.text]
            .filter(Boolean)
            .join(" "),
        };
      }),
      entries: s.lore.map((r) => {
        const mission = D.MISSIONS.find(
          (m) => X.storyMission(m) && m.story === r.story,
        );
        const record =
          mission &&
          X.missionTrack(s, mission).completed.find(
            (item) => item.id === mission.id,
          );
        return {
          ...r,
          title: D.STORIES[r.story].title,
          text: X.storyText(s, r.story),
          decision: X.byId(D.STORIES[r.story].choices, r.choice).name,
          scene: X.storyScene(s, r.story),
          plan: record && X.byId(D.EXPEDITION_PLANS, record.plan).name,
        };
      }),
    };
    archive.chapters = D.ARCHIVE_CHAPTERS.filter((c) => c.number <= chapter).map((c) => ({
      number: c.number,
      title: c.title,
      current: c.number === chapter,
      entries: archive.entries.filter((r) => c.stories.includes(r.story)),
      milestones: archive.milestones.filter((scene) => c.milestones.includes(scene.id)),
      letters: archive.letters.filter((letter) => letter.requiresEnding ? c.number === 6 : c.stories.includes(letter.story)),
    }));
    return archive;
  }
  function missionLock(s, id) {
    const m = X.byId(D.MISSIONS, id);
    if (!m) return "未知航线";
    if (s.starport < m.unlockPort)
      return `先完成星港修复 ${m.unlockPort} / ${D.PORT.length}`;
    if (m.project && !s.chapter?.includes(m.project))
      return `先建成${X.byId(D.PROJECTS, m.project).name}`;
    if (m.campaign && X.campaignMission(s)?.id !== id)
      return s.campaign.completed.some((r) => r.id === id)
        ? "这段主线已经完成，可在航线档案重读"
        : "先完成上一段白噪声海交接";
    if (m.council && X.councilMission(s)?.id !== id)
      return s.council.completed.some((r) => r.id === id)
        ? "这段主线已经完成，可在航线档案重读"
        : "先完成上一段两港主线";
    if (m.rescue && X.rescueMission(s)?.id !== id)
      return s.rescue.completed.some((r) => r.id === id)
        ? "这队已经安全抵达，可在航线档案重读"
        : "先完成两港演练与上一队救援";
    if (m.requiresStory && !s.lore.some((r) => r.story === m.requiresStory))
      return `先处理「${D.STORIES[m.requiresStory].title}」的故事选择`;
    if (m.requiresPortFocus && !s.council.priority)
      return "先建成一种港口建设重点，三种方向都能继续";
    if (m.research && !X.has(s, m.research))
      return `本航次先研究${X.byId(D.RESEARCH, m.research).name}`;
    if (m.equipment && X.equipped(s, m.equipment.id) < m.equipment.level)
      return `装备 ${m.equipment.level} 级${X.byId(D.MODULES, m.equipment.id).name}`;
    if (m.rescue && !s.rescue.energy) return "先安排救援供电，轮换方案无需资源";
    if (m.requiresBackupBerth && !s.rescue.berth)
      return "先确认第二队的备用泊位";
    if (m.rescue && !X.confirmedRescue(s, id))
      return "出发前逐项确认观测窗口、船长意愿与目的港接待";
    return "";
  }
  function missionOptions(s) {
    return D.MISSIONS.filter((m) => !missionLock(s, m.id));
  }
  function missionFit(s, id) {
    const m = X.byId(D.MISSIONS, id);
    const fits = item => m && (!item.missions || item.missions.includes(id)) && (!item.minSeconds || m.seconds >= item.minSeconds);
    const traits = D.MISSION_TRAITS.filter(t => fits(t) && X.equipped(s, t.module) >= (t.level || 1));
    const synergy = D.MODULE_SYNERGIES.find(t => fits(t) && t.pair.every(id => X.equipped(s, id) > 0));
    return { seconds: synergy?.seconds || 1, dust: synergy?.dust || 1,
      samples: traits.reduce((n, t) => n + (t.samples || 0), 0) + (synergy?.samples || 0),
      diversion: traits.reduce((n, t) => n - (t.diversionPerLevel || 0) * X.equipped(s, t.module), 0) + (synergy?.diversion || 0),
      labels: [...traits.map(t => t.label), ...(synergy ? [synergy.label] : [])] };
  }
  function missionPreview(s, id, planId) {
    const m = X.byId(D.MISSIONS, id);
    if (!m) return null;
    const explorer = s.run.route === "explore";
    const fit = missionFit(s, id);
    const plan =
      X.storyMission(m) &&
      X.byId(
        D.EXPEDITION_PLANS,
        planId ||
          (X.missionTrack(s, m).preparation?.id === id
            ? X.missionTrack(s, m).preparation.plan
            : ""),
      );
    const focus =
      (m.council || m.rescue) && X.byId(D.PORT_FOCUSES, s.council.priority);
    const energy = m.rescue && X.byId(D.RESCUE_ENERGY, s.rescue.energy);
    return {
      seconds: Math.max(
        30,
        Math.ceil(
          m.seconds * fit.seconds *
            (energy ? energy.seconds : 1) *
            (focus ? focus.seconds : 1) *
            (plan ? plan.seconds : 1) *
            (explorer ? 0.65 : 1) *
            Math.max(0.7, 1 - X.equipped(s, "nav") * 0.1) *
            (s.chapter?.includes("lighthouse") ? 0.9 : 1),
        ),
      ),
      diversion: Math.max(0.03, Math.min(0.5,
        m.diversion *
        (explorer ? 0.5 : 1) *
        (plan ? plan.diversion : 1) *
        (focus ? focus.diversion : 1) + fit.diversion)),
      chance: Math.min(
        1,
        m.chance +
          (explorer && m.chance < 1 ? 0.15 : 0) +
          (X.has(s, "navigation") && m.chance < 1 ? 0.05 : 0),
      ),
      samples:
        m.samples + fit.samples +
        (energy ? energy.bonusSamples : 0) +
        (focus ? focus.bonusSamples : 0) +
        (plan ? plan.samples : 0) +
        (explorer ? 1 : 0) +
        (s.chapter?.includes("nursery") ? 1 : 0),
      dust: X.bounded(Math.max(20, X.rawRate(s) * m.yieldSeconds * fit.dust * (plan ? plan.dust : 1))),
    };
  }
  function encounterCandidates(s, missionId) {
    return D.ENCOUNTERS.filter(e => e.missions.includes(missionId) && s.starport >= e.minPort && (!e.module || X.equipped(s, e.module) > 0));
  }
  function rollEncounter(s, m) {
    if (s.discoveries < 3 || s.encounters.pending || s.clock < s.encounters.nextAt ||
      (m.story && !s.lore.some(r => r.story === m.story))) return null;
    const list = encounterCandidates(s, m.id);
    if (!list.length || s.encounters.serial >= 1e9) return null;
    const rng = { rng: s.encounters.rng };
    const roll = X.random(rng);
    s.encounters.rng = rng.rng;
    // At most one discovery in ten minutes; a queued choice never interrupts production.
    s.encounters.nextAt = s.clock + 600;
    if (roll >= 0.45) return null;
    const def = list[Math.floor((roll / 0.45) * list.length)];
    return { token: ++s.encounters.serial, id: def.id, mission: m.id, choice: null, readyAt: 0,
      choices: def.choices.map(c => ({ id: c.id,
        dust: Math.min(250000, Math.floor(X.rawRate(s) * c.dustSeconds * (s.run.route === "reclaim" ? 1.2 : 1))),
        samples: c.samples, seconds: c.seconds, costSamples: c.costSamples })) };
  }
  function encounterOffer(s) {
    const event = s.encounters.pending;
    if (!event) return null;
    const def = X.byId(D.ENCOUNTERS, event.id);
    return { ...X.clone(event), name: def.name, description: def.description,
      choices: event.choices.map(c => ({ ...c, name: X.byId(def.choices, c.id).name, available: !event.choice && s.samples >= c.costSamples })) };
  }
  function settleEncounter(s) {
    const event = s.encounters.pending;
    if (!event?.choice || s.clock < event.readyAt || event.token <= s.encounters.settled) return false;
    const choice = X.byId(event.choices, event.choice);
    X.addDust(s, choice.dust);
    s.samples = X.bounded(s.samples + choice.samples);
    s.encounters.settled = event.token;
    const entry = `${event.id}:${event.choice}`;
    if (!s.encounters.catalog.includes(entry)) s.encounters.catalog.push(entry);
    s.encounters.history.unshift({ token: event.token, id: event.id, choice: event.choice, clock: s.clock });
    s.encounters.history = s.encounters.history.slice(0, 32);
    s.encounters.pending = null;
    X.log(s, `航行发现：${X.byId(D.ENCOUNTERS, event.id).name} · ${X.byId(X.byId(D.ENCOUNTERS, event.id).choices, event.choice).name}，回收已入库。`);
    return true;
  }
  function chooseEncounter(s, token, id) {
    const offer = encounterOffer(s), choice = offer?.choices.find(c => c.id === id);
    if (!offer || offer.token !== Number(token) || offer.token <= s.encounters.settled || !choice?.available) return false;
    s.samples -= choice.costSamples;
    s.encounters.pending.choice = id;
    s.encounters.pending.readyAt = s.clock + choice.seconds;
    settleEncounter(s);
    return true;
  }
  function cleanEncounter(raw, s) {
    const def = X.byId(D.ENCOUNTERS, raw?.id);
    if (!def || !def.missions.includes(raw.mission) || !Number.isInteger(raw.token) || raw.token <= s.encounters.settled || raw.token > s.encounters.serial ||
      !Array.isArray(raw.choices) || raw.choices.length !== def.choices.length || (raw.choice !== null && !X.byId(def.choices, raw.choice))) return null;
    const choices = [];
    for (const c of def.choices) {
      const saved = raw.choices.find(r => r?.id === c.id);
      if (!saved || !Number.isFinite(saved.dust) || saved.dust < 0 || saved.dust > 250000 || saved.samples !== c.samples || saved.seconds !== c.seconds || saved.costSamples !== c.costSamples) return null;
      choices.push({ id: c.id, dust: saved.dust, samples: c.samples, seconds: c.seconds, costSamples: c.costSamples });
    }
    if (raw.choice && (!Number.isFinite(raw.readyAt) || raw.readyAt < 0)) return null;
    return { token: raw.token, id: def.id, mission: raw.mission, choice: raw.choice, readyAt: raw.choice ? Math.min(s.clock + 45, raw.readyAt) : 0, choices };
  }
  function startMission(s, id) {
    if (
      s.run.dust < 600 ||
      s.atlas.active || s.expeditions.active || X.reviewBusy(s) ||
      s.mission ||
      s.result ||
      !missionOptions(s).some((m) => m.id === id) ||
      X.rawRate(s) === 0
    )
      return false;
    const m = X.byId(D.MISSIONS, id),
      preview = missionPreview(s, id);
    const track = X.missionTrack(s, m);
    if (X.storyMission(m) && track.preparation?.id !== id) return false;
    const succeeded = X.random(s) < preview.chance;
    const module =
      succeeded && m.chance < 1
        ? ["battery", "scanner", "nav"][Math.floor(X.random(s) * 3)]
        : null;
    s.mission = {
      id,
      start: s.clock,
      end: s.clock + preview.seconds,
      ...preview,
      succeeded,
      module,
      ...(X.storyMission(m) ? { plan: track.preparation.plan } : {}),
      ...(m.rescue
        ? {
            energy: s.rescue.energy,
            confirmations: [...s.rescue.checks.confirmed],
          }
        : {}),
    };
    const order = s.management.active;
    if (s.epilogue.ending && order && (order.mission === id || order.plan?.alternates.includes(id))) s.mission.harborOrder = order.serial;
    const community=s.continuation.community.active;
    if(community&&community.routes.includes(id)) s.mission.communityOrder=community.serial;
    const encounter = succeeded && rollEncounter(s, m);
    if (encounter) s.mission.encounter = encounter;
    if (X.storyMission(m)) track.preparation = null;
    X.log(s, `派遣探索：${m.name}，预计 ${preview.seconds} 秒归航。`);
    return true;
  }
  function completeMission(s) {
    const m = s.mission;
    if (!m || s.clock < m.end) return;
    const def = X.byId(D.MISSIONS, m.id);
    const story =
      m.succeeded &&
      def.story &&
      !s.lore.some((entry) => entry.story === def.story) &&
      (def.chapter || X.storyMission(def) || s.run.choices < 2)
        ? def.story
        : null;
    s.result = {
      id: m.id,
      succeeded: m.succeeded,
      dust: m.succeeded ? m.dust : 0,
      samples: m.succeeded ? m.samples : 1,
      module: m.module,
      story,
      ...(X.storyMission(def) ? { plan: m.plan } : {}),
      ...(def.rescue
        ? { energy: m.energy, confirmations: [...m.confirmations] }
        : {}),
    };
    if (m.harborOrder) s.result.harborOrder = m.harborOrder;
    if (m.communityOrder) s.result.communityOrder=m.communityOrder;
    if (m.encounter && !s.encounters.pending) s.encounters.pending = X.clone(m.encounter);
    s.mission = null;
    X.log(
      s,
      `${def.name}归航，${m.succeeded ? "发现已送达，等待你的安排" : "未能进入裂隙，带回 1 份样本"}。`,
    );
  }
  function grantModule(s, id) {
    s.modules[id] = Math.min(D.MODULE_MAX_LEVEL, (s.modules[id] || 0) + 1);
    if (s.equipped.length < 2 && !s.equipped.includes(id)) s.equipped.push(id);
  }
  function moduleOffer(s, id) {
    const item = X.byId(D.MODULES, id);
    if (!item) return null;
    const level = s.modules[id] || 0;
    const unlocked =
      level > 0 ||
      (item.story
        ? s.lore.some((r) => r.story === item.story)
        : s.discoveries > 0 ||
          s.lore.length > 0 ||
          Object.values(s.modules).some((n) => n > 0));
    const samples = level ? D.MODULE_UPGRADE_SAMPLES[level - 1] : item.samples;
    return {
      id,
      level,
      unlocked,
      samples: samples ?? null,
      available: unlocked && level < D.MODULE_MAX_LEVEL && s.samples >= samples,
      reason:
        level >= D.MODULE_MAX_LEVEL
          ? "已达到最高等级"
          : unlocked
            ? ""
            : item.story
              ? `处理「${D.STORIES[item.story].title}」的任意故事选择后开放`
              : "收取第一份成功的探索报告后开放",
    };
  }
  function buildModule(s, id) {
    const offer = moduleOffer(s, id);
    if (!offer?.available) return false;
    s.samples -= offer.samples;
    grantModule(s, id);
    X.log(
      s,
      `${offer.level ? "升级" : "装配"}${X.byId(D.MODULES, id).name}：${s.modules[id]} 级，使用 ${offer.samples} 份样本。`,
    );
    return true;
  }
  function claimMission(s, choiceId, source = "manual") {
    const r = s.result;
    if (!r) return false;
    const mission = X.byId(D.MISSIONS, r.id);
    if (
      X.storyMission(mission) &&
      ((mission.rescue
        ? X.rescueMission(s)
        : mission.council
          ? X.councilMission(s)
          : X.campaignMission(s)
      )?.id !== r.id ||
        r.story !== mission.story ||
        !X.byId(D.EXPEDITION_PLANS, r.plan) ||
        !X.validRescueSnapshot(s, mission, r))
    )
      return false;
    const story = r.story && D.STORIES[r.story];
    const choice = story && X.byId(story.choices, choiceId);
    if (story && !choice) return false;
    X.recordTiming(s, "report", source);
    X.addDust(s, r.dust);
    s.samples = X.bounded(s.samples + r.samples);
    if (r.module) grantModule(s, r.module);
    if (choice) {
      if (choice.dustSeconds)
        X.addDust(s, Math.max(50, X.rawRate(s) * choice.dustSeconds));
      if (choice.module) {
        if (
          choice.overflowSamples &&
          s.modules[choice.module] >= D.MODULE_MAX_LEVEL
        )
          s.samples = X.bounded(s.samples + choice.overflowSamples);
        else grantModule(s, choice.module);
      }
      s.samples = X.bounded(s.samples + (choice.samples || 0));
      s.lore.push({ story: r.story, choice: choice.id });
      if (!mission.chapter && !X.storyMission(mission)) s.run.choices++;
      X.log(s, `${story.title}：${choice.name}。这段记忆会陪你进入下一航次。`);
    }
    s.discoveries = X.bounded(s.discoveries + (r.succeeded ? 1 : 0));
    if (mission.campaign) {
      s.campaign.completed.push({ id: r.id, plan: r.plan });
      if (!X.campaignMission(s)) {
        s.repeatId = "supply-run";
        X.log(
          s,
          "第三章「白噪声海」完成。第一支船队安全进港，两港补给线永久开放。新的值班表已经归档。",
        );
      }
    }
    if (mission.council) {
      s.council.completed.push({ id: r.id, plan: r.plan });
      if (!X.councilMission(s))
        X.log(
          s,
          "第四章「谁的归航权」完成。两港的分段接续方案已经归档，三支船队仍在安全等待位置。正式救援将在第五章继续。",
        );
    }
    if (mission.rescue) {
      s.rescue.completed.push({ id: r.id, plan: r.plan });
      s.rescue.checks = null;
      if (!X.rescueMission(s))
        X.log(
          s,
          "等待名单上的三队全部抵达。请共同核对守灯协议，中央与现场各自承担可确认的责任。",
        );
    }
    if (r.id === "supply-run" && r.succeeded && s.afterword.active)
      s.afterword.ready = true;
    const order = s.management.active;
    if (s.epilogue.ending && order && r.harborOrder === order.serial && (r.id === order.mission || order.plan?.alternates.includes(r.id)) && r.succeeded) {
      order.trips = Math.min(order.tripsRequired, order.trips + 1);
      s.management.stats.voyages = X.integer(s.management.stats.voyages + 1, 1e9);
    }
    if(r.succeeded) X.creditCommunityTrip(s,r.id,r.communityOrder);
    s.result = null;
    return true;
  }
  function equip(s, id) {
    if (!X.byId(D.MODULES, id) || !s.modules[id]) return false;
    if (s.equipped.includes(id))
      s.equipped = s.equipped.filter((x) => x !== id);
    else if (s.equipped.length < 2) s.equipped.push(id);
    else return false;
    return true;
  }
  function validLoadout(s, items) {
    return (
      Array.isArray(items) &&
      items.length <= 2 &&
      new Set(items).size === items.length &&
      items.every((id) => X.byId(D.MODULES, id) && s.modules[id] > 0)
    );
  }
  function saveLoadout(s, id) {
    if (!X.byId(D.LOADOUTS, id) || !validLoadout(s, s.equipped)) return false;
    s.loadouts[id] = [...s.equipped];
    return true;
  }
  function applyLoadout(s, id) {
    if (!X.byId(D.LOADOUTS, id) || !validLoadout(s, s.loadouts[id])) return false;
    s.equipped = [...s.loadouts[id]];
    return true;
  }
  function loadoutPreview(s, id, missionId) {
    if (!X.byId(D.LOADOUTS, id) || !validLoadout(s, s.loadouts[id])) return null;
    const previewState = { ...s, equipped: [...s.loadouts[id]] };
    return {
      rate: X.rawRate(previewState),
      mission: missionPreview(previewState, missionId),
      lock: missionLock(previewState, missionId),
    };
  }
  function claimBeacon(s) {
    if (!s.beacon.expiresAt || s.clock >= s.beacon.expiresAt) return 0;
    const reward =
      Math.max(20, X.rawRate(s) * 30) *
      (s.run.route === "reclaim" ? 2 : 1) *
      (1 + X.equipped(s, "scanner") * 0.25);
    s.beacon.expiresAt = 0;
    if (s.run.route === "reclaim") s.burstUntil = s.clock + 20;
    X.log(s, "捕获金色信标，临时补给已经入库。");
    return X.addDust(s, reward);
  }
  function repairPort(s) {
    const stage = D.PORT[s.starport];
    if (!stage || s.cores < stage.cores || s.samples < stage.samples)
      return false;
    s.cores -= stage.cores;
    s.samples -= stage.samples;
    s.starport++;
    X.log(s, stage.text);
    return true;
  }
  function projectOffer(s, id) {
    const project = X.byId(D.PROJECTS, id);
    if (!project) return null;
    const index = D.PROJECTS.indexOf(project);
    const built = s.chapter?.includes(id) || false;
    const unlocked =
      s.starport === D.PORT.length &&
      D.PROJECTS.slice(0, index).every((p) => s.chapter?.includes(p.id)) &&
      s.lore.some((r) => r.story === project.story);
    return {
      ...project,
      built,
      unlocked,
      available:
        !built &&
        unlocked &&
        s.cores >= project.cores &&
        s.samples >= project.samples,
    };
  }
  function buildProject(s, id) {
    const offer = projectOffer(s, id);
    if (!offer?.available) return false;
    s.cores -= offer.cores;
    s.samples -= offer.samples;
    s.chapter.push(id);
    X.log(s, offer.text);
    return true;
  }
  function prestigeGain(s) {
    return s.run.dust < D.PRESTIGE_DUST
      ? 0
      : Math.min(
          1000000,
          Math.floor(4 * Math.sqrt(s.run.dust / D.PRESTIGE_DUST)),
        );
  }
  // 跃迁行装：结局以后可以花星核把一种船带走（熔铸站和中继环有数量上限）。只在这次跃迁生效，不存进存档。
  function jumpKeepOffer(s, id) {
    const b = D.BUILDINGS.find((x) => x.id === id), count = b ? s.buildings[id] || 0 : 0;
    const scale = D.JUMP_KEEP_SCALE[id], keep = scale ? Math.min(count, scale.max) : count;
    const cost = (D.JUMP_KEEP_CORES[id] || 0) + (scale ? Math.floor(Math.max(0, keep - scale.free) / scale.per) : 0), base = id === "drone" ? 1 : 0, gain = prestigeGain(s);
    const reason = !s.epilogue.ending ? "结局以后开放" : !b || !cost ? "没有这种船" : count <= base ? "数量太少，不用带" : s.cores + gain < cost ? `还差 ${cost - s.cores - gain} 星核` : "";
    return { id, name: b?.name || "", count, keep, cost, available: !reason, reason };
  }
  function prestige(s, options = {}) {
    const gain = prestigeGain(s);
    if (!gain || s.mission || s.result || s.atlas.active || s.expeditions.active || X.reviewBusy(s)) return false;
    const keep = options.keep ? jumpKeepOffer(s, options.keep) : null;
    if (keep && !keep.available) return false;
    X.recordTiming(s, "prestige");
    s.records.unshift({
      seconds: s.clock - s.run.startedClock,
      route: s.run.route,
      gain,
    });
    s.records = s.records.slice(0, 5);
    s.cores = X.bounded(s.cores + gain);
    s.totalCores = X.bounded(s.totalCores + gain);
    s.rebirths++;
    s.buildings = Object.fromEntries(
      D.BUILDINGS.map((b) => [b.id, b.id === "drone" ? 1 : 0]),
    );
    if (keep) { s.cores = X.bounded(s.cores - keep.cost); s.buildings[keep.id] = keep.keep; }
    s.research = [];
    s.dust = 12;
    s.run = {
      startedClock: s.clock,
      dust: 12,
      route: "industry",
      routeChosen: false,
      choices: 0,
    };
    s.automation.enabled = true;
    s.beacon = { nextAt: s.clock + 45, expiresAt: 0 };
    s.burstUntil = 0;
    X.log(
      s,
      `第 ${s.rebirths + 1} 航次启航，获得 ${gain} 星核。舰装、故事和星港修复保留。`,
    );
    if (keep) X.log(s, `花 ${keep.cost} 星核带上了 ${keep.keep} 艘${keep.name}。`);
    const newly = D.CAPABILITIES.find((c) => c.run === s.rebirths);
    if (newly) X.log(s, `解锁${newly.name}：${newly.detail}`);
    return gain;
  }
  Object.assign(X, {
    jumpKeepOffer,
    routeArchive, missionLock, missionOptions, missionFit, missionPreview, encounterCandidates,
    encounterOffer, settleEncounter, chooseEncounter, cleanEncounter, startMission, completeMission,
    moduleOffer, buildModule, claimMission, equip, validLoadout, saveLoadout, applyLoadout, loadoutPreview,
    claimBeacon, repairPort, projectOffer, buildProject, prestigeGain, prestige,
  });
});
