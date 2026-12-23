// Plays the real game in headless Chromium with mouse, touch and keyboard. Run: npm run play
// Needs Playwright with Chromium available (not a project dependency). Screenshots go to test/shots/.
// Software rendering is slow here, so this never judges frame rate: that needs a real iPad.
const { chromium } = require('playwright')
const S = require('path').join(__dirname, 'shots')
let fails=0
const ok=(n,c,x='')=>{if(!c)fails++;console.log(c?'ok  ':'FAIL',n,x)}
;(async()=>{
const server = await (await import('vite')).createServer({ server: { port: +(process.env.PORT ?? 5198 + Number(process.argv[2] ?? 0)) }, logLevel: 'error' }); await server.listen()
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const open=async(o)=>{const p=await(await b.newContext(o)).newPage();let loads=0;p.on('framenavigated',()=>{if(++loads>(o.keepPicker?2:1))console.log('NOTE page loaded',loads,'times')});p.on('console',m=>m.type()==='error'&&ok('console error',false,m.text()));p.on('pageerror',e=>ok('page error',false,e.message));await p.goto('http://localhost:'+server.config.server.port);await p.waitForFunction(()=>window.game);await p.evaluate(()=>game.sharp(false));if(o.keepPicker)return p;await p.evaluate(()=>game.plain());await p.waitForTimeout(1200);return p}
const scr=(p,x,y,z)=>p.evaluate(([x,y,z])=>game.stage.project({x,y,z}),[x,y,z]);
const state=(p)=>p.evaluate(()=>JSON.stringify({screen:document.body.dataset.screen,reveal:document.querySelector('#reveal').className,creatures:game.finds().creatures,items:game.finds().items,herd:game.herd.all.length}));
// Tests run at low resolution; pictures are taken at full.
const shot=async(p,name)=>{await p.evaluate(()=>game.sharp(true));await p.waitForTimeout(700);await p.screenshot({path:`${S}/${name}.png`});await p.evaluate(()=>game.sharp(false))}
const get=(p,x,y,z)=>p.evaluate(([x,y,z])=>game.world.get(x,y,z),[x,y,z]);
// A column whose whole top face is in plain sight, not just grazing past a treetop.
const clear=(p,n)=>p.evaluate((n)=>{const{world:w,stage:g}=game;for(let i=n*29;i<n*29+400;i++){const x=6+(i*7)%13,z=6+Math.floor(i/13)%13,y=w.surface(x,z);
 if([[.2,.2],[.8,.2],[.2,.8],[.8,.8],[.5,.5]].every(([a,b])=>{const q=g.project({x:x+a,y:y+1,z:z+b});if(document.elementFromPoint(q.x,q.y)?.id!=='world')return false;const r=g.ray(q.x,q.y),h=w.raycast(r.origin,r.direction);return h&&h.ny===1&&h.x===x&&h.z===z}))return{x,y,z}}throw Error('no clear spot')},n);
const surf=(p,x,z)=>p.evaluate(([x,z])=>game.world.surface(x,z),[x,z]);
const wait=(p)=>p.waitForFunction(()=>game.stage.yaw===game.stage.yawGoal);
const runs=[async()=>{ // mouse
 const p=await open({viewport:{width:1180,height:820}});
 for(let q=0;q<4;q++){const{x,y,z}=await clear(p,q*5);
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
 await p.mouse.move(600,380);await p.waitForTimeout(500);await shot(p,'zoomed');
 for(let i=0;i<7;i++)await p.click('#out');
 ok('layers start hidden',await p.isHidden('#layers'));await p.click('#peel');
 for(let i=0;i<7;i++)await p.click('#down');await wait(p);
 ok('layers down 7',await p.evaluate(()=>game.world.cut)===4,'cut '+await p.evaluate(()=>game.world.cut)+' highest '+await p.evaluate(()=>game.world.highest()));
 await p.evaluate(()=>{game.world.set(12,4,12,2);game.stage.rebuild()});await shot(p,'cut');
 s=await scr(p,12.5,5,12.5);await p.mouse.click(s.x,s.y);ok('dig underground',await get(p,12,4,12)===0);
 await p.click('#peel');ok('putting layers away shows everything',await p.evaluate(()=>game.world.cut)===15);
 c0=await sum();await p.mouse.click(1000,60);ok('tapping the empty table does nothing',await sum()===c0);
 const heavy=await p.evaluate(()=>{const{world:w,stage:s}=game;w.setCut(99);const normal=(s.rebuild(),s.stats.blocks);
  for(let i=0;i<w.cells.length;i++)w.cells[i]=(i%24+((i/24|0)%24)+(i/576|0))%2?4:0;const t=performance.now();for(let i=0;i<10;i++)s.rebuild();return{normal,blocks:s.stats.blocks,ms:(performance.now()-t)/10}});
 await p.waitForTimeout(1500);Object.assign(heavy,await p.evaluate(()=>{const{calls,triangles}=game.stage.stats;return{calls,triangles}}));
 ok('worst-case world (3D checkerboard) stays in budget',heavy.ms<16&&heavy.calls<12&&heavy.triangles<2e6,JSON.stringify(heavy));
},async()=>{ // touch, ipad portrait
 const p=await open({viewport:{width:820,height:1180},hasTouch:true,isMobile:true,deviceScaleFactor:1});
 const c=await p.context().newCDPSession(p);const T=(type,pts)=>c.send('Input.dispatchTouchEvent',{type,touchPoints:pts.map(([x,y],id)=>({x,y,id}))});
 const y=await surf(p,11,11);let s=await scr(p,11.5,y+1,11.5);
 await T('touchStart',[[s.x,s.y]]);await T('touchMove',[[s.x+7,s.y+5]]);await T('touchEnd',[]);
 ok('wobbly tap places at first touch',await get(p,11,y+1,11)===1);
 const st=()=>p.evaluate(()=>[game.stage.ppu,game.world.cells.reduce((a,c)=>a+c,0)]);const a=await st();
 // Touch times are given, because a slow machine would otherwise decide how far apart the fingers land.
 const pinch=async(apart)=>{const t=Date.now()/1000,E=(type,pts,at)=>c.send('Input.dispatchTouchEvent',{type,timestamp:t+at,touchPoints:pts.map(([x,y],id)=>({x,y,id}))});
  await E('touchStart',[[300,500]],0);await E('touchStart',[[300,500],[500,500]],apart);for(let i=1;i<=5;i++)await E('touchMove',[[300-20*i,500],[500+20*i,500]],apart+i*.02);await E('touchEnd',[],apart+.2)};
 await pinch(.1);const d=await st();ok('pinch doubles zoom, no edit',Math.abs(d[0]/a[0]-2)<.05&&a[1]===d[1],a+' -> '+d);
 await p.evaluate(()=>game.stage.home());const a2=await st();await pinch(.6);const d2=await st();ok('a late second finger still zooms, no edit',d2[0]/a2[0]>1.7&&a2[1]===d2[1],a2+' -> '+d2);
 const sizes=await p.$$eval('.panel button',bs=>bs.map(b=>b.getBoundingClientRect()).filter(r=>r.width).map(r=>Math.min(r.width,r.height)));ok('targets >=50px',Math.min(...sizes)>=50,Math.min(...sizes));
 await p.waitForTimeout(500);await shot(p,'touch');
},async()=>{ // keyboard only
 const p=await open({viewport:{width:1180,height:820},reducedMotion:'reduce'});const k=async(...a)=>{for(const x of a)await p.keyboard.press(x)};
 await k('ArrowUp');const y=await surf(p,12,12);await k('8','Space','Space');
 ok('keyboard stacks two',await get(p,12,y+1,12)===8&&await get(p,12,y+2,12)===8);
 await k('ArrowRight');const y2=await surf(p,13,12);await k('.','Space');ok('arrow + next block',await get(p,13,y2+1,12)===9);
 await k('x');ok('x digs',await get(p,13,y2+1,12)===0);
 const w0=await scr(p,13.5,7,12.5),wr=await scr(p,14.5,7,12.5);await k('e');const r0=await scr(p,13.5,7,12.5);
 await k('ArrowRight','4','Space');
 const ch=await p.evaluate(()=>{const o=[];for(let x=11;x<16;x++)for(let z=10;z<15;z++){const y=game.world.surface(x,z);if(game.world.get(x,y,z)===4)o.push([x,z])}return o});
 const r1=ch[0]&&await scr(p,ch[0][0]+.5,7,ch[0][1]+.5);ok('arrows follow the screen after turning',r1&&Math.sign(r1.x-r0.x)===Math.sign(wr.x-w0.x)&&Math.sign(r1.y-r0.y)===Math.sign(wr.y-w0.y),JSON.stringify(ch));
 for(let i=0;i<14;i++)await k('ArrowLeft');await p.waitForTimeout(300);await shot(p,'keys');
 await k('PageDown','PageDown');ok('page down hides layers',await p.evaluate(()=>game.world.cut<game.world.highest()));
 await k('l');await k('Tab');await k('Enter');ok('tab reaches buttons',await p.evaluate(()=>document.activeElement.id==='in'));
},async()=>{ // the whole treasure loop, from a brand-new world to coming back tomorrow
 const p=await open({viewport:{width:1180,height:820},keepPicker:true});
 await p.waitForTimeout(400);await shot(p,'picker-new');await p.click('#picker button:nth-child(2)');await shot(p,'shelf-new');await p.click('#fresh button:nth-child(1)');await p.waitForTimeout(600);
 ok('14 finds buried',await p.evaluate(()=>game.world.cells.reduce((n,b)=>n+(b===30||b===31),0))===14);
 await p.click('#dig');
 const shown=()=>p.evaluate(()=>{const w=game.world;for(let y=0;y<16;y++)for(let z=0;z<24;z++)for(let x=0;x<24;x++)if([30,31].includes(w.shown(x,y,z)))return{x,y,z,b:w.get(x,y,z)};return null});
 // Finds a spot whose top face really is what the mouse would hit, then digs like a child: near where they last dug.
 const target=(n)=>p.evaluate((n)=>{const{world:w,stage:s}=game;for(let i=n;i<n+400;i++){const x=5+(i*3)%14,z=5+Math.floor(i/14)%14,y=w.surface(x,z);if(![1,2,3,4,32,35].includes(w.get(x,y,z)))continue;const q=s.project({x:x+.5,y:y+1,z:z+.5});if(q.x<140||q.x>1040||q.y<120||q.y>620)continue;const r=s.ray(q.x,q.y),h=w.raycast(r.origin,r.direction);if(h&&h.x===x&&h.y===y&&h.z===z)return q}},n);
 let digs=0,f;while(!(f=await shown())&&digs<20){const q=await target(digs*3);await p.mouse.click(q.x,q.y);digs++}
 ok('a find within a few digs',!!f&&digs<=9,digs+' digs');
 await p.waitForTimeout(500);await shot(p,'spotted');
 const vis=await p.evaluate(f=>game.inView(f)?game.stage.project({x:f.x+.5,y:f.y+.5,z:f.z+.5}):null,f);
 ok('the find can be seen and tapped',!!vis);
 // Make it an egg so this run always covers hatching.
 await p.evaluate(f=>{game.world.set(f.x,f.y,f.z,30);game.stage.rebuild()},f);
 await p.mouse.click(vis.x,vis.y);await p.waitForTimeout(700);await shot(p,'egg');
 for(let i=0;i<3;i++){await p.mouse.click(590,430);await p.waitForTimeout(120)}
 ok('three taps hatch it',(await p.evaluate(()=>game.finds().creatures.length))===1,await state(p)+JSON.stringify([f,vis]));await p.waitForTimeout(1500);await shot(p,'hatched');
 await p.mouse.click(590,430);await p.waitForTimeout(500);ok('it joins the world',await p.evaluate(()=>game.herd.all.length===1&&document.body.dataset.screen==='world'));
 await p.click('#book');await p.waitForTimeout(300);ok('book shows 1 of 12',await p.$$eval('#pages button:not(.unknown)',b=>b.length)===1);
 await p.click('#pages button:not(.unknown)');ok('storing it takes it out',await p.evaluate(()=>game.herd.all.length)===0);
 await p.click('#pages button:not(.unknown)');ok('and it can go back in',await p.evaluate(()=>game.herd.all.length)===1);await p.click('#shut');
 // a chest
 const c=await p.evaluate(()=>{const{world:w,stage:g,herd:h}=game;h.all[0].next=1e12;for(let i=0;i<196;i++){const x=5+i%14,z=5+Math.floor(i/14),y=w.surface(x,z)+1;
  if(Math.abs(h.all[0].at.x-x)+Math.abs(h.all[0].at.z-z)<5)continue;w.set(x,y,z,31);if(game.inView({x,y,z})){g.rebuild();return g.project({x:x+.5,y:y+.5,z:z+.5})}w.set(x,y,z,0)}});
 await p.mouse.click(c.x,c.y);await p.waitForTimeout(500);await shot(p,'chest');for(let i=0;i<3;i++){await p.keyboard.press('Space');await p.waitForTimeout(80)}
 await p.waitForTimeout(1500);await shot(p,'prize');await p.keyboard.press('Enter');await p.waitForTimeout(300);
 ok('chest prize is in the tray and picked',await p.evaluate(()=>game.finds().items.length===1)&&await p.$$eval('#blocks button[aria-pressed=true]',b=>b.length)===1);
 const before=await p.evaluate(()=>[...game.world.cells].join());await p.click('#home');await shot(p,'shelf');
 await p.reload();await p.waitForFunction(()=>window.game);await p.evaluate(()=>game.sharp(false));await p.waitForTimeout(500);await shot(p,'picker');await p.click('#picker button:nth-child(2)');await p.click('#kept button');await p.waitForTimeout(300);
 ok('everything is still there after reloading',before===await p.evaluate(()=>[...game.world.cells].join())&&await p.evaluate(()=>game.herd.all.length===1&&game.finds().items.length===1));
 await p.click('#home');await p.click('#fresh button:nth-child(2)');await p.waitForTimeout(300);ok('a new world brings a friend along',await p.evaluate(()=>game.herd.all.length)===1);
 await p.click('#home');ok('just looking at a world does not fill the shelf',await p.$$eval('#kept button',b=>b.length)===1);
 await p.click('#fresh button:nth-child(3)');await p.click('#blocks button:nth-child(9)');{const q=await target(40);await p.mouse.click(q.x,q.y)}await p.click('#home');ok('building in it keeps both worlds',await p.$$eval('#kept button',b=>b.length)===2);
 await p.click('#back');await p.click('#picker button:nth-child(1)');ok('another child has their own shelf',await p.$$eval('#kept button',b=>b.length)===0&&await p.evaluate(()=>game.finds().creatures.length)===0);
},async()=>{ // houses
 const p=await open({viewport:{width:1180,height:820}});const y=(await surf(p,12,12))+1;
 const tapTop=async(x,y,z)=>{const s=await scr(p,x+.5,y,z+.5);await p.mouse.click(s.x,s.y)};
 await p.click('#tabs button:nth-child(2)');await p.click('#blocks [aria-label=Door]');await tapTop(12,y,14);ok('door placed',await get(p,12,y,14)===14);
 const m=()=>p.evaluate(([y])=>game.world.metaAt({x:12,y,z:14}),[y]);
 let s=await scr(p,12.5,y+.45,15);await p.mouse.click(s.x,s.y);ok('tapping a door opens it',(await m()&4)===4&&await get(p,12,y,15)===0);
 await p.mouse.click(s.x,s.y);ok('and closes it',(await m()&4)===0);await p.mouse.click(s.x,s.y);
 await p.click('#blocks [aria-label=Bed]');await tapTop(15,y,9);const t0=await p.evaluate(y=>game.world.metaAt({x:15,y,z:9})&3,y);await tapTop(15,y+1,9);ok('tapping its top turns a bed',(await p.evaluate(y=>game.world.metaAt({x:15,y,z:9})&3,y))===(t0+1)%4);
 const turnOf=(x,z)=>p.evaluate(([x,y,z])=>game.world.metaAt({x,y,z})&3,[x,y,z]);
 ok('the turn button is there for a bed',await p.isVisible('#spin'));const b0=await turnOf(15,9);await p.click('#spin');ok('and turns the one just placed',await turnOf(15,9)===(b0+1)%4);await p.click('#undo');ok('undo turns it back',await turnOf(15,9)===b0);
 await p.click('#blocks [aria-label=Bed]');await p.click('#spin');await tapTop(11,y,9);ok('the next one keeps the direction shown',await turnOf(11,9)===(b0+1)%4,b0+' '+await turnOf(11,9));
 await p.evaluate(y=>{game.world.place({x:12,y,z:9},8);game.stage.rebuild()},y);await p.click('#blocks [aria-label=Window]');await shot(p,'spin');await tapTop(12,y,10);ok('a window lines up with a side wall',await turnOf(12,10)%2===1);
 await p.keyboard.press('f');ok('F turns it too',await turnOf(12,10)%2===0);await p.keyboard.press('f');
 await p.click('#blocks [aria-label=Roof]');ok('no turn button for a lamp',(await p.click('#blocks [aria-label=Lamp]'),await p.isHidden('#spin')));
 await p.evaluate(y=>{const{world:w,herd:h,stage:g}=game;const P=(x,dy,z,b,t=0)=>w.place({x,y:y+dy,z},b,t);
  for(let x=9;x<14;x++)for(let z=11;z<15;z++){if(x===12&&z===14)continue;if(x===9||x===13||z===11||z===14){P(x,0,z,x===10&&z===14?15:8,0);}}
  for(let x=9;x<14;x++){P(x,1,14,13,0);P(x,1,11,13,2);P(x,1,12,8);P(x,1,13,8)}
  for(let x=8;x<17;x++)if(x!==12)P(x,0,17,16);[[15,13,17],[16,13,19],[16,12,20,1],[8,16,18],[14,16,18],[15,11,25],[7,12,27],[7,14,29],[6,11,22],[6,13,23],[6,15,28],[16,15,26]].forEach(([x,z,b,t])=>P(x,0,z,b,t||0));
  for(let k=0;k<12;k++)h.add(k,performance.now(),{x:7+k,y:h.top(7+k,k%2?18:19),z:k%2?18:19});g.rebuild();g.zoom(1.5,590,400)},y);
 await p.waitForTimeout(700);await shot(p,'house');
 await p.waitForTimeout(6000);const herd=await p.evaluate(()=>{const now=performance.now();return game.herd.all.map(c=>({ok:c.length>0||game.world.standable(c.at.x,c.at.y,c.at.z),x:c.at.x,z:c.at.z,k:c.kind}))});
 ok('creatures wander and never stand in walls',herd.length===12&&herd.every(c=>c.ok)&&herd.some(c=>c.x!==7+c.k));
 const st=await p.evaluate(()=>{for(let x=0;x<24;x++)for(let z=0;z<24;z++){const y=game.world.surface(x,z)+1;game.world.place({x,y,z},[18,21,17,28][(x+z)%4])}game.stage.rebuild();return new Promise(r=>setTimeout(()=>r(game.stage.stats),900))});
 ok('a world covered in furniture stays in budget',st.calls<60&&st.triangles<3e6,JSON.stringify(st));
},async()=>{ // book and picker on a phone
 const p=await open({viewport:{width:390,height:844},hasTouch:true,isMobile:true});await p.evaluate(()=>{game.finds().creatures.push(0,1,2,3,6,7,10,11);[0,6,10].forEach(k=>game.herd.add(k,0))});
 await p.click('#tabs button:nth-child(2)');await p.waitForTimeout(300);await shot(p,'phone');await p.click('#book');await p.waitForTimeout(300);await shot(p,'phone-book');await p.click('#shut');await p.click('#sky');await p.waitForTimeout(100);await p.click('#home');await shot(p,'phone-shelf');await p.click('#back');await p.waitForTimeout(300);await shot(p,'phone-picker');
 ok('nothing is cut off on a phone',await p.evaluate(()=>[...document.querySelectorAll('#picker button')].every(b=>{const r=b.getBoundingClientRect();return r.left>=0&&r.right<=390&&r.top>=0&&r.bottom<=844})));
},async()=>{ // two children, undo, surprise buildings
 const p=await open({viewport:{width:1180,height:820},hasTouch:true});const c=await p.context().newCDPSession(p);
 const T=(type,pts)=>c.send('Input.dispatchTouchEvent',{type,touchPoints:pts.map(([x,y,id])=>({x,y,id}))});const sum=()=>p.evaluate(()=>[...game.world.cells].join());
 const start=await sum(),a=await clear(p,0),b=await clear(p,6);const A=await scr(p,a.x+.5,a.y+1,a.z+.5),B=await scr(p,b.x+.5,b.y+1,b.z+.5);
 await T('touchStart',[[A.x,A.y,1]]);await T('touchStart',[[A.x,A.y,1],[B.x,B.y,2]]);await T('touchEnd',[[B.x,B.y,2]]);await T('touchEnd',[]);
 ok('two children can tap at the same moment',await get(p,a.x,a.y+1,a.z)===1&&await get(p,b.x,b.y+1,b.z)===1&&(a.x!==b.x||a.z!==b.z));
 await T('touchStart',[[300,300,1]]);for(let i=1;i<5;i++)await T('touchMove',[[300+i*12,300,1]]);const d=await clear(p,20),D=await scr(p,d.x+.5,d.y+1,d.z+.5);await p.waitForTimeout(300);
 await T('touchStart',[[348,300,1],[D.x,D.y,2]]);await T('touchEnd',[[348,300,1]]);await T('touchEnd',[]);ok('one can build while the other drags',await get(p,d.x,d.y+1,d.z)===1);
 for(let i=0;i<3;i++)await p.click('#undo');ok('undo takes back all three',await sum()===start);ok('undo then has nothing left',await p.getAttribute('#undo','aria-disabled')==='true');
 await p.click('#tabs button:nth-child(2)');await p.click('#blocks [aria-label="Surprise building"]');const e=await clear(p,2);const E=await scr(p,e.x+.5,e.y+1,e.z+.5);await p.mouse.click(E.x,E.y);
 const n=await p.evaluate(()=>game.world.meta.reduce((s,m)=>s+(m&8?1:0),0));ok('one tap builds a building',n>10,n+' pieces');await p.waitForTimeout(1500);await shot(p,'surprise');
 await p.click('#undo');ok('and one undo takes it away',await sum()===start);
},async()=>{ // four kinds of world, and night
 const p=await open({viewport:{width:1180,height:820},keepPicker:true});await p.click('#picker button:nth-child(3)');
 for(const[i,name]of['meadow','snow','volcano','ocean'].entries()){await p.click(`#fresh button:nth-child(${i+1})`);await p.waitForTimeout(200);await shot(p,'land-'+name);
  if(i<3)await p.click('#home')}
 await p.click('#home');await p.click('#fresh button:nth-child(2)');await p.waitForTimeout(200);await p.evaluate(()=>{game.sharp(true);game.stage.zoom(2)});{const q=await clear(p,30);const r=await scr(p,q.x+.5,q.y+1,q.z+.5);await p.mouse.move(r.x,r.y);await p.waitForTimeout(500);await p.screenshot({path:'test/shots/ring.png',clip:{x:Math.max(0,r.x-220),y:Math.max(0,r.y-170),width:440,height:340}});await p.evaluate(()=>game.sharp(false))}
 await p.click('#home');await p.click('#fresh button:nth-child(1)');
 const y=await p.evaluate(()=>{game.plain();const{world:w,herd:h,stage:g}=game,y=w.surface(12,12)+1,P=(x,z,b,t=0,dy=0)=>w.place({x,y:y+dy,z},b,t);
  P(10,14,21,0);P(12,14,21,0);P(14,14,21,0);P(11,11,17);P(14,11,17);P(16,13,20,0);P(8,13,29);for(let x=8;x<12;x++)P(x,8,x===9?15:8);
  [[0,10,16],[10,12,17],[6,14,16],[7,16,16],[3,8,17]].forEach(([k,x,z])=>h.add(k,performance.now(),{x,y:h.top(x,z),z}));g.rebuild();g.zoom(1.7,590,400);return y});
 await p.click('#sky');await p.waitForFunction(()=>game.herd.all.every(c=>c.asleep)&&game.stage.dark===1,null,{timeout:30000});
 ok('at night they find the beds',await p.evaluate(y=>game.herd.all.filter(c=>c.at.y===y+1&&c.at.z===14).length,y)===3);await shot(p,'night');
 await p.click('#sky');await p.waitForFunction(()=>game.herd.all.every(c=>!c.asleep));ok('morning wakes them',true);
}]
const only=process.argv[2];const queue=only?[runs[only]]:runs
// Two at a time: more just starve each other when rendering without a graphics card.
await Promise.all([0,1].map(async()=>{while(queue.length)await queue.shift()()}))
await b.close();await server.close();console.log(fails?fails+' FAILED':'all passed');process.exit(fails?1:0)})()
