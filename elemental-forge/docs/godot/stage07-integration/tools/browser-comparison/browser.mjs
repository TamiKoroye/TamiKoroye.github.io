// Runs every technique of one element in the browser game (local copy, no
// network) under the same set-up as tests/bending_probe.gd.
import http from 'http'; import fs from 'fs'; import path from 'path'; import {createRequire} from 'module';
const {chromium}=createRequire('/')('playwright');
const ROOT='/home/user/TamiKoroye.github.io/elemental-forge', [el,out,refs]=process.argv.slice(2);
const TY={'.html':'text/html','.js':'text/javascript','.json':'application/json','.css':'text/css','.wasm':'application/wasm','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg'};
const srv=http.createServer((q,r)=>{const f=path.join(ROOT,decodeURIComponent(q.url.split('?')[0]).replace(/\/$/,'/index.html'));fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);r.end();}else{r.writeHead(200,{'content-type':TY[path.extname(f)]||'application/octet-stream'});r.end(d);}});}).listen(0);
const port=srv.address().port;
const ref=JSON.parse(fs.readFileSync(refs));
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const pg=await b.newPage({viewport:{width:320,height:180}});
pg.on('pageerror',e=>console.log('PAGEERR',e.message));
await pg.goto(`http://127.0.0.1:${port}/`);
await pg.waitForFunction(()=>window.__EF&&window.__EF.LOAD.ok,null,{timeout:90000});
const res=await pg.evaluate(([el,ref])=>{
  const E=window.__EF,{player:p,opp:o,world:w,state:s,ai}=E; s.manual=true; s.phase='fight'; w.fighting=true; w.fx.level=0; w.audio.muted=true; s.opt&&(s.opt.sound=false);
  ai.update=()=>{const i=o.input;for(const k in i)if(typeof i[k]==='boolean')i[k]=false;i.mx=i.mz=0;};
  const real=E.controls.frame.bind(E.controls);
  const HIGH=['airFlip','airKick','bomb','iceDrop','skyHammer','barrage','barrageEnd','meteor0','meteor1','meteor2','meteor3','meteor4','flip','flipBack'];
  const R={}; const K=[]; const D=w.combat.damage.bind(w.combat); w.combat.damage=(t,dmg,dir,from,kind,...a)=>{const h=t.hp;const r=D(t,dmg,dir,from,kind,...a);if(t===o&&t.hp<h)K.push(kind+':'+(h-t.hp).toFixed(1)+'@'+(p.time).toFixed(2));return r;};
  for(const key in ref){ if(!key.startsWith(el+'.'))continue; const m=key.match(/^\w+\.(\w+)(?:\[(\d+)\])?$/); if(!m)continue;
    const d=ref[key].distance; w.bending.clear(); p.setElement(el,true); o.setElement('unbent',true); p.reset(0,-d/2,0); o.reset(0,d/2,Math.PI); p.target=o; o.target=p; p.style=p.style; s.phase='fight'; s.locked=true; s.phaseT=0; w.hitStopT=0;
    p.maxHp=p.hp=1000; o.maxHp=o.hp=1000;
    for(const k in p)if(/Cd2?$/.test(k)&&typeof p[k]==='number')p[k]=0; p.altN=0; p.lastAltEnd=-9; p.armour=null; p.barrageN=0;
    let t=p.style.tech[m[1]]; if(Array.isArray(t))t=t[+(m[2]||0)]; if(!t){R[key]=null;continue;}
    const st=(n)=>{for(let i=0;i<n;i++){E.step(1/60);s.phase='fight';}};
    st(4);
    if(HIGH.includes(m[1])){p.pos.y+=2.2;p.onGround=false;p.vel.y=1;}
    if(m[1]==='groundStab'){o.takeHit(1,{x:0,y:0,z:1,clone(){return this}},0,3);st(45);p.pos.z=o.pos.z-1.4;p.pos.x=o.pos.x;}
    let hp=o.hp,dmg=0,hits=0;const log=[];K.length=0; const t0=p.time; let ran=0;
    const one=()=>{E.step(1/60);s.phase='fight';if(o.hp<hp-1e-6){dmg+=hp-o.hp;hits++;log.push([+(p.time-t0).toFixed(2),+(hp-o.hp).toFixed(1),+Math.hypot(o.pos.x-p.pos.x,o.pos.z-p.pos.z).toFixed(1),+o.pos.y.toFixed(1),o.action||""]);}hp=o.hp;};
    try{ p.startTech(t,1,true); while(p.action==='tech'&&ran<300){one();ran++;} const took=p.time-t0; for(let i=0;i<(el==='unbent'?48:192);i++)one(); R[key]={damage:+dmg.toFixed(1),hits,log,kinds:K.map(x=>{const[a,b]=x.split('@');return a+'@'+(b-t0).toFixed(2)}),seconds:+took.toFixed(2)}; }catch(e){R[key]={error:e.message};}
  } return R; },[el,ref]);
fs.writeFileSync(out,JSON.stringify(res,null,1)); await b.close(); srv.close(); console.log(el,Object.keys(res).length);
