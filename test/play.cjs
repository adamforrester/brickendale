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
const open=async(o)=>{const p=await(await b.newContext(o)).newPage();let loads=0;p.on('framenavigated',()=>{if(++loads>(o.keepPicker?2:1))console.log('NOTE page loaded',loads,'times')});p.on('console',m=>m.type()==='error'&&ok('console error',false,m.text()));p.on('pageerror',e=>ok('page error',false,e.message));await p.goto('http://localhost:'+server.config.server.port+(o.big||o.keepPicker?'':'/?small'));await p.waitForFunction(()=>window.game);await p.evaluate(()=>game.sharp(false));if(o.keepPicker)return p;await p.evaluate(()=>game.plain());await p.waitForTimeout(1200);return p}
const scr=(p,x,y,z)=>p.evaluate(([x,y,z])=>game.stage.project({x,y,z}),[x,y,z]);
const state=(p)=>p.evaluate(()=>JSON.stringify({screen:document.body.dataset.screen,reveal:document.querySelector('#reveal').className,creatures:game.finds().creatures,items:game.finds().items,herd:game.herd.all.length}));
// Tests run at low resolution; pictures are taken at full.
const shot=async(p,name)=>{await p.evaluate(()=>game.sharp(true));await p.waitForTimeout(700);await p.screenshot({path:`${S}/${name}.png`});await p.evaluate(()=>game.sharp(false))}
const get=(p,x,y,z)=>p.evaluate(([x,y,z])=>game.world.get(x,y,z),[x,y,z]);
// A column whose whole top face is in plain sight, not just grazing past a treetop.
const clear=(p,n)=>p.evaluate((n)=>{const{world:w,stage:g}=game;for(let j=0;j<169+w.w*w.d;j++){const i=n*29+j,e=(w.w-24)/2,far=j>=169,x=far?j%w.w:e+6+(i*7)%13,z=far?Math.floor((j-169)/w.w):e+6+Math.floor(i/13)%13,y=w.surface(x,z);if(y<0)continue;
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
 ok('plenty of finds buried',await p.evaluate(()=>game.world.cells.reduce((n,b)=>n+(b===30||b===31),0))===37);
 await p.click('#dig');
 const shown=()=>p.evaluate(()=>{const w=game.world;for(let y=0;y<16;y++)for(let z=0;z<w.d;z++)for(let x=0;x<w.w;x++)if([30,31].includes(w.shown(x,y,z)))return{x,y,z,b:w.get(x,y,z)};return null});
 // Finds a spot whose top face really is what the mouse would hit, then digs like a child: near where they last dug.
 const target=(n)=>p.evaluate((n)=>{const{world:w,stage:s}=game;for(let i=n;i<n+400;i++){const e=(w.w-24)/2,x=e+5+(i*3)%14,z=e+5+Math.floor(i/14)%14,y=w.surface(x,z);if(![1,2,3,4,32,35].includes(w.get(x,y,z)))continue;const q=s.project({x:x+.5,y:y+1,z:z+.5});if(q.x<140||q.x>1040||q.y<120||q.y>620)continue;const r=s.ray(q.x,q.y),h=w.raycast(r.origin,r.direction);if(h&&h.x===x&&h.y===y&&h.z===z)return q}},n);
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
 await p.click('#book');await p.waitForTimeout(300);ok('book shows only the one found',await p.$$eval('#pages button:not(.unknown)',b=>b.length)===1);
 await p.click('#pages button:not(.unknown)');await p.click('#racks button:nth-child(1)');await p.click('#styles [aria-label="Top hat"]');await shot(p,'dress-up');
 await p.click('#tuck');ok('putting it away takes it out',await p.evaluate(()=>game.herd.all.length)===0);await shot(p,'book-dressed');
 await p.click('#pages button:not(.unknown)');await p.click('#ready');ok('and it can go back in, hat and all',await p.evaluate(()=>game.herd.all.length===1&&Object.values(game.shelf().wear)[0].hat===3));await p.waitForFunction(()=>!game.stage.glide,null,{timeout:15000}); // the view glides to them first

 // a chest
 const c=await p.evaluate(()=>{const{world:w,stage:g,herd:h}=game;h.all[0].next=1e12;for(let i=0;i<196;i++){const x=17+i%14,z=17+Math.floor(i/14),y=w.surface(x,z)+1;
  if(Math.abs(h.all[0].at.x-x)+Math.abs(h.all[0].at.z-z)<5)continue;w.set(x,y,z,31);if(game.inView({x,y,z})&&(q=>document.elementFromPoint(q.x,q.y)?.id==='world')(game.stage.project({x:x+.5,y:y+.5,z:z+.5}))){g.rebuild();return g.project({x:x+.5,y:y+.5,z:z+.5})}w.set(x,y,z,0)}});
 await p.evaluate(()=>game.finds().items.push(1000,1001,1002,1003,1004));await p.mouse.click(c.x,c.y);await p.waitForTimeout(500);await shot(p,'chest');for(let i=0;i<3;i++){await p.keyboard.press('Space');await p.waitForTimeout(80)}
 await p.waitForTimeout(1500);await shot(p,'prize');await p.keyboard.press('Enter');await p.waitForTimeout(300);
 ok('chest prize is in the tray and picked',await p.evaluate(()=>game.finds().items.length===6)&&await p.$$eval('#blocks button[aria-pressed=true]',b=>b.length)===1);
 const before=await p.evaluate(()=>[...game.world.cells].join());await p.click('#home');await shot(p,'shelf');
 await p.reload();await p.waitForFunction(()=>window.game);await p.evaluate(()=>game.sharp(false));await p.waitForTimeout(500);await shot(p,'picker');await p.click('#picker button:nth-child(2)');await p.click('#kept button');await p.waitForTimeout(300);
 ok('everything is still there after reloading',before===await p.evaluate(()=>[...game.world.cells].join())&&await p.evaluate(()=>game.herd.all.length===1&&game.finds().items.length===6));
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
 await p.click('#tabs button:nth-child(2)');await p.waitForTimeout(300);await shot(p,'phone');await p.click('#book');await p.waitForTimeout(300);await shot(p,'phone-book');await p.click('#shut');await p.click('#sky');await p.waitForTimeout(100);await p.click('#folk');await p.click('#racks button:nth-child(2)');await shot(p,'phone-maker');
 const cut=()=>p.$$eval('#maker button,.panel button',b=>b.filter(e=>e.checkVisibility({visibilityProperty:true})&&!e.closest('#blocks,#styles')&&!(e.closest('#colors')&&getComputedStyle(e.closest('.closet')).overflowY==='auto')).filter(e=>{const r=e.getBoundingClientRect();return r.left<0||r.right>innerWidth||r.top<0||r.bottom>innerHeight}).map(e=>e.ariaLabel).join());
 ok('the dress-up room fits a phone',!await cut(),await cut());await p.click('#dice');await p.click('#ready');await p.click('#folk');await shot(p,'phone-people');await p.click('#shut');
 await p.setViewportSize({width:844,height:390});await p.waitForTimeout(300);ok('and the world fits sideways',!await cut(),await cut());await shot(p,'phone-wide');await p.click('#folk');await p.click('#pages button:nth-child(2)');await p.click('#racks button:nth-child(3)');ok('and so does the dress-up room',!await cut(),await cut());await shot(p,'phone-maker-wide');ok('scrolling there reaches the last colour',await p.evaluate(()=>{const e=[...document.querySelectorAll('#colors button')].pop();e.scrollIntoView();const r=e.getBoundingClientRect();return r.bottom<=innerHeight&&r.top>=0}));await p.click('#ready');await p.setViewportSize({width:390,height:844});
 await p.click('#home');await shot(p,'phone-shelf');await p.click('#back');await p.waitForTimeout(300);await shot(p,'phone-picker');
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
},async()=>{ // people: making, placing by hand, sitting, sleeping, keyboard
 const p=await open({viewport:{width:1180,height:820},big:true,hasTouch:true});
 await p.evaluate(()=>game.stage.home({x:12,y:6,z:12}));await p.click('#folk');await shot(p,'maker');
 await p.click('#racks [aria-label=Hair]');await p.click('#styles [aria-label=Bunches]');await p.click('#colors button:nth-child(8)');await shot(p,'maker-hair');
 await p.click('#racks [aria-label=Clothes]');await p.click('#styles [aria-label=Tutu]');await shot(p,'maker-clothes');
 await p.click('#racks [aria-label=Hats]');ok('hats from chests are hidden until found',await p.$$eval('#styles button:disabled',b=>b.length)===2);
 await p.click('#racks [aria-label="Capes and bags"]');await p.click('#styles [aria-label=Cape]');await shot(p,'maker-back');
 ok('every choice is kept',await p.evaluate(()=>{const l=JSON.parse(localStorage['brickendale.child.0']).people[0];return l.hair===4&&l.hairC===7&&l.outfit===5&&l.back===1}));
 const small=await p.$$eval('#maker button',b=>b.filter(e=>e.offsetParent&&(e.offsetWidth<50||e.offsetHeight<50)).map(e=>e.ariaLabel+e.offsetWidth+'x'+e.offsetHeight));ok('every button is big enough',!small.length,small.join());
 await p.click('#ready');await p.waitForTimeout(500);ok('they arrive in view',await p.evaluate(()=>{const c=game.herd.all[0];return c.kind===100&&game.stage.sees(c.at)}));
 // furniture and three more people
 const y=await p.evaluate(()=>{const{world:w,herd:h,stage:g}=game,y=w.surface(12,12)+1,P=(x,z,b,t=0)=>w.place({x,y,z},b,t);P(10,14,20,0);P(13,14,21,0);P(16,13,20,0);P(15,10,17);h.all[0].next=1e12;
  const L=[{skin:5,hair:6,hairC:0,outfit:2,outfitC:2,legsC:5,eyes:1,eyesC:0},{skin:0,hair:3,hairC:4,outfit:1,outfitC:7,legsC:8,hat:2,hatC:2},{skin:3,hair:7,hairC:5,outfit:4,outfitC:5,legsC:9,neck:1,neckC:0,back:3,backC:0}];
  L.forEach((l,i)=>{game.shelf().people[i+1]=l;g.dress(101+i,l);h.add(101+i,0,{x:9+i*3,y:h.top(9+i*3,11),z:11}).next=1e12});
  g.dress(7,{hat:3,hatC:9,neck:2,neckC:0});g.dress(0,{hat:7,hatC:7,eyes:2,eyesC:7});g.dress(10,{hat:6,hatC:4,back:4,backC:6});[7,0,10].forEach((k,i)=>h.add(k,0,{x:9+i*3,y:h.top(9+i*3,17),z:17}).next=1e12);g.rebuild();g.zoom(1.9,590,400);return y});
 await p.waitForTimeout(400);
 const drag=async(kind,x,yy,z,name)=>{const a=await p.evaluate(k=>{const c=game.herd.all.find(c=>c.kind===k);return game.stage.project({x:c.at.x+.5,y:c.at.y+.45,z:c.at.z+.5})},kind),b=await scr(p,x+.5,yy,z+.5);await p.mouse.move(a.x,a.y);await p.mouse.down();await p.mouse.move(a.x+12,a.y+4);await p.mouse.move((a.x+b.x)/2,(a.y+b.y)/2);if(name)await shot(p,name);await p.mouse.move(b.x,b.y);await p.mouse.up()};
 const eye=await p.evaluate(()=>JSON.stringify(game.stage.focus));
 await drag(101,10,y+.45,14,'held');await drag(102,13,y+.5,14);
 const seat=(k)=>p.evaluate(k=>{const h=game.herd,c=h.all.find(c=>c.kind===k);return h.seat(c)+(c.asleep?' asleep':'')},k);
 ok('put on a chair, they sit',await seat(101)==='chair',await seat(101));ok('put on a bed, they nap',await seat(102)==='bed asleep',await seat(102));
 ok('picking somebody up does not drag the world',eye===await p.evaluate(()=>JSON.stringify(game.stage.focus)));
 await drag(103,12,y,12);ok('and on the ground, they stand there',await p.evaluate(()=>{const c=game.herd.all.find(c=>c.kind===103);return c.at.x===12&&c.at.z===12}));
 await p.waitForTimeout(500);await shot(p,'people');
 // keyboard: walk the cursor to somebody, pick up, move, put down
 const from=await p.evaluate(()=>{const h=game.herd,c=h.all.find(c=>c.kind===103);c.next=1e12;return{...c.at}});
 await p.keyboard.press('ArrowUp');for(let i=0;i<80;i++){const d=await p.evaluate(f=>{const c=game.cursor();return[f.x-c.x,f.z-c.z]},from);if(!d[0]&&!d[1])break;await p.keyboard.press(d[0]>0?'ArrowRight':d[0]<0?'ArrowLeft':d[1]>0?'ArrowDown':'ArrowUp')}
 await p.keyboard.press('g');for(let i=0;i<3;i++)await p.keyboard.press('ArrowRight');await p.keyboard.press('g');
 ok('the keyboard can pick up and put down',await p.evaluate(f=>{const c=game.herd.all.find(c=>c.kind===103);return !c.held&&c.at.x===f.x+3},from));
 await p.click('#sky');await p.waitForFunction(()=>game.herd.all.every(c=>c.asleep)&&game.stage.dark===1,null,{timeout:20000}).catch(()=>{});await shot(p,'people-night');
 await p.click('#home');await p.click('#kept button');await p.waitForTimeout(300);ok('people are there after coming back',await p.evaluate(()=>game.herd.all.filter(c=>c.kind>=100).length)===4);
},async()=>{ // an old small world grows, the bigger world stays quick, and the find button
 const p=await open({viewport:{width:1180,height:820},big:true});
 // Make a small world exactly as the last version saved it.
 await p.goto('http://localhost:'+server.config.server.port+'/?small');await p.waitForFunction(()=>window.game);await p.evaluate(()=>{game.sharp(false);localStorage.clear()});await p.reload();await p.waitForFunction(()=>window.game);await p.evaluate(()=>game.sharp(false));
 await p.click('#picker button:nth-child(1)');await p.click('#fresh button:nth-child(1)');await p.click('#blocks [aria-label=Red]');for(let i=0;i<3;i++){const c=await clear(p,i*9),q=await scr(p,c.x+.5,c.y+1,c.z+.5);await p.mouse.click(q.x,q.y)}
 const old=await p.evaluate(()=>[...game.world.cells]);await p.click('#home');
 await p.goto('http://localhost:'+server.config.server.port);await p.waitForFunction(()=>window.game);await p.evaluate(()=>game.sharp(false));await p.click('#picker button:nth-child(1)');await p.click('#kept button');await p.waitForTimeout(500);
 const same=()=>p.evaluate(old=>{const w=game.world;let bad=0;old.forEach((b,i)=>{const x=i%24,z=Math.floor(i/24)%24,y=Math.floor(i/576),n=w.get(x+12,y,z+12);if(b!==n&&![30,31].includes(b)&&![30,31].includes(n))bad++});return w.w===48&&!bad},old);
 ok('an old world is all there, with more land round it',await same());await shot(p,'grown');
 {const c=await clear(p,50),q=await scr(p,c.x+.5,c.y+1,c.z+.5);await p.mouse.click(q.x,q.y)}await p.click('#home');ok('the small original is kept too',await p.evaluate(()=>!!localStorage['brickendale.child.0.world.0.small']));await shot(p,'shelf-grown');
 await p.click('#kept button');await p.waitForTimeout(300);
 await p.mouse.move(600,400);await p.mouse.down();for(let i=1;i<9;i++)await p.mouse.move(600-i*70,400);await p.mouse.up();
 await p.waitForTimeout(200);const lost=await p.evaluate(()=>{const h=game.world.homestead(),f=game.stage.focus;return Math.hypot(h.x-f.x,h.z-f.z)});
 await p.click('#find');await p.waitForTimeout(3500);const home=await p.evaluate(()=>{const h=game.world.homestead(),f=game.stage.focus;return Math.hypot(h.x-f.x,h.z-f.z)});ok('the pin flies back to what they built',lost>4&&home<1.5,lost.toFixed(1)+' -> '+home.toFixed(1));
 await p.click('#find');await p.waitForTimeout(3500);ok('and again shows the whole world',await p.evaluate(()=>[[0,0],[48,0],[0,48],[48,48]].every(([x,z])=>{const q=game.stage.project({x,y:6,z});return q.x>=0&&q.x<=1180&&q.y>=0&&q.y<=820})));await shot(p,'whole');
 const speed=await p.evaluate(()=>{const s=game.stage;let t=performance.now();for(let i=0;i<10;i++)s.rebuild();return{ms:(performance.now()-t)/10,...s.stats}});
 ok('the big world stays in budget',speed.ms<25&&speed.triangles<2e6&&speed.calls<60,JSON.stringify(speed));
},async()=>{ // clothes out of a chest
 const p=await open({viewport:{width:1180,height:820},keepPicker:true});await p.click('#picker button:nth-child(1)');await p.click('#fresh button:nth-child(2)');await p.waitForTimeout(400);
 // clothes from a chest
 {const q=await p.evaluate(()=>{const{world:w,stage:g}=game;for(let i=0;i<1936;i++){const x=2+i%44,z=2+Math.floor(i/44),y=w.surface(x,z)+1;w.set(x,y,z,31);if(game.inView({x,y,z})&&(q=>document.elementFromPoint(q.x,q.y)?.id==='world')(game.stage.project({x:x+.5,y:y+.5,z:z+.5}))){game.finds().items.push(...[...Array(100).keys()],1000,1001,1002,1003);g.rebuild();return g.project({x:x+.5,y:y+.5,z:z+.5})}w.set(x,y,z,0)}});
 await p.mouse.click(q.x,q.y);await p.waitForTimeout(400);for(let i=0;i<3;i++){await p.keyboard.press('Space');await p.waitForTimeout(80)}await p.waitForTimeout(1300);await shot(p,'prize-wings');ok('a chest can hold clothes',await p.evaluate(()=>game.finds().items.includes(1004)));await p.keyboard.press('Enter');await p.waitForTimeout(300);await p.click('#folk');await p.click('#racks [aria-label="Capes and bags"]');await p.click('#styles [aria-label="Butterfly wings"]');await shot(p,'maker-wings')}
},async()=>{ // inside a house: in, decorate, drag, storeys, out, saved
 const p=await open({viewport:{width:1180,height:820},big:true});
 // A two-storey house with a door at the front, on level ground.
 const door=await p.evaluate(()=>{const{world:w,stage:g}=game,y=w.surface(24,24)+1,W=5,R=8;for(let x=17;x<32;x++)for(let z=17;z<32;z++){for(let q=0;q<16;q++)w.set(x,q,z,q<y?(q===y-1?1:4):0)}
  for(let s=0;s<2;s++)for(let x=20;x<27;x++)for(let z=20;z<26;z++){const e=x===20||x===26||z===20||z===25;if(e)for(let q=0;q<2;q++)w.place({x,y:y+s*3+q,z},s?R:W);w.place({x,y:y+2+s*3,z},W)}
  const d={x:23,y,z:25};w.set(23,y,25,0);w.place(d,14);w.set(20,y+1,22,0);w.place({x:20,y:y+1,z:22},15,1);w.place({x:21,y,z:21},21);w.place({x:24,y,z:21},19);g.home({x:23,y,z:23});g.rebuild();return d});
 await p.evaluate(()=>{const h=game.herd;h.add(0,0,{x:18,y:h.top(18,29),z:29}).next=1e12;h.add(7,0,{x:25,y:game.world.surface(18,29)+1,z:24}).next=1e12});
 const at=await scr(p,door.x+.5,door.y+.5,door.z+.65),before=await p.evaluate(()=>game.stage.focus);await shot(p,'house-outside');
 await p.mouse.click(at.x,at.y);await p.mouse.click(at.x,at.y);await p.waitForFunction(()=>game.room()&&!game.stage.glide&&!game.stage.zoomGoal,null,{timeout:15000});
 ok('a double tap on the door only goes in',await p.evaluate(()=>game.world.bits.length)===0);ok('tapping the door goes inside',await p.evaluate(()=>game.room().floor.size)===20);await shot(p,'inside-empty');
 ok('the room is all on screen, clear of the buttons',await p.evaluate(()=>{const r=game.room();return r.columns().every(c=>[0,1].every(a=>[0,1].every(b=>{const q=game.stage.project({x:c.x+a,y:r.y,z:c.z+b});return document.elementFromPoint(q.x,q.y)?.id==='world'})))}));
 const Y=door.y,bits=()=>p.evaluate(()=>game.world.bits.map(b=>({...b})));
 const pick=(n)=>p.click(`#blocks [aria-label="${n}"]`),click=async(x,y,z,o)=>{const q=await scr(p,x,y,z);await p.mouse.click(q.x,q.y,o)};
 await pick('Rug');for(const[x,z]of[[22,23],[23,23],[22,24],[23,24]])await click(x+.5,Y,z+.5);
 await pick('Teddy');await click(22.75,Y,23.75);await pick('Cake');await click(24.25,Y+.66,21.75);await pick('Fish bowl');await click(24.75,Y+.66,21.3);
 await pick('Picture');await click(23.25,Y+1.25,21);await click(21,Y+1.25,23.75);await pick('Clock');await click(24.3,Y+1.75,21);await pick('Little lamp');await click(25.75,Y,21.25);await pick('Plant');await click(21.25,Y,24.75);
 let b=await bits();ok('rugs, floor, table and wall all take little things',b.length===12&&b.filter(o=>o.x===24&&o.z===21&&o.k!==9).length===2,JSON.stringify(b.map(o=>[o.k,o.x,o.y-Y,o.z,o.a,o.b,o.t])));
 await click(23.25,Y+1.25,21);b=await bits();ok('tapping a picture changes it',b.some(o=>o.k===2&&o.x===23&&o.v===1));
 await click(24.3,Y+1.75,21);
 // drag the teddy onto the table
 {const a=await scr(p,22.75,Y+.17,23.75),c=await scr(p,24.25,Y+.66,21.2);await p.mouse.move(a.x,a.y);await p.mouse.down();await p.mouse.move(a.x+12,a.y-4);await p.mouse.move((a.x+c.x)/2,(a.y+c.y)/2);await p.mouse.move(c.x,c.y);await p.mouse.up()}
 b=await bits();ok('a little thing can be dragged onto the table',b.some(o=>o.k===0&&o.x===24&&o.z===21));
 await p.click('#undo');b=await bits();ok('undo puts it back where it was',b.some(o=>o.k===0&&o.x===22&&o.z===23));
 await p.click('#tabs [aria-label="House things"]');await pick('Sofa');await click(25.5,Y,23.5);await pick('Bookcase');await click(22.5,Y,21.5);await pick('Bath');await click(21.5,Y,22.5);
 ok('furniture goes in too',await p.evaluate(Y=>['Sofa','Bookcase','Bath'].length===[[25,23],[22,21],[21,22]].filter(([x,z])=>game.world.get(x,Y,z)>40).length,Y));
 // wallpaper and carpet
 await p.click('#tabs [aria-label="Blocks"]');await pick('Yellow');for(let x=20;x<27;x++)for(const y of[.5,1.5])if(await p.evaluate(([x,y])=>{const g=game.stage,q=g.project({x:x+.5,y,z:21}),r=g.ray(q.x,q.y),h=game.world.raycast(r.origin,r.direction,true);return h&&h.z===20&&h.x===x},[x,Y+y]))await click(x+.5,Y+y,21);
 const count=await p.evaluate(()=>game.world.cells.reduce((n,b)=>n+(b===10),0));ok('a block tapped on a wall replaces it, even behind a table',count===10&&await get(p,24,Y+1,21)===0&&await get(p,23,Y+1,20)===10&&await get(p,23,Y+1,21)===0,count+' done');
 await pick('White');for(const[x,z]of[[23,22],[24,22],[22,22],[25,22],[24,23],[24,24],[21,23]])await click(x+.5,Y,z+.5);await click(23.5,Y,22.5);
 ok('and on the floor, and twice does no harm',await get(p,23,Y-1,22)===12&&await get(p,23,Y,22)===0);
 await p.evaluate(Y=>{const c=game.herd.all.find(c=>c.kind===7);Object.assign(c,{at:{x:25,y:Y,z:24},ride:null,path:[],length:0,next:1e12})},Y);
 await p.click('#dig');await click(25.7,Y,22.3);const hole=await get(p,25,Y-1,22);await pick('White');{const q=await scr(p,25,Y-.4,22.4);await p.mouse.click(q.x,q.y)}ok('a hole in the floor can be filled',hole===0&&await get(p,25,Y-1,22)===12);
 ok('walls and all are on screen',await p.evaluate(Y=>{const q=game.stage.project({x:20,y:Y+2,z:20});return q.y>0},Y));
 await p.mouse.move(5,815);await shot(p,'inside');
 await p.click('#dig');await click(24.4,Y+.75,21.8);b=await bits();ok('the shovel takes one little thing away, not the table',b.length===11&&await get(p,24,Y,21)===19);
 await p.click('#turn');await wait(p);await shot(p,'inside-turned');for(let i=0;i<3;i++)await p.click('#turn');await wait(p);
 ok('only friends in the room are here',await p.evaluate(()=>game.herd.all.map(c=>game.herd.here(c)).join())==='false,true');
 await p.click('#above');await p.waitForFunction(()=>!game.stage.glide&&!game.stage.zoomGoal,null,{timeout:15000});ok('upstairs',await p.evaluate(()=>game.room().y)===Y+3);await shot(p,'upstairs');await p.click('#below');
 // keyboard only
 await p.keyboard.press('t');for(let i=0;i<8&&await p.evaluate(()=>game.tool())<2000;i++)await p.keyboard.press('t');await p.keyboard.press('1');const n=(await bits()).length;await p.keyboard.press('ArrowUp');await p.keyboard.press('Space');ok('keyboard places a little thing',(await bits()).length===n+1);
 await p.keyboard.press('Backspace');ok('and takes it away',(await bits()).length===n);
 await p.click('#sky');await p.waitForFunction(()=>game.stage.dark===1,null,{timeout:15000}).catch(()=>{});await p.mouse.move(5,815);await shot(p,'inside-night');await p.click('#sky');
 await p.keyboard.press('Escape');ok('Escape goes out, and the outdoor tools are back',await p.evaluate(()=>!game.room()&&!game.world.view&&game.tool()===1)&&!await p.isVisible('#tabs [aria-label="Little things"]')&&await p.isVisible('#find'));
 await p.keyboard.press('i');ok('the keyboard can go in',await p.evaluate(()=>!!game.room()));await p.click('#leave');
 await p.waitForFunction(()=>!game.stage.glide&&!game.stage.zoomGoal,null,{timeout:15000});await shot(p,'house-after');
 await p.keyboard.press('i');const kept=JSON.stringify(await bits());await p.waitForTimeout(1500);await p.click('#home',{force:true});await p.click('#kept button');await p.waitForTimeout(300);
 ok('everything is still in the house next time',kept===JSON.stringify(await bits())&&await p.evaluate(()=>!game.room()&&!game.world.view));
 await p.keyboard.press('i');await p.setViewportSize({width:390,height:844});await p.waitForFunction(()=>!game.stage.glide&&!game.stage.zoomGoal,null,{timeout:15000});await shot(p,'inside-phone');
 await p.setViewportSize({width:844,height:390});await p.waitForTimeout(300);await p.waitForFunction(()=>!game.stage.glide&&!game.stage.zoomGoal,null,{timeout:15000});await shot(p,'inside-phone-wide');
 const cut=await p.$$eval('.panel button',b=>b.filter(e=>e.checkVisibility({visibilityProperty:true})&&!e.closest('#blocks')).filter(e=>{const r=e.getBoundingClientRect();return r.left<0||r.right>innerWidth||r.top<0||r.bottom>innerHeight||r.width<50||r.height<40}).map(e=>e.ariaLabel).join());ok('buttons fit a phone inside',!cut,cut);
},async()=>{ // toys, music, creatures that belong somewhere, camera and album
 const p=await open({viewport:{width:1180,height:820},big:true});
 await p.evaluate(()=>{const{world:w,stage:g,herd:h}=game,y=w.surface(24,24)+1;for(let x=15;x<34;x++)for(let z=15;z<34;z++)for(let q=0;q<16;q++)w.set(x,q,z,q<y?(q===y-1?1:4):0);g.home({x:24,y,z:24});g.rebuild();window.Y=y;h.focus={x:24,z:24}});
 const Y=await p.evaluate(()=>window.Y),pick=(n)=>p.click(`#blocks [aria-label="${n}"]`),click=async(x,y,z)=>{const q=await scr(p,x,y,z);await p.mouse.click(q.x,q.y)};
 await p.click('#tabs [aria-label="Toys"]');await p.mouse.move(5,815);
 const spots={Trampoline:[21,25],Slide:[24,22],Swing:[26,25],'Music box':[23,28]};
 for(const[n,[x,z]]of Object.entries(spots)){await pick(n);await click(x+.5,Y,z+.5)}
 ok('toys can be placed',await p.evaluate(([l,Y])=>l.every(([x,z])=>game.world.get(x,Y,z)>47),[Object.values(spots),Y]));
 await p.evaluate(Y=>{const h=game.herd;[[0,19,25],[13,28,25],[100,24,25]].forEach(([k,x,z])=>{if(k===100){game.shelf().people=[{skin:1,hair:3,top:2}];game.stage.dress(100,game.shelf().people[0])}const c=h.add(k,performance.now(),{x,y:Y,z});c.next=1e12})},Y);
 for(let i=0;i<3;i++)await p.click('#in');
 const riders=()=>p.evaluate(()=>game.herd.all.filter(c=>c.ride).map(c=>c.ride.shape).sort().join());
 const count=await p.evaluate(()=>game.world.cells.reduce((n,b)=>n+(b>0),0));
 await click(21.5,Y+.3,25.5);await click(26.5,Y+1.4,25.5).catch(()=>{});await click(26.05,Y+.6,25.6);
 await p.waitForFunction(()=>{const r=game.herd.all.filter(c=>c.ride).map(c=>c.ride.shape);return r.includes('trampoline')&&r.includes('swing')},null,{timeout:9000}).catch(()=>{});
 ok('friends come and ride',(await riders()).includes('swing,trampoline'),await riders());
 await p.waitForTimeout(600);await shot(p,'toys');
 await p.waitForFunction(()=>!game.herd.all.some(c=>c.ride),null,{timeout:16000});ok('and get off again',true);
 await p.evaluate(()=>game.herd.all.forEach(c=>c.next=1e12));await click(24.5,Y+.45,22.8);await p.waitForFunction(()=>game.herd.all.some(c=>c.ride?.shape==='slide'),null,{timeout:9000}).then(()=>ok('somebody goes down the slide',true),()=>ok('somebody goes down the slide',false));await shot(p,'slide');
 await click(23.5,Y+.25,28.9);await p.waitForTimeout(900);ok('the music box plays',await p.evaluate(()=>[...game.herd.playing.values()].some(t=>t.shape==='musicbox')));await shot(p,'music');
 await click(23.5,Y+.25,28.9);ok('and stops',await p.evaluate(()=>![...game.herd.playing.values()].some(t=>t.shape==='musicbox')));
 ok('tapping toys never builds on them',await p.evaluate(()=>game.world.cells.reduce((n,b)=>n+(b>0),0))===count);
 // camera
 await p.click('#snap');await p.waitForFunction(()=>document.querySelector('#print').naturalWidth>1000);await p.waitForTimeout(700);
 const seen=await p.evaluate(()=>{const i=document.querySelector('#print'),c=document.createElement('canvas');c.width=60;c.height=40;const g=c.getContext('2d');g.drawImage(i,0,0,60,40);const d=g.getImageData(0,0,60,40).data,s=new Set;for(let k=0;k<d.length;k+=4)s.add((d[k]>>5)+','+(d[k+1]>>5)+','+(d[k+2]>>5));return{colours:s.size,w:i.naturalWidth,h:i.naturalHeight}});
 ok('the camera takes a real picture',seen.colours>12&&seen.w===1600,JSON.stringify(seen));await p.screenshot({path:`${S}/photo.png`});
 {const[d]=await Promise.all([p.waitForEvent('download',{timeout:8000}),p.click('#keep')]);const size=require('fs').statSync(await d.path()).size;ok('it can be saved to the device',size>30000&&d.suggestedFilename()==='brickendale.jpg',size)}
 await p.keyboard.press('Escape');ok('back to the world, exactly as it was',await p.evaluate(()=>document.body.dataset.screen==='world'&&game.stage.renderer.getPixelRatio()===.25));
 await p.click('#sky');await p.waitForTimeout(1900);await p.keyboard.press('v');await p.waitForFunction(()=>document.querySelectorAll('#film button').length===2,null,{timeout:8000});await p.waitForTimeout(300);await p.screenshot({path:`${S}/album.png`});
 const first=await p.evaluate(()=>document.querySelector('#print').src.length);await p.keyboard.press('ArrowRight');await p.waitForFunction(n=>{const l=document.querySelector('#print').src.length;return l!==n&&l>40000},first,{timeout:5000});ok('arrows turn the album',true);
 await p.click('#unalbum');await p.click('#home');await p.waitForSelector('#photos:not([hidden])');await p.waitForTimeout(200);await p.screenshot({path:`${S}/shelf-photos.png`});await p.click('#photos');ok('the album opens from the shelf',await p.$$eval('#film button',b=>b.length)===2);
 for(const v of[{width:390,height:844},{width:844,height:390}]){await p.setViewportSize(v);await p.waitForTimeout(250);ok('the album fits a phone',await p.evaluate(()=>['#print','#unalbum','#keep','#film'].every(q=>{const r=document.querySelector(q).getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight&&r.height>40})))}
 await p.setViewportSize({width:1180,height:820});await p.click('#unalbum');ok('and goes back there',await p.evaluate(()=>document.body.dataset.screen)==='worlds');
 // the book, with everyone in it
 await p.click('#kept button');await p.evaluate(()=>game.finds().creatures.push(...Array.from({length:18},(_,i)=>i+2).filter(k=>k!==15&&k!==19)));await p.click('#book');await p.evaluate(()=>document.querySelector('#pages').scrollTo(0,9999));await shot(p,'book-homes');await p.click('#shut');
 await p.evaluate(()=>{const h=game.herd,y=Y;h.stopAll();h.all=[];h.setNight(false,0);[12,13,14,15,16,17,18,19].forEach((k,i)=>{const c=h.add(k,performance.now(),{x:19+(i%4)*2+(i>3?1:0),y,z:i>3?30:27});c.facing=Math.PI/4;c.next=1e12;c.length=0});game.stage.fly({x:23,y,z:28})});if(await p.evaluate(()=>game.stage.night))await p.click('#sky');await p.waitForTimeout(2200);await p.click('#in');await p.click('#in');await p.evaluate(()=>game.herd.all.forEach(c=>{c.next=1e12}));await shot(p,'natives');
}]
const only=process.argv[2];const queue=only?[runs[only]]:runs
// Two at a time: more just starve each other when rendering without a graphics card.
await Promise.all([0,1].map(async()=>{while(queue.length)await queue.shift()()}))
await b.close();await server.close();console.log(fails?fails+' FAILED':'all passed');process.exit(fails?1:0)})()
