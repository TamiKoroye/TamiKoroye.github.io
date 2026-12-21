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
  const st=(n,g)=>{for(let i=0;i<n;i++){o.input.guard=g;E.step(1/60);s.phase='fight';}};
  ai.update=()=>{const i=o.input;for(const k in i)if(typeof i[k]==='boolean')i[k]=false;i.mx=i.mz=0;i.guard=true;i.strafe=true;i.faceYaw=Math.PI;};
  for(const de of ['earth','fire','water','air','unbent']){ w.bending.clear(); p.setElement(el,true); o.setElement(de,true); p.reset(0,-2.5,0); o.reset(0,2.5,Math.PI); p.target=o;o.target=p;s.locked=true;w.hitStopT=0;p.maxHp=p.hp=1000;o.maxHp=o.hp=100;o.guardCd=0;K.length=0;
    st(50); const h=o.hp; for(let n=0;n<3;n++){p.en=100;p.startTech(p.style.tech.hand,1,true);st(42);} R[de+' vs '+el]={lost:+(h-o.hp).toFixed(1),kinds:K.slice(0,8)}; }
  
  return R; },[el,ref]);
fs.writeFileSync(out,JSON.stringify(res,null,1)); await b.close(); srv.close(); console.log(el,JSON.stringify(res));
