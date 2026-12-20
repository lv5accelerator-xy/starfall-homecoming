/* 星骸归航规则引擎 · 引导：行动中心、归来报告、可达判断、各章目标和「下一步」推荐。
   拆自原来的 engine.js，玩法不变。各部分共用一个内部对象 X：本文件定义的函数直接调用，
   别的部分定义的函数写成 X.名字。只读 SalvageData，不碰 DOM、存储和计时器。 */
(function (root, part) {
  if (typeof module === "object" && module.exports) module.exports = part;
  else (root.SalvageEngineParts = root.SalvageEngineParts || {}).goals = part;
})(typeof globalThis !== "undefined" ? globalThis : this, function (D, X) {
  "use strict";
  // Read from current state, so a reopened brief never advertises an already claimed item.
  // Derived view only: never accepts, chooses, spends or claims on the player's behalf.
  function actionCenter(s) {
    const groups={ready:[],prepare:[],ongoing:[],later:[]},seen=new Set();
    const add=(group,key,title,detail,focus,command='nav',id='explore',extra={})=>{
      if(seen.has(key)||!reachable(s,'explore'))return;
      seen.add(key);groups[group].push({key,title,detail,focus,command,id,...extra});
    };
    if(s.result)add('ready','report',s.result.story?'归航故事等待决定':'领取普通探索报告','报告和奖励尚未结算。','report',s.result.story?'nav':'claim',s.result.story?'explore':'');
    const review=X.reviewBusy(s),survey=s.atlas.active,a=s.expeditions.active,q=X.itineraryStatus(s),need=X.harborStatus(s),community=X.communityStatus(s);
    if(review)add(s.clock>=review.end?'ready':'ongoing','review','证据复查',s.clock>=review.end?'等待手动归档':'当前复查已锁定，归档后再安排下一航程。','sector-reviews',s.clock>=review.end?'review-claim':'nav',s.clock>=review.end?String(review.token):'explore');
    if(survey)add(s.clock>=survey.end?'ready':'ongoing','survey','星区调查',s.clock>=survey.end?'调查已完成，可归档。':'调查进行中，舰队仍在生产。','sector-atlas',s.clock>=survey.end?'survey-claim':'nav',s.clock>=survey.end?String(survey.token):'explore');
    if(s.mission)add('ongoing','report','探索正在进行','已锁定派遣结果，归航后手动处理。','active-mission');
    if(a){const ready=a.stage===4||a.leg&&s.clock>=a.leg.end;add(ready?'ready':a.leg?'ongoing':'prepare','voyage',a.stage===4?'归航入库':ready?'远航阶段已归航':'长期远航',q?.reason||'每次接续由你确认，离线只完成当前段。','long-voyages',a.stage===4?'deep-finish':ready?(q&&!q.paused?'plan-next':'deep-claim'):'nav',ready?String(a.token):'explore',{stage:a.stage});}
    if(community)add(community.available?'ready':community.workReady?'prepare':'ongoing','community','居民协作',community.reason||'已备齐，可交接并阅读回信。','community-life',community.available?'community-deliver':'nav',community.available?String(community.serial):'explore');
    if(need)add(need.available?'ready':need.workReady?'prepare':'ongoing','need',need.name,need.reason||'已备齐，可完成交付。','harbor-management',need.available?'harbor-deliver':'nav',need.available?String(need.serial):'explore');
    const event=X.encounterOffer(s);if(event)add(event.choice?'ongoing':'ready','encounter',event.name,event.choice?'正在按已选方法处理。':'等待你的决定，没有期限。','encounter-panel');
    const links=X.linkStatus(s);if(links)add(links.ready?'ready':'ongoing','resident-links','居民回响',links.reason,'resident-links');
    else if(D.RESIDENT_LINKS.some(d=>X.linkOffer(s,d.id).available))add('prepare','resident-links','发现与居民的回响','已有真实证据与首航，可接下一份协作。','resident-links');
    const goal=nextGoal(s),represented=[...seen].some(key=>({report:['report','active-mission'],review:['sector-reviews'],survey:['sector-atlas'],voyage:['long-voyages'],community:['community-life'],need:['harbor-management'],encounter:['encounter-panel']}[key]||[]).includes(goal.focus));
    // The primary rail already presents this goal, so secondary suggestions exclude it.
    if(s.epilogue.ending){
      const project=D.HARBOR_PROJECTS.find(p=>X.harborProjectOffer(s,p.id).available&&goal.focus!==`harbor-project-${p.id}`);
      const ship=X.byId(D.HARBOR_SHIPS,s.continuation.ships?.waiting);
      if(ship)add('ready','ship',`${ship.name}靠港`,'停在泊位上等你接待，不会离开。','harbor-ships');
      const tides=s.continuation.tides,tide=X.byId(D.TIDES,tides?.waiting||tides?.active?.id);
      const regular=X.byId(D.REGULARS,s.continuation.regulars?.waiting);
      if(regular)add('ready','regular',`常客${regular.name}靠港`,'停在泊位上等你接待，不会离开。','harbor-regulars');
      if(tide&&tides.waiting)add('ready','tide',`潮汐回来了：${tide.name}`,'选择守潮或引潮，潮会一直等你。','harbor-tides');
      else if(tide)add(s.clock>=tides.active.end?'ready':'ongoing','tide',s.clock>=tides.active.end?`${tide.name}过去了`:`正在守潮：${tide.name}`,s.clock>=tides.active.end?'记进潮汐志。':'潮过去后再记进潮汐志，星港照常生产。','harbor-tides');
      const drift=X.drift(s);
      if(drift?.ready)add('ready','drift',`交上漂流委托第 ${drift.serial} 份`,`条件都做到了，交上能收到 ${drift.cores} 星核。`,'drift-board','drift-claim',String(drift.serial));
      const annal=X.annals(s)?.claimable;
      if(annal)add('ready','annals',`写下星港年表第 ${annal.index+1} 卷`,`「${annal.title}」的条件都做到了，写下能收到 ${annal.cores} 星核。`,'port-annals','annals-claim',annal.id);
      if(project)add('ready','project',`建设${project.name}第${X.harborProjectOffer(s,project.id).next}期`,'材料已经备齐，看过费用再亲手确认建设。',`harbor-project-${project.id}`);
      if(!need&&goal.focus!=='harbor-management')add('prepare','next-need','下一班居民需求','比较三种方向与实际条款，再选择接单。','harbor-management');
      if(!community&&D.COMMUNITY_STORIES.some(d=>X.communityOffer(s,d.id)?.available)&&goal.focus!=='community-life')add('prepare','next-community','下一份居民协作','按工程与已交付记录开放。','community-life');

      add('later','archive','重读人物与六章档案','已确认的故事和结局永久保存。','route-archive');
    }
    for(const key of Object.keys(groups)) groups[key]=groups[key].filter(row=>row.command!=='nav'||row.focus!==goal.focus);
    return {...groups,primaryRepresented:represented&&groups.ready.some(row=>row.command!=='nav'&&row.focus===goal.focus)};
  }
  function arrivalTasks(s) {
    const tasks = [];
    if (s.result) tasks.push(s.result.story ? "归航故事等待手动选择" : "归航报告可以立即领取");
    const event = X.encounterOffer(s);
    if (event) tasks.push(event.choice ? `发现处理剩余 ${Math.max(0, event.readyAt - s.clock)} 秒` : `${event.name}等待手动决定`);
    if (s.afterword.ready) tasks.push("居民补给已交接，可以留下回信");
    const need = X.harborStatus(s);
    if (need) tasks.push(need.available ? `${need.name}可以立即交付` : `${need.name}：${need.reason}`);
    const projects = D.HARBOR_PROJECTS.filter(p => X.harborProjectOffer(s, p.id).available);
    if (projects.length) tasks.push(`${projects.length} 项长期工程可手动确认建设`);
    if(s.expeditions.active) tasks.push(X.voyageGoal(s).title);
    if(X.reviewBusy(s)) tasks.push(X.reviewGoal(s).title);
    if(s.atlas.active) tasks.push(s.clock>=s.atlas.active.end ? "星区调查可以归档" : "星区调查仍在航行");
    return tasks;
  }
  function progressSnapshot(s) {
    return {
      dust: s.dust,
      samples: s.samples,
      buildings: { ...s.buildings },
      research: [...s.research],
      modules: { ...s.modules },
      continuationCounts:{reviews:s.continuation.reviews.earned.length,letters:s.continuation.community.completed.length,honors:s.continuation.honors.claimed.length},
      communityWork:s.continuation.community.active?{serial:s.continuation.community.active.serial,produced:s.continuation.community.active.produced}:null,
      harborWork: s.management.active ? { serial: s.management.active.serial, produced: s.management.active.produced, trips: s.management.active.trips } : null,
      harborDeliveries: s.management.stats.deliveries,
      harborProjects: { ...s.management.projects },
    };
  }
  function returnReport(s, before, totals) {
    return {
      ...totals,
      netDust: s.dust - before.dust,
      samples: s.samples - before.samples,
      buildings: D.BUILDINGS.map((b) => ({
        id: b.id,
        count: s.buildings[b.id] - before.buildings[b.id],
      })).filter((b) => b.count > 0),
      research: s.research.filter((id) => !before.research.includes(id)),
      modules: D.MODULES.filter(
        (m) => (s.modules[m.id] || 0) > (before.modules[m.id] || 0),
      ).map((m) => ({ id: m.id, level: s.modules[m.id] })),
      continuationChanges:[
        ...(s.continuation.reviews.earned.length>(before.continuationCounts?.reviews||0)?[`证据档案 +${s.continuation.reviews.earned.length-(before.continuationCounts?.reviews||0)}`]:[]),
        ...(s.continuation.community.completed.length>(before.continuationCounts?.letters||0)?[`居民回信 +${s.continuation.community.completed.length-(before.continuationCounts?.letters||0)}`]:[]),
        ...(s.continuation.community.active&&s.continuation.community.active.serial===before.communityWork?.serial&&s.continuation.community.active.produced>before.communityWork.produced?[`居民协作的实际筹备产出增加，${X.communityStatus(s).available?'现在可以交接':'仍可继续准备'}`]:[]),
      ],
      harborChanges: [
        ...(s.management.active && before.harborWork?.serial === s.management.active.serial && (s.management.active.produced > before.harborWork.produced || s.management.active.trips > before.harborWork.trips)
          ? [`居民需求筹备：生产工作量 ${Math.floor(s.management.active.produced)}/${s.management.active.productionGoal}，匹配补给 ${s.management.active.trips}/${s.management.active.tripsRequired}，交付仍待确认`] : []),
        ...(s.management.stats.deliveries > (before.harborDeliveries || 0) ? [`居民需求交付 +${s.management.stats.deliveries - (before.harborDeliveries || 0)}`] : []),
        ...D.HARBOR_PROJECTS.filter(p => (s.management.projects[p.id] || 0) > (before.harborProjects?.[p.id] || 0)).map(p => `${p.name}已完成第${s.management.projects[p.id]}期`),
      ],
      letters: Math.max(0, s.continuation.community.completed.length - (before.continuationCounts?.letters || 0)),
      deliveries: Math.max(0, s.management.stats.deliveries - (before.harborDeliveries || 0)),
      projectsDone: D.HARBOR_PROJECTS.filter(p => (s.management.projects[p.id] || 0) > (before.harborProjects?.[p.id] || 0)).map(p => p.id),
      pending: s.result?.id || null,
      story: s.result?.story || null,
    };
  }
  // 归航简报开头的几句话。只用报告里的数和回来时航站的样子，不改存档。
  // 第一句带 {time}，由页面换成离开的时长；最多再说两件事和一件在等你的事。
  function returnStory(s, report) {
    if (!report || !(report.seconds > 0)) return [];
    const T = D.RETURN_STORY, fill = (text, v) => text.replace(/\{(\w+)\}/g, (m, k) => (k in v ? String(v[k]) : m));
    const pick = (list) => list[Math.floor(report.seconds / 60) % list.length];
    const bucket = report.capped ? "capped" : report.seconds < 1800 ? "short" : report.seconds < 3 * 3600 ? "mid" : "long";
    const lines = [pick(T.open[bucket])], events = [];
    const research = (report.research || []).map(id => X.byId(D.RESEARCH, id)).filter(Boolean);
    if (research.length) events.push(fill(research.length > 1 ? T.researchMany : T.research, { name: research[0].name, count: research.length }));
    for (const id of report.projectsDone || []) { const p = X.byId(D.HARBOR_PROJECTS, id); if (p) events.push(fill(T.project, { name: p.name })); }
    if (report.deliveries > 0) events.push(fill(T.delivery, { count: report.deliveries }));
    if (report.letters > 0) events.push(fill(T.letters, { count: report.letters }));
    const most = [...(report.buildings || [])].sort((a, b) => b.count - a.count)[0], ship = most && X.byId(D.BUILDINGS, most.id);
    if (ship) events.push(fill(T.building, { count: most.count, name: ship.name }));
    if (report.missionsCompleted > 0) events.push(fill(T.missions, { count: report.missionsCompleted }));
    lines.push(...events.slice(0, 2));
    const c = s.continuation || {}, waitShip = c.ships?.waiting && X.byId(D.HARBOR_SHIPS, c.ships.waiting),
      waitTide = c.tides?.waiting && X.byId(D.TIDES, c.tides.waiting), waitRegular = c.regulars?.waiting && X.byId(D.REGULARS, c.regulars.waiting);
    if (waitShip) lines.push(fill(T.ship, { name: waitShip.name }));
    else if (waitTide) lines.push(fill(T.tide, { name: waitTide.name }));
    else if (waitRegular) lines.push(fill(T.regular, { name: waitRegular.name }));
    else if (!events.length && !s.result) lines.push(pick(T.quiet));
    return lines;
  }
  function reachable(s, action) {
    return (
      ["home", "fleet"].includes(action) ||
      (action === "explore" &&
        (s.run.dust >= 600 || Boolean(s.mission || s.result || s.atlas.active || s.expeditions.active || X.reviewBusy(s)))) ||
      (action === "jump" &&
        (s.run.dust >= D.PRESTIGE_DUST * 0.3 || s.rebirths > 0))
    );
  }
  function missionPrerequisite(s, id) {
    const m = X.byId(D.MISSIONS, id);
    if (!m || !reachable(s, "explore")) return null;
    const base = {
      action: "explore",
      label: "补齐航路条件",
      value: 0,
      target: 1,
      eta: 0,
    };
    if (s.starport < m.unlockPort)
      return {
        ...base,
        title: "先修复归航星港",
        detail: "航站需要可靠的归航位置。",
        focus: "port-panel",
      };
    if (m.project && !s.chapter.includes(m.project))
      return {
        ...base,
        title: `先建成${X.byId(D.PROJECTS, m.project).name}`,
        detail: "在远航星图完成前序故事与建设。",
        focus: `project-${m.project}`,
      };
    if (m.campaign && X.campaignMission(s)?.id !== id) {
      const prior = X.campaignMission(s);
      return prior
        ? {
            ...base,
            title: "继续当前交接",
            detail: prior.detail,
            focus: `mission-${prior.id}`,
          }
        : null;
    }
    if (m.council && X.councilMission(s)?.id !== id) {
      const prior = X.campaignMission(s) || X.councilMission(s);
      return prior
        ? {
            ...base,
            title: "继续当前两港主线",
            detail: prior.detail,
            focus: `mission-${prior.id}`,
          }
        : null;
    }
    if (m.rescue && X.rescueMission(s)?.id !== id) {
      const prior = X.campaignMission(s) || X.councilMission(s) || X.rescueMission(s);
      return prior
        ? {
            ...base,
            title: "继续当前接续",
            detail: prior.detail,
            focus: `mission-${prior.id}`,
          }
        : null;
    }
    if (m.requiresStory && !s.lore.some((r) => r.story === m.requiresStory)) {
      const prior = D.MISSIONS.find((item) => item.story === m.requiresStory);
      return (
        missionPrerequisite(s, prior.id) || {
          ...base,
          title: `接续「${D.STORIES[m.requiresStory].title}」`,
          detail: "任意故事选择都能继续。",
          focus: `mission-${prior.id}`,
        }
      );
    }
    if (m.requiresPortFocus && !s.council.priority) {
      const samples = D.PORT_FOCUSES[0].samples;
      return {
        ...base,
        title: s.samples < samples ? "为港口建设收集样本" : "确定港口建设重点",
        detail: `三种方向均需 ${samples} 份样本，建成后永久保留，所有救援航路都能继续。`,
        label: s.samples < samples ? "前往安全补给" : "比较建设方向",
        focus: s.samples < samples ? "mission-supply-run" : "port-focus",
        value: s.samples,
        target: samples,
        eta: s.samples < samples ? null : 0,
        ...(s.samples < samples ? { etaHint: "两港补给归航后领取样本" } : {}),
      };
    }
    if (m.research && !X.has(s, m.research)) {
      const r = X.byId(D.RESEARCH, m.research);
      return {
        ...base,
        title: `为远航研究${r.name}`,
        detail: r.detail,
        action: "fleet",
        label: "前往研究",
        focus: `research-${r.id}`,
        value: s.dust,
        target: r.cost,
        estimate: true, eta: X.incomeEta(s, Math.max(0, r.cost - s.dust)),
      };
    }
    if (m.equipment && X.equipped(s, m.equipment.id) < m.equipment.level) {
      const item = X.byId(D.MODULES, m.equipment.id),
        offer = X.moduleOffer(s, item.id);
      if (
        X.validLoadout(s, s.loadouts.voyage) &&
        s.loadouts.voyage.includes(item.id) &&
        offer.level >= m.equipment.level
      )
        return {
          ...base,
          title: "切换远航准备方案",
          detail: `已保存的远航方案包含 ${offer.level} 级${item.name}，切换后满足本航段装备要求。`,
          label: "切换装备方案",
          focus: "loadouts",
        };
      if (offer.level < m.equipment.level && s.samples < offer.samples)
        return {
          ...base,
          title: `为${item.name}收集样本`,
          detail: `下一次装配或升级需要 ${offer.samples} 份样本。`,
          label: "前往安全回收",
          focus: "mission-belt",
          value: s.samples,
          target: offer.samples,
          eta: null,
          etaHint: "安全探索归航后领取样本",
        };
      return {
        ...base,
        title: `${offer.level < m.equipment.level ? "升级" : "装备"}${item.name}`,
        detail: `需要装备 ${m.equipment.level} 级${item.name}。两槽已满时先卸下一件。`,
        label: "前往舰装",
        focus: `module-${item.id}`,
      };
    }
    if (m.rescue && !s.rescue.energy)
      return {
        ...base,
        title: "安排救援供电",
        detail: "比较三种方案，轮换照明无需资源。设施、居民与原始记录保留。",
        label: "比较供电方案",
        focus: "rescue-energy",
      };
    if (m.requiresBackupBerth && !s.rescue.berth)
      return {
        ...base,
        title: "为第二队安排备用泊位",
        detail:
          "窗口提前闭合。先停在核验过的泊位，等待下一次确认；离线不会失败。",
        label: "确认等待地址",
        focus: "rescue-berth",
      };
    if (m.rescue && !X.confirmedRescue(s, id))
      return {
        ...base,
        title: "逐项确认这一队的航段",
        detail: "观测员、船长与目的港各自确认。失联不当作同意。",
        label: "核对三方应答",
        focus: "rescue-checks",
        value:
          s.rescue.checks?.id === id ? s.rescue.checks.confirmed.length : 0,
        target: 3,
      };
    return null;
  }
  function campaignGoal(s) {
    if (!s.chapter.includes("lighthouse") || !reachable(s, "explore"))
      return null;
    const m = X.campaignMission(s);
    if (!m) return null;
    const prerequisite = missionPrerequisite(s, m.id);
    if (prerequisite && s.mission?.id !== m.id) return prerequisite;
    if (s.mission)
      return {
        title: "等待航段记录归航",
        detail: "生产继续进行；归航报告会保留，等待你的安排。",
        action: "explore",
        label: "查看航程",
        focus: "active-mission",
        value: s.clock - s.mission.start,
        target: s.mission.seconds,
        eta: Math.max(0, s.mission.end - s.clock),
      };
    const prepared = s.campaign.preparation?.id === m.id && s.campaign.preparation.plan;
    return {
      title: `${prepared ? "派遣" : "准备"}${m.name}`,
      detail: prepared
        ? `准备方案已选好。在探索页点「派遣${m.name}」出发。派遣前还可以换方案。`
        : "先比较校准、补给与分段接续的航程和回收，再派遣无人探针。所有方案都能继续故事。",
      action: "explore",
      label: prepared ? `去派遣${m.name}` : "安排白噪声海航程",
      focus: `mission-${m.id}`,
      value: s.campaign.completed.length,
      target: D.MISSIONS.filter((item) => item.campaign).length,
      eta: 0,
    };
  }
  function councilGoal(s) {
    const m = X.councilMission(s);
    if (!m || !reachable(s, "explore")) return null;
    // A launched mission keeps its snapshot even if the player changes equipment.
    if (s.mission?.id === m.id)
      return {
        title: "等待两港记录归航",
        detail: "当前航程按派遣时的准备结算。报告会保留，离线不会错过故事。",
        action: "explore",
        label: "查看航程",
        focus: "active-mission",
        value: s.clock - s.mission.start,
        target: s.mission.seconds,
        eta: Math.max(0, s.mission.end - s.clock),
      };
    const prerequisite = missionPrerequisite(s, m.id);
    if (prerequisite) return prerequisite;
    const prepared = s.council.preparation?.id === m.id && s.council.preparation.plan;
    return {
      title: `${prepared ? "派遣" : "准备"}${m.name}`,
      detail: prepared
        ? `准备方案已选好。在探索页点「派遣${m.name}」出发。派遣前还可以换方案。`
        : "比较航前方案，核对两港的接待与交班记录。所有方案都能继续主线。",
      action: "explore",
      label: prepared ? `去派遣${m.name}` : "安排两港航程",
      focus: `mission-${m.id}`,
      value: s.council.completed.length + (s.council.priority ? 1 : 0),
      target: 4,
      eta: 0,
    };
  }
  function rescueGoal(s) {
    if (!X.rescueUnlocked(s) || s.rescue.protocol || !reachable(s, "explore"))
      return null;
    if (s.mission)
      return {
        title: "等待当前航程归航",
        detail: "派遣时的准备已锁定。报告会保留，离线不会错过救援。",
        action: "explore",
        label: "查看航程",
        focus: "active-mission",
        value: s.clock - s.mission.start,
        target: s.mission.seconds,
        eta: Math.max(0, s.mission.end - s.clock),
      };
    const m = X.rescueMission(s);
    if (!m)
      return {
        title: "共同确认新的守灯协议",
        detail:
          "等待名单上的三队已安全抵达。两港与船长共同核对中央、现场和接班人的责任。",
        action: "explore",
        label: "核对守灯协议",
        focus: "keeper-protocol",
        value: 3,
        target: 3,
        eta: 0,
      };
    const prepared = s.rescue.preparation?.id === m.id && s.rescue.preparation.plan;
    return (
      missionPrerequisite(s, m.id) || {
        title: `${prepared ? "派遣" : "准备"}${m.name}`,
        detail: prepared
          ? `准备方案已选好。在探索页点「派遣${m.name}」出发。派遣前还可以换方案。`
          : "三方应答已经记录。选择一种航前准备，按核验过的短线逐队接引。",
        action: "explore",
        label: prepared ? `去派遣${m.name}` : "安排救援航程",
        focus: `mission-${m.id}`,
        value: s.rescue.completed.length,
        target: 3,
        eta: 0,
      }
    );
  }
  function chapterGoal(s) {
    if (s.starport < D.PORT.length || !reachable(s, "explore")) return null;
    const project = D.PROJECTS.find((p) => !s.chapter?.includes(p.id));
    if (!project) return null;
    const base = {
      action: "explore",
      label: "查看远航星图",
      value: 0,
      target: 1,
      eta: 0,
    };
    const researchGoal = (id) => {
      const r = X.byId(D.RESEARCH, id);
      return {
        ...base,
        title: `为远航研究${r.name}`,
        detail: r.detail,
        action: "fleet",
        label: "前往研究",
        focus: `research-${id}`,
        value: s.dust,
        target: r.cost,
        estimate: true, eta: X.incomeEta(s, Math.max(0, r.cost - s.dust)),
      };
    };
    const waitGoal = () => ({
      ...base,
      title: "等待远航探索归航",
      detail: "舰队仍在生产。若要更换航线或跃迁，可先选择本次归航后暂停派遣。",
      focus: "active-mission",
      value: s.clock - s.mission.start,
      target: s.mission.seconds,
      eta: Math.max(0, s.mission.end - s.clock),
    });
    if (s.mission && X.byId(D.MISSIONS, s.mission.id).chapter) return waitGoal();
    const m = X.byId(D.MISSIONS, project.mission);
    if (!s.lore.some((r) => r.story === project.story)) {
      if (m.requiresStory && !s.lore.some((r) => r.story === m.requiresStory)) {
        const prior = D.MISSIONS.find((item) => item.story === m.requiresStory);
        if (prior.research && !X.has(s, prior.research))
          return researchGoal(prior.research);
        if (s.mission) return waitGoal();
        return {
          ...base,
          title: `接续「${D.STORIES[m.requiresStory].title}」`,
          detail:
            "处理这段旧航线故事，才能辨认它在远方留下的线索。任何选择都可以继续。",
          focus: `mission-${prior.id}`,
        };
      }
      if (m.research && !X.has(s, m.research)) return researchGoal(m.research);
      if (m.equipment && X.equipped(s, m.equipment.id) < m.equipment.level) {
        const item = X.byId(D.MODULES, m.equipment.id),
          offer = X.moduleOffer(s, item.id);
        if (offer.level < m.equipment.level && s.samples < offer.samples)
          return {
            ...base,
            title: `为${item.name}收集样本`,
            detail: `下一次装配或升级需要 ${offer.samples} 份样本，目标为 ${m.equipment.level} 级。`,
            focus: "mission-belt",
            value: s.samples,
            target: offer.samples,
            eta: null,
            etaHint: "安全探索归航后领取样本",
          };
        return {
          ...base,
          title: `${offer.level < m.equipment.level ? "升级" : "装备"}${item.name}`,
          detail: `前往${m.name}需要装备 ${m.equipment.level} 级${item.name}。已有两件装备时，先卸下一件，再装备它。`,
          focus: `module-${item.id}`,
        };
      }
      if (s.mission) return waitGoal();
      return {
        ...base,
        title: `探索${m.name}`,
        detail: m.detail,
        focus: `mission-${m.id}`,
      };
    }
    if (s.cores < project.cores && s.mission) return waitGoal();
    if (s.cores < project.cores)
      return {
        ...base,
        title: `为${project.name}补充星核`,
        detail: `永久建设需要 ${project.cores} 星核，当前还缺 ${project.cores - s.cores}。开启新航次可以补充。`,
        action: reachable(s, "jump") ? "jump" : "fleet",
        label: reachable(s, "jump") ? "查看跃迁" : "扩建舰队",
        value: s.run.dust,
        target: D.PRESTIGE_DUST,
        estimate: true, eta: X.incomeEta(s, Math.max(0, D.PRESTIGE_DUST - s.run.dust)),
      };
    if (s.samples < project.samples)
      return {
        ...base,
        title: `为${project.name}收集样本`,
        detail: `永久建设需要 ${project.samples} 份样本。继续安全探索，领取归航报告。`,
        focus: `mission-${X.missionLock(s, m.id) ? "belt" : m.id}`,
        value: s.samples,
        target: project.samples,
        eta: null,
        etaHint: "探索归航后领取样本",
      };
    return {
      ...base,
      title: `建设${project.name}`,
      detail: project.detail,
      focus: `project-${project.id}`,
      value: s.samples,
      target: project.samples,
    };
  }
  function onboarding(s) {
    if (s.rebirths > 0 || s.timing?.events.prestige) return null;
    const steps = [s.lastScanClock >= 0 || s.dust > 0 || s.buildings.drone > 0,
      s.buildings.drone > 0, s.run.routeChosen, s.discoveries > 0 || s.lore.length > 0];
    return { completed: steps.filter(Boolean).length, total: 5,
      feedback: !steps[0] ? "扫描信标开始回收" : !steps[1] ? "扫描已收到 · 下一步建造无人机" : !steps[2] ? "无人机已生产 · 下一步选择航线" : !steps[3] ? "航线已确认 · 扩建并完成首次探索" : "首次归航已记录 · 积累能量，准备首次跃迁" };
  }
  // Short-horizon helpers for the opening: prefer a step that finishes soon over a
  // better-payback step that leaves the player waiting for minutes.
  const QUICK_GOAL_SECONDS = 90;
  function roughTime(seconds) {
    const n = Math.max(0, Math.ceil(seconds));
    return n < 60 ? `${n} 秒` : `${Math.ceil(n / 60)} 分钟`;
  }
  function researchOrMilestoneGoal(s, quick = QUICK_GOAL_SECONDS) {
    const researchGoal = D.RESEARCH.find(
      (r) => !X.has(s, r.id) && s.run.dust >= r.unlock,
    );
    if (researchGoal)
      return {
        title: `研究${researchGoal.name}`,
        detail: researchGoal.detail,
        action: "fleet",
        label: "前往研究",
        focus: `research-${researchGoal.id}`,
        value: s.dust,
        target: researchGoal.cost,
        estimate: true, eta: X.incomeEta(s, Math.max(0, researchGoal.cost - s.dust)),
        research: true,
      };
    const milestones = D.BUILDINGS.filter((b) => X.unlocked(s, b))
      .map((b) => {
        const target = D.MILESTONES.find((n) => n > s.buildings[b.id]);
        if (!target) return null;
        const preview = X.purchaseImpact(s, b.id, target - s.buildings[b.id]);
        return preview.count && preview.delta > 0
          ? { b, target, preview }
          : null;
      })
      .filter(Boolean);
    const wait = (m) => m.preview.wait ?? Infinity;
    const soon = milestones
      .filter((m) => wait(m) <= quick)
      .sort((a, b) => (a.preview.payback ?? Infinity) - (b.preview.payback ?? Infinity));
    const pick = soon[0] || milestones.sort((a, b) => wait(a) - wait(b))[0];
    if (!pick) return null;
    const { b, target, preview } = pick;
    return {
      title: `${b.name}达到 ${target} 艘`,
      detail:
        "完成这段扩建，本设施产量翻倍。购买前可以比较实际增产与回本时间。",
      action: "fleet",
      label: "扩建舰队",
      focus: `building-${b.id}`,
      value: s.buildings[b.id],
      target,
      estimate: true,
      eta: preview.wait,
    };
  }
  // First voyage only: after the hospital ship, point to the two open routes once each
  // so the player learns that exploring again pays (samples, then a chance at gear).
  function firstRunExploreGoal(s) {
    if (s.rebirths > 0 || !s.lore.length || s.mission || s.result || s.discoveries >= 3) return null;
    if (s.run.dust < 600 || s.atlas.active || s.expeditions.active || X.reviewBusy(s) || X.rawRate(s) === 0) return null;
    const open = X.missionOptions(s).map((m) => m.id);
    const pick = s.discoveries <= 1 && open.includes("belt") ? "belt"
      : open.includes("echo") ? "echo" : open.includes("belt") ? "belt" : null;
    if (!pick) return null;
    const m = X.byId(D.MISSIONS, pick);
    return {
      title: pick === "belt" ? `再派一次探索：${m.name}` : `试一次风险探索：${m.name}`,
      detail: pick === "belt"
        ? "安全航程，带回星尘和修复航站要用的样本。探索期间舰队照常生产。"
        : "失败只损失分流时间；成功有机会带回第一件舰装。",
      action: "explore",
      label: "派遣探索",
      focus: `mission-${pick}`,
      value: 0,
      target: 1,
      eta: 0,
    };
  }
  function nextGoal(s) {
    if (s.result)
      return {
        title: s.result.story
          ? D.STORIES[s.result.story].title
          : "探索船已经归航",
        detail: "先处理归航报告，领取回收物并安排故事选择。",
        action: "explore",
        label: "查看报告",
        focus: "report",
        value: 1,
        target: 1,
        eta: 0,
      };
    if (X.reviewBusy(s) && !s.encounters.pending) return X.reviewGoal(s);
    if (!s.buildings.drone)
      return {
        title: "启动第一艘拾荒无人机",
        detail: `收集 ${X.buildingCost(s, "drone")} 星尘，建造无人机，让航站开始自动运转。`,
        action: s.dust >= X.buildingCost(s, "drone") ? "fleet" : "home",
        label: s.dust >= X.buildingCost(s, "drone") ? "前往舰队" : "扫描信标积累材料",
        focus: s.dust >= X.buildingCost(s, "drone") ? "building-drone" : "scan-control",
        value: s.dust,
        target: X.buildingCost(s, "drone"),
        estimate: true, eta: X.incomeEta(s, Math.max(0, X.buildingCost(s, "drone") - s.dust)),
      };
    if (!s.run.routeChosen)
      return {
        title: "决定这一航次的方向",
        detail: "工业、回收、探索各有专长。本航次只需要选择一次。",
        action: "fleet",
        label: "选择航线",
        focus: "route-choices",
        value: 0,
        target: 1,
        eta: 0,
      };
    const chapter = chapterGoal(s);
    if (chapter) return chapter;
    const campaign = campaignGoal(s);
    if (campaign) return campaign;
    const council = councilGoal(s);
    if (council) return council;
    const rescue = rescueGoal(s);
    if (rescue) return rescue;
    const epilogue = X.epilogueGoal(s);
    if (epilogue) return epilogue;
    const resident = X.residentGoal(s);
    if (resident) return resident;
    if (s.encounters.pending && !s.mission) {
      const event = X.encounterOffer(s);
      return { title: event.name, detail: event.choice ? "回收已安排，生产继续。完成后写入航行记录。" : "有一份额外发现等待安排；普通探索收益已保留，没有选择期限。",
        action: "explore", label: "查看航行发现", focus: "encounter-panel", value: event.choice ? 1 : 0, target: 1,
        eta: event.choice ? Math.max(0, event.readyAt - s.clock) : 0 };
    }

    const voyage = X.voyageGoal(s);
    if(voyage) return voyage;
    const survey = X.surveyGoal(s);
    if (survey) return survey;
    const community=X.communityGoal(s);if(community) return community;
    const readyProject = D.HARBOR_PROJECTS.find(p => X.harborProjectOffer(s, p.id).available);
    const harbor = X.harborGoal(s);
    if (X.harborStatus(s)?.available) return harbor;
    if (readyProject) return { title: `建设${readyProject.name}第${X.harborProjectOffer(s, readyProject.id).next}期`, detail: `材料已经备齐。建好以后，${readyProject.pitch}`,
      action: "explore", label: "去建设这一期", focus: `harbor-project-${readyProject.id}`, value: 1, target: 1, eta: 0 };
    if (harbor) return harbor;

    if (
      s.rebirths === 0 &&
      s.research.length === 0 &&
      s.run.dust >= D.RESEARCH[0].unlock
    ) {
      const r = D.RESEARCH[0];
      return {
        title: `完成第一项研究：${r.name}`,
        detail: r.detail,
        action: "fleet",
        label: "前往研究",
        focus: `research-${r.id}`,
        value: s.dust,
        target: r.cost,
        estimate: true, eta: X.incomeEta(s, Math.max(0, r.cost - s.dust)),
      };
    }
    if (s.buildings.drone < 10)
      return {
        title: "让无人机组成回收队",
        detail: "建造 10 艘拾荒无人机，本设施产量翻倍。",
        action: "fleet",
        label: "扩建舰队",
        focus: "building-drone",
        value: s.buildings.drone,
        target: 10,
        estimate: true, eta: X.incomeEta(
          s,
          Math.max(
            0,
            X.buildingCost(s, "drone", 10 - s.buildings.drone) - s.dust,
          ),
        ),
      };
    if (!s.lore.length && reachable(s, "explore") && !s.mission)
      return {
        title: "回应废弃医院船的信号",
        detail: "分流 20% 产量进行安全探索，带回第一段故事。",
        action: "explore",
        label: "派遣探索",
        focus: "mission-wreck",
        value: 0,
        target: 1,
        eta: 0,
      };
    if (!s.lore.length && s.mission) {
      const left = Math.max(0, s.mission.end - s.clock);
      const growth = researchOrMilestoneGoal(s, left);
      const buildingId = growth?.focus?.startsWith("building-") && growth.focus.slice(9);
      const affordable = buildingId && s.dust >= X.buildingCost(s, buildingId);
      if (left > 30 && growth && ((growth.eta !== null && growth.eta < left) || affordable))
        return { ...growth, detail: `探索船约 ${roughTime(left)}后带回第一段故事。等待期间先完成这一步：${growth.detail}` };
      return {
        title: "等待第一艘探索船归航",
        detail: "舰队仍在生产。归航后，你将决定第一段故事的去向。",
        action: "explore",
        label: "查看航程",
        focus: "active-mission",
        value: Math.max(0, s.clock - s.mission.start),
        target: s.mission.seconds,
        eta: left,
      };
    }
    if (X.prestigeGain(s) > 0)
      return {
        title: "开启下一航次",
        detail: `本次可获得 ${X.prestigeGain(s)} 星核。${D.CAPABILITIES.find((c) => c.run === s.rebirths + 1)?.name || "新航次与更高产量"}正在等待。`,
        action: "jump",
        label: "查看跃迁",
        value: s.run.dust,
        target: D.PRESTIGE_DUST,
        eta: 0,
      };
    if (
      s.starport < D.PORT.length &&
      s.rebirths > 0 &&
      reachable(s, "explore")
    ) {
      const stage = D.PORT[s.starport];
      // Samples only come from exploring, so send the player out instead of to a locked button.
      if (s.cores >= stage.cores && s.samples < stage.samples) {
        const short = stage.samples - s.samples;
        if (s.mission)
          return {
            title: `${stage.name} · 等待样本归航`,
            detail: `还差 ${short} 份样本。探索船归航后领取报告，样本会计入修复材料。`,
            action: "explore",
            label: "查看航程",
            focus: "active-mission",
            value: s.samples,
            target: stage.samples,
            eta: Math.max(0, s.mission.end - s.clock),
              };
        if (reachable(s, "explore") && X.missionOptions(s).some((m) => m.id === "belt"))
          return {
            title: `为${stage.name}收集样本`,
            detail: `还差 ${short} 份样本。寂静残骸带是安全航程，每次带回 ${X.byId(D.MISSIONS, "belt").samples} 份样本，探索期间舰队照常生产。`,
            action: "explore",
            label: "前往安全回收",
            focus: "mission-belt",
            value: s.samples,
            target: stage.samples,
            eta: null,
            etaHint: "安全探索归航后领取样本",
          };
      }
      if (s.cores >= stage.cores)
        return {
          title: stage.name,
          detail: `收集 ${stage.samples} 份样本与 ${stage.cores} 星核，修复你的归航之地。`,
          action: "explore",
          label: "修复航站",
          focus: "port-panel",
          value: s.samples,
          target: stage.samples,
          eta: s.samples >= stage.samples ? 0 : null,
          etaHint:
            s.samples >= stage.samples ? "现在可以修复" : "探索归航后收集样本",
        };
    }
    const growth = researchOrMilestoneGoal(s);
    const nextExplore = firstRunExploreGoal(s);
    if (growth?.research) return growth;
    // Exploring is optional: an expansion that is nearly paid for still comes first.
    if (nextExplore && !(growth && growth.eta !== null && growth.eta <= 30)) return nextExplore;
    if (growth) return growth;
    return {
      title: "积累下一次跃迁的能量",
      detail: "扩建、研究或离线等待。达到目标后可以换来永久能力。",
      action: reachable(s, "jump") ? "jump" : "fleet",
      label: reachable(s, "jump") ? "查看跃迁进度" : "继续扩建",
      value: s.run.dust,
      target: D.PRESTIGE_DUST,
      estimate: true, eta: X.incomeEta(s, Math.max(0, D.PRESTIGE_DUST - s.run.dust)),
    };
  }
  Object.assign(X, {
    returnStory,
    actionCenter, arrivalTasks, progressSnapshot, returnReport, reachable, missionPrerequisite, campaignGoal,
    councilGoal, rescueGoal, chapterGoal, onboarding, nextGoal,
  });
});
