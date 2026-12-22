// Plays the real game in headless Chromium with mouse, touch and keyboard. Run: npm run play
// Needs Playwright with Chromium available (not a project dependency). Screenshots go to test/shots/.
// Software rendering is slow here, so this never judges frame rate: that needs a real iPad.
const { chromium } = require('playwright')
const S = require('path').join(__dirname, 'shots')
let fails=0
const ok=(n,c,x='')=>{if(!c)fails++;console.log(c?'ok  ':'FAIL',n,x)}
;(async()=>{
const server = await (await import('vite')).createServer({ server: { port: 5198 }, logLevel: 'error' }); await server.listen()
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const open=async(o)=>{const p=await(await b.newContext(o)).newPage();p.on('console',m=>m.type()==='error'&&ok('console error',false,m.text()));p.on('pageerror',e=>ok('page error',false,e.message));await p.goto('http://localhost:5198');await p.waitForFunction(()=>window.game);await p.waitForTimeout(1200);return p}
const scr=(p,x,y,z)=>p.evaluate(([x,y,z])=>game.stage.project({x,y,z}),[x,y,z]);
const get=(p,x,y,z)=>p.evaluate(([x,y,z])=>game.world.get(x,y,z),[x,y,z]);
const surf=(p,x,z)=>p.evaluate(([x,z])=>game.world.surface(x,z),[x,z]);
const wait=(p)=>p.waitForTimeout(900);
await Promise.all([(async()=>{ // mouse
 const p=await open({viewport:{width:1180,height:820}});
 for(let q=0;q<4;q++){const x=[11,15,8,15][q],z=[11,11,15,8][q];const y=await surf(p,x,z);
  await p.click(`#blocks button:nth-child(${9+q})`);
  const s=await scr(p,x+.5,y+1,z+.5);await p.mouse.click(s.x,s.y);
  ok(`mouse place, rotation ${q}`,await get(p,x,y+1,z)===9+q);
  await p.click('#turn');await wait(p)}
 await p.click('#dig');let y=await surf(p,11,11);let s=await scr(p,11.5,y+1,11.5);await p.mouse.click(s.x,s.y);
 ok('dig',await get(p,11,y,11)===0);
 y=await surf(p,12,12);s=await scr(p,12.5,y+1,12.5);await p.mouse.click(s.x,s.y,{button:'right'});ok('right-click digs',await get(p,12,y,12)===0);
 const sum=()=>p.evaluate(()=>game.world.cells.reduce((a,c)=>a+c,0));let c0=await sum();
 let a=await scr(p,10,6,10);await p.mouse.move(600,400);await p.mouse.down();await p.mouse.move(700,450,{steps:6});await p.mouse.up();let d=await scr(p,10,6,10);
 ok('drag pans 1:1, no edit',Math.abs(d.x-a.x-100)<2&&Math.abs(d.y-a.y-50)<2&&await sum()===c0,JSON.stringify([d.x-a.x,d.y-a.y]));
 const u=()=>p.evaluate(()=>{const r=game.stage.ray(500,400);const t=(6-r.origin.y)/r.direction.y;return[r.origin.x+r.direction.x*t,r.origin.z+r.direction.z*t]});
 let g=await u();await p.mouse.move(500,400);await p.mouse.wheel(0,-300);await p.waitForTimeout(300);let h=await u();
 ok('wheel zoom keeps cursor point',Math.hypot(g[0]-h[0],g[1]-h[1])<.4,JSON.stringify([g,h]));
 await p.mouse.move(600,380);await p.waitForTimeout(500);await p.screenshot({path:S+'/zoomed.png'});
 for(let i=0;i<7;i++)await p.click('#out');
 for(let i=0;i<7;i++)await p.click('#down');await wait(p);
 ok('layers down 7',await p.evaluate(()=>game.world.cut)===4,'cut '+await p.evaluate(()=>game.world.cut)+' highest '+await p.evaluate(()=>game.world.highest()));
 s=await scr(p,12.5,5,12.5);await p.mouse.click(s.x,s.y);ok('dig underground',await get(p,12,4,12)===0);
 await p.waitForTimeout(800);await p.screenshot({path:S+'/cut.png'});
 c0=await sum();await p.mouse.click(1000,60);ok('tapping the empty table does nothing',await sum()===c0);
 const heavy=await p.evaluate(()=>{const{world:w,stage:s}=game;w.setCut(99);const normal=(s.rebuild(),s.stats.blocks);
  for(let i=0;i<w.cells.length;i++)w.cells[i]=(i%24+((i/24|0)%24)+(i/576|0))%2?4:0;const t=performance.now();for(let i=0;i<10;i++)s.rebuild();return{normal,blocks:s.stats.blocks,ms:(performance.now()-t)/10}});
 await p.waitForTimeout(1500);Object.assign(heavy,await p.evaluate(()=>{const{calls,triangles}=game.stage.stats;return{calls,triangles}}));
 ok('worst-case world (3D checkerboard) stays in budget',heavy.ms<16&&heavy.calls<12&&heavy.triangles<2e6,JSON.stringify(heavy));
})(),(async()=>{ // touch, ipad portrait
 const p=await open({viewport:{width:820,height:1180},hasTouch:true,isMobile:true,deviceScaleFactor:1});
 const c=await p.context().newCDPSession(p);const T=(type,pts)=>c.send('Input.dispatchTouchEvent',{type,touchPoints:pts.map(([x,y],id)=>({x,y,id}))});
 const y=await surf(p,11,11);let s=await scr(p,11.5,y+1,11.5);
 await T('touchStart',[[s.x,s.y]]);await T('touchMove',[[s.x+7,s.y+5]]);await T('touchEnd',[]);
 ok('wobbly tap places at first touch',await get(p,11,y+1,11)===1);
 const st=()=>p.evaluate(()=>[game.stage.ppu,game.world.cells.reduce((a,c)=>a+c,0)]);const a=await st();
 await T('touchStart',[[300,500]]);await T('touchStart',[[300,500],[500,500]]);for(let i=1;i<=5;i++)await T('touchMove',[[300-20*i,500],[500+20*i,500]]);await T('touchEnd',[]);
 const d=await st();ok('pinch doubles zoom, no edit',Math.abs(d[0]/a[0]-2)<.05&&a[1]===d[1],a+' -> '+d);
 const sizes=await p.$$eval('button',bs=>bs.map(b=>b.getBoundingClientRect().width));ok('targets >=50px',Math.min(...sizes)>=50,Math.min(...sizes));
 await p.waitForTimeout(500);await p.screenshot({path:S+'/touch.png'});
})(),(async()=>{ // keyboard only
 const p=await open({viewport:{width:1180,height:820},reducedMotion:'reduce'});const k=async(...a)=>{for(const x of a)await p.keyboard.press(x)};
 await k('ArrowUp');const y=await surf(p,12,12);await k('8','Space','Space');
 ok('keyboard stacks two',await get(p,12,y+1,12)===8&&await get(p,12,y+2,12)===8);
 await k('ArrowRight');const y2=await surf(p,13,12);await k('.','Space');ok('arrow + next block',await get(p,13,y2+1,12)===9);
 await k('x');ok('x digs',await get(p,13,y2+1,12)===0);
 const w0=await scr(p,13.5,7,12.5),wr=await scr(p,14.5,7,12.5);await k('e');const r0=await scr(p,13.5,7,12.5);
 await k('ArrowRight','4','Space');
 const ch=await p.evaluate(()=>{const o=[];for(let x=11;x<16;x++)for(let z=10;z<15;z++){const y=game.world.surface(x,z);if(game.world.get(x,y,z)===4)o.push([x,z])}return o});
 const r1=ch[0]&&await scr(p,ch[0][0]+.5,7,ch[0][1]+.5);ok('arrows follow the screen after turning',r1&&Math.sign(r1.x-r0.x)===Math.sign(wr.x-w0.x)&&Math.sign(r1.y-r0.y)===Math.sign(wr.y-w0.y),JSON.stringify(ch));
 for(let i=0;i<14;i++)await k('ArrowLeft');await p.waitForTimeout(300);await p.screenshot({path:S+'/keys.png'});
 await k('PageDown','PageDown');ok('page down hides layers',await p.evaluate(()=>game.world.cut<game.world.highest()));
 await k('Tab');await k('Enter');ok('tab reaches buttons',await p.evaluate(()=>document.activeElement.id==='in'));
})()]);
await b.close();await server.close();console.log(fails?fails+' FAILED':'all passed');process.exit(fails?1:0)})()
