/* 星骸归航规则引擎 · 远航：复查、社区委托、联络、荣誉、航程计划、远航本身、测绘与星图。
   拆自原来的 engine.js，玩法不变。各部分共用一个内部对象 X：本文件定义的函数直接调用，
   别的部分定义的函数写成 X.名字。只读 SalvageData，不碰 DOM、存储和计时器。 */
(function (root, part) {
  if (typeof module === "object" && module.exports) module.exports = part;
  else (root.SalvageEngineParts = root.SalvageEngineParts || {}).voyages = part;
})(typeof globalThis !== "undefined" ? globalThis : this, function (D, X) {
  "use strict";
  function freshReviews() { return { serial:0, settled:0, active:null, records:[], earned:[], used:[], uses:[], selected:null, aid:null }; }
  function reviewDone(s,id) { return s.continuation.reviews.earned.includes(id); }
  function reviewPreview(s,id,method='safe') {
    const def=X.byId(D.REVIEWS,id),m=X.byId(D.REVIEW_METHODS,method);
    if(!def||!m) return null;
    const h=s.continuation.reviews,practice=reviewDone(s,id),previous=D.REVIEWS.find(r=>r.chain===def.chain&&r.index===def.index-1);
    const evidence=def.events.filter(event=>s.encounters.catalog.some(key=>key.startsWith(event+':')));
    const seconds=Math.max(60,Math.ceil((180+def.index*90)*m.time*(evidence.length ? .85 : 1)*(1-X.equipped(s,'nav')*.05)));
    const dustCost=practice?0:3000+def.index*2000,costSamples=practice?0:m.costSamples;
    const reason=surveyCount(s,def.chain)<3?'先完成本线三处原始调查':previous&&!reviewDone(s,previous.id)?'先归档本线前一项证据复查':s.mission||s.result||s.atlas.active||s.expeditions.active||h.active?'先处理当前航程与报告':s.dust<dustCost?`还需 ${Math.ceil(dustCost-s.dust)} 星尘`:s.samples<costSamples?`还需 ${costSamples-s.samples} 样本`:X.rawRate(s)<=0?'先启动生产舰队':'';
    return {id,method,practice,evidence,seconds,diversion:m.diversion,dustCost,costSamples,dust:practice?0:Math.floor(dustCost*m.refund),samples:practice?0:m.samples+def.index,equipment:[...s.equipped],levels:Object.fromEntries(s.equipped.map(key=>[key,s.modules[key]])),reason,available:!reason};
  }
  function startReview(s,id,method,expectedSerial) {
    const h=s.continuation.reviews,p=reviewPreview(s,id,method);
    if(!p?.available||h.serial>=1e9||Number(expectedSerial)!==h.serial+1) return false;
    s.dust-=p.dustCost;s.samples-=p.costSamples;
    const {reason,available,...locked}=p;
    h.active={...locked,token:++h.serial,start:s.clock,end:s.clock+p.seconds};s.automation.dispatch=false;
    X.log(s,`证据复查已出发：${X.byId(D.REVIEWS,id).name}；${p.evidence.length?'旧记录作对照':'本次直接补录实测来源'}。`);return true;
  }
  function claimReview(s,token) {
    const h=s.continuation.reviews,a=h.active;
    if(!a||a.token!==Number(token)||a.token<=h.settled||s.clock<a.end) return false;
    if(!a.practice&&!reviewDone(s,a.id)) {X.addDust(s,a.dust);s.samples=X.bounded(s.samples+a.samples);h.records.push({...X.clone(a),claimedAt:s.clock});h.earned.push(a.id);}
    h.settled=a.token;h.active=null;X.log(s,a.practice?'复查演练已归档，没有重复资源或许可奖励。':'复查档案与一次首段支援许可已保存。');return true;
  }
  function reviewGoal(s) {
    const a=s.continuation.reviews.active;if(!a)return null;
    return {title:s.clock>=a.end?'证据复查等待归档':'证据复查正在进行',detail:'旧发现作为对照；缺失来源在本次安全复查补录。没有随机卡关与领取期限。',action:'explore',label:'查看证据复查',focus:'sector-reviews',value:Math.min(a.seconds,s.clock-a.start),target:a.seconds,eta:Math.max(0,a.end-s.clock)};
  }
  function selectVoyageSupport(s,id) {
    const h=s.continuation.reviews;
    if(s.expeditions.active)return false;
    if(id!==null&&(!reviewDone(s,id)||h.used.includes(id)))return false;
    h.selected=id;return true;
  }
  function voyageSupport(s,id,stage) {
    if(stage!==0)return null;
    const h=s.continuation?.reviews;if(!h)return null;
    const run=s.expeditions.active;
    const key=run?.token?(h.aid?.token===run.token?h.aid.id:null):h.selected;
    const def=X.byId(D.REVIEWS,key),route=X.byId(D.VOYAGES,id);
    return def&&route?.chain===def.chain&&reviewDone(s,key)&&(!h.used.includes(key)||h.aid?.token===run?.token)?def:null;
  }
  function reserveVoyageSupport(s,id,token) {
    const h=s.continuation.reviews,def=X.byId(D.REVIEWS,h.selected),route=X.byId(D.VOYAGES,id);
    h.aid=def&&route.chain===def.chain&&reviewDone(s,def.id)&&!h.used.includes(def.id)?{id:def.id,token}:null;
  }
  function consumeVoyageSupport(s,a) {
    const h=s.continuation.reviews;
    if(a.stage!==0||h.aid?.token!==a.token||h.used.includes(h.aid.id))return;
    h.used.push(h.aid.id);h.uses.push({id:h.aid.id,token:a.token,route:a.id});h.selected=null;
  }
  function cleanReviews(raw,s) {
    const h=freshReviews();if(!raw||typeof raw!=='object')return h;
    h.serial=X.integer(raw.serial,1e9);h.settled=X.integer(raw.settled,h.serial);
    for(const id of (Array.isArray(raw.earned)?raw.earned:[]).slice(0,9)) {
      const def=X.byId(D.REVIEWS,id),previous=def&&D.REVIEWS.find(d=>d.chain===def.chain&&d.index===def.index-1);
      if(def&&!h.earned.includes(id)&&surveyCount(s,def.chain)===3&&h.earned.length<h.settled&&(!previous||h.earned.includes(previous.id)))h.earned.push(id);
    }
    function record(r,active=false) {
      const def=X.byId(D.REVIEWS,r?.id),m=X.byId(D.REVIEW_METHODS,r?.method);
      if(!def||!m||surveyCount(s,def.chain)<3||!Number.isInteger(r.token)||r.token<1||r.token>h.serial||(active?(r.token!==h.serial||r.token<=h.settled):r.token>h.settled)||!Array.isArray(r.equipment)||JSON.stringify(cleanEquipment(r.equipment))!==JSON.stringify(r.equipment)||r.equipment.some(id=>!Number.isInteger(r.levels?.[id])||r.levels[id]<1||r.levels[id]>3))return null;
      const previous=D.REVIEWS.find(x=>x.chain===def.chain&&x.index===def.index-1);
      if(previous&&!h.earned.includes(previous.id))return null;
      if(!Array.isArray(r.evidence)||r.evidence.length>def.events.length||new Set(r.evidence).size!==r.evidence.length||r.evidence.some(id=>!def.events.includes(id)))return null;
      const seconds=Math.max(60,Math.ceil((180+def.index*90)*m.time*(r.evidence.length ? .85 : 1)*(1-(r.equipment.includes('nav')?r.levels.nav:0)*.05)));
      const practice=r.practice===true,dustCost=practice?0:3000+def.index*2000;
      if(r.seconds!==seconds||r.diversion!==m.diversion||r.dustCost!==dustCost||r.costSamples!==(practice?0:m.costSamples)||r.dust!==(practice?0:Math.floor(dustCost*m.refund))||r.samples!==(practice?0:m.samples+def.index)||!Number.isInteger(r.start)||r.start<0||r.start>s.clock||r.end!==r.start+seconds||(!active&&r.end>s.clock))return null;
      return {id:def.id,method:m.id,practice,evidence:[...r.evidence],seconds,diversion:m.diversion,dustCost,costSamples:r.costSamples,dust:r.dust,samples:r.samples,equipment:[...r.equipment],levels:Object.fromEntries(r.equipment.map(id=>[id,r.levels[id]])),token:r.token,start:r.start,end:r.end};
    }
    const seen=new Set(),tokens=new Set();
    for(const r of (Array.isArray(raw.records)?raw.records:[]).slice(0,9)){
      const a=record(r);if(!a||a.practice||seen.has(a.id)||tokens.has(a.token))continue;
      seen.add(a.id);if(!h.earned.includes(a.id))h.earned.push(a.id);tokens.add(a.token);h.records.push({...a,claimedAt:Math.max(a.end,Math.min(s.clock,X.bounded(r.claimedAt)))});
    }
    h.used=[...new Set(Array.isArray(raw.used)?raw.used:[])].filter(id=>h.earned.includes(id));
    const routes=D.VOYAGES,used=new Set();
    for(const r of (Array.isArray(raw.uses)?raw.uses:[]).slice(0,9)) {
      if(!h.earned.includes(r?.id)||used.has(r.id)||X.byId(D.REVIEWS,r.id).chain!==X.byId(routes,r.route)?.chain||!Number.isInteger(r.token)||r.token<1||r.token>s.expeditions.serial)continue;
      used.add(r.id);h.uses.push({id:r.id,token:r.token,route:r.route});if(!h.used.includes(r.id))h.used.push(r.id);
    }
    if(h.earned.includes(raw.selected)&&!h.used.includes(raw.selected))h.selected=raw.selected;
    const a=s.expeditions.active,aid=raw.aid;
    if(a&&aid?.token===a.token&&h.earned.includes(aid.id)&&X.byId(D.REVIEWS,aid.id).chain===X.byId(routes,a.id).chain&&((a.stage===0&&!a.leg&&!h.used.includes(aid.id))||((a.stage>0||a.leg)&&h.used.includes(aid.id))))h.aid={id:aid.id,token:a.token};
    if(!s.mission&&!s.result&&!s.atlas.active&&!s.expeditions.active){const a=record(raw.active,true);if(a&&a.practice===h.earned.includes(a.id))h.active=a;}
    return h;
  }
  function freshCommunity() { return {serial:0,settled:0,active:null,completed:[],records:[]}; }
  function communityTerms(s,id,mode=s.management.focus) {
    const d=X.byId(D.COMMUNITY_STORIES,id),focus=X.byId(D.HARBOR_FOCUSES,mode);
    if(!d||!focus) return null;
    const g=X.byId(D.COMMUNITY_GROUPS,d.group),level=p=>s.management.projects[p]||0;
    const workSeconds=Math.ceil((240+d.stage*120)*focus.work);
    return {id,serial:s.continuation.community.serial+1,mode,path:'production',acceptedClock:s.clock,
      dustCost:Math.round((4000+d.stage*4000)*focus.dust),samplesCost:Math.max(0,1+d.stage+focus.samples),
      workSeconds,productionGoal:Math.min(250000,Math.max(600,Math.ceil(X.rawRate(s)*workSeconds))),produced:0,
      tripsRequired:mode==='exploration'?1:2,trips:0,packedDust:0,packedSamples:0,
      careFactor:Math.max(.35,.6-(level('public-berths')+level('habitat'))*.025),
      voyageToken:null, routes:mode==='exploration'?[g.mission,...['belt','supply-run'].filter(x=>x!==g.mission)]:[g.mission]};
  }
  function communityOffer(s,id,mode=s.management.focus) {
    const d=X.byId(D.COMMUNITY_STORIES,id),terms=communityTerms(s,id,mode);
    if(!d||!terms) return null;
    const h=s.continuation.community,g=X.byId(D.COMMUNITY_GROUPS,d.group),previous=D.COMMUNITY_STORIES.find(x=>x.group===d.group&&x.stage===d.stage-1);
    const reason=!s.epilogue.ending?'确认正式结局后开放':h.completed.includes(id)?'这份居民回信已经归档':h.active?'先完成已接下的居民协作':h.serial>=1e9?'协作档案已达到安全上限':previous&&!h.completed.includes(previous.id)?'先完成这个值班组的上一封回信':s.management.stats.deliveries<d.stage*2?`先完成 ${d.stage*2} 份港务需求`:(s.management.projects[g.project]||0)<d.stage?`先完成${X.byId(D.HARBOR_PROJECTS,g.project).name}第 ${d.stage} 期`:'';
    return {...terms,available:!reason,reason};
  }
  function acceptCommunity(s,id,serial) {
    const q=communityOffer(s,id);
    if(!q?.available||q.serial!==Number(serial)) return false;
    const {available,reason,...terms}=q,h=s.continuation.community;
    h.serial=terms.serial;h.active=terms;
    X.log(s,`接下居民协作「${X.byId(D.COMMUNITY_STORIES,id).name}」。用生产或补给都能完成，中途可以换。`);return true;
  }
  function communityStatus(s) {
    const a=s.continuation.community.active;if(!a) return null;
    const dustLeft=Math.max(0,a.dustCost-a.packedDust),samplesLeft=Math.max(0,a.samplesCost-a.packedSamples),packed=a.mode==='reception'&&!dustLeft&&!samplesLeft;
    const secondsLeft=Math.max(0,a.acceptedClock+Math.ceil(a.workSeconds*(packed?a.careFactor:1))-s.clock);
    const workReady=!secondsLeft&&(packed||a.produced>=a.productionGoal),tripReady=a.trips>=a.tripsRequired;
    const ready=a.path==='production'?workReady:tripReady;
    const reason=!ready?(a.path==='production'?`港内筹备还需 ${secondsLeft} 秒并完成工作量`:`还需 ${Math.max(0,a.tripsRequired-a.trips)} 次匹配补给交接`):s.dust<dustLeft?`还需 ${Math.ceil(dustLeft-s.dust)} 星尘`:s.samples<samplesLeft?`还需 ${samplesLeft-s.samples} 样本`:'';
    return {...X.clone(a),dustLeft,samplesLeft,secondsLeft,workReady,tripReady,available:!reason,reason};
  }
  function setCommunityPath(s,serial,path) {
    const a=s.continuation.community.active;
    if(!a||a.serial!==Number(serial)||!['production','exploration'].includes(path)) return false;
    a.path=path;return true;
  }
  function packCommunity(s,serial) {
    const a=s.continuation.community.active;if(!a||a.serial!==Number(serial)||a.mode!=='reception') return false;
    const dust=Math.min(s.dust,a.dustCost-a.packedDust),samples=Math.min(s.samples,a.samplesCost-a.packedSamples);
    if(dust<=0&&samples<=0) return false;
    s.dust-=dust;s.samples-=samples;a.packedDust+=dust;a.packedSamples+=samples;return true;
  }
  function deliverCommunity(s,serial) {
    const a=communityStatus(s),h=s.continuation.community;
    if(!a?.available||a.serial!==Number(serial)||h.completed.includes(a.id)||a.serial<=h.settled) return false;
    s.dust-=a.dustLeft;s.samples-=a.samplesLeft;h.completed.push(a.id);h.settled=a.serial;
    h.records.push({id:a.id,serial:a.serial,clock:s.clock,mode:a.mode,path:a.path,dustCost:a.dustCost,samplesCost:a.samplesCost});h.active=null;
    X.log(s,`居民来信「${X.byId(D.COMMUNITY_STORIES,a.id).name}」：${X.byId(D.COMMUNITY_STORIES,a.id).letter.split('。')[0]}。`);return true;
  }
  function creditCommunityTrip(s,id,serial,voyage=false) {
    const a=s.continuation.community.active;if(!a||a.serial!==serial) return;
    const g=X.byId(D.COMMUNITY_GROUPS,X.byId(D.COMMUNITY_STORIES,a.id).group);
    if(voyage?id===g.voyage:a.routes.includes(id)) a.trips=Math.min(a.tripsRequired,a.trips+1);
  }
  function communityGoal(s) {
    const a=communityStatus(s);if(!a||!X.reachable(s,'explore')) return null;
    return {title:a.available?'居民协作已备齐':X.byId(D.COMMUNITY_STORIES,a.id).name,detail:a.reason||'准备完成，确认交接后保存居民回信。',action:'explore',label:'查看居民协作',focus:'community-life',value:a.path==='production'?a.produced:a.trips,target:a.path==='production'?a.productionGoal:a.tripsRequired,eta:a.path==='production'?a.secondsLeft:0};
  }
  function cleanCommunity(raw,s) {
    const h=freshCommunity();if(!raw||typeof raw!=='object'||!s.epilogue.ending) return h;
    h.serial=X.integer(raw.serial,1e9);h.settled=X.integer(raw.settled,h.serial);
    for(const d of D.COMMUNITY_STORIES){
      const previous=D.COMMUNITY_STORIES.find(x=>x.group===d.group&&x.stage===d.stage-1),g=X.byId(D.COMMUNITY_GROUPS,d.group);
      if(Array.isArray(raw.completed)&&raw.completed.includes(d.id)&&h.completed.length<h.settled&&(!previous||h.completed.includes(previous.id))&&s.management.stats.deliveries>=d.stage*2&&(s.management.projects[g.project]||0)>=d.stage) h.completed.push(d.id);
    }
    h.completed=Array.isArray(raw.completed)?[...new Set(raw.completed.filter(id=>h.completed.includes(id)))]:[];
    for(const id of h.completed){const r=Array.isArray(raw.records)&&raw.records.find(x=>x?.id===id);if(r&&Number.isInteger(r.serial)&&r.serial>0&&r.serial<=h.settled&&Number.isInteger(r.clock)&&r.clock>=0&&r.clock<=s.clock&&X.byId(D.HARBOR_FOCUSES,r.mode)&&['production','exploration'].includes(r.path)&&Number.isFinite(r.dustCost)&&r.dustCost>=0&&r.dustCost<=13200&&Number.isInteger(r.samplesCost)&&r.samplesCost>=0&&r.samplesCost<=4) h.records.push({id,serial:r.serial,clock:r.clock,mode:r.mode,path:r.path,dustCost:r.dustCost,samplesCost:r.samplesCost});}
    const a=raw.active,d=a&&X.byId(D.COMMUNITY_STORIES,a.id),q=d&&communityTerms(s,a.id,a.mode),previous=d&&D.COMMUNITY_STORIES.find(x=>x.group===d.group&&x.stage===d.stage-1),g=d&&X.byId(D.COMMUNITY_GROUPS,d.group);
    if(q&&!h.completed.includes(a.id)&&a.serial===h.serial&&a.serial>h.settled&&(!previous||h.completed.includes(previous.id))&&s.management.stats.deliveries>=d.stage*2&&(s.management.projects[g.project]||0)>=d.stage&&['production','exploration'].includes(a.path)&&Number.isInteger(a.acceptedClock)&&a.acceptedClock>=0&&a.acceptedClock<=s.clock&&a.dustCost===q.dustCost&&a.samplesCost===q.samplesCost&&a.workSeconds===q.workSeconds&&a.tripsRequired===q.tripsRequired&&JSON.stringify(a.routes)===JSON.stringify(q.routes)&&Number.isFinite(a.careFactor)&&a.careFactor>=.35&&a.careFactor<=.6&&Number.isFinite(a.productionGoal)&&a.productionGoal>=600&&a.productionGoal<=250000&&Number.isFinite(a.produced)&&a.produced>=0&&a.produced<=a.productionGoal&&Number.isInteger(a.trips)&&a.trips>=0&&a.trips<=a.tripsRequired&&Number.isFinite(a.packedDust)&&a.packedDust>=0&&a.packedDust<=a.dustCost&&Number.isInteger(a.packedSamples)&&a.packedSamples>=0&&a.packedSamples<=a.samplesCost&&(a.mode==='reception'||(!a.packedDust&&!a.packedSamples))) h.active={...q,serial:a.serial,path:a.path,acceptedClock:a.acceptedClock,careFactor:a.careFactor,productionGoal:a.productionGoal,produced:a.produced,trips:a.trips,voyageToken:Number.isInteger(a.voyageToken)&&a.voyageToken>0&&a.voyageToken<=s.expeditions.serial?a.voyageToken:null,packedDust:a.packedDust,packedSamples:a.packedSamples};
    return h;
  }
  const linkState = s => s.continuation.links || {earned:[],records:[],active:null};
  const voyageTotal = s => D.VOYAGES.reduce((n,v)=>n+(s.expeditions.completed[v.id]||0),0);
  function linkProof(s,d) {
    return Boolean(s.epilogue.ending&&s.continuation.community.completed.includes(d.letter)&&surveyCount(s,d.chain)===3&&s.expeditions.archives[D.VOYAGES.find(v=>v.chain===d.chain)?.id]&&
      s.continuation.reviews.earned.some(id=>X.byId(D.REVIEWS,id)?.chain===d.chain)&&(!d.project||(s.management.projects[d.project]||0)>=2)&&
      (!d.allVoyages||D.VOYAGES.every(v=>s.expeditions.archives[v.id]))&&(!d.after||linkState(s).earned.includes(d.after)));
  }
  function linkOffer(s,id) {
    const d=X.byId(D.RESIDENT_LINKS,id);if(!d)return null;
    const h=linkState(s),done=h.earned.includes(id),record=h.records.find(r=>r.id===id);
    const reason=done?'回信已永久归档':h.active?'先交接当前跨系统协作':!s.epilogue.ending?'确认任一正式结局后开放':!linkProof(s,d)?'需要对应居民回信、三节点图谱、证据复查和永久首航；工程场景还需对应二期建设':'';
    const prior=d.after&&h.records.find(r=>r.id===d.after);
    return {...X.clone(d),done,record:record?X.clone(record):null,reason,available:!reason,
      echo:prior?(prior.choice==='share'?'通信班沿用你先前选择的共同练习板，准备公开副本。':'通信班沿用你先前的带班核验安排，先向相关值班员说明。'):''};
  }
  function acceptLink(s,id) {
    const q=linkOffer(s,id);if(!q?.available)return false;
    if(!s.continuation.links)s.continuation.links={earned:[],records:[],active:null};
    s.continuation.links.active={id,clock:s.clock,deliveries:s.management.stats.deliveries,voyages:voyageTotal(s),ending:s.epilogue.ending};
    X.log(s,`跨系统协作「${q.name}」已接下。接下后完成一份居民需求或一条完整远航，再亲手回信。`);return true;
  }
  function linkStatus(s) {
    const a=linkState(s).active;if(!a)return null;
    const ready=s.management.stats.deliveries>a.deliveries||voyageTotal(s)>a.voyages;
    return {...X.clone(a),ready,reason:ready?'实际交接已核实；请选择回信与资料用途。':'接下后完成一份居民需求交付，或一条完整长期远航；单段报告不计数。'};
  }
  function linkChoiceOffer(s,id,choice) {
    const d=X.byId(D.RESIDENT_LINKS,id),a=linkStatus(s);if(!d||!['share','care'].includes(choice))return null;
    const dustCost=choice==='share'?4000:0,costSamples=choice==='care'?2:0;
    const reason=!a||a.id!==id?'尚未接下此协作':!a.ready?a.reason:s.dust<dustCost?'还需星尘准备公开副本':s.samples<costSamples?'还需2份样本核验原始记录':'';
    return {choice,dustCost,costSamples,dust:choice==='care'?5000:0,samples:choice==='share'?1:0,reason,available:!reason};
  }
  function completeLink(s,id,choice) {
    const q=linkChoiceOffer(s,id,choice),h=linkState(s),a=h.active;if(!q?.available||h.earned.includes(id))return false;
    s.dust-=q.dustCost;s.samples-=q.costSamples;X.addDust(s,q.dust);s.samples=X.bounded(s.samples+q.samples);
    h.earned.push(id);h.records.push({id,choice,clock:s.clock,ending:a.ending});h.active=null;
    X.log(s,`居民协作「${X.byId(D.RESIDENT_LINKS,id).name}」的回信已存进档案。`);return true;
  }
  function cleanLinks(raw,s) {
    const h={earned:[],records:[],active:null};if(!raw||typeof raw!=='object'||!s.epilogue.ending)return h;
    // Independent first-settlement markers survive damaged prose receipts.
    h.earned=[...new Set(Array.isArray(raw.earned)?raw.earned:[])].filter(id=>X.byId(D.RESIDENT_LINKS,id)).slice(0,6);
    for(const id of h.earned){const r=Array.isArray(raw.records)&&raw.records.find(r=>r?.id===id);if(r&&['share','care'].includes(r.choice)&&r.ending===s.epilogue.ending&&Number.isInteger(r.clock)&&r.clock>=0&&r.clock<=s.clock)h.records.push({id,choice:r.choice,clock:r.clock,ending:r.ending});}
    const a=raw.active,d=X.byId(D.RESIDENT_LINKS,a?.id);
    if(d&&!h.earned.includes(a.id)&&a.ending===s.epilogue.ending&&Number.isInteger(a.clock)&&a.clock>=0&&a.clock<=s.clock&&Number.isInteger(a.deliveries)&&a.deliveries>=0&&a.deliveries<=s.management.stats.deliveries&&Number.isInteger(a.voyages)&&a.voyages>=0&&a.voyages<=voyageTotal(s)&&linkProof({...s,continuation:{...s.continuation,links:h}},d))h.active={id:a.id,clock:a.clock,deliveries:a.deliveries,voyages:a.voyages,ending:a.ending};
    return h;
  }
  function freshHonors() { return {claimed:[]}; }
  function honorProgress(s,id) {
    const d=X.byId(D.HONORS,id);if(!d||!s.epilogue.ending) return 0;
    const completed=s.continuation.community.completed;
    const groups=D.COMMUNITY_GROUPS.map(g=>D.COMMUNITY_STORIES.filter(x=>x.group===g.id&&completed.includes(x.id)).length);
    return d.kind==='voyage'?Math.min(1,Object.values(s.expeditions.completed).reduce((n,v)=>n+v,0)):
      d.kind==='cargo'||d.kind==='care'?D.VOYAGES.filter(v=>s.expeditions.collections.includes(`${d.kind}-${v.id}`)).length:
      d.kind==='town'?(s.management.projects['public-berths']||0)+(s.management.projects.habitat||0):
      d.kind==='atlas'?s.atlas.nodes.length:d.kind==='reviews'?s.continuation.reviews.earned.length:
      d.kind==='group'?Math.max(...groups):d.kind==='teams'?groups.filter(n=>n>0).length:d.kind==='community'?completed.length:0;
  }
  function honorOffer(s,id) {
    const d=X.byId(D.HONORS,id);if(!d) return null;
    const value=Math.min(d.target,honorProgress(s,id)),claimed=s.continuation.honors.claimed.includes(id);
    return {...X.clone(d),value,claimed,available:!claimed&&value>=d.target};
  }
  function claimHonor(s,id) {
    const q=honorOffer(s,id);if(!q?.available) return false;
    s.continuation.honors.claimed.push(id);X.log(s,`长期荣誉「${q.name}」已陈列；只保存纪念，不发放货币或倍率。`);return true;
  }
  function cleanHonors(raw,s) {
    return {claimed:Array.isArray(raw?.claimed)?[...new Set(raw.claimed.filter(id=>X.byId(D.HONORS,id)&&honorProgress(s,id)>=X.byId(D.HONORS,id).target))].slice(0,12):[]};
  }
  function voyageLedger(record) {
    if(!record||!Array.isArray(record.legs)||record.legs.length!==4) return null;
    const sum=key=>record.legs.reduce((n,l)=>n+l[key],0),seconds=sum('seconds'),dustCost=sum('dustCost'),costSamples=sum('costSamples');
    const divertedSeconds=record.legs.reduce((n,l)=>n+l.seconds*l.diversion,0);
    return {seconds,dustCost,costSamples,dust:record.dust,samples:record.samples,firstBonus:record.firstBonus||0,
      netDust:record.dust-dustCost,netSamples:record.samples+(record.firstBonus||0)-costSamples,
      diversion:seconds?divertedSeconds/seconds:0,divertedSeconds};
  }
  function longVoyageComparison(s,id,choice='secure') {
    const options=[{id:'current',name:'当前双槽',equipment:s.equipped},...D.LOADOUTS.map(p=>({...p,equipment:s.loadouts[p.id]}))];
    return options.map(o=>{
      if(!X.validLoadout(s,o.equipment)) return {id:o.id,name:o.name,legal:false};
      const q=voyagePreview(s,id,choice,o.equipment);
      return {id:o.id,name:o.name,legal:true,equipment:[...o.equipment],...q,netDust:q.dust-q.dustCost,netSamples:q.samples-q.costSamples,
        portDiversionSeconds:q.seconds*q.diversion};
    });
  }
  function recentHarborChanges(s) {
    const changes=[...s.expeditions.records.map(r=>({clock:r.clock,text:`${X.byId(D.VOYAGES,r.id).name}已完整归航`})),
      ...s.continuation.reviews.records.map(r=>({clock:r.claimedAt,text:`证据归档：${X.byId(D.REVIEWS,r.id).name}`})),
      ...s.continuation.community.records.map(r=>({clock:r.clock,text:`居民来信：${X.byId(D.COMMUNITY_STORIES,r.id).name}`})),
      ...s.management.history.map(r=>({clock:r.clock,text:`港务交接：${X.byId(D.HARBOR_NEEDS,r.id).name}`}))];
    return changes.sort((a,b)=>b.clock-a.clock).slice(0,5);
  }
  function freshContinuation() { return { plans: {}, sequence: null, reviews: freshReviews(), community:freshCommunity(), honors:freshHonors() }; }
  function cleanPlanSteps(s, steps, capture = false) {
    if (!Array.isArray(steps) || steps.length !== 4) return null;
    const result = [];
    for (const step of steps) {
      if (!X.byId(D.VOYAGE_METHODS, step?.choice) || !Array.isArray(step.equipment) || JSON.stringify(cleanEquipment(step.equipment)) !== JSON.stringify(step.equipment) || step.equipment.some(id => !s.modules[id])) return null;
      const levels = {};
      for (const id of step.equipment) {
        const level = capture || step.levels === undefined ? s.modules[id] : step.levels?.[id];
        if (!Number.isInteger(level) || level < 1 || level > s.modules[id]) return null;
        levels[id] = level;
      }
      result.push({ choice: step.choice, equipment: [...step.equipment], levels });
    }
    return result;
  }
  const sameEquipment = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
  function itineraryOffer(s, id, rawSteps) {
    const def = X.byId(D.VOYAGES, id), steps = cleanPlanSteps(s, rawSteps);
    if (!def || !steps) return null;
    const local = X.clone(s), quotes = [];
    const initial = voyagePreview(s, id);
    local.expeditions.active = { id, stage: 0, leg: null, condition:initial.condition, supplies: initial.suppliesBefore, insight: initial.insightBefore };
    local.mission = local.result = local.atlas.active = null;
    local.dust = D.MAX_NUMBER; local.samples = D.MAX_NUMBER;
    let reason = !s.expeditions.completed[id] ? '完成本线首航后才能保存重访安排' : '';
    for (let stage = 0; stage < 4; stage++) {
      const step = steps[stage]; local.equipped = [...step.equipment];
      const p = voyagePreview(local, id, step.choice);
      if (!reason && p.reason) reason = p.reason;
      if (!reason && step.equipment.some(key => s.modules[key] !== step.levels[key])) reason = '舰装等级已变化，请重新保存安排以确认预览';
      quotes.push(p); local.expeditions.active.stage++;
      local.expeditions.active.supplies = p.suppliesAfter; local.expeditions.active.insight = p.insightAfter;
    }
    const total = key => quotes.reduce((n, p) => n + p[key], 0);
    return { id, steps, quotes, seconds: total('seconds'), dustCost: total('dustCost'), costSamples: total('costSamples'),
      dust: total('dust'), samples: total('samples'), dustGap: Math.max(0, total('dustCost') - s.dust), sampleGap: Math.max(0, total('costSamples') - s.samples), reason, available: !reason };
  }
  function saveItinerary(s, id, rawSteps) {
    const steps = cleanPlanSteps(s, rawSteps, true), offer = steps && itineraryOffer(s, id, steps);
    if (!offer?.available) return false;
    s.continuation.plans[id] = { steps };
    X.log(s, '四段重访安排已保存；每次接续仍由你确认，离线不自动出发。'); return true;
  }
  function itineraryBlock(s, sequence, stage) {
    if (!sequence || !s.expeditions.active || sequence.token !== s.expeditions.active.token) return '本次安排已结束';
    if (s.encounters.pending || s.result?.story) return '先处理等待你的事件或剧情选择';
    const step = sequence.steps[stage];
    if (!step) return '';
    if (step.equipment.some(id => s.modules[id] !== step.levels[id]) || !sameEquipment(s.equipped, step.equipment)) return '编成或等级已变化；恢复已确认编成，或暂停后手动安排';
    return '';
  }
  function startItinerary(s, id) {
    const saved = s.continuation.plans[id], offer = saved && itineraryOffer(s, id, saved.steps);
    if (!offer?.available || s.expeditions.active || s.encounters.pending || !sameEquipment(s.equipped, offer.steps[0].equipment)) return false;
    const candidate = X.clone(s);
    if (!startVoyage(candidate, id) || !dispatchVoyageLeg(candidate, candidate.expeditions.active.token, 0, offer.steps[0].choice)) return false;
    candidate.continuation.sequence = { id, token: candidate.expeditions.active.token, steps: X.clone(offer.steps), paused: false, stop: null };
    Object.assign(s, candidate); return true;
  }
  function itineraryStatus(s) {
    const a = s.expeditions.active, q = s.continuation.sequence;
    if (!a || !q || q.token !== a.token) return null;
    const stage = a.leg ? a.stage + 1 : a.stage;
    let reason = itineraryBlock(s, q, stage);
    if (!reason && a.leg && s.clock >= a.leg.end && stage < 4) {
      const candidate = X.clone(s); claimVoyageLeg(candidate, a.token, a.stage);
      reason = voyagePreview(candidate, a.id, q.steps[stage].choice).reason;
    }
    return { ...q, stage, reason: reason || (q.paused ? '安排已暂停，当前航段仍会正常归航' : ''), ready: Boolean(a.leg && s.clock >= a.leg.end) };
  }
  function pauseItinerary(s, token, resume = false) {
    const q = s.continuation.sequence, a = s.expeditions.active;
    if (!q || !a || q.token !== Number(token) || a.token !== q.token) return false;
    if (resume && itineraryBlock(s, q, a.leg ? a.stage + 1 : a.stage)) return false;
    q.paused = !resume; q.stop = resume ? null : 'manual'; return true;
  }
  function restoreItineraryEquipment(s, token) {
    const q = s.continuation.sequence, a = s.expeditions.active;
    if (!q || !a || q.token !== Number(token) || q.token !== a.token) return false;
    const stage = a.leg ? a.stage + 1 : a.stage;
    const step = q.steps[stage];
    if (!step || step.equipment.some(id => !s.modules[id] || s.modules[id] !== step.levels[id])) return false;
    s.equipped = [...step.equipment]; return true;
  }
  function equipItinerary(s, id) {
    const plan = s.continuation.plans[id], offer = plan && itineraryOffer(s, id, plan.steps);
    if (!offer?.available) return false;
    s.equipped = [...offer.steps[0].equipment]; return true;
  }
  function stopItinerary(s, token) {
    if (s.continuation.sequence?.token !== Number(token) || s.expeditions.active?.token !== Number(token)) return false;
    s.continuation.sequence = null; return true;
  }
  function advanceItinerary(s, token, stage) {
    const q = s.continuation.sequence, a = s.expeditions.active;
    if (!q || q.paused || !a?.leg || a.token !== Number(token) || q.token !== a.token || a.stage !== Number(stage) || s.clock < a.leg.end) return false;
    const candidate = X.clone(s);
    if (!claimVoyageLeg(candidate, token, stage)) return false;
    const next = candidate.expeditions.active.stage;
    let reason = next < 4 ? itineraryBlock(candidate, q, next) : (s.encounters.pending ? '先处理等待你的事件或剧情选择' : '');
    if (!reason && next < 4) reason = voyagePreview(candidate, a.id, q.steps[next].choice).reason;
    if (reason) { q.paused = true; q.stop = reason.includes('编成') ? 'equipment' : s.encounters.pending ? 'decision' : 'resources'; return false; }
    if (next === 4) { if (!finishVoyage(candidate, token)) return false; candidate.continuation.sequence = null; }
    else if (!dispatchVoyageLeg(candidate, token, next, q.steps[next].choice)) return false;
    Object.assign(s, candidate); return true;
  }
  function cleanContinuation(raw, s) {
    const h = freshContinuation();
    if (!raw || typeof raw !== 'object') return h;
    for (const def of D.VOYAGES) if (Object.hasOwn(raw.plans || {}, def.id) && s.expeditions.completed[def.id]) {
      const steps = cleanPlanSteps(s, raw.plans[def.id]?.steps); if (steps) h.plans[def.id] = { steps };
    }
    h.reviews = cleanReviews(raw.reviews,s);
    h.community = cleanCommunity(raw.community,s);
    h.honors = cleanHonors(raw.honors,{...s,continuation:h});
    if(Object.hasOwn(raw,"links"))h.links=cleanLinks(raw.links,{...s,continuation:h});
    if(Object.hasOwn(raw,"asks"))h.asks=X.cleanAsks(raw.asks,s);
    if(Object.hasOwn(raw,"ships")&&s.epilogue.ending)h.ships=X.cleanShips(raw.ships,s);
    if(Object.hasOwn(raw,"tides")&&s.epilogue.ending&&X.shipsDone(h.ships))h.tides=X.cleanTides(raw.tides,s);
    if(Object.hasOwn(raw,"regulars")&&s.epilogue.ending&&X.tidesDone(h.tides))h.regulars=X.cleanRegulars(raw.regulars,s);
    if(Object.hasOwn(raw,"wardrobe")&&X.wardrobeOpen(s))h.wardrobe=X.cleanWardrobe(raw.wardrobe);
    if(Object.hasOwn(raw,"drift")&&s.epilogue?.ending){const d=X.cleanDrift(raw.drift,{...s,continuation:h});if(d)h.drift=d;}
    if(Object.hasOwn(raw,"annals")&&s.epilogue?.ending){const n=X.cleanAnnals(raw.annals);if(n.claimed.length)h.annals=n;}
    const q = raw.sequence, a = s.expeditions.active, steps = cleanPlanSteps(s, q?.steps);
    if (a && q?.token === a.token && q.id === a.id && s.expeditions.completed[a.id] && steps &&
      [...a.legs, ...(a.leg ? [a.leg] : [])].every(l => l.choice === steps[l.stage].choice && sameEquipment(l.equipment, steps[l.stage].equipment)))
      h.sequence = { id: a.id, token: a.token, steps, paused: q.paused === true, stop: ['manual', 'equipment', 'decision', 'resources'].includes(q.stop) ? q.stop : null };
    return h;
  }
  // Rotation is tied to irrevocable voyage tokens, never wall time or refresh.
  function voyageCondition(s,id) {
    const run=s.expeditions.active;
    if(run?.id===id)return X.byId(D.VOYAGE_CONDITIONS,run.condition);
    const route=D.VOYAGES.findIndex(v=>v.id===id);if(route<0)return null;
    return D.VOYAGE_CONDITIONS[(s.expeditions.serial+route)%D.VOYAGE_CONDITIONS.length];
  }
  function conditionEffects(s,id,equipment=s.equipped) {
    const d=voyageCondition(s,id),local={...s,equipped:equipment},level=key=>X.equipped(local,key),q={time:1,cost:1,dust:1,diversion:0,samples:0};
    if(!d)return q;
    if(d.id==='debris'){q.time=1.08-level('nav')*.03;q.dust=1+level('scanner')*.1;}
    if(d.id==='interference'){q.diversion=.03-level('nav')*.012;q.samples=level('scanner')>=2?1:0;}
    if(d.id==='energy'){q.diversion=.035;q.time=1-level('battery')*.02;q.cost=1-level('solar')*.02;q.dust=.95;}
    if(d.id==='traffic'){q.cost=1.08;q.time=1-level('medbay')*.025;q.diversion=-level('battery')*.006;}
    if(d.id==='mapping'){q.time=1.1;q.dust=.9;q.samples=1+(level('scanner')>=2?1:0);}
    if(d.id==='supply'){q.time=.92;q.diversion=-.01;q.dust=.95;q.samples=level('solar')>=2?1:0;q.cost=1-level('medbay')*.02;}
    const focus=s.management.focus;
    if(focus==='production'){q.cost*=.95;q.time*=1.05;}
    if(focus==='reception'){q.cost*=1.05;q.diversion-=.015;q.samples++;}
    if(focus==='exploration'){q.time*=.94;q.dust*=.95;}
    return q;
  }
  function voyageReason(s,id) {
    const def=X.byId(D.VOYAGES,id);
    return !def ? '未知航线' : !s.epilogue.ending ? '确认任一正式结局后开放' : surveyCount(s,def.chain)<3 ? '先完成对应星区的三处调查' : '';
  }
  function voyagePreview(s,id,choice='secure',equipment=s.equipped) {
    const def=X.byId(D.VOYAGES,id), method=X.byId(D.VOYAGE_METHODS,choice);
    if(!def || !method) return null;
    const run=s.expeditions.active, stage=run?.id===id ? run.stage : 0;
    const slots=cleanEquipment(equipment).filter(x=>s.modules[x]>0), local={...s,equipped:slots};
    const supplies=run?.id===id?run.supplies:Math.min(3,s.management.projects['public-berths']||0);
    const insight=run?.id===id?run.insight:Math.min(2,D.SECTORS.filter(c=>c.id!==def.chain&&surveyCount(s,c.id)===3).length);
    const nav=X.equipped(local,'nav'), scanner=X.equipped(local,'scanner'),battery=X.equipped(local,'battery'),solar=X.equipped(local,'solar'),medbay=X.equipped(local,'medbay'),fit=D.LONG_VOYAGE_FITS, support=voyageSupport(s,id,stage);
    const environment=voyageCondition(s,id),effects=conditionEffects(s,id,slots);
    const seconds=Math.max(120,Math.ceil(effects.time*(def.seconds[stage]||def.seconds[3])*method.time*(1-nav*.05)*(1-insight*.03)*(supplies===0?1.12:supplies>=4?.94:1)*(1-(s.management.projects['route-station']||0)*.03)*(support?.kind==='time'?.95:1)));
    const diversion=Math.max(.04,Math.min(.4,method.diversion+effects.diversion-(s.management.projects['repair-dock']||0)*.01-insight*.01-battery*fit.batteryDiversion-(id==='beacon'?medbay*fit.medbayDiversion:0)+(choice==='investigate'&&scanner? .03:0)));
    const dustCost=Math.ceil(effects.cost*(8000+stage*7000)*method.cost*(1-(s.management.projects['supply-network']||0)*.04)*(1-solar*fit.solarCost)*(support?.kind==='cost'?.95:1));
    const costSamples=method.costSamples;
    const dust=Math.floor(Math.min(250000,Math.max(500,X.rawRate(local)*(70+stage*30)))*effects.dust*method.dust*def.dust*(1+scanner*(id==='freight'?fit.scannerFreight:fit.scannerOther)));
    const samples=effects.samples+method.samples+def.samples+(id==='beacon'&&medbay>=fit.medbaySamplesLevel?1:0)+(id==='science'&&choice==='investigate'&&scanner>=fit.scannerScienceLevel?1:0)+(stage===3?(s.management.projects.habitat||0):0)+(support?.kind==='samples'?1:0);
    const reason=voyageReason(s,id) || (s.mission||s.result||s.atlas.active||X.reviewBusy(s)?'先处理当前探索与调查':run && run.id!==id ? '先完成当前远航':run?.leg?'先领取当前阶段报告':stage>=4?'所有阶段已完成，等待归航封存':s.afterword.active&&!run?'先完成当前居民委托':
      choice==='investigate' && (!slots.includes(def.module)||!s.modules[def.module])?`此调查需要装备${X.byId(D.MODULES,def.module).name}；安全补给不需要特定舰装`:s.dust<dustCost?`还需 ${Math.ceil(dustCost-s.dust)} 星尘`:s.samples<costSamples?`还需 ${costSamples-s.samples} 样本`:X.rawRate(s)<=0?'先启动生产舰队':'');
    return {id,stage,choice,condition:environment?.id||null,schedule:environment?s.management.focus:null,seconds,diversion,dustCost,costSamples,dust,samples,support:support?.id||null,equipment:slots,
      levels:Object.fromEntries(slots.map(x=>[x,s.modules[x]])),suppliesBefore:supplies,insightBefore:insight,
      suppliesAfter:Math.min(8,Math.max(0,supplies+method.supplies)),insightAfter:Math.min(4,insight+method.insight),reason,available:!reason};
  }
  function startVoyage(s,id) {
    const p=voyagePreview(s,id);
    if(s.expeditions.active || !p?.available || s.expeditions.serial>=1e9) return false;
    s.expeditions.active={id,token:++s.expeditions.serial,stage:0,legs:[],leg:null,dust:0,samples:0,
      condition:p.condition,initialSupplies:p.suppliesBefore,initialInsight:p.insightBefore,supplies:p.suppliesBefore,insight:p.insightBefore};
    reserveVoyageSupport(s,id,s.expeditions.active.token);
    const community=s.continuation.community.active;if(community) community.voyageToken=s.expeditions.active.token;
    s.automation.dispatch=false;
    X.log(s, `已编排${X.byId(D.VOYAGES,id).name}，每段由你决定；离线等待没有失败倒计时。`);return true;
  }
  function dispatchVoyageLeg(s,token,stage,choice) {
    const a=s.expeditions.active;
    if(!a || a.token!==Number(token) || a.stage!==Number(stage) || a.leg) return false;
    const p=voyagePreview(s,a.id,choice);
    if(!p?.available) return false;
    s.dust-=p.dustCost;s.samples-=p.costSamples;
    consumeVoyageSupport(s,a);
    a.leg={stage:a.stage,choice,...(p.condition?{condition:p.condition,schedule:p.schedule}:{}),seconds:p.seconds,diversion:p.diversion,dustCost:p.dustCost,costSamples:p.costSamples,dust:p.dust,samples:p.samples,
      equipment:p.equipment,levels:p.levels,suppliesBefore:p.suppliesBefore,insightBefore:p.insightBefore,start:s.clock,end:s.clock+p.seconds};
    X.log(s,`${X.byId(D.VOYAGES,a.id).stages[a.stage]}已出发：${X.byId(D.VOYAGE_METHODS,choice).name}。`);return true;
  }
  function claimVoyageLeg(s,token,stage) {
    const a=s.expeditions.active,l=a?.leg;
    if(!l || a.token!==Number(token) || a.stage!==Number(stage) || s.clock<l.end) return false;
    a.dust=X.bounded(a.dust+l.dust);a.samples=X.bounded(a.samples+l.samples);
    const m=X.byId(D.VOYAGE_METHODS,l.choice);
    a.supplies=Math.min(8,Math.max(0,a.supplies+m.supplies));a.insight=Math.min(4,a.insight+m.insight);
    a.legs.push(X.clone(l));a.stage++;a.leg=null;
    X.log(s,'远航阶段已记录，回收物随船封存；下一段选择等待你的安排。');return true;
  }
  function finishVoyage(s,token) {
    const h=s.expeditions,a=h.active;
    if(!a || a.token!==Number(token) || a.token<=h.settled || a.stage!==4 || a.leg) return false;
    const first=!h.completed[a.id];
    X.addDust(s,a.dust);s.samples=X.bounded(s.samples+a.samples+(first?6:0));
    h.completed[a.id]=X.integer((h.completed[a.id]||0)+1,1e9);h.settled=a.token;
    const awards=[`voyage-${a.id}`];
    if(a.legs.filter(l=>l.choice==='recover').length>=2) awards.push(`cargo-${a.id}`);
    if(a.insight>=2) awards.push(`survey-${a.id}`);
    if(a.supplies>=4) awards.push(`care-${a.id}`);
    if(D.VOYAGES.every(v=>h.completed[v.id])) awards.push('three-addresses');
    const fresh=awards.filter(x=>!h.collections.includes(x));h.collections.push(...fresh);
    h.records.unshift({id:a.id,token:a.token,clock:s.clock,...(a.condition?{condition:a.condition}:{}),initialSupplies:a.initialSupplies,initialInsight:a.initialInsight,legs:X.clone(a.legs),dust:a.dust,samples:a.samples,firstBonus:first?6:0,collections:fresh});h.records=h.records.slice(0,12);
    if(first) h.archives[a.id]=X.clone(h.records[0]);
    const seconds=a.legs.reduce((n,l)=>n+l.seconds,0);h.best[a.id]=Math.min(h.best[a.id]||Infinity,seconds);
    h.dust=X.bounded(h.dust+a.dust);h.samples=X.bounded(h.samples+a.samples+(first?6:0));
    const community=s.continuation.community.active;
    if(community&&community.voyageToken===a.token) creditCommunityTrip(s,a.id,community.serial,true);
    h.active=null;
    if(s.continuation?.reviews) s.continuation.reviews.aid=null;
    if(s.continuation?.sequence?.token===a.token) s.continuation.sequence=null;
    X.log(s,`${X.byId(D.VOYAGES,a.id).name}归航，回收物已交给港务值班组，航行档案与${fresh.length}件新纪念已保存。`);return true;
  }
  function voyageGoal(s) {
    const a=s.expeditions.active;
    if(!a) return null;
    const next=!a.leg && a.stage<4 ? voyagePreview(s,a.id,"secure") : null;
    return {title:a.stage===4?'远航归航，等待封存':a.leg?s.clock>=a.leg.end?'远航阶段报告已到达':'长期远航正在进行':'选择下一段远航安排',detail:next?.reason || '回收、调查、补给会影响下一段耗时与可用方案；已出发编成锁定，下一段可以换装。',action:'explore',label:'查看长期远航',focus:'long-voyages',value:a.stage,target:4,eta:a.leg?Math.max(0,a.leg.end-s.clock):next&&!next.available?X.incomeEta(s,Math.max(0,next.dustCost-s.dust)):0};
  }
  function cleanExpeditions(raw,s) {
    if(!raw || typeof raw!=='object' || !s.epilogue.ending) return;
    const h=s.expeditions;h.serial=X.integer(raw.serial,1e9);h.settled=X.integer(raw.settled,h.serial);
    for(const def of D.VOYAGES) if(raw.completed?.[def.id]>0) h.completed[def.id]=X.integer(raw.completed[def.id],h.settled);
    const keys=D.VOYAGES.flatMap(v=>['voyage','cargo','survey','care'].map(k=>`${k}-${v.id}`)).concat('three-addresses');
    h.collections=[...new Set(Array.isArray(raw.collections)?raw.collections:[])].filter(x=>keys.includes(x) && (x==='three-addresses'?D.VOYAGES.every(v=>h.completed[v.id]):D.VOYAGES.some(v=>h.completed[v.id]&&x.endsWith('-'+v.id))));
    h.dust=X.bounded(raw.dust);h.samples=X.bounded(raw.samples);
    for(const def of D.VOYAGES) if(Number.isInteger(raw.best?.[def.id]) && raw.best[def.id]>=480 && raw.best[def.id]<=16000) h.best[def.id]=raw.best[def.id];
    function cleanLeg(l,stage,id,supplies,insight) {
      const m=X.byId(D.VOYAGE_METHODS,l?.choice),def=X.byId(D.VOYAGES,id);
      if(!l || (l.condition!==undefined&&(!X.byId(D.VOYAGE_CONDITIONS,l.condition)||!X.byId(D.VOYAGE_SCHEDULES,l.schedule)))||!m || l.stage!==stage || !Array.isArray(l.equipment) || JSON.stringify(cleanEquipment(l.equipment))!==JSON.stringify(l.equipment) || l.equipment.some(x=>!Number.isInteger(l.levels?.[x])||l.levels[x]<1||l.levels[x]>3) ||
        (l.choice==='investigate'&&!l.equipment.includes(def.module)) || l.suppliesBefore!==supplies || l.insightBefore!==insight ||
        !Number.isInteger(l.seconds)||l.seconds<120||l.seconds>4000||!Number.isFinite(l.diversion)||l.diversion<.04||l.diversion>.4||
        !Number.isFinite(l.dustCost)||l.dustCost<1000||l.dustCost>100000||l.costSamples!==m.costSamples||!Number.isFinite(l.dust)||l.dust<0||l.dust>1000000||!Number.isInteger(l.samples)||l.samples<1||l.samples>20||
        !Number.isInteger(l.start)||l.start<0||l.start>s.clock||l.end!==l.start+l.seconds) return null;
      return {stage,choice:l.choice,...(l.condition?{condition:l.condition,schedule:l.schedule}:{}),seconds:l.seconds,diversion:l.diversion,dustCost:l.dustCost,costSamples:l.costSamples,dust:l.dust,samples:l.samples,equipment:[...l.equipment],levels:Object.fromEntries(l.equipment.map(x=>[x,l.levels[x]])),suppliesBefore:supplies,insightBefore:insight,start:l.start,end:l.end};
    }
    function cleanRun(r,active=false) {
      const def=X.byId(D.VOYAGES,r?.id);
      if((r?.condition!==undefined&&!X.byId(D.VOYAGE_CONDITIONS,r.condition))||!def || !Number.isInteger(r.token)||r.token<1 || r.token>h.serial || (active ? r.token!==h.serial||r.token<=h.settled||surveyCount(s,def.chain)<3 : r.token>h.settled) ||
        !Number.isInteger(r.initialSupplies)||r.initialSupplies<0||r.initialSupplies>3||!Number.isInteger(r.initialInsight)||r.initialInsight<0||r.initialInsight>2||!Array.isArray(r.legs)||r.legs.length>4) return null;
      const a={id:r.id,token:r.token,...(r.condition?{condition:r.condition}:{}),stage:0,legs:[],leg:null,dust:0,samples:0,initialSupplies:r.initialSupplies,initialInsight:r.initialInsight,supplies:r.initialSupplies,insight:r.initialInsight};
      for(const saved of r.legs) {
        const l=cleanLeg(saved,a.stage,a.id,a.supplies,a.insight);if(!l || l.end>s.clock || (l.condition||null)!==(a.condition||null)) return null;
        const m=X.byId(D.VOYAGE_METHODS,l.choice);a.legs.push(l);a.stage++;a.dust=X.bounded(a.dust+l.dust);a.samples=X.bounded(a.samples+l.samples);a.supplies=Math.min(8,Math.max(0,a.supplies+m.supplies));a.insight=Math.min(4,a.insight+m.insight);
      }
      if(active && r.stage!==a.stage) return null;
      if(active && r.leg) { if(a.stage>=4) return null;a.leg=cleanLeg(r.leg,a.stage,a.id,a.supplies,a.insight);if(!a.leg||(a.leg.condition||null)!==(a.condition||null))return null; }
      return a;
    }
    const seen=new Set();
    for(const r of (Array.isArray(raw.records)?raw.records:[]).slice(0,12)) {
      const a=cleanRun(r);if(!a || a.stage!==4 || seen.has(a.token)) continue;seen.add(a.token);
      h.records.push({id:r.id,token:r.token,...(a.condition?{condition:a.condition}:{}),clock:Math.min(s.clock,X.bounded(r.clock)),initialSupplies:r.initialSupplies,initialInsight:r.initialInsight,legs:a.legs,dust:a.dust,samples:a.samples,firstBonus:r.firstBonus===6?6:0,collections:[...new Set(Array.isArray(r.collections)?r.collections:[])].filter(x=>h.collections.includes(x))});
    }
    for(const def of D.VOYAGES) {
      let r=raw.archives?.[def.id],a=cleanRun(r);
      if(!a){r=h.records.find(r=>r.id===def.id && r.firstBonus===6);a=cleanRun(r);}
      if(a && a.id===def.id && a.stage===4) {
        h.completed[def.id]=Math.max(1,h.completed[def.id]||0);
        if(!h.collections.includes(`voyage-${def.id}`)) h.collections.push(`voyage-${def.id}`);
        h.archives[def.id]={id:r.id,token:r.token,...(a.condition?{condition:a.condition}:{}),clock:Math.min(s.clock,X.bounded(r.clock)),initialSupplies:r.initialSupplies,initialInsight:r.initialInsight,legs:a.legs,dust:a.dust,samples:a.samples,firstBonus:6,collections:[...new Set(Array.isArray(r.collections)?r.collections:[])].filter(x=>h.collections.includes(x))};
      }
    }
    if(!s.mission && !s.result && !s.atlas.active) h.active=cleanRun(raw.active,true);
  }
  function surveyCount(s, id) { return s.atlas.nodes.filter(n => n.chain === id).length; }
  function surveyPreview(s, id, approach = 'safe') {
    const chain = X.byId(D.SECTORS, id), method = X.byId(D.SURVEY_METHODS, approach);
    if (!chain || !method) return null;
    const node = surveyCount(s, id), evidence = s.encounters.catalog.filter(key => chain.events.includes(key.split(':')[0])).length;
    const seconds = Math.max(30, Math.ceil((90 + node * 60 - Math.min(30, evidence * 5)) * method.time * (1 - X.equipped(s,'nav') * .06)));
    const costSamples = method.cost;
    const reason = s.discoveries < 3 ? '领取三份成功探索报告后开放图谱' : node >= chain.nodes.length ? '本线三处节点已全部归档'
      : s.mission || s.result || s.atlas.active || s.expeditions.active || X.reviewBusy(s) ? '先处理当前航程与报告' : s.samples < costSamples ? `还需 ${costSamples-s.samples} 份样本；安全调查无需样本` : X.rawRate(s) <= 0 ? '先启动生产舰队' : '';
    return { chain:id, node, approach, seconds, diversion:method.diversion, costSamples,
      dust: Math.min(250000, Math.floor(Math.max(20,X.rawRate(s) * (30 + node * 15) * method.dust * (1 + X.equipped(s,'scanner') * .1)))),
      samples:method.samples + (node === 2 ? 3 : 0), equipment:[...s.equipped], evidence, reason, available:!reason };
  }
  function setSurveyPriority(s, id) {
    if (s.discoveries < 3 || !X.byId(D.SECTORS,id)) return false;
    s.atlas.priority = id; return true;
  }
  function startSurvey(s, id, approach, expectedNode) {
    const p = surveyPreview(s,id,approach);
    if (!p?.available || p.node !== Number(expectedNode) || s.atlas.serial >= 1e9) return false;
    s.samples -= p.costSamples;
    s.atlas.priority = id;
    s.atlas.active = { chain:id, node:p.node, approach, token:++s.atlas.serial, seconds:p.seconds, diversion:p.diversion,
      dust:p.dust, samples:p.samples, equipment:p.equipment, start:s.clock, end:s.clock+p.seconds };
    s.automation.dispatch = false;
    X.log(s, `调查${X.byId(D.SECTORS,id).name}：${X.byId(D.SECTORS,id).nodes[p.node]}，结果和编成已锁定。`);
    return true;
  }
  function claimSurvey(s, token) {
    const a = s.atlas.active;
    if (!a || a.token !== Number(token) || a.token <= s.atlas.claimed || s.clock < a.end || a.node !== surveyCount(s,a.chain)) return false;
    X.addDust(s,a.dust); s.samples = X.bounded(s.samples+a.samples);
    s.atlas.nodes.push({chain:a.chain,node:a.node,approach:a.approach,token:a.token,equipment:[...a.equipment],dust:a.dust,samples:a.samples,clock:s.clock});
    s.atlas.claimed = a.token; s.atlas.active = null;
    if (surveyCount(s,a.chain) === 3) s.atlas.priority = null;
    X.log(s, `${X.byId(D.SECTORS,a.chain).nodes[a.node]}已归档${a.node===2 ? '，新航线与纪念品开放' : '，下一处坐标已确认'}。`);
    return true;
  }
  function surveyGoal(s) {
    const a = s.atlas.active, id = a?.chain || s.atlas.priority;
    if (!id || s.discoveries < 3 || !X.reachable(s,'explore')) return null;
    const chain = X.byId(D.SECTORS,id), count = surveyCount(s,id);
    if (!a && count === 3) return null;
    return { title:a ? s.clock>=a.end ? '调查记录等待归档' : `正在调查${chain.name}` : `继续调查${chain.name}`,
      detail:a ? '结果已锁定，离线可完成航行；归档与下一段调查由你确认。' : chain.nodes[count], action:'explore', label:'查看星区图谱',focus:'sector-atlas',value:count,target:3,eta:a ? Math.max(0,a.end-s.clock) : 0 };
  }
  function cleanAtlas(raw,s) {
    if (!raw || typeof raw !== 'object') return;
    const a = s.atlas;
    a.serial=X.integer(raw.serial,1e9); a.claimed=X.integer(raw.claimed,a.serial);
    if(X.byId(D.SECTORS,raw.priority)) a.priority=raw.priority;
    const seen=new Set();
    for(const r of (Array.isArray(raw.nodes)?raw.nodes:[]).slice(0,9)) {
      if(!X.byId(D.SECTORS,r?.chain) || r.node!==surveyCount(s,r.chain) || r.node>=3 || !X.byId(D.SURVEY_METHODS,r.approach) || !Number.isInteger(r.token) || r.token<1 || r.token>a.claimed || seen.has(r.token)) continue;
      seen.add(r.token);
      a.nodes.push({chain:r.chain,node:r.node,approach:r.approach,token:r.token,equipment:cleanEquipment(r.equipment),dust:X.bounded(r.dust,250000),samples:X.integer(r.samples,12),clock:Math.min(s.clock,X.bounded(r.clock))});
    }
    const r=raw.active, method=X.byId(D.SURVEY_METHODS,r?.approach);
    if(!s.mission && !s.result && X.byId(D.SECTORS,r?.chain) && method && r.node===surveyCount(s,r.chain) && r.node<3 && r.token===a.serial && r.token>a.claimed &&
      Number.isFinite(r.seconds) && r.seconds>=30 && r.seconds<=450 && r.diversion===method.diversion && Number.isFinite(r.dust) && r.dust>=0 && r.dust<=250000 && r.samples===method.samples+(r.node===2?3:0) &&
      Number.isInteger(r.start) && r.start>=0 && r.start<=s.clock && r.end===r.start+r.seconds)
      a.active={chain:r.chain,node:r.node,approach:r.approach,token:r.token,seconds:r.seconds,diversion:r.diversion,dust:r.dust,samples:r.samples,equipment:cleanEquipment(r.equipment),start:r.start,end:r.end};
  }
  function cleanEquipment(items) { return [...new Set(Array.isArray(items)?items:[])].filter(id=>X.byId(D.MODULES,id)).slice(0,2); }
  Object.assign(X, {
    reviewDone, reviewPreview, startReview, claimReview, reviewGoal, selectVoyageSupport, communityTerms,
    communityOffer, acceptCommunity, communityStatus, setCommunityPath, packCommunity, deliverCommunity,
    creditCommunityTrip, communityGoal, linkOffer, acceptLink, linkStatus, linkChoiceOffer, completeLink,
    honorProgress, honorOffer, claimHonor, voyageLedger, longVoyageComparison, recentHarborChanges,
    freshContinuation, itineraryOffer, saveItinerary, startItinerary, itineraryStatus, pauseItinerary,
    restoreItineraryEquipment, equipItinerary, stopItinerary, advanceItinerary, cleanContinuation,
    voyageCondition, conditionEffects, voyageReason, voyagePreview, startVoyage, dispatchVoyageLeg,
    claimVoyageLeg, finishVoyage, voyageGoal, cleanExpeditions, surveyCount, surveyPreview, setSurveyPriority,
    startSurvey, claimSurvey, surveyGoal, cleanAtlas,
  });
});
