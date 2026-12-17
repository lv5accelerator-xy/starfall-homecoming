'use strict';
// README 截图：node scripts/readme-capture.cjs . /tmp/shots，再用 convert x.png -quality 83 docs/readme/x.webp 转成 webp。
const fs=require('node:fs'),http=require('node:http'),path=require('node:path');
const root=path.resolve(process.argv[2]||'.'),out=path.resolve(process.argv[3]||'/tmp/readme-shots'),fixtureName=process.argv[4]||'city-v324-mature';
const E=require(root+'/v3/engine.js'),S=require(root+'/v3/storage.js');
const {chromium}=require(process.env.CODEX_PLAYWRIGHT_PATH);
const types={'.js':'text/javascript','.css':'text/css','.webp':'image/webp','.svg':'image/svg+xml','.html':'text/html','.woff2':'font/woff2','.mp3':'audio/mpeg'};
const server=http.createServer((req,res)=>{let f=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));if(fs.existsSync(f)&&fs.statSync(f).isDirectory())f+='/index.html';if(!f.startsWith(root+'/')||!fs.existsSync(f)){res.writeHead(404).end();return;}res.setHeader('Content-Type',types[path.extname(f)]||'application/octet-stream');res.end(fs.readFileSync(f));});
fs.mkdirSync(out,{recursive:true});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.CODEX_CHROMIUM_PATH});const url=`http://127.0.0.1:${server.address().port}/v3/`;
const context=await browser.newContext({viewport:{width:1280,height:900},deviceScaleFactor:1});await require(root+'/tests/helpers/isolate-browser.cjs')(context,url);
const raw=require(root+'/tests/fixtures/v324-saves.json').states.find(x=>x.name===fixtureName).state;const s=E.sanitize(structuredClone(raw),Date.now());s.lastAt=Date.now();
await context.addInitScript(({key,s,hk})=>{localStorage.setItem(key,JSON.stringify(s));localStorage.setItem(hk,JSON.stringify({off:true}));},{key:S.KEY,s,hk:'stellarOutpostIdle_v3_helper'});
const p=await context.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.goto(url);await p.locator('#next-goal-title').waitFor();
for(let i=0;i<4;i++){if(await p.locator('#dialog[open]').count())await p.locator('#dialog-close').click().catch(()=>p.evaluate(()=>document.querySelector('#dialog[open]')?.close()));}
await p.waitForLoadState('networkidle');
for(const page of (process.argv[5]||'home,voyage,residents').split(',')){const nav=p.locator(`#navigation [data-id="${page}"]`);if(await nav.count()&&!await nav.isDisabled())await nav.click();await p.evaluate(()=>scrollTo(0,0));
await p.evaluate(async()=>{await Promise.all([...document.images].map(i=>i.decode().catch(()=>{})));await document.fonts.ready;});await p.waitForTimeout(400);
await p.screenshot({path:`${out}/${page}-1280.png`,animations:'disabled'});console.log('shot',page);}
console.log('errors',JSON.stringify(errors));await browser.close();server.close();})().catch(e=>{console.error(e);process.exitCode=1;server.close();});
