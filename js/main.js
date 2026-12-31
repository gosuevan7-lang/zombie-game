(() => {
'use strict';
const DS = window.DS, C = DS.CONST, G = DS.gfx;
const {
  SPR, angleToIdx, worldToScreen, drawPixelText, drawShadow, drawDroneCannon,
  SCARF_STYLES, getScarfAnchor, drawScarfChain, drawScreenScarf, drawVisorGlint,
  drawSoldierLower, drawSoldierUpper, drawArticulatedMech, drawPlayerWeapon,
  drawTurntable, drawSpitterQueen, drawBroodGuardian, drawSpiderling,
  drawCustomBossParts, drawBossTelegraph, drawBroodTerritoryMat, drawPixelRing, drawZombieShowcase
} = G;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d', { alpha:false });
ctx.imageSmoothingEnabled = false;
const lightCanvas = document.createElement('canvas');
lightCanvas.width = C.VIEW_W; lightCanvas.height = C.VIEW_H;
const lightCtx = lightCanvas.getContext('2d');
const radarCanvas = document.getElementById('radarCanvas');
const radarCtx = radarCanvas.getContext('2d');
DS.Sprites = { imgs:Object.create(null), paths:Object.create(null), map:Object.create(null), get:() => null, isSheet:() => false, isReady:() => false };
const MENU_VIEW = [C.MENU_VIEW_W || 540, C.MENU_VIEW_H || 304], PLAY_VIEW = [C.PLAY_VIEW_W || 512, C.PLAY_VIEW_H || 288];
let EMX=24, EXX=C.VIEW_W-24, EMY=38, EXY=C.VIEW_H-36, EW=EXX-EMX, EH=EXY-EMY, EP=2*(EW+EH);
function setView(w, h) {
  if (C.VIEW_W === w && C.VIEW_H === h) return;
  C.VIEW_W = w; C.VIEW_H = h; canvas.width = lightCanvas.width = w; canvas.height = lightCanvas.height = h;
  ctx.imageSmoothingEnabled = false; lightCtx.imageSmoothingEnabled = false; lightCtx.globalCompositeOperation = 'source-over';
  EXX = w - 24; EXY = h - 36; EW = EXX - EMX; EH = EXY - EMY; EP = 2 * (EW + EH);
}
const animTrack = new Map(), seenMechs = new Map(), mechSummons = [], mechWrecks = [];
const playerAnim = new Map(), footDust = [], elemTintCache = new Map();
const corpses = [], tintCache = new WeakMap();
function getElemTintedFrame(srcCv, key, r, g, b, str=0.52) {
  let cv = elemTintCache.get(key); if (cv) return cv;
  const w = srcCv.width, h = srcCv.height;
  cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const c2 = cv.getContext('2d'); c2.imageSmoothingEnabled = false; c2.drawImage(srcCv, 0, 0);
  try {
    const im = c2.getImageData(0, 0, w, h), d = im.data, inv = 1 - str;
    for (let i = 0; i < d.length; i += 4) {
      if (!d[i+3] || (d[i]<28 && d[i+1]<32 && d[i+2]<40)) continue;
      d[i] = Math.min(255, Math.round(d[i]*inv + r*str));
      d[i+1] = Math.min(255, Math.round(d[i+1]*inv + g*str));
      d[i+2] = Math.min(255, Math.round(d[i+2]*inv + b*str));
    }
    c2.putImageData(im, 0, 0);
  } catch {}
  elemTintCache.set(key, cv); return cv;
}
function tint(img, col) {
  let by = tintCache.get(img); if (!by) { by = {}; tintCache.set(img, by); }
  if (!by[col]) {
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(img, 0, 0);
    g.globalCompositeOperation = 'source-atop'; g.fillStyle = col; g.fillRect(0, 0, c.width, c.height); by[col] = c;
  }
  return by[col];
}
function stain(x, y, d, r, color) {
  if (DS.fx.decals.length >= 110) DS.fx.decals.shift();
  DS.fx.decals.push({ x, y, z:d.z, floor:d.f, r, color, mode:'blood', seed:(Math.floor(x*17+y*31)>>>0), life:7, maxLife:7 });
}
function charLive(z, l, u, dx, dy, w) {
  const p = DS.fx.char && DS.fx.char[z.id]; if (!p) return;
  const col = 'rgba(14,10,9,.92)', lt = tint(l, col), ut = tint(u, col), t = DS.state.time, top = Math.round(w * 0.45);
  ctx.globalAlpha = Math.min(0.9, 0.25 + p * 1.2); ctx.drawImage(lt, dx, dy); ctx.drawImage(ut, 0, 0, w, top, dx, dy, w, top);
  ctx.globalAlpha = Math.min(0.9, Math.max(0, p * 1.6 - 0.6)); ctx.drawImage(ut, 0, top, w, w - top, dx, dy + top, w, w - top);
  ctx.globalAlpha = 1;
  for (let i = 0; i < 2 + p * 5; i++) { ctx.fillStyle = ((t*8+i+z.id)|0)%2 ? '#ff7a1e' : '#ffd25a'; ctx.fillRect(((i*5+z.id)%9)-4, -6-((i*7)%13), 1, (i%2)+1); }
  if (DS.settings.gfxMode !== 'phone') for (let i = 0; i < 3; i++) { const h = (t*1.4+i*0.33+z.id*0.1)%1; ctx.globalAlpha = (1-h)*0.45*p; ctx.fillStyle = '#8a8f99'; ctx.fillRect(Math.sin(t*3+i)*3, -22-h*16, 2, 2); }
  ctx.globalAlpha = 1;
}
const onScreen=(x,y,z)=>{const[a,b]=worldToScreen(x,y,z);return a>-40&&a<C.VIEW_W+40&&b>-40&&b<C.VIEW_H+70;};
function trackBodies() {
  const S = DS.state, phone = DS.settings.gfxMode === 'phone';
  for (const d of DS.fx.deaths || []) {
    if (!SPR.upper[d.t]) continue;
    const cx = Math.cos(d.g), cy = Math.sin(d.g);
    let push = d.v / 6; if (!DS.map.hasLOS(d.x, d.y, d.x + cx*push, d.y + cy*push, d.f)) push = 0;
    const c = { ...d, born:S.time, sx:cx*push, sy:cy*push, dir:cx<0?-1:1, bits:null };
    if (d.m === 3) {
      c.bits = [];
      for (let i = 0, n = phone ? 8 : 18; i < n; i++) {
        const a = d.g + (Math.random()-0.5)*2.4, v = 15 + Math.random()*d.v*0.6;
        c.bits.push({ vx:Math.cos(a)*v, vy:Math.sin(a)*v, vz:30+Math.random()*60, s:2+(Math.random()*3|0), col:i%4===0?'#d8cfb4':i%2?'#6e0c14':'#41070d' });
      }
      stain(d.x+c.sx, d.y+c.sy, d, 14, 'rgba(78,6,12,.72)'); stain(d.x+c.sx*2, d.y+c.sy*2, d, 8, 'rgba(96,8,14,.6)');
    }
    if (d.m === 1) DS.fx.decals.push({ x:d.x+c.sx, y:d.y+c.sy, z:d.z, floor:d.f, r:11, mode:'scorch', seed:(Math.floor(d.x*7+d.y*13)>>>0), life:5, maxLife:5 });
    corpses.push(c); if (corpses.length > (phone ? 14 : 30)) corpses.shift();
  }
  if (DS.fx.deaths) DS.fx.deaths.length = 0;
  const lim = 25; if (DS.fx.decals.length > lim) DS.fx.decals.splice(0, DS.fx.decals.length - lim);
  for (let i = corpses.length - 1; i >= 0; i--) { const c = corpses[i], age = S.time - c.born; if (age < 0 || age > (c.m===1?3.8:c.m===3?5:7)) corpses.splice(i, 1); }
}
function drawCorpses(f) {
  const t = DS.state.time, phone = DS.settings.gfxMode === 'phone';
  for (const p of DS.state.players) { if (!(p.grabT>0) || p.floor!==f) continue; const [x,y] = worldToScreen(p.x,p.y,p.z); ctx.strokeStyle='#ff3040'; ctx.lineWidth=p.grabN||1; ctx.beginPath(); ctx.ellipse(x,y,12,7,0,0,6.29); ctx.stroke(); }
  for (const c of corpses) { if (!onScreen(c.x, c.y, c.z)) continue;
    if (c.f !== f) continue; const age = t - c.born;
    if (c.bits) {
      for (const b of c.bits) { const air=Math.min(age,b.vz/90), h=Math.max(0,b.vz*air-90*air*air*0.5), [x,y]=worldToScreen(c.x+b.vx*air,c.y+b.vy*air,c.z+h); ctx.globalAlpha=age>4?5-age:1; ctx.fillStyle='#0f131a'; ctx.fillRect((x-1)|0,(y-1)|0,b.s+2,b.s+2); ctx.fillStyle=b.col; ctx.fillRect(x|0,y|0,b.s,b.s); }
      ctx.globalAlpha = 1; continue;
    }
    const slide = 1 - Math.exp(-6*age), twitch = c.m===2 && age<0.25, [x,y] = worldToScreen(c.x+c.sx*slide, c.y+c.sy*slide, c.z);
    const legs = c.t==='tank' ? SPR.lower.tank : c.t==='spawner' ? SPR.lower.spawner : (c.t==='phalanx'||c.t==='commander') ? SPR.lower.heavy : SPR.lower.zombie;
    const su = SPR.upper[c.t], ai = angleToIdx(c.a);
    let l = legs[ai][0], u = (age<0.14&&c.m===0&&su.bite?su.bite:su.normal)[ai];
    if (c.el==='fire_elite' || c.el==='cryo_elite') { const isF=c.el==='fire_elite', r=isF?255:88, g=isF?110:214, b=isF?28:255, tk=isF?'fire':'cryo'; l=getElemTintedFrame(l,'l_'+tk+'_'+ai+'_0',r,g,b,0.52); u=getElemTintedFrame(u,'u_'+tk+'_'+ai,r,g,b,0.58); }
    if (c.m===0 && age>0.2) { const g=Math.min(1,(age-0.2)/2.2); ctx.globalAlpha=Math.min(0.75,(7-age)/2); ctx.fillStyle='#35050a'; ctx.beginPath(); ctx.ellipse(x+c.dir*6,y+1,3+10*g,2+5*g,0,0,6.29); ctx.fill(); ctx.globalAlpha=1; }
    if (twitch) { const col=((age*24)|0)%2?'#38e8ff':'#f2feff'; l=tint(l,col); u=tint(u,col); }
    else if (c.m===1) { const col=age<0.5?'rgba(20,10,8,.65)':'rgba(12,10,10,.9)'; l=tint(l,col); u=tint(u,col); }
    else if (c.m===2) { l=tint(l,'rgba(18,22,30,.75)'); u=tint(u,'rgba(18,22,30,.75)'); }
    else if (age<0.08) u = su.flash[ai];
    const k=Math.min(1,Math.max(0,age-(c.m===2?0.25:0))/0.4), e=k*k, w=l.width, end=c.m===1?3.8:7;
    ctx.save(); ctx.translate(x+(twitch?((Math.random()*4-2)|0):0), y);
    if (c.m===1) { const q=Math.min(1,age/1.6); ctx.scale(1+0.2*q,1-0.75*q); ctx.rotate(c.dir*0.25*q); } else { ctx.scale(1,1-0.4*e); ctx.rotate(c.dir*1.5*e); }
    ctx.globalAlpha = Math.min(1, (end-age)/1.2); ctx.drawImage(l,-w/2,-w*0.72); ctx.drawImage(u,-w/2,-w*0.72);
    if (twitch) { ctx.fillStyle='#0f131a'; ctx.fillRect(-1,-19,2,13); for (let r=0;r<3;r++) ctx.fillRect(-5,-17+r*3,10,1); }
    ctx.restore();
    if (c.m===1) { for (let i=0;i<(phone?3:7);i++) { const ph=(t*1.3+i*0.37)%1, ox=((i*7)%13)-6; ctx.globalAlpha=1-age/3.8; ctx.fillStyle=((t*9+i)|0)%2?'#ff7a1e':'#ffd25a'; ctx.fillRect(x+ox,y-2-((i*5)%9),1,1); if(!phone){ctx.globalAlpha=(1-ph)*0.4*(1-age/3.8);ctx.fillStyle='#8a8f99';ctx.fillRect(x+ox*0.6+Math.sin(t*3+i)*2,y-6-ph*26,2,2);} } ctx.globalAlpha=1; }
  }
}
const wrap = document.getElementById('game-wrap');
const blockCombatTouch = e => { if (!DS.fx.running || DS.fx.paused || DS.ui.isAnyModalOpen()) return; if (e.target.closest('button, input, select, .modal-scroll')) return; if (e.cancelable) e.preventDefault(); };
wrap.addEventListener('touchstart', blockCombatTouch, { passive:false });
wrap.addEventListener('touchmove', blockCombatTouch, { passive:false });
canvas.addEventListener('contextmenu', e => e.preventDefault());
document.getElementById('controls-layer').addEventListener('contextmenu', e => e.preventDefault());
let hitmarkerTimer = 0, hitmarkerKill = false, lastTrackedKills = 0, lastTrackedDmg = 0, lastTrackedWave = 1, lastWasRunning = false, fanfareHideTimer = null;
function triggerHitmarker(isKill=false) { hitmarkerTimer = isKill ? 0.24 : 0.12; hitmarkerKill = (hitmarkerKill && hitmarkerTimer > 0.08) ? true : !!isKill; }
function triggerWaveFanfare(cw) {
  const el = document.getElementById('wave-fanfare'), title = document.getElementById('fanfare-title');
  if (title) title.textContent = 'WAVE ' + String(cw).padStart(2,'0') + ' CLEARED!';
  if (el) { el.classList.remove('hidden'); el.style.animation='none'; void el.offsetWidth; el.style.animation=''; clearTimeout(fanfareHideTimer); fanfareHideTimer = setTimeout(() => el.classList.add('hidden'), 2050); }
  if (DS.audio) { DS.audio.play('perk_buy', false); setTimeout(() => DS.audio.play('overclock', false), 140); }
}
DS.art = Object.assign(DS.art || {}, { triggerHitmarker, triggerWaveFanfare });
const wrapAngleDiff = (a,b) => ((b-a+Math.PI*3)%(Math.PI*2))-Math.PI;
const lerpAngle = (a,b,t) => a + wrapAngleDiff(a,b)*t;
function spawnFootDust(x,y,z,fl,vx,vy,cnt=2) {
  if (DS.settings.gfxMode === 'phone') return;
  for (let i=0;i<cnt;i++) { if (footDust.length>=48) footDust.shift(); footDust.push({ x:x+(Math.random()-0.5)*4.5, y:y+(Math.random()-0.5)*2.5, z:z+0.5+Math.random()*1.2, floor:fl, vx:-vx*0.14+(Math.random()-0.5)*14, vy:-vy*0.14+(Math.random()-0.5)*8, vz:8+Math.random()*12, size:Math.random()<0.45?2:1, col:Math.random()<0.5?'#8fa0b5':'#b8c4d4', life:0.24+Math.random()*0.16, maxLife:0.40 }); }
}
function getPlayerAnim(pl) {
  let pa = playerAnim.get(pl.id);
  if (!pa) {
    const ang = pl.upperAngle||0, anc = getScarfAnchor(pl.x,pl.y,pl.z,ang,pl.classId||'assault'), st = SCARF_STYLES[pl.classId]||SCARF_STYLES.assault;
    pa = { rx:pl.x, ry:pl.y, rz:pl.z, visLegsAngle:pl.legsAngle||ang, visUpperAngle:ang, vx:pl.vx||0, vy:pl.vy||0, prevX:pl.x, prevY:pl.y, prevZ:pl.z, stridePhase:pl.stridePhase||0, lastStepIdx:Math.floor((pl.stridePhase||0)/Math.PI), leanX:0, leanY:0, squashX:1, squashY:1, prevDash:(pl.dashTimer||0)>0, prevRecoil:pl.recoilKick||0, recoilSnap:0, idleTime:Math.random()*4, scarfNodes:[1,2,3].map(i=>({x:anc.x-Math.cos(ang)*st.segLen*i,y:anc.y-Math.sin(ang)*st.segLen*i,z:anc.z-i*0.9})) };
    playerAnim.set(pl.id, pa);
  }
  return pa;
}
function updatePlayerAnims(dt) {
  const S = DS.state, ids = new Set(), sd = Math.max(0.001, Math.min(0.05, dt)), t = S.time || 0;
  for (const pl of S.players) {
    ids.add(pl.id); const pa = getPlayerAnim(pl), jd = Math.hypot(pl.x-pa.rx, pl.y-pa.ry);
    if (jd > 58 || pl.dead) {
      pa.rx=pl.x; pa.ry=pl.y; pa.rz=pl.z; pa.visLegsAngle=pl.legsAngle||0; pa.visUpperAngle=pl.upperAngle||0; pa.vx=0; pa.vy=0;
      const anc=getScarfAnchor(pl.x,pl.y,pl.z,pa.visUpperAngle,pl.classId||'assault'), st=SCARF_STYLES[pl.classId]||SCARF_STYLES.assault;
      for (let i=0;i<3;i++) { pa.scarfNodes[i].x=anc.x-Math.cos(pa.visUpperAngle)*st.segLen*(i+1); pa.scarfNodes[i].y=anc.y-Math.sin(pa.visUpperAngle)*st.segLen*(i+1); pa.scarfNodes[i].z=anc.z-(i+1)*0.9; }
    } else {
      const pA=Math.min(1,sd*24), rVx=(pl.x-pa.prevX)/sd, rVy=(pl.y-pa.prevY)/sd; pa.prevX=pl.x; pa.prevY=pl.y;
      pa.rx+=(pl.x-pa.rx)*pA; pa.ry+=(pl.y-pa.ry)*pA; pa.rz+=(pl.z-pa.rz)*Math.min(1,sd*22);
      pa.vx+=((Math.hypot(pl.vx||0,pl.vy||0)>2?pl.vx:rVx)-pa.vx)*Math.min(1,sd*16);
      pa.vy+=((Math.hypot(pl.vx||0,pl.vy||0)>2?pl.vy:rVy)-pa.vy)*Math.min(1,sd*16);
      pa.visLegsAngle=lerpAngle(pa.visLegsAngle,pl.legsAngle||0,Math.min(1,sd*18)); pa.visUpperAngle=lerpAngle(pa.visUpperAngle,pl.upperAngle||0,Math.min(1,sd*26));
    }
    const spd = Math.hypot(pa.vx, pa.vy);
    if (spd>10 && !pl.downed && !pl.dead && !pl.reconnecting) { pa.stridePhase+=Math.min(18,spd*0.145)*sd; pa.idleTime=0; const si=Math.floor(pa.stridePhase/Math.PI); if(si!==pa.lastStepIdx){pa.lastStepIdx=si;if(spd>52)spawnFootDust(pa.rx,pa.ry,pa.rz,pl.floor,pa.vx,pa.vy,2);} } else pa.idleTime+=sd;
    const cR=pl.recoilKick||0; if(cR>pa.prevRecoil+0.35)pa.recoilSnap=Math.min(2.6,pa.recoilSnap+1.8); pa.prevRecoil=cR; pa.recoilSnap=Math.max(0,pa.recoilSnap-sd*18);
    pa.leanX+=((Math.max(-2.2,Math.min(2.2,pa.vx*0.018))-Math.cos(pa.visUpperAngle)*pa.recoilSnap*0.65+(pl.leanX||0)*0.35)-pa.leanX)*Math.min(1,sd*18);
    pa.leanY+=((Math.max(-1.6,Math.min(1.6,pa.vy*0.012))-Math.sin(pa.visUpperAngle)*pa.recoilSnap*0.45+(pl.leanY||0)*0.35)-pa.leanY)*Math.min(1,sd*18);
    const isD=(pl.dashTimer||0)>0; if(isD&&!pa.prevDash){pa.squashX=1.24;pa.squashY=0.80;spawnFootDust(pa.rx,pa.ry,pa.rz,pl.floor,pa.vx*1.4,pa.vy*1.4,4);} else if(!isD&&pa.prevDash){pa.squashX=0.86;pa.squashY=1.15;} else if((pa.prevZ-pl.z)>2.2){pa.squashX=1.18;pa.squashY=0.84;spawnFootDust(pa.rx,pa.ry,pa.rz,pl.floor,0,0,3);}
    pa.prevDash=isD; pa.prevZ=pl.z; pa.squashX+=((isD?1.16:1)-pa.squashX)*Math.min(1,sd*15); pa.squashY+=((isD?0.87:1)-pa.squashY)*Math.min(1,sd*15);
    const st=SCARF_STYLES[pl.classId]||SCARF_STYLES.assault, anc=getScarfAnchor(pa.rx+pa.leanX*0.5,pa.ry+pa.leanY*0.35,pa.rz,pa.visUpperAngle,pl.classId||'assault'), wA=pa.visUpperAngle+Math.PI, px=-Math.sin(wA), py=Math.cos(wA), wB=isD?22:(spd>15?9:13);
    let pX=anc.x, pY=anc.y, pZ=anc.z;
    for (let i=0;i<3;i++) {
      const nd=pa.scarfNodes[i], ph=t*st.windFreq-i*1.15+pl.id*1.7, fl=Math.sin(ph)*(st.windAmp*(0.7+i*0.45)), li=Math.cos(ph*1.35)*(0.6+i*0.35);
      nd.x+=(Math.cos(wA)*wB+px*fl*8)*sd; nd.y+=(Math.sin(wA)*wB+py*fl*8)*sd; nd.z+=((-2.8+li*2.5)-(nd.z-(pZ-0.8)))*Math.min(1,sd*7.5);
      const fZ=pl.floor*C.FLOOR_HEIGHT+2; if(nd.z<fZ)nd.z=fZ;
      const dx=nd.x-pX,dy=nd.y-pY,dz=nd.z-pZ,d=Math.hypot(dx,dy,dz)||0.001,tL=st.segLen*(isD?1.18:1);
      if(d>tL){const s=tL/d;nd.x=pX+dx*s;nd.y=pY+dy*s;nd.z=pZ+dz*s;} pX=nd.x;pY=nd.y;pZ=nd.z;
    }
  }
  for (const id of playerAnim.keys()) if (!ids.has(id)) playerAnim.delete(id);
  for (let i=footDust.length-1;i>=0;i--) { const fd=footDust[i]; fd.life-=sd; fd.x+=fd.vx*sd; fd.y+=fd.vy*sd; fd.z+=fd.vz*sd; fd.vx*=Math.pow(0.08,sd); fd.vy*=Math.pow(0.08,sd); fd.vz-=22*sd; if(fd.life<=0)footDust.splice(i,1); }
}
function getAnimTracker(k,ix,iy,ia){let tr=animTrack.get(k);if(!tr){tr={visualAngle:ia,moveAngle:ia,walkPhase:0,lastStepIdx:0,armRecoilL:0,armRecoilR:0,flashL:0,flashR:0,prevRecoilL:0,prevRecoilR:0,prevFireTimer:0,fireAlt:0,strikeAnimTimer:0,specialAnimTimer:0,lastX:ix,lastY:iy,lastPivotDust:0,lastCasing:0};animTrack.set(k,tr);}return tr;}
function updateVisualFXLists(dt) {
  const S=DS.state, ids=new Set();
  for (const t of S.turrets) {
    if (t.kind!=='mech') continue; ids.add(t.id);
    if (!seenMechs.has(t.id)) { mechSummons.push({id:t.id,x:t.x,y:t.y,z:t.z,floor:t.floor,timer:0.85,maxTimer:0.85,angle:t.angle||0}); if(DS.sim&&DS.sim.spawnBurst)DS.sim.spawnBurst(t.x,t.y,t.z+10,'#38d2ff',14,65); DS.fx.shake=Math.max(DS.fx.shake,3.8); }
    const tr=getAnimTracker('mech_'+t.id,t.x,t.y,t.angle||0), diff=wrapAngleDiff(tr.visualAngle,t.angle||0); tr.visualAngle+=diff*Math.min(1,dt*10);
    const av=Math.max(-10,Math.min(10,diff/Math.max(0.001,dt))), dx=t.x-tr.lastX, dy=t.y-tr.lastY, dSt=Math.hypot(dx,dy); tr.lastX=t.x; tr.lastY=t.y;
    const vx=t.vx!==undefined?t.vx:(dx/Math.max(0.001,dt)), vy=t.vy!==undefined?t.vy:(dy/Math.max(0.001,dt)), spd=Math.hypot(vx,vy);
    if (spd>3||dSt>0.04) { const mvA=Math.atan2(spd>3?vy:dy,spd>3?vx:dx), bp=(Math.cos(tr.visualAngle)*Math.cos(mvA)+Math.sin(tr.visualAngle)*Math.sin(mvA))<-0.25; tr.moveAngle+=wrapAngleDiff(tr.moveAngle,bp?mvA+Math.PI:mvA)*Math.min(1,dt*9.5); const sd=Math.max(dSt,spd*dt*0.55)*0.22; tr.walkPhase+=bp?-sd:sd; const si=Math.floor(tr.walkPhase/Math.PI); if(si!==tr.lastStepIdx){tr.lastStepIdx=si;const s=(si%2===0)?-1:1;if(DS.sim&&DS.sim.spawnBurst)DS.sim.spawnBurst(t.x-Math.sin(tr.moveAngle)*9*s,t.y+Math.cos(tr.moveAngle)*9*s,t.z,'#95a0af',3,25);} }
    else { tr.moveAngle+=wrapAngleDiff(tr.moveAngle,tr.visualAngle)*Math.min(1,dt*2.2); if(Math.abs(av)>2.8&&S.time-tr.lastPivotDust>0.2){tr.lastPivotDust=S.time;if(DS.sim&&DS.sim.spawnBurst)DS.sim.spawnBurst(t.x,t.y,t.z,'#9aa6b5',2,22);} }
    const cL=t.recoilL||0,cR=t.recoilR||0; let fL=cL>tr.prevRecoilL+0.45,fR=cR>tr.prevRecoilR+0.45;
    if (!fL&&!fR&&(t.fireTimer||0)>tr.prevFireTimer+0.04) { tr.fireAlt=1-tr.fireAlt; if(tr.fireAlt===0)fL=true;else fR=true; }
    const ej = side => { if(S.time-tr.lastCasing<0.08||DS.fx.casings.length>=54||DS.settings.gfxMode==='phone')return; tr.lastCasing=S.time; const aa=side<0?(t.armAngleL??tr.visualAngle):(t.armAngleR??tr.visualAngle),sx=t.x-Math.sin(tr.visualAngle)*14.5*side,sy=t.y+Math.cos(tr.visualAngle)*14.5*side,a=aa+side*Math.PI*0.56; DS.fx.casings.push({x:sx+Math.cos(aa)*20,y:sy+Math.sin(aa)*20,z:t.z+22/C.Z_SCALE,floorZ:t.floor*C.FLOOR_HEIGHT,vx:Math.cos(a)*(34+Math.random()*18),vy:Math.sin(a)*(24+Math.random()*14),vz:44,rot:0,vrot:18,color:'#f1c40f',kind:'brass',life:1.25}); };
    if(fL){tr.armRecoilL=4.2;tr.flashL=0.075;ej(-1);} if(fR){tr.armRecoilR=4.2;tr.flashR=0.075;ej(1);}
    tr.armRecoilL=Math.max(cL*0.9,Math.max(0,tr.armRecoilL-dt*24)); tr.armRecoilR=Math.max(cR*0.9,Math.max(0,tr.armRecoilR-dt*24)); tr.flashL=Math.max(0,tr.flashL-dt); tr.flashR=Math.max(0,tr.flashR-dt);
    tr.prevRecoilL=cL; tr.prevRecoilR=cR; tr.prevFireTimer=t.fireTimer||0; seenMechs.set(t.id,{x:t.x,y:t.y,z:t.z,floor:t.floor,angle:tr.visualAngle});
  }
  for (const [id,info] of seenMechs.entries()) if(!ids.has(id)){seenMechs.delete(id);animTrack.delete('mech_'+id);DS.fx.shake=Math.max(DS.fx.shake,5.2);if(DS.audio)DS.audio.play('explosion',false);if(DS.sim&&DS.sim.handleFx)DS.sim.handleFx({k:'explosion',x:info.x,y:info.y,z:info.z+8,f:info.floor,maxR:76,shk:5});mechWrecks.push({x:info.x,y:info.y,z:info.z,floor:info.floor,angle:info.angle,timer:2.5,maxTimer:2.5,nextSmoke:0.08,nextBurst:0.22});}
  for (let i=mechSummons.length-1;i>=0;i--){mechSummons[i].timer-=dt;if(mechSummons[i].timer<=0)mechSummons.splice(i,1);}
  for (let i=mechWrecks.length-1;i>=0;i--){const wr=mechWrecks[i];wr.timer-=dt;wr.nextSmoke-=dt;if(wr.nextSmoke<=0){wr.nextSmoke=0.13;if(DS.fx.smokeTrails.length<100)DS.fx.smokeTrails.push({x:wr.x+(Math.random()-0.5)*20,y:wr.y+(Math.random()-0.5)*10,z:wr.z+14+Math.random()*10,floor:wr.floor,col:Math.random()<0.32?'rgba(255,140,40,0.85)':'rgba(65,72,82,0.78)',life:0.65,maxLife:0.65});}if(wr.timer>1.2){wr.nextBurst-=dt;if(wr.nextBurst<=0){wr.nextBurst=0.36;if(DS.sim&&DS.sim.spawnBurst)DS.sim.spawnBurst(wr.x+(Math.random()-0.5)*26,wr.y+(Math.random()-0.5)*12,wr.z+10,Math.random()<0.5?'#ff9900':'#38d2ff',8,50);if(DS.audio)DS.audio.play('Bang 2',false);}}if(wr.timer<=0)mechWrecks.splice(i,1);}
}
function drawMechSummonFX(sm) {
  const [ix,iy]=worldToScreen(sm.x,sm.y,sm.z), fr=1-sm.timer/sm.maxTimer;
  if(fr<0.65){const bg=ctx.createLinearGradient(ix-22,0,ix+22,0);bg.addColorStop(0,'rgba(56,210,255,0)');bg.addColorStop(0.5,'rgba(180,245,255,'+((1-fr/0.65)*0.65)+')');bg.addColorStop(1,'rgba(56,210,255,0)');ctx.fillStyle=bg;ctx.fillRect(Math.round(ix-24),0,48,Math.round(iy+4));}
  for(let k=0;k<5;k++){const a=DS.state.time*16+(k*Math.PI*2)/5,rad=(1-fr)*38+8,ox=ix+Math.cos(a)*rad,oy=iy-22+Math.sin(a)*rad*0.65,tx=ix+(Math.random()-0.5)*18,ty=iy-12-Math.random()*26;ctx.strokeStyle=k%2===0?'#38d2ff':'#f1c40f';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(ox,oy);ctx.lineTo((ox+tx)*0.5+(Math.random()-0.5)*8,(oy+ty)*0.5+(Math.random()-0.5)*8);ctx.lineTo(tx,ty);ctx.stroke();}
  const rr=12+fr*52;ctx.strokeStyle='rgba(241,196,15,'+((1-fr)*0.9)+')';ctx.lineWidth=1.5;ctx.beginPath();ctx.ellipse(Math.round(ix),Math.round(iy),rr,rr*C.Y_SQUASH,0,0,Math.PI*2);ctx.stroke();
}
function draw25DBox(rx,ry,rw,rh,bz,hz,tc,fc,sc) {
  const [sx,syt]=worldToScreen(rx,ry,bz+hz),[,syb]=worldToScreen(rx,ry+rh,bz),[,syft]=worldToScreen(rx,ry+rh,bz+hz);
  const px=Math.round(sx),pyt=Math.round(syt),pw=Math.round(rw),pht=Math.max(1,Math.round(syft-syt)),phf=Math.max(1,Math.round(syb-syft));
  ctx.fillStyle=fc;ctx.fillRect(px,pyt+pht,pw,phf);ctx.fillStyle=tc;ctx.fillRect(px,pyt,pw,pht);ctx.fillStyle='rgba(0,0,0,0.28)';ctx.fillRect(px,pyt+pht-1,pw,1);if(sc){ctx.fillStyle=sc;ctx.fillRect(px+pw-2,pyt,2,pht+phf);}
}
function drawCityBuildingWall(w,hotel,dim=1) {
  const bz=w.floor*C.FLOOR_HEIGHT,top=hotel?'#b3543d':'#8b96a6',face=hotel?'#8a3e2c':'#6c7685',mortar=hotel?'#5c261b':'#464e59';
  ctx.save();ctx.globalAlpha*=dim;draw25DBox(w.x,w.y,w.w,w.h,bz,w.heightZ,top,face,hotel?'#54271e':'#3c444e');
  const [sx,sy]=worldToScreen(w.x,w.y,bz+w.heightZ),[,syF]=worldToScreen(w.x,w.y+w.h,bz+w.heightZ),[,syB]=worldToScreen(w.x,w.y+w.h,bz);
  const x=Math.round(sx),y=Math.round(sy),width=Math.max(1,Math.round(w.w)),td=Math.max(1,Math.round(syF-sy)),fh=Math.max(2,Math.round(syB-syF)),co=Math.max(4,Math.floor(fh/3));
  ctx.fillStyle=mortar;for(let yy=co;yy<fh;yy+=co){ctx.fillRect(x,y+td+yy,width,1);const off=((Math.floor(yy/co)%2)*8);for(let xx=x+off+8;xx<x+width;xx+=16)ctx.fillRect(xx,y+td+yy-co,1,co);}
  if(hotel){for(let yy=1;yy<td;yy+=4){ctx.fillStyle=yy%2?'#9a4933':'#743021';ctx.fillRect(x+1,y+yy,width-2,1);}}
  else{for(let xx=x+24;xx<x+width;xx+=28){ctx.fillStyle=mortar;ctx.fillRect(xx,y+td+1,1,Math.max(1,fh-2));}for(let xx=x+2;xx<x+width-2;xx+=28){ctx.fillStyle='#98a3b2';ctx.fillRect(xx,y+td+2,Math.min(16,width-(xx-x)-2),1);}}
  if((hotel?Math.abs(w.y-70)<1:Math.abs(w.y-570)<1)&&w.w>=70){const cnt=Math.max(1,Math.floor((width-28)/86));for(let i=0;i<cnt;i++){const wx=x+18+i*86,wy=y+td+3,wh=Math.max(7,Math.min(11,fh-5));ctx.fillStyle='#0f131a';ctx.fillRect(wx-1,wy-1,20,wh+2);ctx.fillStyle='#1b2636';ctx.fillRect(wx,wy,18,wh);ctx.fillStyle=hotel?'#5c7890':'#7894a8';ctx.fillRect(wx+2,wy+2,13,Math.max(2,wh-4));ctx.fillStyle='#0f131a';ctx.fillRect(wx+9,wy,1,wh);ctx.fillStyle='#c8dce7';ctx.fillRect(wx+3,wy+2,4,1);}}
  if((w.x===90&&w.y===70)||(w.x===800&&w.y===570)){const px=x+Math.max(8,width-42),py=y+td+Math.max(3,Math.floor(fh*0.43));ctx.fillStyle='#0f131a';ctx.fillRect(px-1,py-1,20,15);ctx.fillStyle=hotel?'#c0aa83':'#aeb9bd';ctx.fillRect(px,py,18,13);ctx.fillStyle=hotel?'#74372d':'#8b3535';ctx.fillRect(px+2,py+2,14,2);ctx.fillRect(px+2,py+6,8,1);ctx.fillRect(px+2,py+9,11,1);}
  ctx.fillStyle=hotel?'#d07a58':'#aeb8c5';ctx.fillRect(x,y,width,1);ctx.strokeStyle='#0f131a';ctx.lineWidth=1;ctx.strokeRect(x-0.5,y-0.5,width+1,td+fh+1);ctx.restore();
}
function drawInteriorProp(kind,x,y,w,h,fl) {
  const z=fl*C.FLOOR_HEIGHT, p=kind==='hotel_desk'?['#76513a','#4d3328','#a77a50']:kind==='wood_table'?['#785438','#4b3225','#b48759']:kind==='police_desk'?['#535e6b','#303943','#8793a1']:['#42505d','#202a34','#71808c'];
  const [sx,sy]=worldToScreen(x,y,z+10),[,by]=worldToScreen(x,y+h,z),px=Math.round(sx),py=Math.round(sy),pw=Math.round(w),ph=Math.max(5,Math.round(by-sy));
  draw25DBox(x,y,w,h,z,10,p[0],p[1],p[1]);ctx.fillStyle='#0f131a';ctx.fillRect(px-1,py-1,pw+2,ph+2);ctx.fillStyle=p[0];ctx.fillRect(px,py,pw,Math.max(3,ph-2));ctx.fillStyle=p[2];ctx.fillRect(px+2,py+1,Math.max(1,pw-4),1);ctx.fillStyle='#0f131a';ctx.fillRect(px,py+ph-2,pw,2);
  if(kind==='hotel_desk'){ctx.fillStyle='#c69757';ctx.fillRect(px+3,py+2,pw-6,1);ctx.fillStyle='#e3c178';ctx.fillRect(px+pw-7,py+3,2,2);}
  else if(kind==='police_desk'){ctx.fillStyle='#151b23';ctx.fillRect(px+Math.floor(pw*0.22),py+2,Math.floor(pw*0.5),Math.max(2,ph-5));ctx.fillStyle='#5ce1ff';ctx.fillRect(px+Math.floor(pw*0.28),py+3,Math.floor(pw*0.38),1);}
  else if(kind==='armory_locker'){ctx.fillStyle='#0f131a';ctx.fillRect(px+Math.floor(pw*0.68),py+3,1,Math.max(2,ph-6));ctx.fillStyle='#91a0ae';ctx.fillRect(px+3,py+3,pw-7,1);}
  else if(kind==='fallen_shelf'){ctx.fillStyle='#34241d';ctx.fillRect(px+2,py+4,pw-4,Math.max(2,ph-6));for(let i=0;i<5;i++){ctx.fillStyle=['#8a4e3c','#d0b06a','#567087','#9a7048','#667b75'][i];ctx.fillRect(px+4+i*5,py+3+(i%2),3,Math.max(2,ph-8));}}
  else if(kind==='weapon_rack'){ctx.fillStyle='#1a2028';ctx.fillRect(px+3,py+3,pw-6,1);for(let i=0;i<3;i++){const gx=px+10+i*18;ctx.fillStyle='#0f131a';ctx.fillRect(gx,py+4,3,Math.max(3,ph-8));ctx.fillStyle=i===1?'#73808e':'#9a784d';ctx.fillRect(gx+1,py+5,1,Math.max(2,ph-10));}}
  else if(kind==='warm_sconce'||kind==='blue_beacon'){const gl=kind==='warm_sconce'?'#ffc05a':'#5ce1ff';ctx.fillStyle='#0f131a';ctx.fillRect(px+Math.floor(pw/2)-4,py-6,9,11);ctx.fillStyle=gl;ctx.fillRect(px+Math.floor(pw/2)-2,py-4,5,6);ctx.fillStyle='#fff1b0';ctx.fillRect(px+Math.floor(pw/2)-1,py-3,2,3);}
  else if(kind==='broken_pillar'){ctx.fillStyle='#0f131a';ctx.fillRect(px,py-3,pw,ph+4);for(let r=0;r<3;r++){ctx.fillStyle=r%2?'#713226':'#8a3e2c';ctx.fillRect(px+1,py-2+r*4,pw-2,3);}ctx.fillStyle='#b3543d';ctx.fillRect(px+3,py-4,pw-7,2);}
}
function drawCityStoryProp(p) {
  const z=p.floor*C.FLOOR_HEIGHT,ixy=worldToScreen(p.x,p.y,z),ix=Math.round(ixy[0]),iy=Math.round(ixy[1]);
  drawShadow(ctx,p.x,p.y,z,Math.max(4,p.w*0.42),Math.max(2,p.h*0.38));
  if(p.kind==='burning_barrel'){draw25DBox(p.x,p.y,p.w,p.h,z,10,'#4b3a2a','#25272a','#0f131a');const[tx,ty]=worldToScreen(p.x+p.w*0.5,p.y,z+10),fx=Math.round(tx),fy=Math.round(ty),fl=Math.sin(DS.state.time*17+p.x)*1.5;ctx.fillStyle='#ff7028';ctx.fillRect(fx-2,Math.round(fy-7+fl),4,5);ctx.fillStyle='#ffd45e';ctx.fillRect(fx-1,Math.round(fy-6+fl),2,3);}
  else if(p.kind==='streetlamp'){const[,hy]=worldToScreen(p.x,p.y,z+34);ctx.fillStyle='#0f131a';ctx.fillRect(ix-1,Math.round(hy),3,Math.max(2,iy-Math.round(hy)));ctx.fillRect(ix-7,Math.round(hy)-1,12,2);ctx.fillStyle='#c3813c';ctx.fillRect(ix-4,Math.round(hy)-2,8,2);ctx.fillStyle='#ffcb72';ctx.fillRect(ix-2,Math.round(hy)-2,4,1);}
  else if(p.kind==='checkpoint_arc'){for(const [ox,oy] of [[-22,0],[-13,5],[-4,7],[5,7],[14,5],[23,0]])draw25DBox(p.x+ox,p.y+oy,9,6,z,5,'#a8956f','#776648','#4a4235');}
  else if(p.kind==='warning_sign'){const[tx,ty]=worldToScreen(p.x,p.y,z+19);ctx.fillStyle='#5c6670';ctx.fillRect(ix,Math.round(ty),1,Math.max(7,Math.round(iy-ty)));ctx.fillStyle='#0f131a';ctx.fillRect(Math.round(tx)-9,Math.round(ty)-11,16,12);ctx.fillStyle='#dbbd64';ctx.fillRect(Math.round(tx)-8,Math.round(ty)-10,14,10);ctx.fillStyle='#a72e32';ctx.fillRect(Math.round(tx)-6,Math.round(ty)-5,10,2);}
  else if(p.kind==='ammo_crate'||p.kind==='medical_crate'){const m=p.kind==='medical_crate';draw25DBox(p.x,p.y,p.w,p.h,z,m?8:10,m?'#586452':'#76603e',m?'#343d36':'#4b3b2a','#0f131a');const[sx,sy]=worldToScreen(p.x+2,p.y,z+(m?8:10)),x=Math.round(sx),y=Math.round(sy);if(m){ctx.fillStyle='#a8323c';ctx.fillRect(x+Math.round(p.w*0.5)-1,y+3,4,1);ctx.fillRect(x+Math.round(p.w*0.5),y+2,2,4);}else{ctx.fillStyle='#d6bd75';ctx.fillRect(x+3,y+4,5,1);}}
  else if(p.kind==='suitcase'){ctx.save();ctx.translate(ix,iy);ctx.rotate(p.rot||0);ctx.fillStyle='#0f131a';ctx.fillRect(-8,-4,16,9);ctx.fillStyle='#635247';ctx.fillRect(-7,-3,14,7);ctx.fillStyle='#bd9b63';ctx.fillRect(5,-2,1,2);ctx.restore();}
  else if(p.kind==='traffic_cone'){const[tx,ty]=worldToScreen(p.x,p.y,z+7);ctx.fillStyle='#d9502e';ctx.beginPath();ctx.moveTo(Math.round(tx),Math.round(ty));ctx.lineTo(ix+3,iy);ctx.lineTo(ix-3,iy);ctx.closePath();ctx.fill();ctx.fillStyle='#f2e4c4';ctx.fillRect(ix-2,iy-3,4,1);}
  else if(p.kind==='burned_hulk'){draw25DBox(p.x,p.y,p.w,p.h,z,8,'#2d3034','#191d23','#0f131a');const[sx,sy]=worldToScreen(p.x+4,p.y+2,z+8);ctx.fillStyle='#2c3944';ctx.fillRect(Math.round(sx+8),Math.round(sy+2),14,2);}
  else if(p.kind==='stretcher'){draw25DBox(p.x,p.y,p.w,p.h,z,4,'#b6b0a4','#4a4b4a','#0f131a');const[sx,sy]=worldToScreen(p.x+2,p.y,z+4);ctx.fillStyle='#d7d0bf';ctx.fillRect(Math.round(sx+2),Math.round(sy+1),Math.round(p.w-8),2);ctx.fillStyle='#a8323c';ctx.fillRect(Math.round(sx+p.w*0.5-1),Math.round(sy+1),3,1);}
}
function drawWallBlock(w,dim=1) {
  const bz=w.floor*C.FLOOR_HEIGHT;
  if(w.kind==='bus_burned'){draw25DBox(w.x,w.y,w.w,w.h,bz,w.heightZ,'#e2aa3e','#b58024','#6e4b14');const[wx,wy]=worldToScreen(w.x,w.y,bz+w.heightZ),[,wyF]=worldToScreen(w.x,w.y+w.h,bz+w.heightZ),[,wyB]=worldToScreen(w.x,w.y+w.h,bz),px=Math.round(wx),py=Math.round(wy),pw=Math.round(w.w),ptH=Math.max(1,Math.round(wyF-wy)),pfH=Math.max(1,Math.round(wyB-wyF)),totH=ptH+pfH;ctx.strokeStyle='#0f131a';ctx.lineWidth=1;ctx.strokeRect(px-0.5,py-0.5,pw+1,totH+1);ctx.fillStyle='#f5c64f';ctx.fillRect(px+2,py+2,pw-4,Math.max(2,ptH-4));for(let i=0;i<6;i++){const vx=px+16+i*14,vy=py+ptH+2,vh=Math.max(3,Math.min(6,pfH-6));ctx.fillStyle='#0f131a';ctx.fillRect(vx-1,vy-1,12,vh+2);ctx.fillStyle='#1b2636';ctx.fillRect(vx,vy,10,vh);ctx.fillStyle='#6ba4d9';ctx.fillRect(vx+1,vy+1,3,1);}for(const tx of [px+18,px+pw-30]){ctx.fillStyle='#0f131a';ctx.fillRect(tx,py+totH-3,12,5);ctx.fillStyle='#4a5360';ctx.fillRect(tx+3,py+totH-1,6,2);}return;}
  if(w.kind==='car_police'){draw25DBox(w.x,w.y,w.w,w.h,bz,w.heightZ,'#56657c','#2f3a4e','#0f131a');const[wx,wy]=worldToScreen(w.x,w.y,bz+w.heightZ),[,wyF]=worldToScreen(w.x,w.y+w.h,bz+w.heightZ),[,wyB]=worldToScreen(w.x,w.y+w.h,bz),px=Math.round(wx),py=Math.round(wy),pw=Math.round(w.w),ptH=Math.max(4,Math.round(wyF-wy)),pfH=Math.max(3,Math.round(wyB-wyF)),totH=ptH+pfH;ctx.strokeStyle='#0f131a';ctx.lineWidth=1;ctx.strokeRect(px-0.5,py-0.5,pw+1,totH+1);ctx.fillStyle='#dce4f0';ctx.fillRect(px+Math.round(pw*0.26),py+1,Math.round(pw*0.44),ptH-2);const red=Math.floor(DS.state.time*8)%2===0,lx=px+Math.round(pw*0.46);ctx.fillStyle=red?'#ff4b3f':'#7c2730';ctx.fillRect(lx,py+2,4,Math.max(2,Math.floor((ptH-4)*0.5)));ctx.fillStyle=red?'#244872':'#50a9ff';ctx.fillRect(lx,py+2+Math.max(2,Math.floor((ptH-4)*0.5)),4,Math.max(2,Math.ceil((ptH-4)*0.5)));ctx.fillStyle='#fff3a8';ctx.fillRect(px+pw-2,py+2,2,4);ctx.fillRect(px+pw-2,py+ptH-6,2,4);ctx.fillStyle='#0f131a';ctx.fillRect(px+7,py+totH-3,11,4);ctx.fillRect(px+pw-18,py+totH-3,11,4);return;}
  if(w.kind==='sandbag'){const[wx,wy]=worldToScreen(w.x,w.y,bz+w.heightZ),[,wyB]=worldToScreen(w.x,w.y+w.h,bz),px=Math.round(wx),py=Math.round(wy),pw=Math.round(w.w),ph=Math.max(6,Math.round(wyB-wy)),bh=Math.max(3,Math.ceil(ph/2));ctx.fillStyle='#0f131a';ctx.fillRect(px-1,py-1,pw+2,ph+2);for(let r=0;r<2;r++){const ry=py+r*bh,off=(r%2)*5;for(let bx=px-off;bx<px+pw;bx+=10){const sx=Math.max(px,bx),ex=Math.min(px+pw,bx+9),sw=ex-sx;if(sw<=1)continue;ctx.fillStyle=r===0?'#a89166':'#84704c';ctx.fillRect(sx,ry,sw,Math.max(2,bh-1));ctx.fillStyle='#c4ae80';ctx.fillRect(sx+1,ry,Math.max(1,sw-2),1);}}return;}
  if(w.kind==='barrier'){const[wx,wy]=worldToScreen(w.x,w.y,bz+w.heightZ),[,wyF]=worldToScreen(w.x,w.y+w.h,bz+w.heightZ),[,wyB]=worldToScreen(w.x,w.y+w.h,bz),px=Math.round(wx),py=Math.round(wy),pw=Math.round(w.w),ptH=Math.max(2,Math.round(wyF-wy)),pfH=Math.max(3,Math.round(wyB-wyF));ctx.fillStyle='#0f131a';ctx.fillRect(px-1,py-1,pw+2,ptH+pfH+2);ctx.fillStyle='#8c95a3';ctx.fillRect(px,py,pw,ptH);ctx.fillStyle='#626b78';ctx.fillRect(px,py+ptH,pw,pfH);for(let cx=px+3;cx<px+pw-3;cx+=8){ctx.fillStyle='#f2b705';ctx.fillRect(cx,py+ptH+1,4,Math.max(2,pfH-3));ctx.fillStyle='#14181f';ctx.fillRect(cx+4,py+ptH+1,3,Math.max(2,pfH-3));}return;}
  if(w.kind==='heli_wreck'){draw25DBox(w.x,w.y,76,36,bz,18,'#d4dce6','#697485','#424b58');draw25DBox(w.x+76,w.y+12,48,12,bz+4,9,'#b8c3d1','#5c6675','#3c434f');const[hx,hy]=worldToScreen(w.x+36,w.y+18,bz+19);ctx.fillStyle='#d93d43';ctx.fillRect(Math.round(hx)-3,Math.round(hy)-9,6,16);ctx.fillRect(Math.round(hx)-8,Math.round(hy)-4,16,6);return;}
  if(w.kind==='fence'){const[sx,syT]=worldToScreen(w.x,w.y,bz+w.heightZ),[,syB]=worldToScreen(w.x,w.y+w.h,bz);ctx.fillStyle='rgba(130,145,160,0.55)';ctx.fillRect(Math.round(sx),Math.round(syT),Math.round(w.w),1);ctx.fillRect(Math.round(sx),Math.round(syB)-1,Math.round(w.w),1);for(let xx=0;xx<w.w;xx+=6)ctx.fillRect(Math.round(sx+xx),Math.round(syT),1,Math.max(2,Math.round(syB-syT)));return;}
  if(w.kind==='bush'){const[sx,sy]=worldToScreen(w.x+w.w*0.5,w.y+w.h*0.5,bz),ix=Math.round(sx),iy=Math.round(sy);ctx.fillStyle='#22351b';ctx.fillRect(ix-Math.round(w.w*0.45),iy-7,Math.round(w.w*0.9),8);ctx.fillStyle='#314d26';ctx.fillRect(ix-Math.round(w.w*0.38),iy-9,Math.round(w.w*0.76),7);return;}
  if(DS.state.mapId==='city'&&w.floor===1&&(w.kind==='ledge'||w.kind==='ledge_low')){const h=w.x<600;draw25DBox(w.x,w.y,w.w,w.h,bz,w.heightZ,h?'#a9784b':'#a2adba',h?'#654128':'#4e5967','#0f131a');const[sx,sy]=worldToScreen(w.x,w.y,bz+w.heightZ),[,sf]=worldToScreen(w.x,w.y+w.h,bz+w.heightZ),[,sb]=worldToScreen(w.x,w.y+w.h,bz);ctx.strokeStyle='#0f131a';ctx.lineWidth=1;ctx.strokeRect(Math.round(sx)-0.5,Math.round(sy)-0.5,Math.round(w.w)+1,Math.round(sb-sy)+1);ctx.fillStyle=h?'#d1a16a':'#c4cfda';ctx.fillRect(Math.round(sx),Math.round(sy),Math.round(w.w),1);ctx.fillRect(Math.round(sx),Math.round(sf),Math.round(w.w),1);return;}
  if(DS.state.mapId==='city'&&w.floor===0&&w.kind==='concrete'){const h=w.x>=88&&w.x<=420&&w.y>=68&&w.y<=290,a=w.x>=798&&w.x<=1130&&w.y>=568&&w.y<=790;if(h||a){drawCityBuildingWall(w,h,dim);return;}}
  if(w.kind==='apc_wreck'){draw25DBox(w.x,w.y,w.w,w.h,bz,w.heightZ-3,'#4c5844','#2e362a','#1f241c');draw25DBox(w.x+12,w.y+4,24,14,bz+w.heightZ-3,5,'#5b6851','#384132','#262b22');return;}
  if(w.kind==='mil_truck'){draw25DBox(w.x,w.y+2,18,w.h-4,bz,w.heightZ-2,'#4a5743','#2e3528','#1e241b');draw25DBox(w.x+19,w.y,38,w.h,bz,w.heightZ+1,'#635c47','#403b2d','#2b281e');return;}
  draw25DBox(w.x,w.y,w.w,w.h,bz,w.heightZ,w.kind==='car_burned'?'#4a352c':w.kind==='ac_unit'?'#788492':dim<1?'#575e69':(DS.state.mapId==='bunker'?'#525864':'#6c7482'),w.kind==='car_burned'?'#2c1f1a':w.kind==='ac_unit'?'#4f5966':dim<1?'#3b4049':(DS.state.mapId==='bunker'?'#343944':'#4a515d'),'#2c313b');
}
function drawStairs(st) {
  if (!st.diagonal) { const sh=st.h/8; for(let i=0;i<8;i++)draw25DBox(st.x+2,st.y+i*sh,st.w-4,sh+1,st.floorLow*C.FLOOR_HEIGHT+(1-i/8)*C.FLOOR_HEIGHT-3,3,'#8892a2','#525a68',null); return; }
  const w=st.style==='wood',tc=w?'#a67446':'#7e8fa6',hc=w?'#cf9a66':'#b8c7db',rc=w?'#5e3c22':'#3a4657',sc=w?'#75482d':'#4b5664';
  const bZ=st.floorLow*C.FLOOR_HEIGHT,hZ=(st.floorHigh-st.floorLow)*C.FLOOR_HEIGHT,dx=st.x1-st.x0,dy=st.y1-st.y0,pl=Math.hypot(dx,dy)||1,nx=(-dy/pl)*17,ny=(dx/pl)*17;
  const at=(t,s,z)=>worldToScreen(st.x0+dx*t+nx*s,st.y0+dy*t+ny*s,bZ+z).map(Math.round);
  const poly=(pts,f,ol='#0f131a')=>{ctx.fillStyle=f;ctx.beginPath();pts.forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));ctx.closePath();ctx.fill();if(ol){ctx.strokeStyle=ol;ctx.lineWidth=1;ctx.stroke();}};
  const s0=at(0,-1,0),s1=at(1,-1,0),s2=at(1,1,0),s3=at(0,1,0);poly([[s0[0]+3,s0[1]+4],[s1[0]+3,s1[1]+4],[s2[0]+3,s2[1]+4],[s3[0]+3,s3[1]+4]],'rgba(8,10,14,0.54)',null);
  poly([at(0,-1,0),at(1,-1,0),at(1,-1,hZ),at(0,-1,0)],sc);poly([at(0,1,0),at(1,1,0),at(1,1,hZ),at(0,1,0)],w?'#5f3a26':'#394450');
  for(let i=0;i<8;i++){const t=i/8,tt=(i+1)/8,z0=Math.round(hZ*t),z1=Math.round(hZ*tt);poly([at(t,-1,z0),at(t,1,z0),at(tt,1,z1),at(tt,-1,z1)],rc);const tr=[at(t,-1,z1),at(tt,-1,z1),at(tt,1,z1),at(t,1,z1)];poly(tr,tc);ctx.fillStyle=hc;for(let q=0;q<=6;q++)ctx.fillRect(Math.round(tr[0][0]+(tr[3][0]-tr[0][0])*q/6),Math.round(tr[0][1]+(tr[3][1]-tr[0][1])*q/6),1,1);}
}
function drawPixDisc(c2,cx,cy,r,col){const ir=Math.max(1,Math.round(r)),ry=Math.max(1,Math.round(ir*C.Y_SQUASH));c2.fillStyle=col;for(let yy=-ry;yy<=ry;yy++){const f=1-(yy*yy)/(ry*ry+0.01);if(f<0)continue;const hw=Math.round(ir*Math.sqrt(f));if(hw>0)c2.fillRect(Math.round(cx-hw),Math.round(cy+yy),hw*2,1);}}
function drawPixelRing1(c2,cx,cy,r,col,step=3){const rr=Math.max(1,Math.round(r)),sg=Math.max(16,Math.min(128,Math.ceil((Math.PI*2*rr)/step)));c2.fillStyle=col;for(let i=0;i<sg;i++){const a=(i/sg)*Math.PI*2;c2.fillRect(Math.round(cx+Math.cos(a)*rr),Math.round(cy+Math.sin(a)*rr*C.Y_SQUASH),1,1);}}
function drawPixelExplosion(c2,ex){
  const prog=Math.max(0,Math.min(1,1-ex.life/ex.maxLife)),[xx,xy]=worldToScreen(ex.x,ex.y,ex.z+4),ix=Math.round(xx),iy=Math.round(xy),bR=Math.max(10,ex.maxR||ex.r||28),seed=ex.seed===undefined?Math.abs(Math.round(ex.x*7+ex.y*13)):ex.seed,eo=1-Math.pow(1-prog,3),lb=[];
  for(let k=0;k<5;k++){const a=(k/5)*Math.PI*2+((seed%17)*0.19);lb.push({cx:Math.cos(a),cy:Math.sin(a)*C.Y_SQUASH,s:0.42+((seed+k*5)%4)*0.08});}
  if(prog<0.2){const rad=bR*0.48*(0.72+(1-Math.pow(1-prog/0.2,3))*0.28);drawPixDisc(c2,ix,iy,rad*1.34,'#f2561d');drawPixDisc(c2,ix,iy,rad*1.18,'#ff8a2a');drawPixDisc(c2,ix,iy,rad*0.92,prog<0.08?'#fff3a6':'#ffe26b');drawPixDisc(c2,ix,iy,rad*0.54,'#fff');drawPixelRing1(c2,ix,iy,rad*1.48,'#0f131a',3);}
  else if(prog<0.58){const q=(prog-0.2)/0.38,sp=bR*(0.26+eo*0.35),lR=bR*(0.46-q*0.12),rm=q<0.22?'#fff3a6':q<0.45?'#ffe26b':q<0.65?'#ffc23d':q<0.82?'#ff8a2a':'#f2561d';for(const l of lb)drawPixDisc(c2,ix+l.cx*sp,iy+l.cy*sp,lR*l.s+1,'#0f131a');for(const l of lb)drawPixDisc(c2,ix+l.cx*sp,iy+l.cy*sp,lR*l.s,q<0.72?'#c9281f':'#8a1f17');drawPixDisc(c2,ix,iy,bR*0.5,rm);}
  else{const q=(prog-0.58)/0.42,sp=bR*(0.46+eo*0.32),ri=Math.round(q*14);c2.save();c2.globalAlpha*=Math.max(0,(1-q)*0.82);for(const l of lb){const sr=Math.max(3,bR*l.s*(0.52+q*0.14));drawPixDisc(c2,ix+l.cx*sp,iy+l.cy*sp-ri,sr,'rgba(165,175,190,0.28)');drawPixDisc(c2,ix+l.cx*sp,iy+l.cy*sp-ri,sr*0.72,'rgba(110,120,135,0.35)');}c2.restore();}
}
function drawPixelMuzzleFlash(c2,mf){
  const [fx,fy]=worldToScreen(mf.x,mf.y,mf.wz??mf.z),ix=Math.round(fx),iy=Math.round(fy),age=Math.max(0,(mf.maxLife||0.12)-mf.life);if(age>2/60)return;
  const f0=age<=1/60,sc=f0?1:0.62,a=Number.isFinite(mf.angle)?Math.atan2(Math.sin(mf.angle)*C.Y_SQUASH,Math.cos(mf.angle)):-Math.PI*0.5,dx=Math.cos(a),dy=Math.sin(a),nx=-dy,ny=dx,len=Math.max(2,Math.round(10*sc));
  for(let n=1;n<=len;n++){const tp=Math.max(0,Math.round((1-n/(len+1))*2*sc));for(let s=-tp-1;s<=tp+1;s++){c2.fillStyle=Math.abs(s)===tp+1?'#0f131a':(s===0&&n<len*0.42?'#fff3a6':(f0?'#ffe26b':'#ff8a2a'));c2.fillRect(Math.round(ix+dx*n+nx*s),Math.round(iy+dy*n+ny*s),1,1);}}
  c2.fillStyle='#0f131a';c2.fillRect(ix-2,iy-2,5,5);c2.fillStyle=f0?(mf.color||'#ff8a2a'):'#c9281f';c2.fillRect(ix-1,iy-1,3,3);c2.fillStyle='#fff';c2.fillRect(ix,iy,1,1);
}
function drawPixelSmokePuff(c2,sm){if(sm.delay>0)return;const lf=Math.max(0,sm.life/(sm.maxLife||1)),[sx,sy]=worldToScreen(sm.x,sm.y,sm.z),sz=Math.min(18,Math.max(4,Math.round((sm.size||5)*(0.68+(1-lf)*0.72))));c2.save();c2.globalAlpha*=Math.max(0,Math.min(1,lf*1.7));drawPixDisc(c2,sx,sy,sz,'rgba(165,175,190,0.28)');drawPixDisc(c2,sx,sy,sz*0.65,'rgba(110,120,135,0.35)');c2.restore();}
function drawPixelDecal(c2,d){
  const [wx,wy]=worldToScreen(d.x,d.y,d.z),x=Math.round(wx),y=Math.round(wy),fade=d.life===undefined?1:Math.max(0,Math.min(1,d.life/(d.maxLife||1))),mode=d.mode||'scorch';
  c2.save();c2.globalAlpha*=mode==='scorch'?0.82:0.72+fade*0.28;
  if(mode==='scorch'){drawPixelRing1(c2,x+1,y+2,d.r*0.92,'#080b10',2);drawPixelRing1(c2,x,y,d.r*0.76,'#2a1717',3);drawPixelRing1(c2,x-1,y-1,d.r*0.52,'#493026',3);}
  else{const ac=mode==='acid',sd=d.seed||0,o=ac?'#102b19':'#251016',m=ac?'#238d39':'#81222b',hi=ac?'#39ff14':'#b83238',sp=ac?'#b8ff9e':'#e85a60',rad=Math.max(3,Math.round(d.r));c2.fillStyle=o;c2.fillRect(x-2,y-2,5,4);c2.fillStyle=m;c2.fillRect(x-1,y-1,3,2);c2.fillStyle=hi;c2.fillRect(x,y-1,2,2);for(let i=0;i<7;i++){const h=(sd+i*37+Math.floor(d.x*3))%97,a=(i/7)*Math.PI*2+(h%13)*0.11,rr=rad*(0.42+(h%41)/100),sx=Math.round(x+Math.cos(a)*rr),sy=Math.round(y+Math.sin(a)*rr*C.Y_SQUASH);c2.fillStyle=o;c2.fillRect(sx-1,sy-1,2,2);c2.fillStyle=(i%3===0)?sp:hi;c2.fillRect(sx,sy,1,1);}}
  c2.restore();
}
function drawArmoryTerminal(x,y,fl){const[sx,sy]=worldToScreen(x,y,fl*C.FLOOR_HEIGHT),ix=Math.round(sx),iy=Math.round(sy);drawShadow(ctx,x,y,fl*C.FLOOR_HEIGHT,20,8);ctx.fillStyle='#0f131a';ctx.fillRect(ix-16,iy-20,32,22);ctx.fillStyle='#334155';ctx.fillRect(ix-14,iy-19,28,18);ctx.fillStyle='#475569';ctx.fillRect(ix-12,iy-17,24,14);ctx.fillStyle='#f59e0b';ctx.fillRect(ix-13,iy-17,3,12);ctx.fillRect(ix+10,iy-17,3,12);ctx.fillStyle='#0f172a';ctx.fillRect(ix-8,iy-16,16,9);ctx.fillStyle='#38d2ff';ctx.fillRect(ix-6,iy-14,12,2);if(DS.state.players.some(p=>!p.dead&&p.floor===fl&&Math.hypot(p.x-x,p.y-y)<54))drawPixelText(ctx,'[E] ARMORY SHOP',ix,iy-28,'#38d2ff');}
function renderFloor(f) {
  const S=DS.state,lp=S.players.find(pl=>pl.id===DS.net.localPlayerId)||S.players[0],h=DS.map.CITY_HOTEL_BLDG,a=DS.map.CITY_ARMORY_BLDG,al=S.mapId==='city'&&f===1?1:DS.fx.floorAlphas[f];if(al<=0.02)return;
  ctx.save();if(al<0.99)ctx.globalAlpha=al;
  if(S.mapId==='city'&&f===1&&lp&&lp.floor===0){const z=C.FLOOR_HEIGHT;ctx.beginPath();for(const b of [h,a]){const[x,y]=worldToScreen(b.x,b.y,z),[xr]=worldToScreen(b.x+b.w,b.y,z),[,yb]=worldToScreen(b.x,b.y+b.h,z);ctx.rect(Math.round(x),Math.round(y),Math.round(xr-x),Math.round(yb-y));const ins=b===h?42:40;ctx.rect(Math.round(x+ins),Math.round(y+ins*C.Y_SQUASH),Math.round(xr-x-ins*2),Math.round(yb-y-ins*2));}ctx.clip('evenodd');}
  const gc=DS.map.groundCaches[f];if(gc){if(f===0){ctx.fillStyle=S.mapId==='bunker'?'#13161c':S.mapId==='outpost'?'#2b3d24':'#262b33';ctx.fillRect(0,0,C.VIEW_W,C.VIEW_H);}const[gx,gy]=worldToScreen(0,0,f*C.FLOOR_HEIGHT);ctx.drawImage(gc,Math.round(gx),Math.round(gy));}
  for(const d of DS.fx.decals)if(d.floor===f)drawPixelDecal(ctx,d);
  for(const n of S.broodNests||[])if(n.floor===f)drawBroodTerritoryMat(ctx,n,S.time);
  for(const ap of S.acidPools){if(ap.floor!==f)continue;const[ax,ay]=worldToScreen(ap.x,ap.y,ap.floor*C.FLOOR_HEIGHT),pc=SPR.arachnid.acidPonds[ap.radius]||SPR.arachnid.acidPonds[26];ctx.save();ctx.globalAlpha*=(ap.timer<0.8?Math.max(0.15,ap.timer/0.8):1)*0.88;if(pc){const sc=ap.radius/26,dw=Math.round(pc.width*(ap.radius===44||ap.radius===26||ap.radius===22?1:sc)),dh=Math.round(pc.height*(ap.radius===44||ap.radius===26||ap.radius===22?1:sc));ctx.drawImage(pc,Math.round(ax-dw*0.5),Math.round(ay-dh*0.5),dw,dh);}ctx.restore();}
  for(const cd of S.cryoDomes||[])if(cd.floor===f){const[cx,cy]=worldToScreen(cd.x,cd.y,cd.floor*C.FLOOR_HEIGHT);ctx.fillStyle='rgba(122,247,255,0.22)';ctx.beginPath();ctx.ellipse(Math.round(cx),Math.round(cy),cd.radius,cd.radius*C.Y_SQUASH,0,0,Math.PI*2);ctx.fill();ctx.strokeStyle='rgba(168,250,255,0.85)';ctx.lineWidth=1.5;ctx.stroke();drawPixelText(ctx,'CRYO '+Math.ceil(cd.timer)+'S',Math.round(cx),Math.round(cy)-10,'#9ef5ff');}
  for(const sc of S.stimClouds||[])if(sc.floor===f){const[sx,sy]=worldToScreen(sc.x,sc.y,sc.floor*C.FLOOR_HEIGHT);ctx.fillStyle='rgba(52,199,104,0.20)';ctx.beginPath();ctx.ellipse(Math.round(sx),Math.round(sy),sc.radius,sc.radius*C.Y_SQUASH,0,0,Math.PI*2);ctx.fill();ctx.strokeStyle='rgba(110,255,155,0.75)';ctx.lineWidth=1;ctx.stroke();drawPixelText(ctx,'STIM '+Math.ceil(sc.timer)+'S',Math.round(sx),Math.round(sy)-10,'#82f3aa');}
  for(const ar of S.artilleryStrikes||[])if(ar.floor===f){const[ax,ay]=worldToScreen(ar.x,ar.y,ar.floor*C.FLOOR_HEIGHT),fr=Math.max(0,1-ar.timer/ar.maxTimer);ctx.strokeStyle='#ffd447';ctx.lineWidth=1.5;ctx.beginPath();ctx.ellipse(Math.round(ax),Math.round(ay),ar.radius,ar.radius*C.Y_SQUASH,0,0,Math.PI*2);ctx.stroke();ctx.fillStyle='rgba(255,70,40,0.28)';ctx.beginPath();ctx.ellipse(Math.round(ax),Math.round(ay),ar.radius*fr,ar.radius*fr*C.Y_SQUASH,0,0,Math.PI*2);ctx.fill();drawPixelText(ctx,'AIRSTRIKE',Math.round(ax),Math.round(ay)-3,'#ffd447');}
  for(const b of S.bullets)if(b.kind==='wasp_missile'&&(b.targetFloor||0)===f){const[lx,ly]=worldToScreen(b.tx,b.ty,f*C.FLOOR_HEIGHT),p=10+Math.sin(S.time*18)*3;ctx.strokeStyle='rgba(255,60,60,0.92)';ctx.lineWidth=1;ctx.beginPath();ctx.ellipse(Math.round(lx),Math.round(ly),p,p*C.Y_SQUASH,0,0,Math.PI*2);ctx.stroke();}
  for(const m of S.mortars)if(m.floor===f){const[mx,my]=worldToScreen(m.x,m.y,m.floor*C.FLOOR_HEIGHT),fr=1-m.timer/m.maxTimer;ctx.strokeStyle='rgba(255,68,68,0.9)';ctx.lineWidth=1;ctx.beginPath();ctx.ellipse(Math.round(mx),Math.round(my),m.radius,m.radius*C.Y_SQUASH,0,0,Math.PI*2);ctx.stroke();ctx.fillStyle='rgba(255,68,68,0.28)';ctx.beginPath();ctx.ellipse(Math.round(mx),Math.round(my),m.radius*fr,m.radius*fr*C.Y_SQUASH,0,0,Math.PI*2);ctx.fill();}
  for(const ms of S.medStations)if(ms.floor===f){const[mx,my]=worldToScreen(ms.x,ms.y,ms.z);ctx.strokeStyle='rgba(52,199,104,'+((1-ms.pulse)*0.7)+')';ctx.lineWidth=1;ctx.beginPath();ctx.ellipse(Math.round(mx),Math.round(my),ms.radius*ms.pulse,ms.radius*ms.pulse*C.Y_SQUASH,0,0,Math.PI*2);ctx.stroke();}
  for(const z of S.zombies)if(z.floor===f&&z.state&&z.state.endsWith('_windup'))drawBossTelegraph(ctx,z);
  for(const sw of DS.fx.shockwaves){if(sw.floor!==f)continue;const[wx,wy]=worldToScreen(sw.x,sw.y,sw.z+4),rm=['#fff','#fff3a6','#ff8a2a','#8fa0b5','#596474'][Math.min(4,sw.step||0)];ctx.globalAlpha=al*sw.alpha;drawPixelRing1(ctx,Math.round(wx)+1,Math.round(wy)+1,sw.r+1,'#0f131a',3);drawPixelRing1(ctx,Math.round(wx),Math.round(wy),sw.r,sw.recipeRamp?rm:(sw.color||rm),2);ctx.globalAlpha=al;}
  for(const fd of footDust)if(fd.floor===f){const[dx,dy]=worldToScreen(fd.x,fd.y,fd.z);ctx.save();ctx.globalAlpha=al*Math.max(0,fd.life/fd.maxLife)*0.78;ctx.fillStyle=fd.col;ctx.fillRect(Math.round(dx),Math.round(dy),fd.size,fd.size);ctx.restore();}
  for(const c of DS.fx.casings){if(Math.abs(c.floorZ-f*C.FLOOR_HEIGHT)>2)continue;const[cx,cy]=worldToScreen(c.x,c.y,c.z);ctx.fillStyle=c.kind==='shell'?'#b55038':'#f1c40f';ctx.fillRect(Math.round(cx),Math.round(cy),c.kind==='shell'?3:2,1);}
  for(const mg of DS.fx.magDrops||[]){if(Math.abs(mg.floorZ-f*C.FLOOR_HEIGHT)>2)continue;const[mx,my]=worldToScreen(mg.x,mg.y,mg.z);ctx.save();ctx.translate(Math.round(mx),Math.round(my));ctx.rotate(mg.rot);ctx.fillStyle='#11161d';ctx.fillRect(-2,-3,4,6);ctx.fillStyle=mg.color||'#3c4654';ctx.fillRect(-1,-2,2,4);ctx.restore();}
  drawCorpses(f);
  for(const af of DS.fx.afterimages||[])if(af.floor===f){const[ax,ay]=worldToScreen(af.x,af.y,af.z);ctx.save();ctx.globalAlpha=al*Math.max(0,af.life/af.maxLife)*0.45;drawCustomBossParts(ctx,af.type,ax,ay,af.angle,DS.ZOMBIE_SCALE[af.type]||2.8,S.time,'stalker_dash',1,true,true);ctx.restore();}
  for(const dt of DS.fx.dashTrails||[])if(dt.floor===f){const[tx,ty]=worldToScreen(dt.x,dt.y,dt.z),cid=DS.CLASSES[dt.classId]?dt.classId:'assault';ctx.save();ctx.globalAlpha=al*Math.max(0,dt.life/dt.maxLife)*0.46;drawSoldierLower(ctx,cid,tx,ty,dt.angle,0,0);drawSoldierUpper(ctx,cid,tx,ty,dt.angle,false,0,0);ctx.restore();}
  const dl=[];
  const armory=DS.map.getArmoryTerminal&&DS.map.getArmoryTerminal(S.mapId);if(armory&&armory.floor===f)dl.push({sortY:armory.y,fn:()=>drawArmoryTerminal(armory.x,armory.y,armory.floor)});
  if(S.mapId==='city'&&f===0){
    dl.push({sortY:132,fn:()=>drawInteriorProp('hotel_desk',332,112,54,16,0)},{sortY:252,fn:()=>drawInteriorProp('wood_table',112,236,38,17,0)},{sortY:274,fn:()=>drawInteriorProp('fallen_shelf',108,258,52,14,0)},{sortY:250,fn:()=>drawInteriorProp('broken_pillar',382,238,20,18,0)},{sortY:104,fn:()=>drawInteriorProp('warm_sconce',108,101,18,8,0)},{sortY:104,fn:()=>drawInteriorProp('warm_sconce',386,95,18,8,0)},{sortY:636,fn:()=>drawInteriorProp('weapon_rack',1010,620,82,16,0)},{sortY:634,fn:()=>drawInteriorProp('police_desk',820,610,58,22,0)},{sortY:606,fn:()=>drawInteriorProp('blue_beacon',804,592,18,8,0)},{sortY:638,fn:()=>drawInteriorProp('blue_beacon',1104,630,18,8,0)});
    for(let i=0;i<5;i++){const lx=1010+i*21;dl.push({sortY:600,fn:()=>drawInteriorProp('armory_locker',lx,588,18,12,0)});}
    for(const prop of DS.map.getCityStoryProps())if(prop.floor===f)dl.push({sortY:prop.y+prop.h,fn:()=>drawCityStoryProp(prop)});
  }
  for(const n of S.broodNests||[]){if(n.floor!==f)continue;const gr=Math.min(1,(n.age||1)/0.65);for(let m=0;m<16;m++){const ma=(m/16)*Math.PI*2+(n.seed||0)*0.12,md=(104+(m%2)*12)*gr,wx=n.x+Math.cos(ma)*md,wy=n.y+Math.sin(ma)*md;dl.push({sortY:wy,fn:()=>{const[mx,my]=worldToScreen(wx,wy,n.floor*C.FLOOR_HEIGHT),p=1+Math.sin(S.time*4.2+m*1.4)*0.06;drawShadow(ctx,wx,wy,n.floor*C.FLOOR_HEIGHT,10,4.5);ctx.save();ctx.translate(Math.round(mx),Math.round(my));ctx.scale(p,2-p);ctx.drawImage(SPR.arachnid.nestMounds[m%2],-19,-27);ctx.restore();}});}}
  for(const eg of S.broodEggs||[])if(eg.floor===f)dl.push({sortY:eg.y,fn:()=>{const[ex,ey]=worldToScreen(eg.x,eg.y,eg.z),ix=Math.round(ex),iy=Math.round(ey);if(eg.kind==='guardian'){const fr=Math.max(0,1-eg.timer/Math.max(0.1,eg.maxTimer));drawShadow(ctx,eg.x,eg.y,eg.floor*C.FLOOR_HEIGHT,14,6.5);ctx.drawImage(eg.timer<1.3?SPR.arachnid.guardianPodCrack:SPR.arachnid.guardianPod,ix-23,iy-33);ctx.strokeStyle='#39ff14';ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(ix,iy,16,-Math.PI*0.5,-Math.PI*0.5+fr*Math.PI*2);ctx.stroke();drawPixelText(ctx,'GUARDIAN '+eg.timer.toFixed(1)+'S',ix,iy-25,'#39ff14');}else{drawShadow(ctx,eg.x,eg.y,eg.floor*C.FLOOR_HEIGHT,6,3);ctx.drawImage(eg.phase==='hatch'&&eg.timer<0.28?SPR.arachnid.broodPodCrack:SPR.arachnid.broodPod,ix-14,iy-20);}}});
  for(const wr of mechWrecks)if(wr.floor===f)dl.push({sortY:wr.y,fn:()=>{const[wx,wy]=worldToScreen(wr.x,wr.y,wr.z);drawShadow(ctx,wr.x,wr.y,wr.z,21,9);ctx.save();ctx.globalAlpha*=wr.timer<0.75?Math.max(0,wr.timer/0.75):1;if(Math.cos(wr.angle)<0){ctx.translate(Math.round(wx),Math.round(wy));ctx.scale(-1,1);ctx.drawImage(SPR.mech.wreck,-20,-14);}else ctx.drawImage(SPR.mech.wreck,Math.round(wx-20),Math.round(wy-14));ctx.restore();}});
  for(const w of DS.map.walls[f]||[])dl.push({sortY:w.y+w.h,fn:()=>drawWallBlock(w,f<(lp?lp.floor:0)?0.8:1)});
  for(const d of S.blastDoors||[])if(d.floor===f)dl.push({sortY:d.y+d.h,fn:()=>{if(d.hp>0){draw25DBox(d.x,d.y,d.w,d.h,0,24,d.hitFlash>0?'#ffd4a8':'#738091',d.hitFlash>0?'#fff':'#434d5b','#2b323d');const[dx,dy]=worldToScreen(d.x+d.w*0.5,d.y+d.h*0.5,25);ctx.fillStyle='#111';ctx.fillRect(Math.round(dx)-14,Math.round(dy)-4,28,3);ctx.fillStyle='#f29b29';ctx.fillRect(Math.round(dx)-14,Math.round(dy)-4,Math.max(1,Math.round((d.hp/d.maxHp)*28)),3);}else{const[dx,dy]=worldToScreen(d.x+d.w*0.5,d.y+d.h*0.5,0);ctx.strokeStyle='rgba(242,155,41,0.45)';ctx.strokeRect(Math.round(dx-d.w*0.45),Math.round(dy-d.h*0.4),Math.round(d.w*0.9),Math.max(3,Math.round(d.h*0.6)));drawPixelText(ctx,'$'+(C.BLAST_DOOR_COST||75)+' SEAL',Math.round(dx+(d.id==='door_nw_e'?14:0)),Math.round(dy-4+(d.id==='door_se_n'?-12:0)),'#ffe09e');}}});
  for(const e of S.empTransformers||[])if(e.floor===f)dl.push({sortY:e.y,fn:()=>{drawShadow(ctx,e.x,e.y,0,9,4.5);draw25DBox(e.x-8,e.y-8,16,16,0,22,e.cooldown<=0?'#38d2ff':'#3a424e',e.cooldown<=0?'#1d5678':'#232830','#111822');const[ex,ey]=worldToScreen(e.x,e.y,24);if(e.cooldown<=0&&Math.floor(S.time*10)%2===0){ctx.fillStyle='#a8f8ff';ctx.fillRect(Math.round(ex)-2,Math.round(ey)-3,4,4);}drawPixelText(ctx,e.cooldown<=0?'EMP READY':'EMP '+Math.ceil(e.cooldown)+'S',Math.round(ex),Math.round(ey)-9,e.cooldown<=0?'#7af7ff':'#8696ab');}});
  const oc=DS.map.getOverclockPos(S.mapId);if(f===oc.floor)dl.push({sortY:oc.y,fn:()=>{drawShadow(ctx,oc.x,oc.y,0,7.5,4);const[ox,oy]=worldToScreen(oc.x,oc.y,0);ctx.drawImage(SPR.overclock,Math.round(ox)-14,Math.round(oy)-20);drawPixelText(ctx,'OVERCLOCK',Math.round(ox),Math.round(oy)-25,'#5ce1ff');}});
  for(const bz of S.braziers)if(bz.floor===f)dl.push({sortY:bz.y,fn:()=>{drawShadow(ctx,bz.x,bz.y,0,5,2.8);const[bx,by]=worldToScreen(bz.x,bz.y,0),ix=Math.round(bx),iy=Math.round(by);ctx.drawImage(SPR.brazier,ix-10,iy-14);if(bz.litTimer>0){ctx.fillStyle='#ff8c28';ctx.fillRect(ix-3,iy-16,6,5);ctx.fillStyle='#ffe675';ctx.fillRect(ix-2,Math.round(iy-17+Math.sin(S.time*18+bz.id)*0.7),4,3);}}});
  for(const cd of S.candles)if(cd.floor===f)dl.push({sortY:cd.y,fn:()=>{const[cx,cy]=worldToScreen(cd.x,cd.y,0),ix=Math.round(cx),iy=Math.round(cy);ctx.drawImage(SPR.candle,ix-7,iy-10);if(cd.lit){ctx.fillStyle='#ffaa33';ctx.fillRect(ix-1,iy-11,2,3);}}});
  for(const cn of S.coins)if(cn.floor===f)dl.push({sortY:cn.y,fn:()=>{const[cx,cy]=worldToScreen(cn.x,cn.y,cn.z+1+Math.abs(Math.sin(cn.bob))*2);ctx.drawImage(SPR.coin,Math.round(cx)-6,Math.round(cy)-8);}});
  for(const br of S.barrels)if(!br.dead&&!br.exploded&&br.floor===f)dl.push({sortY:br.y,fn:()=>{drawShadow(ctx,br.x,br.y,br.z,4.5,2.6);const[bx,by]=worldToScreen(br.x,br.y,br.z);ctx.drawImage(SPR.barrel,Math.round(bx)-11,Math.round(by)-16);}});
  for(const dc of S.decoys||[])if(dc.floor===f)dl.push({sortY:dc.y,fn:()=>{const[sx,sy]=worldToScreen(dc.x,dc.y,dc.z),ix=Math.round(sx),iy=Math.round(sy);ctx.save();ctx.globalAlpha=0.65+Math.sin(S.time*16)*0.2;ctx.strokeStyle='#38d2ff';ctx.lineWidth=1;ctx.beginPath();ctx.ellipse(ix,iy+1,10+(S.time*24)%14,6+(S.time*14)%8,0,0,Math.PI*2);ctx.stroke();drawSoldierLower(ctx,'recon',ix,iy,0,0,0);drawSoldierUpper(ctx,'recon',ix,iy,0,false,0,0);ctx.restore();drawPixelText(ctx,'DECOY '+Math.ceil(dc.timer)+'S',ix,iy-30,'#7af7ff');}});
  for(const pk of S.pickups)if(pk.floor===f)dl.push({sortY:pk.y,fn:()=>{const bz=pk.z+2+Math.sin(pk.bob)*1.6;drawShadow(ctx,pk.x,pk.y,pk.z,5.5,3);const[sx,sy]=worldToScreen(pk.x,pk.y,bz),ix=Math.round(sx),iy=Math.round(sy);if(pk.type==='supply_chest'){ctx.fillStyle='rgba(255,212,71,'+(0.28+Math.sin(S.time*8)*0.12)+')';ctx.beginPath();ctx.ellipse(ix,iy-4,14,10,0,0,Math.PI*2);ctx.fill();ctx.strokeStyle='rgba(255,212,71,0.55)';ctx.lineWidth=1;ctx.beginPath();ctx.ellipse(ix,iy,28,28*C.Y_SQUASH,0,0,Math.PI*2);ctx.stroke();if(pk.captureProg>0){ctx.strokeStyle='#34c768';ctx.lineWidth=2;ctx.beginPath();ctx.arc(ix,iy,28,-Math.PI*0.5,-Math.PI*0.5+pk.captureProg*Math.PI*2);ctx.stroke();}ctx.drawImage(SPR.goldChest,ix-11,iy-15);drawPixelText(ctx,pk.captureProg>0?Math.round(pk.captureProg*100)+'%':'MYSTERY CHEST',ix,iy-24,'#ffd447');}else if(pk.type==='weapon_crate'){if(pk.ttl<10&&Math.floor(pk.ttl*6)%2===0)return;ctx.fillStyle='rgba(72,201,255,0.24)';ctx.fillRect(ix-10,iy-14,20,14);ctx.drawImage(SPR.crate,ix-10,iy-14);if(DS.getWeaponSprite)ctx.drawImage(DS.getWeaponSprite(pk.weaponKey),ix-14,iy-24,28,14);drawPixelText(ctx,DS.WEAPONS[pk.weaponKey].short,ix,iy-31,'#9ef5ff');}else if(pk.type==='medkit'){ctx.fillStyle='#e8eef5';ctx.fillRect(ix-4,iy-5,8,5);ctx.fillStyle='#d93d43';ctx.fillRect(ix-1,iy-4,2,3);ctx.fillRect(ix-2,iy-3,4,1);}else if(pk.type==='ammo_pack'){ctx.fillStyle='#0f131a';ctx.fillRect(ix-7,iy-6,14,10);ctx.fillStyle='#475569';ctx.fillRect(ix-6,iy-5,12,8);ctx.fillStyle='#f59e0b';ctx.fillRect(ix-5,iy-4,10,2);ctx.fillStyle='#e2e8f0';ctx.fillRect(ix-2,iy-1,4,3);drawPixelText(ctx,'AMMO',ix,iy-12,'#ffd447');}else if(pk.type==='candle')ctx.drawImage(SPR.candle,ix-7,iy-10);}});
  for(const ms of S.medStations)if(ms.floor===f)dl.push({sortY:ms.y,fn:()=>{const[mx,my]=worldToScreen(ms.x,ms.y,ms.z);ctx.drawImage(SPR.medStation,Math.round(mx)-12,Math.round(my)-16);}});
  for(const t of S.turrets)if(t.floor===f)dl.push({sortY:t.y,fn:()=>{const[sx,sy]=worldToScreen(t.x,t.y,t.z),ix=Math.round(sx),iy=Math.round(sy);if(t.kind==='mech'){const sm=mechSummons.find(m=>m.id===t.id),dOff=sm?-Math.max(0,(sm.timer/sm.maxTimer)-0.15)*32:0,tr=animTrack.get('mech_'+t.id),vA=tr?tr.visualAngle:(t.angle||0),mA=tr?tr.moveAngle:vA,wP=tr?tr.walkPhase:(t.stridePhase||0),mv=Math.hypot(t.vx||0,t.vy||0)>3,sO=(t.siloOpenTimer||0)>0||(tr?(tr.specialAnimTimer>0||tr.strikeAnimTimer>0):false);drawShadow(ctx,t.x,t.y,t.z,22,9.5);drawArticulatedMech(ctx,ix,iy,vA,mA,wP,mv,tr?tr.armRecoilL:(t.recoilL||0),tr?tr.armRecoilR:(t.recoilR||0),tr?tr.flashL:0,tr?tr.flashR:0,sO,1,t.hitFlash>0,dOff,Number.isFinite(t.armAngleL)?t.armAngleL:vA,Number.isFinite(t.armAngleR)?t.armAngleR:vA,S.time);if(t.hasDrones){const dd=(sd,ang,fl)=>{const dx=sd<0?t.droneX_L:t.droneX_R,dy=sd<0?t.droneY_L:t.droneY_R,wz=t.z+28+Math.sin(S.time*5+(sd>0?1:0)*Math.PI)*2.5;drawShadow(ctx,dx,dy,t.floor*C.FLOOR_HEIGHT,7,3);const[qx,qy]=worldToScreen(dx,dy,wz);drawDroneCannon(ctx,qx,qy,ang,S.time,fl);};dd(-1,t.droneAngleL||vA,t.droneFlashL||0);dd(1,t.droneAngleR||vA,t.droneFlashR||0);}const bw=38,bY=Math.round(iy-61+dOff);ctx.fillStyle='#111';ctx.fillRect(ix-bw*0.5,bY,bw,4);ctx.fillStyle='#3ca4ff';ctx.fillRect(ix-bw*0.5,bY,Math.max(0,Math.round(((t.armor||0)/Math.max(1,t.maxArmor||1))*bw)),2);ctx.fillStyle='#34c768';ctx.fillRect(ix-bw*0.5,bY+2,Math.max(1,Math.round((t.hp/Math.max(1,t.maxHp))*bw)),2);drawPixelText(ctx,'TITAN MECH',ix,bY-7,'#f1c40f');}else if(t.kind==='mk2'){drawShadow(ctx,t.x,t.y,t.z,6,3.2);ctx.drawImage(SPR.turretBase,ix-12,iy-17);ctx.drawImage(SPR.turretMk2Head[angleToIdx(t.angle)],ix-13,iy-18);ctx.fillStyle='#111';ctx.fillRect(ix-7,iy-19,14,2);ctx.fillStyle='#5ce1ff';ctx.fillRect(ix-7,iy-19,Math.max(1,Math.round((t.hp/Math.max(1,t.maxHp))*14)),2);drawPixelText(ctx,'MK. II',ix,iy-25,'#9ef5ff');}else{drawShadow(ctx,t.x,t.y,t.z,5.5,3);ctx.drawImage(SPR.turretBase,ix-12,iy-17);ctx.drawImage(SPR.turretHead[angleToIdx(t.angle)],ix-12,iy-17);ctx.fillStyle='#111';ctx.fillRect(ix-6,iy-18,12,2);ctx.fillStyle='#34c768';ctx.fillRect(ix-6,iy-18,Math.max(1,Math.round((t.hp/Math.max(1,t.maxHp))*12)),2);}}});
  for(const g of S.grenades)if(g.floor===f)dl.push({sortY:g.y,fn:()=>{drawShadow(ctx,g.x,g.y,f*C.FLOOR_HEIGHT,3,2);const[gx,gy]=worldToScreen(g.x,g.y,g.z),ix=Math.round(gx),iy=Math.round(gy);ctx.fillStyle='#4e5d43';ctx.fillRect(ix-2,iy-3,4,4);ctx.fillStyle=Math.floor(g.fuse*12)%2?'#ff4444':'#ffe066';ctx.fillRect(ix-1,iy-4,2,1);}});
  for(const z of S.zombies)if(z.floor===f&&(z.type.startsWith('boss_')||onScreen(z.x,z.y,z.z)))dl.push({sortY:z.y,fn:()=>{
    const[sx,sy]=worldToScreen(z.x,z.y,z.z),ix=Math.round(sx),iy=Math.round(sy);
    if(z.type==='boss_queen'){drawShadow(ctx,z.x,z.y,z.z,30,13);const p=1+Math.sin(S.time*6)*0.1;ctx.strokeStyle=z.queenPhase===2?'rgba(57,255,20,0.85)':'rgba(255,52,52,0.78)';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(ix,iy+1,32*p,13.5*p,0,0,Math.PI*2);ctx.stroke();drawSpitterQueen(ctx,ix,iy,z.upperAngle,z.stridePhase,S.time+z.id*0.2,z.state,Math.max(0,Math.min(1,1-(z.stateTimer||0)/Math.max(0.1,z.maxStateTimer||0.85))),z.hitFlash>0,z.queenPhase===2,1.35);if(z.stunTimer>0){ctx.strokeStyle='#7af7ff';ctx.lineWidth=1.5;ctx.beginPath();ctx.ellipse(ix,iy-36,15,6,0,0,Math.PI*2);ctx.stroke();}return;}
    if(z.type==='brood_guardian'){const gS=(z.customScale||1.85)/1.85;drawShadow(ctx,z.x,z.y,z.z,15*gS,7*gS);drawPixelRing(ctx,ix,iy+1,(17+Math.sin(S.time*5)*1.5)*gS,(z.guardianGen||0)>0?'#ffb224':'#39ff14',18);drawBroodGuardian(ctx,ix,iy,z.upperAngle,z.stridePhase,gS,S.time+z.id*0.2,z.state,Math.max(0,Math.min(1,1-(z.stateTimer||0)/Math.max(0.1,z.maxStateTimer||0.7))),z.hitFlash>0,z.guardianGen||0);const bw=Math.round(26*gS),bY=Math.round(iy-28*gS);ctx.fillStyle='#111';ctx.fillRect(ix-bw*0.5,bY,bw,3);ctx.fillStyle=(z.guardianGen||0)>0?'#ffb224':'#39ff14';ctx.fillRect(ix-bw*0.5,bY,Math.max(1,Math.round((z.hp/Math.max(1,z.maxHp))*bw)),3);drawPixelText(ctx,'GUARDIAN'+((z.guardianGen||0)>0?' +'+(z.guardianGen*25)+'%':''),ix,bY-7,(z.guardianGen||0)>0?'#ffb224':'#39ff14');return;}
    if(z.type==='acid_spiderling'){drawShadow(ctx,z.x,z.y,z.z,5.5,2.8);drawSpiderling(ctx,ix,iy,z.upperAngle,z.stridePhase,Math.hypot(z.vx,z.vy)>4,z.hitFlash>0);return;}
    const isTB=z.type.startsWith('boss_'),isM=z.type.startsWith('mini_'),isB=isTB||isM,isT=z.type==='tank',isF=z.type==='fire_elite',isC=z.type==='cryo_elite',isEl=isF||isC,sc=DS.ZOMBIE_SCALE[z.type]||1;
    drawShadow(ctx,z.x,z.y,z.z,5.5*sc,3*sc);
    if(isEl){const rc=isF?'#ff7b29':'#7dd3fc',rr=9.5*(1+Math.sin(S.time*7+z.id)*0.08);drawPixelRing1(ctx,ix,iy+2,rr+1,'#0f131a',3);drawPixelRing1(ctx,ix,iy+1,rr,rc,2);}
    if(isB){const p=1+Math.sin(S.time*6)*0.1;ctx.strokeStyle=z.apex?'rgba(217,107,255,0.85)':'rgba(255,52,52,0.78)';ctx.lineWidth=isTB?2:1;ctx.beginPath();ctx.ellipse(ix,iy+1,14*sc*p*0.55,7.5*sc*p*0.55,0,0,Math.PI*2);ctx.stroke();drawCustomBossParts(ctx,z.type,ix,iy,z.upperAngle,sc,S.time+z.id*0.2,z.state,Math.max(0,Math.min(1,1-(z.stateTimer||0)/Math.max(0.1,z.maxStateTimer||0.9))),z.hitFlash>0);}
    else{
      const mv=Math.hypot(z.vx,z.vy)>4,ss=Math.sin(z.stridePhase),pose=!mv?0:(ss>=0?1:2),bc=mv?-Math.abs(ss)*Math.min(1.8,sc*1.15):Math.sin(S.time*3+z.id)*0.5,sq=z.hitSquash||0;
      const lIdx=angleToIdx(z.angle),uIdx=angleToIdx(z.upperAngle),la=isT?SPR.lower.tank:z.type==='spawner'?SPR.lower.spawner:(z.type==='phalanx'||z.type==='commander')?SPR.lower.heavy:SPR.lower.zombie;
      const uo=isEl?SPR.upper.walker:(SPR.upper[z.type]||SPR.upper.walker),st=String(z.state),pk=st.endsWith('windup')?'w':(st==='lunge'||st==='recover')?'b':'n';
      const uArr=z.hitFlash>0?uo.flash:(pk==='w'&&uo.wind?uo.wind:pk==='b'&&uo.bite?uo.bite:uo.normal);
      let lImg=la[lIdx][pose],uImg=uArr[uIdx];
      if(isEl&&z.hitFlash<=0){const r=isF?255:88,g=isF?110:214,b=isF?28:255,tk=isF?'fire':'cryo';lImg=getElemTintedFrame(lImg,'l_'+tk+'_'+lIdx+'_'+pose,r,g,b,0.52);uImg=getElemTintedFrame(uImg,'u_'+tk+'_'+pk+'_'+uIdx,r,g,b,0.58);}
      const dw=lImg.width,dx=-dw*0.5,dy=Math.round(-dw*0.72+bc);
      ctx.save();ctx.translate(ix,iy);ctx.scale(1+sq*0.22,1-sq*0.18);ctx.drawImage(lImg,dx,dy,dw,dw);ctx.drawImage(uImg,dx,dy,dw,dw);charLive(z,lImg,uImg,dx,dy,dw);ctx.restore();
      if(isEl){const px=ix+Math.round(Math.sin(S.time*5+z.id)*7),py=iy-Math.round(((S.time*18+z.id*7)%18)+6);ctx.fillStyle='#0f131a';ctx.fillRect(px-1,py-1,3,3);ctx.fillStyle=isF?(Math.floor(S.time*12+z.id)%2===0?'#ffe066':'#ff7b29'):'#dcfbff';ctx.fillRect(px,py,1,1);}
    }
    if(z.stunTimer>0){ctx.strokeStyle='#7af7ff';ctx.lineWidth=1;ctx.beginPath();ctx.ellipse(ix,iy-Math.round(16*sc),6*sc,3*sc,0,0,Math.PI*2);ctx.stroke();}
    if(z.slowTimer>0||z.cryoDomeSlow){ctx.fillStyle='rgba(130,235,255,0.34)';ctx.fillRect(ix-Math.round(5*sc),iy-Math.round(17*sc),Math.round(10*sc),Math.round(12*sc));}
    {const res=DS.resistOf(z,S.wave);let n=0;for(const k in res)n++;if(n){let px=ix-n*3+1;const py=iy-Math.round(24*(isTB?sc:Math.min(1.5,sc)))-6;for(const k in res){ctx.fillStyle='#0f131a';ctx.fillRect(px-1,py-1,5,5);ctx.fillStyle=DS.RESIST_COLORS[k];ctx.fillRect(px,py,3,3);px+=6;}}}
    if(!isTB&&z.hp<z.maxHp&&(isT||isM||isEl||z.type==='phalanx'||z.type==='commander'||z.type==='spawner'||z.type==='walker_kevlar'||z.type==='runner_kevlar')){const bw=Math.round(14*Math.min(1.5,sc)),bY=iy-Math.round(24*sc);ctx.fillStyle='#0f131a';ctx.fillRect(ix-bw*0.5-1,bY-1,bw+2,4);ctx.fillStyle=isF?'#ff7b29':isC?'#7dd3fc':'#e04646';ctx.fillRect(ix-bw*0.5,bY,Math.max(1,Math.round((z.hp/z.maxHp)*bw)),2);}
  }});
  for(const pl of S.players)if(!pl.dead&&pl.floor===f){const pa=getPlayerAnim(pl);dl.push({sortY:pa.ry,fn:()=>{const cid=DS.CLASSES[pl.classId]?pl.classId:'assault',[sx,sy]=worldToScreen(pa.rx,pa.ry,pa.rz),ix=Math.round(sx),iy=Math.round(sy);drawShadow(ctx,pa.rx,pa.ry,pa.rz,cid==='heavy'?6.8:5.5,cid==='heavy'?3.4:3);if(pl.reconnecting){ctx.save();ctx.globalAlpha=0.48;drawSoldierLower(ctx,cid,ix,iy,pa.visLegsAngle,0,0);drawSoldierUpper(ctx,cid,ix,iy,pa.visUpperAngle,false,0,0);ctx.restore();drawPixelText(ctx,pl.name+' [RECON]',ix,iy-26,'#ffe09e');return;}if(pl.downed){ctx.strokeStyle=pl.isBeingRevived?'rgba(52,199,104,0.95)':'rgba(235,70,70,0.85)';ctx.lineWidth=1;ctx.beginPath();ctx.ellipse(ix,iy+1,9,5,0,0,Math.PI*2);ctx.stroke();ctx.fillStyle=pl.isBeingRevived?'#2b8a4e':'#c43b3b';ctx.fillRect(ix-5,iy-5,10,5);if(pl.reviveProgress>0){ctx.fillStyle='#111';ctx.fillRect(ix-8,iy-13,16,2);ctx.fillStyle='#34c768';ctx.fillRect(ix-8,iy-13,Math.round(pl.reviveProgress*16),2);}drawPixelText(ctx,pl.isBeingRevived?'REVIVING':'REV '+Math.ceil(pl.bleedTimer)+'S',ix,iy-22,pl.isBeingRevived?'#6fff9d':'#ff7878');return;}const spd=Math.hypot(pa.vx,pa.vy),mv=spd>10,ss=Math.sin(pa.stridePhase),pose=!mv?0:(ss>=0?1:2),bc=mv?-Math.abs(ss)*(cid==='heavy'?1.5:2):0,br=!mv?Math.sin(S.time*4.2+pl.id)*0.55:0,anc=getScarfAnchor(pa.rx+pa.leanX*0.5,pa.ry+pa.leanY*0.35,pa.rz,pa.visUpperAngle,cid),aP=worldToScreen(anc.x,anc.y,anc.z-bc*0.4+br*0.4),sPts=[{x:aP[0],y:aP[1]}];for(const nd of pa.scarfNodes){const sp=worldToScreen(nd.x,nd.y,nd.z);sPts.push({x:sp[0],y:sp[1]});}const sB=Math.sin(pa.visUpperAngle)>=-0.25;if(sB)drawScarfChain(ctx,sPts,cid);ctx.save();ctx.translate(ix,iy);ctx.scale(pa.squashX,pa.squashY);drawSoldierLower(ctx,cid,0,0,pa.visLegsAngle,pose,bc*0.35);drawSoldierUpper(ctx,cid,0,0,pa.visUpperAngle,pl.activeSlot===1,pa.leanX,bc+br+pa.leanY);ctx.restore();if(!sB)drawScarfChain(ctx,sPts,cid);if(!mv)drawVisorGlint(ctx,ix+pa.leanX,iy+br+pa.leanY,pa.visUpperAngle,cid,S.time+pl.id*0.8);const sl=DS.sim.getActiveSlot(pl);if(sl&&sl.key)drawPlayerWeapon(ctx,ix+Math.cos(pa.visUpperAngle)*3+pa.leanX,iy-9+bc+br+pa.leanY,pa.visUpperAngle,sl.key,pl.recoilKick||0,!!pl.reloading);if(pl.overdriveTimer>0){ctx.strokeStyle='#d96bff';ctx.lineWidth=1.5;ctx.beginPath();ctx.ellipse(ix,iy+1,9,5,0,0,Math.PI*2);ctx.stroke();}else if(pl.buffTimer>0){ctx.strokeStyle='rgba(72,201,255,0.75)';ctx.lineWidth=1;ctx.beginPath();ctx.ellipse(ix,iy+1,7,4,0,0,Math.PI*2);ctx.stroke();}if((pl.poisonTimer||0)>0){for(let b=0;b<5;b++){const ph=((S.time*1.9+b*0.23+pl.id*0.17)%1),bx=Math.round(ix+Math.sin(b*2.4+S.time*4)*5.5),by=Math.round(iy-2-ph*16);ctx.fillStyle=ph<0.45?'#39ff14':'#b8ff9e';ctx.fillRect(bx,by,2,2);}}if(pl.hitFlash>0){ctx.fillStyle='rgba(255,70,70,0.55)';ctx.fillRect(ix-4,iy-15,8,12);}drawPixelText(ctx,pl.name,ix,iy-27,pl.id===DS.net.localPlayerId?'#ffe07d':'#9dd4ff');}});}
  dl.sort((x,y)=>x.sortY-y.sortY);for(let i=0;i<dl.length;i++)dl[i].fn();
  if(S.mapId==='city'&&f===0){const cnt=DS.settings.gfxMode==='phone'?8:22;for(let i=0;i<cnt;i++){const dr=S.time*(5+(i%4)*1.4),wx=(i*173+Math.floor(dr*3))%1220,wy=((i*127+860-Math.floor(dr*1.8))%860+860)%860,[mx,my]=worldToScreen(wx,wy,5+(i%3)*2);if(mx<1||my<1||mx>C.VIEW_W-1||my>C.VIEW_H-1)continue;ctx.fillStyle=i%4===0?'rgba(207,187,151,0.55)':'rgba(145,161,176,0.44)';ctx.fillRect(Math.round(mx),Math.round(my),i%7===0?2:1,1);}}
  for(const sm of mechSummons)if(sm.floor===f)drawMechSummonFX(sm);
  for(const sm of DS.fx.smokeTrails||[])if((sm.floor===undefined||sm.floor===f)&&sm.delay<=0)drawPixelSmokePuff(ctx,sm);
  for(const b of S.bullets){if(b.kind!=='wasp_missile'&&b.floor!==f)continue;const[x1,y1]=worldToScreen(b.prevX,b.prevY,b.prevWz??b.prevZ),[x2,y2]=worldToScreen(b.x,b.y,b.wz??b.z);if(b.kind==='wasp_missile'){ctx.strokeStyle='#ff9838';ctx.lineWidth=2.5;ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();ctx.fillStyle='#38d2ff';ctx.fillRect(Math.round(x2)-2,Math.round(y2)-2,4,4);}else if(b.kind==='flame'||b.kind==='thermal'){const t=b.life/b.maxLife,sz=b.cone?Math.round(2+(1-t)*4):(t>0.5?2:3);ctx.fillStyle=b.kind==='thermal'?(t>0.55?'#b9f5ff':'#ff6ee6'):(t>0.65?'#fff3a8':t>0.35?'#ff9d2e':'#e03e1a');ctx.fillRect(Math.round(x2)-Math.floor(sz/2),Math.round(y2)-Math.floor(sz/2),sz,sz);}else if(b.kind==='acid_spray'){const t=b.life/b.maxLife,sz=Math.round(2+(1-t)*4);ctx.fillStyle=t>0.45?'#c8ff83':'#73d83b';ctx.fillRect(Math.round(x2)-Math.floor(sz/2),Math.round(y2)-Math.floor(sz/2),sz,sz);}else if(b.kind==='cryo'){const sz=Math.round(2+(1-b.life/b.maxLife)*3);ctx.fillStyle='#bff8ff';ctx.fillRect(Math.round(x2)-Math.floor(sz/2),Math.round(y2)-Math.floor(sz/2),sz,sz);}else if(b.kind==='plasma'){ctx.fillStyle='#5ce1ff';ctx.fillRect(Math.round(x2)-1,Math.round(y2)-1,3,3);ctx.fillStyle='#fff';ctx.fillRect(Math.round(x2),Math.round(y2),1,1);}else if(b.kind==='xbolt'||b.kind==='cryo_bolt'||b.kind==='flame_bolt'||b.kind==='tesla'||b.kind==='gauss'||b.kind==='smart'||b.kind==='rocket'||b.kind==='grenade'||b.kind==='cluster_rocket'||b.kind==='micro_missile'){ctx.strokeStyle=b.color;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();}else{ctx.strokeStyle=b.color;ctx.lineWidth=(b.pierce>1||(b.tier||0)>=3||b.kind==='sniper')?2:1;ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();}}
  for(const ep of S.enemyProjectiles)if(ep.floor===f){const[ex,ey]=worldToScreen(ep.x,ep.y,ep.z);if(ep.isQueenGlob){ctx.fillStyle='#0f131a';ctx.fillRect(Math.round(ex)-4,Math.round(ey)-4,8,8);ctx.fillStyle='#39ff14';ctx.fillRect(Math.round(ex)-3,Math.round(ey)-3,6,6);}else{ctx.fillStyle=ep.color||'#8aff59';ctx.fillRect(Math.round(ex)-2,Math.round(ey)-2,4,4);}}
  for(const mf of DS.fx.muzzleFlashes)if(mf.floor===f)drawPixelMuzzleFlash(ctx,mf);
  for(const ex of DS.fx.explosions)if(ex.floor===f)drawPixelExplosion(ctx,ex);
  ctx.restore();
}
function carveCircle(lx,ly,r,s=1){const g=lightCtx.createRadialGradient(lx,ly,1,lx,ly,r);g.addColorStop(0,'rgba(255,255,255,'+s+')');g.addColorStop(0.6,'rgba(255,255,255,'+(s*0.55)+')');g.addColorStop(1,'rgba(255,255,255,0)');lightCtx.fillStyle=g;lightCtx.beginPath();lightCtx.arc(lx,ly,r,0,Math.PI*2);lightCtx.fill();}
function carveCone(sx,sy,ang,len,sp){const g=lightCtx.createRadialGradient(sx,sy,4,sx,sy,len);g.addColorStop(0,'rgba(255,255,255,0.98)');g.addColorStop(0.7,'rgba(255,255,255,0.75)');g.addColorStop(1,'rgba(255,255,255,0)');lightCtx.fillStyle=g;lightCtx.beginPath();lightCtx.moveTo(sx,sy);lightCtx.arc(sx,sy,len,ang-sp,ang+sp);lightCtx.closePath();lightCtx.fill();}
function drawPixelLightPool(x,y,rx,ry,rgb,s=0.42){ctx.save();ctx.globalCompositeOperation='lighter';for(let dy=-ry;dy<=ry;dy+=2){const fy=dy/(ry||1),sp=Math.round(rx*Math.sqrt(Math.max(0,1-fy*fy))),fa=1-Math.abs(fy);ctx.fillStyle='rgba('+rgb[0]+','+rgb[1]+','+rgb[2]+','+Math.max(0.012,s*fa*fa).toFixed(3)+')';ctx.fillRect(Math.round(x-sp),Math.round(y+dy),sp*2,2);}ctx.restore();}
function renderLighting() {
  const S=DS.state,isB=S.mapId==='bunker',isO=S.mapId==='outpost',isR=(S.mapId==='city'&&S.wave>=11&&DS.fx.running),lamps=DS.map.getMapLamps?DS.map.getMapLamps(S.mapId):[];
  // screen darkness lives only in fx.js
  if(DS.settings.gfxMode!=='phone'&&(isB||isO||isR)){ctx.save();ctx.globalCompositeOperation='lighter';for(const lp of lamps){const fl=Math.sin(S.time*lp.speed+lp.phase)>-0.65?1:0.25,[lx,ly]=worldToScreen(lp.x,lp.y,lp.floor*C.FLOOR_HEIGHT+16);ctx.globalAlpha=fl;ctx.fillStyle=lp.color;ctx.beginPath();ctx.arc(lx,ly,lp.rad*0.72,0,Math.PI*2);ctx.fill();}ctx.restore();}
  if(S.mapId==='city'){const ph=DS.settings.gfxMode==='phone',lo=S.players.find(pl=>pl.id===DS.net.localPlayerId)||S.players[0];if(lo&&lo.floor===0){for(let i=0;i<lamps.length;i++){if(ph&&i%2)continue;const lp=lamps[i];if(lp.floor!==0)continue;const[lx,ly]=worldToScreen(lp.x,lp.y,6);drawPixelLightPool(lx,ly,ph?15:Math.min(24,Math.round(lp.rad*0.46)),ph?11:Math.min(17,Math.round(lp.rad*0.32)),[255,168,76],ph?0.18:0.25);}const[fx,fy]=worldToScreen(581,252,10);drawPixelLightPool(fx,fy,ph?13:23,ph?9:15,[255,112,42],ph?0.12:0.17+Math.sin(S.time*17)*0.035);const[bx,by]=worldToScreen(524,256,8);drawPixelLightPool(bx,by,ph?12:22,ph?8:13,Math.floor(S.time*8)%2===0?[255,60,52]:[60,133,255],ph?0.16:0.22);}}
  if(isR){ctx.strokeStyle='rgba(155,195,255,0.42)';ctx.lineWidth=1;ctx.beginPath();for(const rd of DS.fx.rainDrops){ctx.moveTo(Math.round(rd.x),Math.round(rd.y));ctx.lineTo(Math.round(rd.x-2),Math.round(rd.y+5));}ctx.stroke();}
}
function p2p(x,y){const cx=Math.max(EMX,Math.min(EXX,x)),cy=Math.max(EMY,Math.min(EXY,y)),dT=Math.abs(cy-EMY),dB=Math.abs(EXY-cy),dL=Math.abs(cx-EMX),dR=Math.abs(EXX-cx),m=Math.min(dT,dB,dL,dR);if(m===dT)return cx-EMX;if(m===dR)return EW+(cy-EMY);if(m===dB)return EW+EH+(EXX-cx);return 2*EW+EH+(EXY-cy);}
function perim(s){let p=((s%EP)+EP)%EP;if(p<=EW)return[EMX+p,EMY];p-=EW;if(p<=EH)return[EXX,EMY+p];p-=EH;if(p<=EW)return[EXX-p,EXY];return[EMX,EXY-p];}
function renderAllEdgePointers() {
  const S=DS.state,lP=S.players.find(pl=>pl.id===DS.net.localPlayerId)||S.players[0];if(!lP)return;const bs=[];
  const push=(wx,wy,wz,col,bT,lT,pr,sk=false)=>{const[mx,my]=worldToScreen(wx,wy,wz);if(mx>=-4&&mx<=C.VIEW_W+4&&my>=-4&&my<=C.VIEW_H+4)return;const a=Math.atan2(my-C.VIEW_H*0.5,mx-C.VIEW_W*0.5),dx=Math.cos(a),dy=Math.sin(a),tX=Math.abs(dx)>0.001?((dx>0?EXX:EMX)-C.VIEW_W*0.5)/dx:99999,tY=Math.abs(dy)>0.001?((dy>0?EXY:EMY)-C.VIEW_H*0.5)/dy:99999,t=Math.min(tX,tY),ex=Math.max(EMX,Math.min(EXX,C.VIEW_W*0.5+dx*t)),ey=Math.max(EMY,Math.min(EXY,C.VIEW_H*0.5+dy*t));bs.push({ex,ey,s:p2p(ex,ey),ang:a,color:col,bT,lT:lT+Math.max(1,Math.round(Math.hypot(wx-lP.x,wy-lP.y)/14))+'M',pr,sk});};
  if(S.players.length>1)for(const m of S.players)if(m.id!==lP.id&&!m.dead)push(m.x,m.y,m.z+8,m.reconnecting?'#f29b29':m.downed?(Math.floor(S.time*6)%2===0?'#ff3838':'#ff8c8c'):'#34c768',m.name.slice(0,7),m.downed?'+REV ':'',m.downed?0:4);
  for(const n of S.broodNests||[])push(n.x,n.y,n.floor*C.FLOOR_HEIGHT,Math.floor(S.time*5)%2===0?'#39ff14':'#ff3b30','NEST',(n.floor+1)+'F ',1,true);
  for(const pk of S.pickups)if(pk.type==='supply_chest')push(pk.x,pk.y,pk.z,'#ffd447','CHEST',(pk.floor+1)+'F ',1);
  if(S.waveState==='active'&&S.zombiesToSpawn===0&&S.zombies.length>0&&S.zombies.length<=3)for(const z of S.zombies)push(z.x,z.y,z.z,'#ff4d4d','ZOMBIE',(z.floor+1)+'F ',2);
  if(!bs.length)return;bs.sort((a,b)=>(a.pr-b.pr)||(a.s-b.s));
  for(let it=0;it<8;it++){let mv=false;for(let i=0;i<bs.length;i++)for(let j=i+1;j<bs.length;j++){const a=bs[i],b=bs[j],d=Math.hypot(a.ex-b.ex,a.ey-b.ey);if(d<42){let ds=b.s-a.s;if(ds>EP*0.5)ds-=EP;if(ds<-EP*0.5)ds+=EP;const dir=ds>=0?1:-1,pu=(42-d)*0.55+1.5;a.s=((a.s-dir*pu)%EP+EP)%EP;b.s=((b.s+dir*pu)%EP+EP)%EP;const pa=perim(a.s),pb=perim(b.s);a.ex=pa[0];a.ey=pa[1];b.ex=pb[0];b.ey=pb[1];mv=true;}}if(!mv)break;}
  for(const bg of bs){const ix=Math.round(bg.ex),iy=Math.round(bg.ey);ctx.save();ctx.translate(ix,iy);ctx.rotate(bg.ang);ctx.fillStyle=bg.color;ctx.beginPath();ctx.moveTo(11,0);ctx.lineTo(5,-3.5);ctx.lineTo(5,3.5);ctx.closePath();ctx.fill();ctx.restore();drawPixelText(ctx,bg.bT,ix,iy-8,bg.color,'rgba(8,10,15,0.88)');drawPixelText(ctx,bg.lT,ix,iy+2,'#fff','rgba(8,10,15,0.82)');}
}
function renderRadar() {
  let p=DS.state.players.find(pl=>pl.id===DS.net.localPlayerId)||DS.state.players[0];if(p&&p.dead)p=DS.state.players.find(pl=>!pl.dead&&!pl.downed)||DS.state.players.find(pl=>!pl.dead)||p;if(!p)return;
  const c=48,sc=DS.state.mapId==='city'?0.18:0.22;radarCtx.clearRect(0,0,96,96);radarCtx.save();radarCtx.beginPath();radarCtx.arc(c,c,c-2,0,Math.PI*2);radarCtx.clip();
  radarCtx.strokeStyle='rgba(56,210,255,0.16)';radarCtx.lineWidth=1;radarCtx.beginPath();radarCtx.arc(c,c,20,0,Math.PI*2);radarCtx.arc(c,c,36,0,Math.PI*2);radarCtx.stroke();
  radarCtx.fillStyle='rgba(120,150,180,0.45)';for(const wl of DS.map.walls[p.floor]||[])if(wl.kind!=='bush')radarCtx.fillRect(c+(wl.x-p.x)*sc,c+(wl.y-p.y)*sc,Math.max(1.5,wl.w*sc),Math.max(1.5,wl.h*sc));
  radarCtx.fillStyle='#38d2ff';for(const st of DS.map.stairs)if(st.floorLow===p.floor||st.floorHigh===p.floor)radarCtx.fillRect(c+(st.x+st.w*0.5-p.x)*sc-2,c+(st.y+st.h*0.5-p.y)*sc-2,4,4);
  for(const pk of DS.state.pickups)if(pk.type==='supply_chest'){radarCtx.fillStyle='#ffd447';radarCtx.fillRect(c+(pk.x-p.x)*sc-2,c+(pk.y-p.y)*sc-2,4,4);}
  for(const z of DS.state.zombies){const isB=z.type.startsWith('boss_')||z.type.startsWith('mini_')||z.type==='brood_guardian';radarCtx.fillStyle=z.type==='acid_spiderling'?'#39ff14':z.type==='fire_elite'?'#ff7b29':z.type==='cryo_elite'?'#7dd3fc':isB?'#ffd447':z.floor!==p.floor?'rgba(255,70,70,0.45)':'#ff4444';radarCtx.beginPath();radarCtx.arc(c+(z.x-p.x)*sc,c+(z.y-p.y)*sc,isB?3.2:(z.type==='fire_elite'||z.type==='cryo_elite')?2.2:1.7,0,Math.PI*2);radarCtx.fill();}
  for(const t of DS.state.turrets)if(t.kind==='mech'){radarCtx.fillStyle='#f1c40f';radarCtx.fillRect(c+(t.x-p.x)*sc-2.5,c+(t.y-p.y)*sc-2.5,5,5);}
  for(const m of DS.state.players)if(!m.dead&&m.id!==p.id){radarCtx.fillStyle=m.downed?'#ff4444':'#48e5ff';radarCtx.fillRect(c+(m.x-p.x)*sc-1.5,c+(m.y-p.y)*sc-1.5,3,3);}
  radarCtx.fillStyle='#34c768';radarCtx.beginPath();radarCtx.arc(c,c,2.5,0,Math.PI*2);radarCtx.fill();radarCtx.restore();
}
function renderHitmarker(hx,hy){if(hitmarkerTimer<=0)return;const k=hitmarkerKill,ri=k?2.5:2,ro=k?6.5:4.8;ctx.save();ctx.strokeStyle=k?'#ff3838':'#fff';ctx.lineWidth=k?1.6:1.2;ctx.globalAlpha=Math.min(1,hitmarkerTimer/0.12);ctx.beginPath();ctx.moveTo(hx-ro,hy-ro);ctx.lineTo(hx-ri,hy-ri);ctx.moveTo(hx+ro,hy-ro);ctx.lineTo(hx+ri,hy-ri);ctx.moveTo(hx-ro,hy+ro);ctx.lineTo(hx-ri,hy+ri);ctx.moveTo(hx+ro,hy+ro);ctx.lineTo(hx+ri,hy+ri);ctx.stroke();ctx.restore();}
function renderGame() {
  ctx.save();if(DS.fx.shake>0.1)ctx.translate(Math.round((Math.random()-0.5)*DS.fx.shake*2),Math.round((Math.random()-0.5)*DS.fx.shake*2));
  renderFloor(0);renderFloor(1);for(const st of DS.map.stairs)drawStairs(st);renderFloor(2);
  for(const bm of DS.fx.beams){const[x1,y1]=worldToScreen(bm.x1,bm.y1,bm.z1),[x2,y2]=worldToScreen(bm.x2,bm.y2,bm.z2);ctx.save();ctx.globalAlpha=bm.life/bm.maxLife;ctx.strokeStyle=bm.color;ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();ctx.strokeStyle='#fff';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();ctx.restore();}
  for(const pt of DS.fx.particles){if(!pt.active)continue;if(pt.floor!==undefined&&DS.fx.floorAlphas[pt.floor]<=0.02)continue;const[px,py]=worldToScreen(pt.x,pt.y,pt.z),ix=Math.round(px),iy=Math.round(py);if(pt.kind==='rubble'){ctx.fillStyle='#1a1422';ctx.fillRect(ix-2,iy-2,5,4);ctx.fillStyle=pt.color;ctx.fillRect(ix-1,iy-1,2,2);}else if(pt.kind==='ice'){ctx.fillStyle='#3a8bd8';ctx.fillRect(ix,iy,1,1);ctx.fillStyle='#dcfbff';ctx.fillRect(ix+1,iy-1,1,1);}else{ctx.fillStyle=pt.color;ctx.fillRect(ix,iy,pt.size,pt.size);}}
  renderLighting();
  for(const dn of DS.fx.dmgNums){if(!dn.active)continue;const[dx,dy]=worldToScreen(dn.x,dn.y,dn.z);drawPixelText(ctx,dn.text,dx,dy,dn.color,null);}
  for(const pg of DS.state.pings){const[px,py]=worldToScreen(pg.x,pg.y,pg.z+4),p=1+Math.sin(DS.state.time*10)*0.25;if(px>=6&&px<=C.VIEW_W-6&&py>=6&&py<=C.VIEW_H-6){ctx.strokeStyle='#38d2ff';ctx.lineWidth=1;ctx.beginPath();ctx.ellipse(Math.round(px),Math.round(py),8*p,5*p,0,0,Math.PI*2);ctx.stroke();drawPixelText(ctx,'PING:'+pg.loc,px,py-14,'#9ef5ff');}}
  renderAllEdgePointers();
  if(DS.fx.spectatingName)drawPixelText(ctx,'SPECTATING '+DS.fx.spectatingName+' - RESPAWN NEXT WAVE',C.VIEW_W*0.5,C.VIEW_H-36,'#ffd447','rgba(10,13,18,0.85)');
  const uMC=DS.fx.running&&!DS.fx.paused&&!DS.fx.isTouch&&!DS.settings.autoAim&&DS.fx.mouseActive,cx=uMC?Math.round(DS.ui.input.mouseScreenX):C.VIEW_W*0.5,cy=uMC?Math.round(DS.ui.input.mouseScreenY):C.VIEW_H*0.5;
  if(uMC){ctx.fillStyle='rgba(242,155,41,0.92)';ctx.fillRect(cx-4,cy,3,1);ctx.fillRect(cx+2,cy,3,1);ctx.fillRect(cx,cy-4,1,3);ctx.fillRect(cx,cy+2,1,3);}
  renderHitmarker(cx,cy);ctx.restore();renderRadar();
}
function renderMenuBackdrop(ts) {
  ctx.save();ctx.scale(C.VIEW_W/320,C.VIEW_H/180);
  const w=320,h=180,t=ts*0.001,sky=ctx.createLinearGradient(0,0,0,h);
  sky.addColorStop(0,'#070a10');sky.addColorStop(0.45,'#141d2b');sky.addColorStop(0.68,'#1d2530');sky.addColorStop(1,'#0c0f14');ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
  const mg=ctx.createRadialGradient(255,34,4,255,34,46);mg.addColorStop(0,'rgba(255,140,85,0.28)');mg.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=mg;ctx.beginPath();ctx.arc(255,34,46,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#0c1017';for(let i=0;i<13;i++){const bx=i*26-4,bh=36+((i*41)%44);ctx.fillRect(bx,112-bh,24,bh+8);}
  const bc=(t*0.08)%1;if(bc<0.72){const bx=-40+(bc/0.72)*(w+90),bT=['boss_brute','boss_overlord','boss_goliath','boss_archon'][Math.floor(t/12.5)%4];ctx.save();ctx.globalAlpha=0.28;drawCustomBossParts(ctx,bT,bx,122,0,1.8,t,'chase',0,false,false);ctx.restore();}
  ctx.fillStyle='#282f3a';ctx.fillRect(0,110,w,4);ctx.fillStyle='#181d25';ctx.fillRect(0,114,w,66);ctx.fillStyle='rgba(181,141,56,0.38)';for(let x=6;x<w;x+=28)ctx.fillRect(x,149,13,2);
  const aX=96,aY=104,rOn=Math.floor(t*4.5)%2===0,R=(x,y,bw,bh,c)=>{ctx.fillStyle=c;ctx.fillRect(x,y,bw,bh);};
  R(aX-3,aY+29,76,5,'rgba(0,0,0,0.5)');
  R(aX+14,aY+2,38,15,'#0f131a');R(aX+15,aY+3,36,3,'#f2f5f8');R(aX+15,aY+6,36,10,'#c9d1da');R(aX+18,aY+7,14,7,'#2b4b68');R(aX+35,aY+7,13,7,'#2b4b68');R(aX+19,aY+8,5,2,'#7fb4d8');
  R(aX-1,aY+14,70,16,'#0f131a');R(aX,aY+15,68,4,'#56657c');R(aX,aY+19,68,10,'#2b3548');R(aX+20,aY+17,28,11,'#e4e9ef');R(aX+33,aY+17,1,11,'#0f131a');R(aX+29,aY+21,3,1,'#0f131a');R(aX+38,aY+21,9,3,'#d9a22b');
  R(aX+64,aY+20,4,4,'#ffe9a8');R(aX,aY+20,3,4,'#d63a3a');R(aX,aY+28,68,2,'#161c27');
  for(const wx of[aX+8,aX+48]){R(wx-1,aY+24,14,10,'#0f131a');R(wx+1,aY+25,10,8,'#20242c');R(wx+4,aY+27,4,4,'#9aa4b2');}
  R(aX+24,aY-1,17,5,'#0f131a');R(aX+25,aY,7,3,rOn?'#ff3c46':'#6a2228');R(aX+33,aY,7,3,!rOn?'#3ca4ff':'#213d60');
  for(const za of [{type:'walker',spd:9,y:134,off:0},{type:'runner',spd:17,y:141,off:120},{type:'tank',spd:7,y:146,off:65}]){const zx=((t*za.spd+za.off)%(w+48))-24,isT=za.type==='tank',idx=angleToIdx(0),pose=Math.sin(t*(isT?4:7)+za.off)>=0?1:2,lI=(isT?SPR.lower.tank:SPR.lower.zombie)[idx][pose],dw=lI.width;ctx.drawImage(lI,Math.round(zx-dw*0.5),Math.round(za.y-dw*0.72),dw,dw);ctx.drawImage(SPR.upper[za.type].normal[idx],Math.round(zx-dw*0.5),Math.round(za.y-dw*0.72),dw,dw);}
  const cid=DS.CLASSES[DS.ui.selectedClass]?DS.ui.selectedClass:'assault',sweep=Math.PI+Math.sin(t*0.9)*0.24,hB=Math.sin(t*3.5)*0.5;
  ctx.save();ctx.translate(266,158);ctx.scale(2.1,2.1);drawScreenScarf(ctx,3.2,-10.5+hB,sweep+Math.PI,cid,t,0.95);drawSoldierLower(ctx,cid,0,0,sweep,0,0);drawSoldierUpper(ctx,cid,0,0,sweep,false,0,hB);drawVisorGlint(ctx,0,hB,sweep,cid,t);ctx.restore();
  for(let i=0;i<30;i++){const ax=((i*53-t*(10+(i%5)*3))%w+w)%w,ay=(i*29+t*(5+(i%4)*2))%h;ctx.fillStyle=i%4===0?'rgba(255,150,40,0.72)':'rgba(200,215,230,0.34)';ctx.fillRect(Math.round(ax),Math.round(ay),i%4===0?2:1,1);}
  ctx.restore();
}
function animateOpenShowcases(ts){const t=ts*0.001,arm=document.getElementById('scr-armory');if(arm&&!arm.classList.contains('hidden')){const tt=document.getElementById('turntable-canvas');if(tt&&!document.getElementById('armory-tab-class').classList.contains('hidden'))drawTurntable(tt,DS.ui.selectedClass||'assault',t);}const man=document.getElementById('scr-manual');if(man&&!man.classList.contains('hidden')){const be=document.getElementById('manual-tab-bestiary');if(be&&!be.classList.contains('hidden'))be.querySelectorAll('canvas[data-beast-type]').forEach(cv=>drawZombieShowcase(cv,cv.dataset.beastType,t));}}
G.buildCaches();
const origHandleFx = DS.sim.handleFx;
DS.sim.handleFx = function(ev){if(ev&&ev.k==='dmg'&&DS.fx.running&&typeof ev.t==='string'&&ev.t[0]!=='+')triggerHitmarker(false);return origHandleFx(ev);};
DS.ui.init();
let lastTs=performance.now(),acc=0,lastRafTime=performance.now();
function loop(ts) {
  lastRafTime=performance.now();const dt=Math.min(0.1,(ts-lastTs)/1000);lastTs=ts;DS.audio.tickMusic();
  setView(...(DS.fx.running?PLAY_VIEW:MENU_VIEW));
  if(hitmarkerTimer>0){hitmarkerTimer=Math.max(0,hitmarkerTimer-dt);if(hitmarkerTimer<=0)hitmarkerKill=false;}
  if(DS.fx.running){
    if(!lastWasRunning){lastWasRunning=true;lastTrackedKills=(DS.state.stats&&DS.state.stats.kills)||0;lastTrackedDmg=(DS.state.stats&&DS.state.stats.damageDealt)||0;lastTrackedWave=DS.state.wave||1;seenMechs.clear();animTrack.clear();mechSummons.length=0;mechWrecks.length=0;playerAnim.clear();footDust.length=0;corpses.length=0;DS.fx.char={};if(DS.fx.deaths)DS.fx.deaths.length=0;}
    if(!DS.fx.paused){
      acc+=dt;let steps=0;
      while(acc>=C.DT&&steps<4){
        const lp=DS.state.players.find(pl=>pl.id===DS.net.localPlayerId)||DS.state.players[0];
        if(DS.fx.godMode&&lp&&!lp.reconnecting){lp.hp=lp.maxHp;lp.armor=lp.maxArmor;lp.invuln=1;lp.downed=false;lp.dead=false;}
        if(DS.net.mode!=='client'){DS.sim.step();if(DS.net.mode==='host'){DS.net.syncAccum+=C.DT;if(DS.net.syncAccum>=1/15){DS.net.syncAccum=0;DS.net.sendSnapshot();}}}
        else{DS.sim.stepGuestClient();DS.net.syncAccum+=C.DT;if(DS.net.syncAccum>=1/15){DS.net.syncAccum=0;DS.net.sendInput();}}
        if(DS.fx.godMode&&lp&&!lp.reconnecting){lp.hp=lp.maxHp;lp.armor=lp.maxArmor;lp.downed=false;lp.dead=false;}
        DS.sim.updateFX();acc-=C.DT;steps++;
      }
      trackBodies();updatePlayerAnims(dt);updateVisualFXLists(dt);
      const st=DS.state.stats||{};
      if((st.kills||0)>lastTrackedKills){lastTrackedKills=st.kills;triggerHitmarker(true);}
      else if((st.damageDealt||0)>lastTrackedDmg){lastTrackedDmg=st.damageDealt;triggerHitmarker(false);}
      if((DS.state.wave||1)>lastTrackedWave&&!DS.state.matchEnded){triggerWaveFanfare(lastTrackedWave);lastTrackedWave=DS.state.wave;}
      if(steps>0)DS.ui.updateHUD();
    }
    {const t0=performance.now();renderGame();DS.fx.drawMs=performance.now()-t0;}
  }else{lastWasRunning=false;renderMenuBackdrop(ts);}
  animateOpenShowcases(ts);requestAnimationFrame(loop);
}
setInterval(()=>{if(!document.hidden||!DS.fx.running||DS.fx.paused||DS.net.mode!=='host')return;if(performance.now()-lastRafTime<80)return;for(let i=0;i<3;i++)DS.sim.step();DS.net.sendSnapshot();},50);
requestAnimationFrame(loop);
})();