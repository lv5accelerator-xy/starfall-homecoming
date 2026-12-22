'use strict';
const assert=require('node:assert/strict'),E=require('../v3/engine.js'),D=require('../v3/data.js'),S=require('../v3/storage.js'),F=require('./fixtures/v324-saves.json');let checks=0;
const test=(name,fn)=>{fn();console.log(`ok ${++checks} - ${name}`);};
for(const row of F.states)test(`v3.25 action center ${row.name}: unique, reachable, observational and compatible`,()=>{
 const s=E.sanitize(structuredClone(row.state),row.state.lastAt),before=structuredClone(s),groups=E.actionCenter(s),items=['ready','prepare','ongoing','later'].flatMap(k=>groups[k]);
 assert.equal(new Set(items.map(x=>x.key)).size,items.length);assert.ok(items.every(x=>x.focus&&x.title));assert.deepEqual(s,before);assert.deepEqual(s,row.state,'every v3.24 field remains equal');assert.deepEqual(S.inspect(JSON.stringify(s),s.lastAt).state,s);
});
test('v3.25 new and post-jump saves never suggest locked secondary navigation',()=>{const s=E.createState(0);assert.equal(Object.values(E.actionCenter(s)).flat().filter(x=>x?.focus).length,0);const old=E.sanitize(structuredClone(F.states[0].state),F.states[0].state.lastAt);assert.ok(E.prestige(old));assert.equal(Object.values(E.actionCenter(old)).flat().filter(x=>x?.focus).length,0);});
test('v3.25 ready commands reuse atomic once-only delivery and voyage report rules',()=>{const raw=F.states.find(x=>x.name==='city-v324-contract').state,s=E.sanitize(structuredClone(raw),raw.lastAt);E.advance(s,s.lastAt+3600000);const item=E.actionCenter(s).ready.find(x=>x.key==='need');assert.equal(item.command,'harbor-deliver');assert.ok(E.deliverHarborNeed(s,item.id));assert.equal(E.deliverHarborNeed(s,item.id),false);assert.equal(E.actionCenter(s).ready.some(x=>x.key==='need'),false);});
for(const ending of D.ENDINGS)for(const choice of ['share','care'])test(`v3.26 ${ending.id}/${choice}: six earned cross-system stories, new gameplay, frozen history and finite awards`,()=>{
 let s=E.sanitize(structuredClone(F.states.find(x=>x.name===ending.id+'-v324-mature').state),0);const permanent=structuredClone(s.epilogue),lore=structuredClone(s.lore);
 for(const d of D.RESIDENT_LINKS){assert.ok(E.linkOffer(s,d.id).available,d.id);assert.ok(E.acceptLink(s,d.id));assert.equal(E.completeLink(s,d.id,choice),false,'old completed work cannot satisfy a new assignment');const a=structuredClone(s.continuation.links.active);s=S.inspect(JSON.stringify(s),s.lastAt).state;assert.deepEqual(s.continuation.links.active,a);
  const q=E.harborOffers(s)[0];assert.ok(E.acceptHarborNeed(s,q.id,q.terms.serial));const terms=structuredClone(s.management.active);E.setHarborFocus(s,s.management.focus==='production'?'reception':'production');assert.deepEqual(s.management.active,terms);E.advance(s,s.lastAt+3600000);assert.ok(E.deliverHarborNeed(s,q.terms.serial));assert.ok(E.linkStatus(s).ready);
  const preview=E.linkChoiceOffer(s,d.id,choice),dust=s.dust,samples=s.samples;assert.ok(E.completeLink(s,d.id,choice));assert.equal(s.dust,dust-preview.dustCost+preview.dust);assert.equal(s.samples,samples-preview.costSamples+preview.samples);const done=structuredClone(s);assert.equal(E.completeLink(s,d.id,choice),false);assert.deepEqual(E.linkOffer(s,d.id).record.choice,choice);assert.deepEqual(s,done);s=S.inspect(JSON.stringify(s),s.lastAt).state;assert.deepEqual(s,done);
 }
 assert.equal(s.continuation.links.earned.length,6);assert.equal(s.continuation.links.records.length,6);assert.deepEqual(s.epilogue,permanent);assert.deepEqual(s.lore,lore);assert.match(E.linkOffer(s,'two-addresses').echo,choice==='share'?/共同练习板/:/带班核验/);const history=structuredClone(s.continuation.links);assert.ok(E.prestige(s));assert.deepEqual(s.continuation.links,history);assert.deepEqual(E.sanitize(s,s.lastAt),s);
});
test('v3.26 partial flight is insufficient, complete voyage counts once; no expiry or offline auto-choice',()=>{
 let s=E.sanitize(structuredClone(F.states[0].state),0);assert.ok(E.acceptLink(s,'cargo-table'));assert.ok(E.startVoyage(s,'freight'));const token=s.expeditions.active.token;
 for(let stage=0;stage<4;stage++){assert.ok(E.dispatchVoyageLeg(s,token,stage,'secure'));E.advance(s,s.lastAt+86400000,{offline:true});assert.equal(E.linkStatus(s).ready,false);assert.ok(E.claimVoyageLeg(s,token,stage));assert.equal(E.linkStatus(s).ready,false);}
 assert.ok(E.finishVoyage(s,token));assert.equal(E.linkStatus(s).ready,true);assert.equal(s.continuation.links.earned.length,0);assert.ok(E.completeLink(s,'cargo-table','share'));assert.equal(E.finishVoyage(s,token),false);assert.equal(E.completeLink(s,'cargo-table','care'),false);
});
test('v3.26 damaged replies retain independent once-only markers; malformed/unknown inputs cannot change history',()=>{
 const s=E.sanitize(structuredClone(F.states[0].state),0);assert.equal(E.linkOffer(s,'constructor'),null);assert.equal(E.acceptLink(s,'constructor'),false);assert.equal(E.completeLink(s,'cargo-table','constructor'),false);assert.equal(E.acceptLink(E.createState(0),'cargo-table'),false);E.acceptLink(s,'cargo-table');const q=E.harborOffers(s)[0];E.acceptHarborNeed(s,q.id,q.terms.serial);E.advance(s,s.lastAt+3600000);E.deliverHarborNeed(s,q.terms.serial);E.completeLink(s,'cargo-table','share');s.continuation.links.records[0].choice='invalid';const clean=E.sanitize(s,s.lastAt);assert.deepEqual(clean.continuation.links.earned,['cargo-table']);assert.deepEqual(clean.continuation.links.records,[]);assert.equal(E.acceptLink(clean,'cargo-table'),false);assert.equal(E.completeLink(clean,'cargo-table','share'),false);assert.deepEqual(E.sanitize(clean,clean.lastAt),clean);
});

test('v3.28 backup validation cache observes changed bytes and never bypasses expected-write protection',()=>{
 const map=new Map(),storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)},s=E.createState(1000);S.save(storage,s,1000,{expected:null});let text=JSON.stringify(s);
 for(let t=1;t<5;t++){E.advance(s,s.lastAt+1000);S.save(storage,s,1000+t*1000,{expected:text});text=JSON.stringify(s);}
 const entry=S.backups(storage).entries.find(x=>x.valid),key=S.BACKUP_PREFIX+entry.id;storage.setItem(key,'{"broken":true}');E.advance(s,s.lastAt+1000);S.save(storage,s,6000,{expected:text});assert.ok(S.backups(storage).entries.some(x=>x.valid));text=JSON.stringify(s);storage.setItem(S.KEY,'another writer');assert.throws(()=>S.save(storage,s,7000,{expected:text}),/另一窗口/);assert.equal(storage.getItem(S.KEY),'another writer');
});

const shipSave=(ending)=>{const raw=F.states.find(x=>x.name===`${ending}-v324-mature`).state;return E.sanitize(structuredClone(raw),raw.lastAt);};
for(const ending of D.ENDINGS)test(`v3.37 ${ending.id}: visiting ships arrive one at a time, wait without expiry and keep the ending's letter`,()=>{
 const s=shipSave(ending.id);assert.equal(Object.hasOwn(s.continuation,'ships'),false,'older saves gain no field on load');
 assert.equal(E.harborShips(s).nextIn,D.SHIP_FIRST_DELAY);assert.equal(E.harborShips(s).waiting,null);
 E.advance(s,s.lastAt+(D.SHIP_FIRST_DELAY+10)*1000);
 const first=E.harborShips(s).waiting;assert.equal(first.id,D.HARBOR_SHIPS[0].id);assert.equal(first.line,D.HARBOR_SHIPS[0].endings[ending.id]);
 assert.equal(E.actionCenter(s).ready.find(x=>x.key==='ship')?.focus,'harbor-ships');
 E.advance(s,s.lastAt+3*3600*1000);assert.equal(E.harborShips(s).waiting.id,first.id,'a waiting ship never leaves and the next never piles up');
 assert.equal(E.receiveShip(s,D.HARBOR_SHIPS[1].id,'welcome'),false);assert.equal(E.receiveShip(s,first.id,'party'),false);
 s.samples=0;const dust=s.dust;assert.equal(E.receiveShip(s,first.id,'host'),false);assert.equal(s.dust,dust);
 s.samples=5;assert.ok(E.receiveShip(s,first.id,'host'));assert.equal(s.samples,5-D.SHIP_HOST_SAMPLES[0]);assert.equal(s.dust,dust-D.SHIP_HOST_DUST[0]);
 assert.equal(E.receiveShip(s,first.id,'host'),false,'once only');
 E.advance(s,s.lastAt+(D.SHIP_INTERVAL-30)*1000);assert.equal(E.harborShips(s).waiting,null);
 E.advance(s,s.lastAt+60*1000);assert.equal(E.harborShips(s).waiting.id,D.HARBOR_SHIPS[1].id);
 const back=E.sanitize(JSON.parse(JSON.stringify(s)),s.lastAt);assert.deepEqual(back.continuation.ships,s.continuation.ships);
 for(let i=1;i<D.HARBOR_SHIPS.length;i++){const w=E.harborShips(s).waiting;assert.equal(w.id,D.HARBOR_SHIPS[i].id);assert.ok(E.receiveShip(s,w.id,'welcome'));E.advance(s,s.lastAt+(D.SHIP_INTERVAL+5)*1000);}
 const done=E.harborShips(s);assert.equal(done.complete,true);assert.equal(done.waiting,null);assert.equal(done.received.length,D.HARBOR_SHIPS.length);
 assert.deepEqual(done.received.map(r=>r.mode),['host',...Array(D.HARBOR_SHIPS.length-1).fill('welcome')]);
 E.advance(s,s.lastAt+24*3600*1000);assert.equal(E.harborShips(s).waiting,null);assert.equal(E.actionCenter(s).ready.some(x=>x.key==='ship'),false);
});
test('v3.37 ships stay closed before an ending and malformed ship records are trimmed, never invented',()=>{
 const early=E.createState(0);assert.equal(E.harborShips(early),null);assert.equal(E.receiveShip(early,D.HARBOR_SHIPS[0].id,'welcome'),false);
 E.advance(early,3600*1000);assert.equal(Object.hasOwn(early.continuation,'ships'),false);
 const s=shipSave('city'),raw=JSON.parse(JSON.stringify(s));
 raw.continuation.ships={nextAt:1e15,waiting:D.HARBOR_SHIPS[3].id,received:[{id:D.HARBOR_SHIPS[0].id,mode:'host',clock:1e15},{id:D.HARBOR_SHIPS[2].id,mode:'welcome',clock:1}]};
 const h=E.sanitize(raw,s.lastAt).continuation.ships;
 assert.deepEqual(h.received,[{id:D.HARBOR_SHIPS[0].id,mode:'host',clock:s.clock}]);assert.equal(h.waiting,null);assert.equal(h.nextAt,s.clock+D.SHIP_INTERVAL);
 const noEnding=JSON.parse(JSON.stringify(E.createState(0)));noEnding.continuation.ships={nextAt:0,waiting:D.HARBOR_SHIPS[0].id,received:[]};
 assert.equal(Object.hasOwn(E.sanitize(noEnding,noEnding.lastAt).continuation,'ships'),false);
 for(const ship of D.HARBOR_SHIPS){for(const ending of D.ENDINGS)assert.ok(ship.endings[ending.id]);assert.ok(!/她|他(?!们)/.test(JSON.stringify(ship)),ship.id);}
 assert.equal(D.SHIP_HOST_DUST.length,D.HARBOR_SHIPS.length);assert.equal(D.SHIP_HOST_SAMPLES.length,D.HARBOR_SHIPS.length);
});

const shipsDoneSave=(ending)=>{const s=shipSave(ending);E.advance(s,s.lastAt+(D.SHIP_FIRST_DELAY+5)*1000);for(let i=0;i<D.HARBOR_SHIPS.length;i++){const w=E.harborShips(s).waiting;assert.ok(E.receiveShip(s,w.id,'welcome'));if(i<D.HARBOR_SHIPS.length-1)E.advance(s,s.lastAt+(D.SHIP_INTERVAL+5)*1000);}return s;};
for(const ending of D.ENDINGS)test(`v3.41 ${ending.id}: the tide returns after the ships, waits for a choice and fills the tide log`,()=>{
 const s=shipsDoneSave(ending.id);assert.equal(E.harborShips(s).complete,true);
 const t0=E.harborTides(s);assert.equal(t0.waiting,null);assert.equal(t0.active,null);assert.ok(t0.nextIn<=D.TIDE_FIRST_DELAY);
 E.advance(s,s.lastAt+(D.TIDE_FIRST_DELAY+10)*1000);
 const first=E.harborTides(s).waiting;assert.equal(first.id,D.TIDES[0].id);assert.equal(first.line,D.TIDES[0].endings[ending.id]);
 assert.deepEqual(first.options.map(o=>o.mode),['hold','guide']);
 assert.equal(E.actionCenter(s).ready.find(x=>x.key==='tide')?.focus,'harbor-tides');
 E.advance(s,s.lastAt+5*3600*1000);assert.equal(E.harborTides(s).waiting.id,first.id,'a waiting tide never expires and the next never piles up');
 assert.equal(E.startTide(s,D.TIDES[1].id,'hold'),false);assert.equal(E.startTide(s,first.id,'flood'),false);
 s.samples=0;const dust=s.dust;assert.equal(E.startTide(s,first.id,'guide'),false);assert.equal(s.dust,dust);
 s.samples=5;s.dust=Math.max(s.dust,1e6);const before={dust:s.dust,samples:s.samples};
 assert.ok(E.startTide(s,first.id,'guide'));assert.equal(s.dust,before.dust-D.TIDE_GUIDE_DUST[0]);assert.equal(s.samples,before.samples-D.TIDE_GUIDE_SAMPLES[0]);
 assert.equal(E.startTide(s,first.id,'hold'),false,'one choice per tide');
 assert.equal(E.claimTide(s,first.id),false,'not before the tide has passed');
 assert.equal(E.actionCenter(s).ongoing.find(x=>x.key==='tide')?.focus,'harbor-tides');
 const back=E.sanitize(JSON.parse(JSON.stringify(s)),s.lastAt);assert.deepEqual(back.continuation.tides,s.continuation.tides);
 E.advance(s,s.lastAt+(D.TIDE_GUIDE_SECONDS[0]+5)*1000);assert.equal(E.harborTides(s).active.ready,true);
 assert.equal(E.actionCenter(s).ready.find(x=>x.key==='tide')?.focus,'harbor-tides');
 assert.ok(E.claimTide(s,first.id));assert.equal(E.claimTide(s,first.id),false,'once only');
 E.advance(s,s.lastAt+(D.TIDE_INTERVAL-30)*1000);assert.equal(E.harborTides(s).waiting,null);
 E.advance(s,s.lastAt+60*1000);assert.equal(E.harborTides(s).waiting.id,D.TIDES[1].id);
 for(let i=1;i<D.TIDES.length;i++){const w=E.harborTides(s).waiting;assert.equal(w.id,D.TIDES[i].id);const d=s.dust,sm=s.samples;assert.ok(E.startTide(s,w.id,'hold'));assert.equal(s.dust>=d,true,'holding costs nothing');assert.equal(s.samples,sm);
  E.advance(s,s.lastAt+(D.TIDE_HOLD_SECONDS[i]+5)*1000);assert.ok(E.claimTide(s,w.id));if(i<D.TIDES.length-1)E.advance(s,s.lastAt+(D.TIDE_INTERVAL+5)*1000);}
 const done=E.harborTides(s);assert.equal(done.complete,true);assert.equal(done.closing,D.TIDE_CLOSING[ending.id]);assert.equal(done.waiting,null);assert.equal(done.active,null);
 assert.deepEqual(done.logged.map(r=>r.mode),['guide',...Array(D.TIDES.length-1).fill('hold')]);
 E.advance(s,s.lastAt+24*3600*1000);assert.equal(E.harborTides(s).waiting,null);assert.equal(E.actionCenter(s).ready.some(x=>x.key==='tide'),false);
});
test('v3.41 tides stay closed until all ships are received and malformed tide records are trimmed, never invented',()=>{
 const s=shipSave('watch');E.advance(s,s.lastAt+6*3600*1000);assert.equal(E.harborTides(s),null);assert.equal(Object.hasOwn(s.continuation,'tides'),false,'no field before the ships are done');
 const raw=JSON.parse(JSON.stringify(s));raw.continuation.tides={nextAt:0,waiting:D.TIDES[0].id,active:null,logged:[]};assert.equal(Object.hasOwn(E.sanitize(raw,s.lastAt).continuation,'tides'),false);
 const d=shipsDoneSave('city'),r2=JSON.parse(JSON.stringify(d));
 r2.continuation.tides={nextAt:1e15,waiting:D.TIDES[3].id,active:{id:D.TIDES[2].id,mode:'guide',start:0,end:1e15},logged:[{id:D.TIDES[0].id,mode:'hold',clock:1e15},{id:D.TIDES[1].id,mode:'flood',clock:1}]};
 const h=E.sanitize(r2,d.lastAt).continuation.tides;
 assert.deepEqual(h.logged,[{id:D.TIDES[0].id,mode:'hold',clock:d.clock}]);assert.equal(h.active,null);assert.equal(h.waiting,null);assert.equal(h.nextAt,d.clock+D.TIDE_INTERVAL);
 const r3=JSON.parse(JSON.stringify(d));r3.continuation.tides={nextAt:0,waiting:null,active:{id:D.TIDES[0].id,mode:'hold',start:d.clock,end:d.clock+1e9},logged:[]};
 const a=E.sanitize(r3,d.lastAt).continuation.tides.active;assert.equal(a.end,d.clock+D.TIDE_HOLD_SECONDS[0],'an active tide can never last longer than its terms');
 for(const tide of D.TIDES){for(const ending of D.ENDINGS)assert.ok(tide.endings[ending.id]);assert.ok(tide.keepsake&&tide.after);assert.ok(!/她|他(?!们)/.test(JSON.stringify(tide)),tide.id);}
 for(const ending of D.ENDINGS)assert.ok(D.TIDE_CLOSING[ending.id]);
 for(const k of ['TIDE_HOLD_SECONDS','TIDE_GUIDE_SECONDS','TIDE_GUIDE_DUST','TIDE_GUIDE_SAMPLES'])assert.equal(D[k].length,D.TIDES.length,k);
 D.TIDES.forEach((_,i)=>assert.ok(D.TIDE_GUIDE_SECONDS[i]<D.TIDE_HOLD_SECONDS[i],'guiding is faster than holding'));
});

const tidesDoneSave=(ending)=>{const s=shipsDoneSave(ending);E.advance(s,s.lastAt+(D.TIDE_FIRST_DELAY+5)*1000);for(let i=0;i<D.TIDES.length;i++){const w=E.harborTides(s).waiting;assert.ok(E.startTide(s,w.id,'hold'));E.advance(s,s.lastAt+(D.TIDE_HOLD_SECONDS[i]+5)*1000);assert.ok(E.claimTide(s,w.id));if(i<D.TIDES.length-1)E.advance(s,s.lastAt+(D.TIDE_INTERVAL+5)*1000);}return s;};
const nextRegular=(s)=>{E.advance(s,s.lastAt+(D.REGULAR_INTERVAL+5)*1000);return E.harborRegulars(s).waiting;};
for(const ending of D.ENDINGS)test(`v3.42 ${ending.id}: regular ships keep coming after the tides, wait for you and fill the keepsake album`,()=>{
 const s=tidesDoneSave(ending.id);assert.equal(E.harborTides(s).complete,true);
 const g0=E.harborRegulars(s);assert.equal(g0.waiting,null);assert.ok(g0.nextIn<=D.REGULAR_FIRST_DELAY);assert.equal(g0.total,24);assert.equal(g0.collected,0);
 E.advance(s,s.lastAt+(D.REGULAR_FIRST_DELAY+10)*1000);
 const w=E.harborRegulars(s).waiting;assert.equal(w.id,D.REGULARS[0].id);assert.equal(w.firstVisit,true);assert.equal(w.line,D.REGULARS[0].lines[0]);
 assert.equal(E.actionCenter(s).ready.find(x=>x.key==='regular')?.focus,'harbor-regulars');
 E.advance(s,s.lastAt+10*3600*1000);assert.equal(E.harborRegulars(s).waiting.id,w.id,'a waiting regular never leaves and the next never piles up');assert.equal(E.harborRegulars(s).visits,0);
 assert.equal(E.receiveRegular(s,D.REGULARS[1].id,'welcome'),false);assert.equal(E.receiveRegular(s,w.id,'trade'),false);
 s.samples=0;const dust0=s.dust;assert.equal(E.receiveRegular(s,w.id,'host'),false);assert.equal(s.dust,dust0);
 s.samples=50;s.dust=Math.max(s.dust,1e9);const before={dust:s.dust,samples:s.samples};
 assert.ok(E.receiveRegular(s,w.id,'host'));assert.equal(s.dust,before.dust-D.REGULAR_HOST_DUST);assert.equal(s.samples,before.samples-1);
 assert.equal(E.receiveRegular(s,w.id,'welcome'),false,'once per visit');
 const g1=E.harborRegulars(s);assert.equal(g1.collected,1);assert.deepEqual(g1.album[0].items.map(k=>k.name),[D.REGULARS[0].keepsakes[0].name]);assert.equal(g1.log[0].keepsake.name,D.REGULARS[0].keepsakes[0].name);
 const back=E.sanitize(JSON.parse(JSON.stringify(s)),s.lastAt);assert.deepEqual(back.continuation.regulars,s.continuation.regulars);
 E.advance(s,s.lastAt+(D.REGULAR_INTERVAL-30)*1000);assert.equal(E.harborRegulars(s).waiting,null);
 E.advance(s,s.lastAt+60*1000);assert.equal(E.harborRegulars(s).waiting.id,D.REGULARS[1].id);
 const d1=s.dust,s1=s.samples;assert.ok(E.receiveRegular(s,D.REGULARS[1].id,'welcome'));assert.ok(s.dust>=d1);assert.equal(s.samples,s1,'welcoming costs nothing');assert.equal(E.harborRegulars(s).collected,1);
 // Host every visit until the album is full; the cost rises with the album and the order repeats.
 let visits=2;
 while(E.harborRegulars(s).collected<24){const r=nextRegular(s);assert.equal(r.id,D.REGULARS[visits%D.REGULARS.length].id);
  if(r.nextKeepsake){const c=E.harborRegulars(s).collected;assert.equal(r.hostDust,D.REGULAR_HOST_DUST+D.REGULAR_HOST_DUST_STEP*c);assert.equal(r.hostSamples,1+Math.floor(c/8));assert.ok(E.receiveRegular(s,r.id,'host'));}
  else{assert.equal(r.hostAvailable,false);assert.equal(E.receiveRegular(s,r.id,'host'),false);assert.ok(E.receiveRegular(s,r.id,'welcome'));}
  visits++;assert.ok(visits<40);}
 const full=E.harborRegulars(s);assert.equal(full.complete,true);assert.ok(full.album.every(a=>a.items.length===3));assert.ok(full.log.length<=12);
 const more=nextRegular(s);assert.ok(more,'regulars keep coming after the album is full');assert.equal(more.nextKeepsake,null);assert.equal(more.firstVisit,false);assert.ok(E.receiveRegular(s,more.id,'welcome'));
});
test('v3.42 regulars stay closed until the tides are done and malformed records are trimmed, never invented',()=>{
 const s=shipsDoneSave('voyage');E.advance(s,s.lastAt+3600*1000);assert.equal(E.harborRegulars(s),null);assert.equal(Object.hasOwn(s.continuation,'regulars'),false,'no field before the tides are done');
 const raw=JSON.parse(JSON.stringify(s));raw.continuation.regulars={nextAt:0,waiting:D.REGULARS[0].id,visits:3,keep:{},log:[]};assert.equal(Object.hasOwn(E.sanitize(raw,s.lastAt).continuation,'regulars'),false);
 const d=tidesDoneSave('watch'),r2=JSON.parse(JSON.stringify(d));
 r2.continuation.regulars={nextAt:1e15,waiting:D.REGULARS[2].id,visits:9,keep:{[D.REGULARS[0].id]:3,[D.REGULARS[1].id]:1,[D.REGULARS[2].id]:2,nope:5},
  log:[{id:D.REGULARS[0].id,mode:'host',visit:8,item:1,clock:1e15},{id:D.REGULARS[0].id,mode:'host',visit:3,item:0,clock:1},{id:D.REGULARS[1].id,mode:'host',visit:1,item:2,clock:1},{id:'nope',mode:'welcome',visit:0,clock:1}]};
 const h=E.sanitize(r2,d.lastAt).continuation.regulars;
 assert.equal(h.visits,9);assert.deepEqual(h.keep,{[D.REGULARS[0].id]:2,[D.REGULARS[1].id]:1,[D.REGULARS[2].id]:1},'keepsakes cannot outnumber the visits');
 assert.equal(h.waiting,null,'only the regular whose turn it is may be waiting');assert.equal(h.nextAt,d.clock+D.REGULAR_INTERVAL);
 assert.deepEqual(h.log,[{id:D.REGULARS[0].id,mode:'host',visit:8,item:1,clock:d.clock},{id:D.REGULARS[1].id,mode:'host',visit:1,item:null,clock:1}]);
 for(const r of D.REGULARS){assert.equal(r.lines.length,3);assert.equal(r.keepsakes.length,3);assert.ok(r.text&&r.kind&&r.origin);assert.ok(!/她|他(?!们)/.test(JSON.stringify(r)),r.id);}
 assert.equal(new Set(D.REGULARS.map(r=>r.id)).size,D.REGULARS.length);
});

test('v3.44 core wardrobe stays closed until the starport and all three projects are built; closed records are dropped',()=>{
 const s=E.createState(0);s.cores=999;const w=E.wardrobe(s);assert.equal(w.open,false);assert.ok(w.slots.every(g=>g.items.every(i=>!i.buyable)));
 assert.equal(E.buyCosmetic(s,'palette-ember'),false);assert.equal(E.wearCosmetic(s,'palette-blueprint'),false);assert.equal(s.cores,999);assert.equal(Object.hasOwn(s.continuation,'wardrobe'),false);
 const raw=JSON.parse(JSON.stringify(s));raw.continuation.wardrobe={owned:['palette-ember'],wear:{palette:'palette-ember'}};assert.equal(Object.hasOwn(E.sanitize(raw,s.lastAt).continuation,'wardrobe'),false);
 const m=E.sanitize(structuredClone(F.states[0].state),F.states[0].state.lastAt);m.chapter=m.chapter.filter(id=>id!=='lighthouse');m.cores=999;assert.equal(E.wardrobe(m).open,false,'one project short keeps it closed');assert.equal(E.buyCosmetic(m,'look-orange'),false);
});
for(const row of F.states.filter(x=>x.name.endsWith('-mature')))test(`v3.44 ${row.name}: cosmetics spend cores, change only looks and survive jumps and reloads`,()=>{
 const s=E.sanitize(structuredClone(row.state),row.state.lastAt);assert.equal(Object.hasOwn(s.continuation,'wardrobe'),false,'no field until the first purchase');
 assert.deepEqual(E.wardrobeLook(s),{palette:'palette-blueprint',look:'look-patched',emblem:'emblem-ring'});
 s.cores=100;const total=s.totalCores,raw=E.rawRate(s),rate=E.productionRate(s);
 const items=D.WARDROBE.flatMap(g=>g.items.filter(i=>i.cores>0));assert.equal(E.wardrobe(s).total,items.length);
 let spent=0;for(const i of items){assert.ok(E.wardrobe(s).slots.flatMap(g=>g.items).find(x=>x.id===i.id).buyable);assert.ok(E.buyCosmetic(s,i.id),i.id);spent+=i.cores;assert.equal(s.cores,100-spent);assert.equal(E.buyCosmetic(s,i.id),false,'never bought twice');}
 assert.equal(s.totalCores,total,'spending never lowers the lifetime bonus');assert.equal(E.rawRate(s),raw);assert.equal(E.productionRate(s),rate);
 assert.equal(E.wardrobe(s).owned,items.length);assert.deepEqual(E.wardrobeLook(s),Object.fromEntries(D.WARDROBE.map(g=>[g.slot,g.items.at(-1).id])));
 assert.ok(E.wearCosmetic(s,'palette-blueprint'));assert.equal(E.wardrobeLook(s).palette,'palette-blueprint');assert.ok(E.wearCosmetic(s,'palette-moss'));assert.equal(E.wardrobeLook(s).palette,'palette-moss');
 const back=E.sanitize(JSON.parse(JSON.stringify(s)),s.lastAt);assert.deepEqual(back.continuation.wardrobe,s.continuation.wardrobe);
 const kept=structuredClone(s.continuation.wardrobe);s.run.dust=D.PRESTIGE_DUST;assert.ok(E.prestige(s));assert.deepEqual(s.continuation.wardrobe,kept,'a jump keeps every cosmetic');
});
test('v3.44 too few cores, unknown ids and damaged wardrobe records are refused or trimmed, never invented',()=>{
 const s=E.sanitize(structuredClone(F.states[0].state),F.states[0].state.lastAt);s.cores=5;
 assert.equal(E.buyCosmetic(s,'palette-ember'),false);assert.equal(s.cores,5);assert.equal(E.buyCosmetic(s,'nope'),false);assert.equal(E.buyCosmetic(s,'palette-blueprint'),false,'the original look is never sold');
 assert.equal(E.wearCosmetic(s,'look-orange'),false,'cannot wear what you do not own');assert.equal(Object.hasOwn(s.continuation,'wardrobe'),false);assert.ok(E.buyCosmetic(s,'emblem-lighthouse'));assert.equal(s.cores,1);
 const raw=JSON.parse(JSON.stringify(s));raw.continuation.wardrobe={owned:['emblem-lighthouse','emblem-lighthouse','palette-blueprint','nope',7],wear:{emblem:'emblem-lighthouse',palette:'palette-dusk',look:'emblem-lighthouse',other:'x'}};
 assert.deepEqual(E.sanitize(raw,s.lastAt).continuation.wardrobe,{owned:['emblem-lighthouse'],wear:{emblem:'emblem-lighthouse'}});
 raw.continuation.wardrobe='broken';assert.deepEqual(E.sanitize(raw,s.lastAt).continuation.wardrobe,{owned:[],wear:{}});
});
test('v3.44 the jump page shows the same core bonus the engine uses',()=>{
 const s=E.sanitize(structuredClone(F.states[0].state),F.states[0].state.lastAt),base=structuredClone(s);base.totalCores=0;s.totalCores=16;
 assert.ok(Math.abs(E.rawRate(s)/E.rawRate(base)-(1+4*D.CORE_BOOST))<1e-9);
 const app=require('node:fs').readFileSync(require('node:path').join(__dirname,'../v3/app.js'),'utf8');assert.match(app,/Math\.sqrt\(state\.totalCores\) \* D\.CORE_BOOST/);assert.doesNotMatch(app,/Math\.sqrt\(state\.totalCores\) \* 0\./);
});

const storyAfter=(raw,hours,opt={})=>{const s=E.sanitize(structuredClone(raw),raw.lastAt);const r=E.advance(s,s.lastAt+hours*3600000,{offline:true,report:true,...opt});return {s,r,lines:E.returnStory(s,r)};};
const V311=require('./fixtures/v311-saves.json'),V316=require('./fixtures/v316-saves.json');
test('v3.45 return story opens with a line for how long the player was away, and only the capped line skips {time}',()=>{
 const raw=E.createState(0);for(const [h,bucket] of [[0.2,'short'],[2,'mid'],[5,'long'],[12,'capped']]){const {s,r,lines}=storyAfter(raw,h);assert.ok(D.RETURN_STORY.open[bucket].includes(lines[0]),`${h}h uses ${bucket}`);assert.equal(lines[0].includes('{time}'),bucket!=='capped');const again=E.returnStory(s,r);assert.deepEqual(again,lines,'same report gives the same story');}
 assert.deepEqual(E.returnStory(E.createState(0),null),[]);assert.deepEqual(E.returnStory(E.createState(0),{seconds:0}),[]);
});
test('v3.45 return story names what changed, at most two events, research first, and never changes the save',()=>{
 const s=E.createState(0),r={seconds:7200,capped:false,research:['panels','compact'],buildings:[{id:'drone',count:3}],missionsCompleted:2,deliveries:1,letters:0,projectsDone:[]};const before=structuredClone(s);const lines=E.returnStory(s,r);
 assert.deepEqual(s,before);assert.equal(lines.length,3,'opening, two events and no quiet line');assert.match(lines[1],/研究台/);assert.match(lines[1],/等 2 项/);assert.match(lines[2],/居民需求交付了 1 次/);
 const quiet=E.returnStory(s,{seconds:7200,research:[],buildings:[],missionsCompleted:0});assert.equal(quiet.length,2);assert.ok(D.RETURN_STORY.quiet.includes(quiet[1]));
 const unknown=E.returnStory(s,{seconds:7200,research:['no-such'],buildings:[{id:'no-such',count:4}],projectsDone:['no-such']});assert.equal(unknown.length,2,'unknown ids are skipped, not invented');
});
test('v3.45 return story says which ship, tide or regular is waiting at the berth',()=>{
 const s=E.createState(0);s.continuation={...(s.continuation||{}),ships:{waiting:D.HARBOR_SHIPS[0].id}};let lines=E.returnStory(s,{seconds:600});assert.match(lines.at(-1),new RegExp(D.HARBOR_SHIPS[0].name));
 s.continuation.ships={};s.continuation.tides={waiting:D.TIDES[0].id};lines=E.returnStory(s,{seconds:600});assert.match(lines.at(-1),new RegExp(D.TIDES[0].name));
 s.continuation.tides={};s.continuation.regulars={waiting:D.REGULARS[0].id};lines=E.returnStory(s,{seconds:600});assert.match(lines.at(-1),new RegExp(D.REGULARS[0].name));
});
test('v3.45 every story from old saves reads cleanly: no blanks, no unfilled names and no gendered pronouns',()=>{
 let seen=0;for(const pack of [V311,V316,F])for(const row of pack.states)for(const h of [0.1,3,9]){const {lines}=storyAfter(row.state,h);assert.ok(lines.length>=1&&lines.length<=4,row.name);for(const line of lines){assert.doesNotMatch(line,/undefined|NaN|null|\{(?!time\})/,row.name);assert.doesNotMatch(line,/她|他(?!们)/);}seen++;}
 assert.ok(seen>=90);for(const text of JSON.stringify(D.RETURN_STORY).match(/[^"]+/g))assert.doesNotMatch(text,/她|他(?!们)/);
});
test('v3.45 the briefing renders the story above the numbers and fills in the time',()=>{
 const app=require('fs').readFileSync(require('path').join(__dirname,'../v3/app.js'),'utf8');assert.match(app,/E\.returnStory\(state, report\)/);assert.match(app,/return-story[\s\S]*storyLines\.length \? "" : [\s\S]*return-meta[\s\S]*return-totals/,'the plain time line is only a fallback when there is no story');assert.match(app,/line\.replace\("\{time\}", duration\(report\.seconds\)\)/);
});

test('v3.46 late-game goals say what the player gets, in plain words, with no percentages',()=>{
 for(const p of D.HARBOR_PROJECTS){assert.ok(p.pitch&&p.pitch.length<=40,p.id);assert.doesNotMatch(p.pitch,/%|百分点|他(?!们)|她/);}
 const V323=require('./fixtures/v323-saves.json');let projectGoals=0;
 for(const pack of [V323,F])for(const row of pack.states){const s=E.sanitize(structuredClone(row.state),row.state.lastAt);E.advance(s,s.lastAt+600000);const g=E.nextGoal(s);
  if(/^建设.+第\d期$/.test(g.title)){projectGoals++;assert.match(g.detail,/^材料已经备齐。建好以后，/);assert.equal(g.label,'去建设这一期');}
  if(s.epilogue.ending)assert.doesNotMatch(g.detail,/%|百分点/,`${row.name}: ${g.title}`);}
 assert.ok(projectGoals>=1,'at least one old save offers a harbor project');
});
test('v3.46 the page folds finished harbor parts and the home page port extras instead of removing them',()=>{
 const app=require('fs').readFileSync(require('path').join(__dirname,'../v3/app.js'),'utf8');
 assert.match(app,/function homeMore\(\)[\s\S]*if \(!state\.epilogue\.ending \|\| !parts\) return parts;[\s\S]*details class="home-more" data-details-key="home-port-more"/);
 assert.match(app,/if \(ships\.complete && !w\) return `<details class="harbor-ships done-fold" id="harbor-ships"/);
 assert.match(app,/if \(t\.complete && !w && !a\) return `<details class="harbor-tides done-fold" id="harbor-tides"/);
 assert.match(app,/h\.earned\.length>=D\.RESIDENT_LINKS\.length&&!a\) return `<details class="panel resident-links done-fold" id="resident-links" tabindex="-1" data-details-key="resident-link-stories"/);
});

test('v3.47 port annals open only after the ending and are written in order, once each, for spendable cores only',()=>{
 assert.equal(E.annals(E.createState(0)),null);
 const s=shipSave('city');const a=E.annals(s);assert.equal(a.total,6);assert.equal(a.written,0);assert.equal(a.current.id,'lamp');
 const cores=s.cores,total=s.totalCores,rate=E.productionRate(s);
 assert.equal(E.claimAnnal(s,'stay'),false,'only the current volume');assert.equal(E.claimAnnal(s,'nope'),false);
 assert.ok(E.claimAnnal(s,'lamp'));assert.equal(E.claimAnnal(s,'lamp'),false,'once only');
 assert.equal(s.cores,cores+D.ANNALS[0].cores);assert.equal(s.totalCores,total,'annals never raise the production bonus');assert.equal(E.productionRate(s),rate);
 assert.match(s.journal[0].text,/第 1 卷「灯还亮着」/);
 const back=S.inspect(JSON.stringify(s),s.lastAt).state;assert.deepEqual(back.continuation.annals,{claimed:['lamp']});
 assert.equal(Object.hasOwn(shipSave('city').continuation,'annals'),false,'older saves gain no field on load');
});
test('v3.47 annal progress counts real play only; damaged or out-of-order records are trimmed, never invented',()=>{
 const s=shipSave('watch');const ships=E.annals(s).volumes.find(v=>v.id==='ships').goals.find(g=>g.kind==='ships');assert.equal(ships.value,0);
 assert.equal(E.annals(s).volumes.find(v=>v.id==='ships').ready,false);
 for(const [raw,want] of [[{claimed:['stay']},undefined],[{claimed:['lamp','tides']},['lamp']],[{claimed:'lamp'},undefined],[{claimed:['lamp','stay','x']},['lamp','stay']]]){
  const t=structuredClone(s);t.continuation.annals=raw;const c=E.sanitize(t,t.lastAt).continuation;assert.deepEqual(c.annals?.claimed,want);}
 const pre=E.createState(0);pre.continuation.annals={claimed:['lamp']};assert.equal(Object.hasOwn(E.sanitize(pre,0).continuation,'annals'),false);
 for(const v of D.ANNALS){assert.ok(v.goals.every(([k,n])=>D.ANNAL_GOALS[k]&&n>0),v.id);assert.doesNotMatch(v.text+v.title,/她|他(?!们)/);}
 assert.equal(D.ANNALS.reduce((n,v)=>n+v.cores,0),28);
});
test('v3.47 a claimable volume shows in the action center and the home rail renders the annals card',()=>{
 const s=shipSave('voyage');const row=E.actionCenter(s).ready.find(x=>x.key==='annals');assert.equal(row?.command,'annals-claim');assert.equal(row.id,'lamp');assert.equal(row.focus,'port-annals');
 E.claimAnnal(s,'lamp');E.claimAnnal(s,'stay');assert.equal(E.actionCenter(s).ready.some(x=>x.key==='annals'),false,'nothing to write until the next volume is earned');
 const app=require('fs').readFileSync(require('path').join(__dirname,'../v3/app.js'),'utf8');assert.match(app,/\$\{annalsCard\(\)\}\$\{driftCard\(\)\}<div class="journal">/);assert.match(app,/kind === "annals-claim"/);
});

test('v3.48 the harbor board hangs one drift commission after the ending; progress counts from when it was posted',()=>{
 assert.equal(E.drift(E.createState(0)),null);
 const s=shipSave('city');assert.equal(Object.hasOwn(s.continuation,'drift'),false,'older saves gain no field on load');assert.equal(E.drift(s),null);
 E.advance(s,s.lastAt+2000);const d=E.drift(s);assert.equal(d.serial,1);assert.equal(d.goals.length,2);assert.notEqual(d.goals[0].kind,d.goals[1].kind);
 assert.ok(d.goals.every(g=>g.value===0||g.kind==='dust'),'old progress never counts');assert.ok(D.DRIFT_NOTES.includes(d.note));
 const again=shipSave('city');E.advance(again,again.lastAt+2000);assert.deepEqual(again.continuation.drift,s.continuation.drift,'the same serial always draws the same commission');
 E.advance(s,s.lastAt+30*86400*1000);assert.equal(E.drift(s).serial,1,'a commission never expires or rotates by itself');
});
test('v3.48 a finished commission pays its cores once, leaves totalCores alone and posts the next one',()=>{
 const s=shipSave('watch');E.advance(s,s.lastAt+2000);
 s.continuation.drift.goals=[{kind:'deliveries',start:0,target:1},{kind:'dust',start:0,target:1}];const ready=E.drift(s);assert.ok(ready.ready);
 assert.equal(E.actionCenter(s).ready.find(x=>x.key==='drift')?.command,'drift-claim');
 const cores=s.cores,total=s.totalCores;assert.equal(E.claimDrift(s,ready.serial+1),false);assert.ok(E.claimDrift(s,ready.serial));assert.equal(E.claimDrift(s,ready.serial),false,'once only');
 assert.equal(s.cores,cores+ready.cores);assert.equal(s.totalCores,total);assert.match(s.journal[0].text,/漂流委托第 1 份完成/);
 const next=E.drift(s);assert.equal(next.serial,2);assert.equal(next.done,1);assert.ok(next.goals.every(g=>g.value===0||g.kind==='dust'),'the next one starts from now');
 assert.equal(E.actionCenter(s).ready.some(x=>x.key==='drift'),false);
});
test('v3.48 damaged drift records are dropped or clamped, never invented, and survive a reload unchanged',()=>{
 const s=shipSave('voyage');E.advance(s,s.lastAt+2000);const good=structuredClone(s.continuation.drift);
 assert.deepEqual(S.inspect(JSON.stringify(s),s.lastAt).state.continuation.drift,good);
 for(const bad of [null,'x',{...good,goals:[]},{...good,cores:9},{...good,serial:0},{...good,note:99},{...good,goals:[{kind:'nope',start:0,target:1}]},{...good,goals:[good.goals[0],good.goals[0]]}]){
  const t=structuredClone(s);t.continuation.drift=bad;assert.equal(Object.hasOwn(E.sanitize(t,t.lastAt).continuation,'drift'),false,JSON.stringify(bad));}
 const t=structuredClone(s);t.continuation.drift.goals[0].start=1e30;const c=E.sanitize(t,t.lastAt).continuation.drift;assert.ok(c.goals[0].start<=1e30&&E.drift({...t,continuation:{...t.continuation,drift:c}}).goals[0].value>=0);
 const pre=E.createState(0);pre.continuation.drift=good;assert.equal(Object.hasOwn(E.sanitize(pre,0).continuation,'drift'),false);
 for(const n of D.DRIFT_NOTES)assert.doesNotMatch(n,/她|他(?!们)/);
});

test('v3.49 jump kit: after the ending one ship type can ride into the next run for cores; the main story is untouched',()=>{
 const early=E.createState(0);assert.equal(E.jumpKeepOffer(early,'relay').available,false);
 assert.deepEqual(D.BUILDINGS.map(b=>D.JUMP_KEEP_CORES[b.id]),[3,5,8,12],'pricier ships cost more cores');
 const s=shipSave('city');s.cores=0;const gain=E.prestigeGain(s),relays=s.buildings.relay,total=s.totalCores;assert.ok(gain>=12&&relays>0);
 const o=E.jumpKeepOffer(s,'relay');assert.ok(o.available);assert.equal(o.keep,relays);assert.equal(o.cost,12);
 assert.equal(E.prestige(s,{keep:'nope'}),false,'an unknown kit never jumps');assert.equal(s.rebirths,shipSave('city').rebirths);
 assert.ok(E.prestige(s,{keep:'relay'}));assert.equal(s.buildings.relay,relays);assert.equal(s.buildings.forge,0);assert.equal(s.buildings.drone,1);
 assert.equal(s.cores,gain-12);assert.equal(s.totalCores,total+gain,'the bonus counts every core earned, spent or not');assert.match(s.journal[0].text,/花 12 星核带上了/);
 const poor=shipSave('watch');poor.cores=0;poor.buildings.forge=40;poor.run.dust=D.PRESTIGE_DUST;assert.equal(E.prestigeGain(poor),4);assert.match(E.jumpKeepOffer(poor,'forge').reason,/还差 4 星核/);assert.equal(E.prestige(poor,{keep:'forge'}),false,'not enough cores means no jump, not a silent plain jump');
 const plain=shipSave('voyage'),b=structuredClone(plain);assert.ok(E.prestige(plain));assert.ok(E.prestige(b,{}));assert.deepEqual(plain,b,'no kit is the same jump as before');
});
test('v3.49 the kit saves time but costs more cores than it wins back in the first ten minutes',()=>{
 const run=keep=>{const s=shipSave('city');s.cores=50;const c=s.cores+E.prestigeGain(s);assert.ok(E.prestige(s,keep?{keep}:{}));let first=0;
  for(let t=1;t<=600;t++){E.advance(s,s.lastAt+1000);if(t%15===0){const b=E.affordableBest(s);if(b)E.buy(s,b.id,10);if(!s.run.routeChosen)E.chooseRoute(s,'industry');}if(!first&&E.prestigeGain(s)>0)first=t;}
  return {first,net:s.cores+E.prestigeGain(s)-c};};
 const none=run(null);let last=none.first;
 for(const id of ['drone','sail','forge','relay']){const r=run(id);assert.ok(r.first<last,`${id} reaches the next jump sooner`);assert.ok(r.net<none.net,`${id} is not a free core farm`);last=r.first;}
});

test('v3.49.1 relay kit: the price grows with the fleet and stops at the cap, other ships keep a flat price',()=>{
 const s=shipSave('city');s.cores=100;const at=(id,n)=>{s.buildings[id]=n;const o=E.jumpKeepOffer(s,id);return [o.keep,o.cost];};
 for(const [n,keep,cost] of [[1,1,12],[40,40,12],[41,41,12],[42,42,13],[50,50,17],[80,80,32],[81,80,32],[10000,80,32]])assert.deepEqual(at('relay',n),[keep,cost],`${n} relays`);
 for(const [id,cost] of [['drone',3],['sail',5]])assert.deepEqual(at(id,120),[120,cost],id);
 s.buildings.relay=100;const gain=E.prestigeGain(s);assert.ok(E.prestige(s,{keep:'relay'}));assert.equal(s.buildings.relay,80);assert.equal(s.cores,100+gain-32);assert.match(s.journal[0].text,/花 32 星核带上了 80 艘/);
 const poor=shipSave('city');poor.cores=0;poor.run.dust=D.PRESTIGE_DUST;poor.buildings.relay=80;assert.match(E.jumpKeepOffer(poor,'relay').reason,/还差 28 星核/);assert.equal(E.prestige(poor,{keep:'relay'}),false);
});
test('v3.49.1 a large relay fleet never wins back its price, for any run length or core total',()=>{
 const run=(total,relays,seconds,keep)=>{const s=shipSave('city');s.cores=100;s.totalCores=total;s.run.dust=D.PRESTIGE_DUST;s.buildings.relay=relays;const c=s.cores+E.prestigeGain(s);assert.ok(E.prestige(s,keep?{keep}:{}));E.chooseRoute(s,'industry');
  const step=seconds>600?30:10;for(let t=step;t<=seconds;t+=step){E.advance(s,s.lastAt+step*1000);for(const r of D.RESEARCH)E.research(s,r.id);for(let i=0;i<20;i++){const b=E.affordableBest(s);if(!b||!E.buy(s,b.id,10)&&!E.buy(s,b.id,1))break;}}
  return s.cores+E.prestigeGain(s)-c;};
 for(const total of [28,1000,5000])for(const seconds of [60,600,3600]){const none=run(total,41,seconds,null);for(const relays of [41,50,60,70,80,120]){const net=run(total,relays,seconds,'relay');assert.ok(net<none,`${relays} relays, ${total} cores, ${seconds} s: ${net} < ${none}`);}}
});

test('v3.49.2 forge kit: the price grows by one core per ten ships past forty and stops at a hundred',()=>{
 const s=shipSave('city');s.cores=100;const at=n=>{s.buildings.forge=n;const o=E.jumpKeepOffer(s,'forge');return [o.keep,o.cost];};
 for(const [n,keep,cost] of [[1,1,8],[40,40,8],[49,49,8],[50,50,9],[99,99,13],[100,100,14],[101,100,14],[10000,100,14]])assert.deepEqual(at(n),[keep,cost],`${n} forges`);
 s.buildings.forge=120;const gain=E.prestigeGain(s);assert.ok(E.prestige(s,{keep:'forge'}));assert.equal(s.buildings.forge,100);assert.equal(s.cores,100+gain-14);
});
test('v3.49.2 a large forge fleet never wins back its price, for any run length or core total',()=>{
 const run=(total,forges,seconds,keep)=>{const s=shipSave('city');s.cores=100;s.totalCores=total;s.run.dust=D.PRESTIGE_DUST;s.buildings.forge=forges;const c=s.cores+E.prestigeGain(s);assert.ok(E.prestige(s,keep?{keep}:{}));E.chooseRoute(s,'industry');
  const step=seconds>3600?60:seconds>600?30:10;for(let t=step;t<=seconds;t+=step){E.advance(s,s.lastAt+step*1000);for(const r of D.RESEARCH)E.research(s,r.id);for(let i=0;i<20;i++){const b=E.affordableBest(s);if(!b||!E.buy(s,b.id,10)&&!E.buy(s,b.id,1))break;}}
  return s.cores+E.prestigeGain(s)-c;};
 for(const total of [28,1000,5000])for(const seconds of [60,600,1800,28800]){const none=run(total,50,seconds,null);for(const forges of [50,80,100,140]){const net=run(total,forges,seconds,'forge');assert.ok(net<none,`${forges} forges, ${total} cores, ${seconds} s: ${net} < ${none}`);}}
});

console.log(`v3 quality ok: ${checks} behavioral checks`);
