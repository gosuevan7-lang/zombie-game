(() => {
'use strict';
const DS = window.DS, C = DS.CONST, G = DS.gfx;
const {
  SPR, angleToIdx, worldToScreen, drawPixelText, drawShadow,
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
const animTrack = new Map(), seenMechs = new Map(), mechSummons = [], mechWrecks = [];
const playerAnim = new Map(), footDust = [];
const wrap = document.getElementById('game-wrap');
const blockCombatTouch = e => {
  if (!DS.fx.running || DS.fx.paused || DS.ui.isAnyModalOpen()) return;
  if (e.target.closest('button, input, select, .modal-scroll')) return;
  if (e.cancelable) e.preventDefault();
};
wrap.addEventListener('touchstart', blockCombatTouch, { passive:false });
wrap.addEventListener('touchmove', blockCombatTouch, { passive:false });
canvas.addEventListener('contextmenu', e => e.preventDefault());
document.getElementById('controls-layer').addEventListener('contextmenu', e => e.preventDefault());
let hitmarkerTimer = 0, hitmarkerKill = false, lastTrackedKills = 0, lastTrackedDmg = 0, lastTrackedWave = 1, lastWasRunning = false, fanfareHideTimer = null;
function triggerHitmarker(isKill=false) {
  hitmarkerTimer = isKill ? 0.24 : 0.12;
  hitmarkerKill = (hitmarkerKill && hitmarkerTimer > 0.08) ? true : !!isKill;
}
function triggerWaveFanfare(clearedWave) {
  const el = document.getElementById('wave-fanfare'), title = document.getElementById('fanfare-title');
  if (title) title.textContent = `WAVE ${String(clearedWave).padStart(2, '0')} CLEARED!`;
  if (el) {
    el.classList.remove('hidden'); el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
    clearTimeout(fanfareHideTimer); fanfareHideTimer = setTimeout(() => el.classList.add('hidden'), 2050);
  }
  if (DS.audio) { DS.audio.play('perk_buy', false); setTimeout(() => DS.audio.play('overclock', false), 140); }
}
DS.art = Object.assign(DS.art || {}, { triggerHitmarker, triggerWaveFanfare });
const wrapAngleDiff = (a, b) => ((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
const lerpAngle = (a, b, t) => a + wrapAngleDiff(a, b) * t;
function spawnFootDust(x, y, z, floor, vx, vy, count=2) {
  if (DS.settings.gfxMode === 'phone') return;
  for (let i = 0; i < count; i++) {
    if (footDust.length >= 48) footDust.shift();
    footDust.push({ x:x+(Math.random()-0.5)*4.5, y:y+(Math.random()-0.5)*2.5, z:z+0.5+Math.random()*1.2, floor, vx:-vx*0.14+(Math.random()-0.5)*14, vy:-vy*0.14+(Math.random()-0.5)*8, vz:8+Math.random()*12, size:Math.random()<0.45?2:1, col:Math.random()<0.5?'#8fa0b5':'#b8c4d4', life:0.24+Math.random()*0.16, maxLife:0.40 });
  }
}
function getPlayerAnim(pl) {
  let pa = playerAnim.get(pl.id);
  if (!pa) {
    const ang = pl.upperAngle || 0, anc = getScarfAnchor(pl.x, pl.y, pl.z, ang, pl.classId || 'assault'), st = SCARF_STYLES[pl.classId] || SCARF_STYLES.assault;
    pa = {
      rx:pl.x, ry:pl.y, rz:pl.z, visLegsAngle:pl.legsAngle||ang, visUpperAngle:ang, vx:pl.vx||0, vy:pl.vy||0,
      prevX:pl.x, prevY:pl.y, prevZ:pl.z, stridePhase:pl.stridePhase||0, lastStepIdx:Math.floor((pl.stridePhase||0)/Math.PI),
      leanX:0, leanY:0, squashX:1, squashY:1, prevDash:(pl.dashTimer||0)>0, prevRecoil:pl.recoilKick||0, recoilSnap:0, idleTime:Math.random()*4,
      scarfNodes:[1,2,3].map(i => ({ x:anc.x-Math.cos(ang)*st.segLen*i, y:anc.y-Math.sin(ang)*st.segLen*i, z:anc.z-i*0.9 }))
    };
    playerAnim.set(pl.id, pa);
  }
  return pa;
}
function updatePlayerAnims(dt) {
  const S = DS.state, activeIds = new Set(), safeDt = Math.max(0.001, Math.min(0.05, dt)), t = S.time || 0;
  for (const pl of S.players) {
    activeIds.add(pl.id);
    const pa = getPlayerAnim(pl), jumpDist = Math.hypot(pl.x - pa.rx, pl.y - pa.ry);
    if (jumpDist > 58 || pl.dead) {
      pa.rx = pl.x; pa.ry = pl.y; pa.rz = pl.z; pa.visLegsAngle = pl.legsAngle||0; pa.visUpperAngle = pl.upperAngle||0; pa.vx = 0; pa.vy = 0;
      const anc = getScarfAnchor(pl.x, pl.y, pl.z, pa.visUpperAngle, pl.classId||'assault'), st = SCARF_STYLES[pl.classId]||SCARF_STYLES.assault;
      for (let i = 0; i < 3; i++) { pa.scarfNodes[i].x = anc.x-Math.cos(pa.visUpperAngle)*st.segLen*(i+1); pa.scarfNodes[i].y = anc.y-Math.sin(pa.visUpperAngle)*st.segLen*(i+1); pa.scarfNodes[i].z = anc.z-(i+1)*0.9; }
    } else {
      const posA = Math.min(1, safeDt * 24), rawVx = (pl.x-pa.prevX)/safeDt, rawVy = (pl.y-pa.prevY)/safeDt;
      pa.prevX = pl.x; pa.prevY = pl.y;
      pa.rx += (pl.x-pa.rx)*posA; pa.ry += (pl.y-pa.ry)*posA; pa.rz += (pl.z-pa.rz)*Math.min(1, safeDt*22);
      const tVx = Math.hypot(pl.vx||0,pl.vy||0)>2?pl.vx:rawVx, tVy = Math.hypot(pl.vx||0,pl.vy||0)>2?pl.vy:rawVy;
      pa.vx += (tVx-pa.vx)*Math.min(1, safeDt*16); pa.vy += (tVy-pa.vy)*Math.min(1, safeDt*16);
      pa.visLegsAngle = lerpAngle(pa.visLegsAngle, pl.legsAngle||0, Math.min(1, safeDt*18));
      pa.visUpperAngle = lerpAngle(pa.visUpperAngle, pl.upperAngle||0, Math.min(1, safeDt*26));
    }
    const spd = Math.hypot(pa.vx, pa.vy);
    if (spd > 10 && !pl.downed && !pl.dead && !pl.reconnecting) {
      pa.stridePhase += Math.min(18, spd*0.145)*safeDt; pa.idleTime = 0;
      const stepIdx = Math.floor(pa.stridePhase/Math.PI);
      if (stepIdx !== pa.lastStepIdx) { pa.lastStepIdx = stepIdx; if (spd > 52) spawnFootDust(pa.rx, pa.ry, pa.rz, pl.floor, pa.vx, pa.vy, 2); }
    } else pa.idleTime += safeDt;
    const curRecoil = pl.recoilKick||0;
    if (curRecoil > pa.prevRecoil+0.35) pa.recoilSnap = Math.min(2.6, pa.recoilSnap+1.8);
    pa.prevRecoil = curRecoil; pa.recoilSnap = Math.max(0, pa.recoilSnap-safeDt*18);
    const mLX = Math.max(-2.2, Math.min(2.2, pa.vx*0.018)), mLY = Math.max(-1.6, Math.min(1.6, pa.vy*0.012));
    pa.leanX += ((mLX - Math.cos(pa.visUpperAngle)*pa.recoilSnap*0.65 + (pl.leanX||0)*0.35) - pa.leanX)*Math.min(1, safeDt*18);
    pa.leanY += ((mLY - Math.sin(pa.visUpperAngle)*pa.recoilSnap*0.45 + (pl.leanY||0)*0.35) - pa.leanY)*Math.min(1, safeDt*18);
    const isDashing = (pl.dashTimer||0)>0;
    if (isDashing && !pa.prevDash) { pa.squashX = 1.24; pa.squashY = 0.80; spawnFootDust(pa.rx, pa.ry, pa.rz, pl.floor, pa.vx*1.4, pa.vy*1.4, 4); }
    else if (!isDashing && pa.prevDash) { pa.squashX = 0.86; pa.squashY = 1.15; }
    else if ((pa.prevZ - pl.z) > 2.2) { pa.squashX = 1.18; pa.squashY = 0.84; spawnFootDust(pa.rx, pa.ry, pa.rz, pl.floor, 0, 0, 3); }
    pa.prevDash = isDashing; pa.prevZ = pl.z;
    pa.squashX += ((isDashing?1.16:1.0)-pa.squashX)*Math.min(1, safeDt*15);
    pa.squashY += ((isDashing?0.87:1.0)-pa.squashY)*Math.min(1, safeDt*15);
    const st = SCARF_STYLES[pl.classId]||SCARF_STYLES.assault;
    const anc = getScarfAnchor(pa.rx+pa.leanX*0.5, pa.ry+pa.leanY*0.35, pa.rz, pa.visUpperAngle, pl.classId||'assault');
    const windDirA = pa.visUpperAngle+Math.PI, perpX = -Math.sin(windDirA), perpY = Math.cos(windDirA), windBase = isDashing?22:(spd>15?9:13);
    let pX = anc.x, pY = anc.y, pZ = anc.z;
    for (let i = 0; i < 3; i++) {
      const nd = pa.scarfNodes[i], ph = t*st.windFreq - i*1.15 + pl.id*1.7;
      const flutter = Math.sin(ph)*(st.windAmp*(0.7+i*0.45)), lift = Math.cos(ph*1.35)*(0.6+i*0.35);
      nd.x += (Math.cos(windDirA)*windBase + perpX*flutter*8.0)*safeDt;
      nd.y += (Math.sin(windDirA)*windBase + perpY*flutter*8.0)*safeDt;
      nd.z += ((-2.8+lift*2.5)-(nd.z-(pZ-0.8)))*Math.min(1, safeDt*7.5);
      const fZ = pl.floor*C.FLOOR_HEIGHT+2.0; if (nd.z < fZ) nd.z = fZ;
      const dx = nd.x-pX, dy = nd.y-pY, dz = nd.z-pZ, dist = Math.hypot(dx,dy,dz)||0.001, tL = st.segLen*(isDashing?1.18:1.0);
      if (dist > tL) { const s = tL/dist; nd.x = pX+dx*s; nd.y = pY+dy*s; nd.z = pZ+dz*s; }
      pX = nd.x; pY = nd.y; pZ = nd.z;
    }
  }
  for (const id of playerAnim.keys()) if (!activeIds.has(id)) playerAnim.delete(id);
  for (let i = footDust.length - 1; i >= 0; i--) {
    const fd = footDust[i]; fd.life -= safeDt; fd.x += fd.vx*safeDt; fd.y += fd.vy*safeDt; fd.z += fd.vz*safeDt;
    fd.vx *= Math.pow(0.08, safeDt); fd.vy *= Math.pow(0.08, safeDt); fd.vz -= 22*safeDt;
    if (fd.life <= 0) footDust.splice(i, 1);
  }
}
function getAnimTracker(key, initX, initY, initAngle) {
  let tr = animTrack.get(key);
  if (!tr) {
    tr = { visualAngle:initAngle, moveAngle:initAngle, walkPhase:0, lastStepIdx:0, armRecoilL:0, armRecoilR:0, flashL:0, flashR:0, prevRecoilL:0, prevRecoilR:0, prevFireTimer:0, fireAlt:0, strikeAnimTimer:0, specialAnimTimer:0, prevMicroCd:0, prevMissileCd:0, lastX:initX, lastY:initY, lastPivotDust:0, lastCasing:0 };
    animTrack.set(key, tr);
  }
  return tr;
}
function updateVisualFXLists(dt) {
  const S = DS.state, activeMechIds = new Set();
  for (const t of S.turrets) {
    if (t.kind !== 'mech') continue;
    activeMechIds.add(t.id);
    if (!seenMechs.has(t.id)) {
      mechSummons.push({ id:t.id, x:t.x, y:t.y, z:t.z, floor:t.floor, timer:0.85, maxTimer:0.85, angle:t.angle||0 });
      if (DS.sim && DS.sim.spawnBurst) DS.sim.spawnBurst(t.x, t.y, t.z+10, '#38d2ff', 14, 65);
      DS.fx.shake = Math.max(DS.fx.shake, 3.8);
    }
    const tr = getAnimTracker('mech_'+t.id, t.x, t.y, t.angle||0);
    const diff = wrapAngleDiff(tr.visualAngle, t.angle||0); tr.visualAngle += diff*Math.min(1, dt*10);
    const angVel = Math.max(-10, Math.min(10, diff/Math.max(0.001, dt)));
    const dx = t.x-tr.lastX, dy = t.y-tr.lastY, dStep = Math.hypot(dx,dy); tr.lastX=t.x; tr.lastY=t.y;
    const vx = t.vx!==undefined?t.vx:(dx/Math.max(0.001,dt)), vy = t.vy!==undefined?t.vy:(dy/Math.max(0.001,dt)), spd = Math.hypot(vx,vy);
    if (spd > 3 || dStep > 0.04) {
      const mvA = Math.atan2(spd>3?vy:dy, spd>3?vx:dx);
      const bp = (Math.cos(tr.visualAngle)*Math.cos(mvA)+Math.sin(tr.visualAngle)*Math.sin(mvA)) < -0.25;
      tr.moveAngle += wrapAngleDiff(tr.moveAngle, bp?(mvA+Math.PI):mvA)*Math.min(1, dt*9.5);
      const sd = Math.max(dStep, spd*dt*0.55)*0.22; tr.walkPhase += bp?-sd:sd;
      const si = Math.floor(tr.walkPhase/Math.PI);
      if (si !== tr.lastStepIdx) { tr.lastStepIdx = si; const s = (si%2===0)?-1:1; if (DS.sim && DS.sim.spawnBurst) DS.sim.spawnBurst(t.x-Math.sin(tr.moveAngle)*9.0*s, t.y+Math.cos(tr.moveAngle)*9.0*s, t.z, '#95a0af', 3, 25); }
    } else {
      tr.moveAngle += wrapAngleDiff(tr.moveAngle, tr.visualAngle)*Math.min(1, dt*2.2);
      if (Math.abs(angVel)>2.8 && S.time-tr.lastPivotDust>0.20) { tr.lastPivotDust=S.time; if (DS.sim && DS.sim.spawnBurst) DS.sim.spawnBurst(t.x, t.y, t.z, '#9aa6b5', 2, 22); }
    }
    const cRL = t.recoilL||0, cRR = t.recoilR||0;
    let fL = cRL>tr.prevRecoilL+0.45, fR = cRR>tr.prevRecoilR+0.45;
    if (!fL && !fR && (t.fireTimer||0)>tr.prevFireTimer+0.04) { tr.fireAlt=1-tr.fireAlt; if (tr.fireAlt===0) fL=true; else fR=true; }
    const ej = side => {
      if (S.time-tr.lastCasing<0.08 || DS.fx.casings.length>=54 || DS.settings.gfxMode==='phone') return;
      tr.lastCasing=S.time; const a = tr.visualAngle+side*Math.PI*0.56;
      DS.fx.casings.push({ x:t.x-Math.sin(tr.visualAngle)*(17.5*side), y:t.y+Math.cos(tr.visualAngle)*(17.5*side), z:t.z+25, floorZ:t.floor*C.FLOOR_HEIGHT, vx:Math.cos(a)*(34+Math.random()*18), vy:Math.sin(a)*(24+Math.random()*14), vz:44, rot:0, vrot:18, color:'#f1c40f', kind:'brass', life:1.25 });
    };
    if (fL) { tr.armRecoilL=4.2; tr.flashL=0.075; ej(-1); } if (fR) { tr.armRecoilR=4.2; tr.flashR=0.075; ej(1); }
    tr.armRecoilL=Math.max(cRL*0.9,Math.max(0,tr.armRecoilL-dt*24)); tr.armRecoilR=Math.max(cRR*0.9,Math.max(0,tr.armRecoilR-dt*24));
    tr.flashL=Math.max(0,tr.flashL-dt); tr.flashR=Math.max(0,tr.flashR-dt);
    tr.prevRecoilL=cRL; tr.prevRecoilR=cRR; tr.prevFireTimer=t.fireTimer||0;
    seenMechs.set(t.id, { x:t.x, y:t.y, z:t.z, floor:t.floor, angle:tr.visualAngle });
  }
  for (const [id, info] of seenMechs.entries()) if (!activeMechIds.has(id)) {
    seenMechs.delete(id); animTrack.delete('mech_'+id); DS.fx.shake = Math.max(DS.fx.shake, 5.2);
    if (DS.audio) DS.audio.play('explosion', false);
    if (DS.sim && DS.sim.handleFx) DS.sim.handleFx({ k:'explosion', x:info.x, y:info.y, z:info.z+8, f:info.floor, maxR:76, shk:5.0 });
    mechWrecks.push({ x:info.x, y:info.y, z:info.z, floor:info.floor, angle:info.angle, timer:2.5, maxTimer:2.5, nextSmoke:0.08, nextBurst:0.22 });
  }
  for (let i=mechSummons.length-1; i>=0; i--) { mechSummons[i].timer-=dt; if (mechSummons[i].timer<=0) mechSummons.splice(i,1); }
  for (let i=mechWrecks.length-1; i>=0; i--) {
    const wr = mechWrecks[i]; wr.timer-=dt; wr.nextSmoke-=dt;
    if (wr.nextSmoke<=0) { wr.nextSmoke=0.13; if (DS.fx.smokeTrails.length<100) DS.fx.smokeTrails.push({ x:wr.x+(Math.random()-0.5)*20, y:wr.y+(Math.random()-0.5)*10, z:wr.z+14+Math.random()*10, floor:wr.floor, col:Math.random()<0.32?'rgba(255,140,40,0.85)':'rgba(65,72,82,0.78)', life:0.65, maxLife:0.65 }); }
    if (wr.timer>1.2) { wr.nextBurst-=dt; if (wr.nextBurst<=0) { wr.nextBurst=0.36; if (DS.sim&&DS.sim.spawnBurst) DS.sim.spawnBurst(wr.x+(Math.random()-0.5)*26, wr.y+(Math.random()-0.5)*12, wr.z+10, Math.random()<0.5?'#ff9900':'#38d2ff', 8, 50); if (DS.audio) DS.audio.play('Bang 2', false); } }
    if (wr.timer<=0) mechWrecks.splice(i,1);
  }
}
function drawMechSummonFX(sm) {
  const [ix, iy] = worldToScreen(sm.x, sm.y, sm.z), fr = 1 - sm.timer / sm.maxTimer;
  if (fr < 0.65) {
    const ba = (1 - fr/0.65)*0.65, bg = ctx.createLinearGradient(ix-22, 0, ix+22, 0);
    bg.addColorStop(0,'rgba(56,210,255,0)'); bg.addColorStop(0.5,`rgba(180,245,255,${ba})`); bg.addColorStop(1,'rgba(56,210,255,0)');
    ctx.fillStyle=bg; ctx.fillRect(Math.round(ix-24), 0, 48, Math.round(iy+4));
  }
  for (let k=0; k<5; k++) {
    const a = DS.state.time*16+(k*Math.PI*2)/5, rad=(1-fr)*38+8, ox=ix+Math.cos(a)*rad, oy=iy-22+Math.sin(a)*rad*0.65, tx=ix+(Math.random()-0.5)*18, ty=iy-12-Math.random()*26;
    ctx.strokeStyle=k%2===0?'#38d2ff':'#f1c40f'; ctx.lineWidth=1.5; ctx.beginPath(); ctx.moveTo(ox,oy); ctx.lineTo((ox+tx)*0.5+(Math.random()-0.5)*8,(oy+ty)*0.5+(Math.random()-0.5)*8); ctx.lineTo(tx,ty); ctx.stroke();
  }
  const rr=12+fr*52; ctx.strokeStyle=`rgba(241,196,15,${(1-fr)*0.9})`; ctx.lineWidth=1.5; ctx.beginPath(); ctx.ellipse(Math.round(ix),Math.round(iy),rr,rr*C.Y_SQUASH,0,0,Math.PI*2); ctx.stroke();
}
function draw25DBox(rx,ry,rw,rh,bz,hz,tc,fc,sc) {
  const [sx,syt]=worldToScreen(rx,ry,bz+hz),[,syb]=worldToScreen(rx,ry+rh,bz),[,syft]=worldToScreen(rx,ry+rh,bz+hz);
  const px=Math.round(sx),pyt=Math.round(syt),pw=Math.round(rw),pht=Math.max(1,Math.round(syft-syt)),phf=Math.max(1,Math.round(syb-syft));
  ctx.fillStyle=fc;ctx.fillRect(px,pyt+pht,pw,phf);ctx.fillStyle=tc;ctx.fillRect(px,pyt,pw,pht);ctx.fillStyle='rgba(0,0,0,0.28)';ctx.fillRect(px,pyt+pht-1,pw,1);if(sc){ctx.fillStyle=sc;ctx.fillRect(px+pw-2,pyt,2,pht+phf);}
}
function drawWallBlock(w,dim=1) {
  const bz=w.floor*C.FLOOR_HEIGHT;
  if(w.kind==='bus_burned'){
    draw25DBox(w.x,w.y,w.w,w.h,bz,w.heightZ,'#e2aa3e','#b58024','#6e4b14');
    const [wx,wy]=worldToScreen(w.x,w.y,bz+w.heightZ), [,wyF]=worldToScreen(w.x,w.y+w.h,bz+w.heightZ), [,wyB]=worldToScreen(w.x,w.y+w.h,bz);
    const px=Math.round(wx),py=Math.round(wy),pw=Math.round(w.w),ptH=Math.max(1,Math.round(wyF-wy)),pfH=Math.max(1,Math.round(wyB-wyF)),totH=Math.max(2,Math.round(wyB-wy));
    ctx.strokeStyle='#0f131a'; ctx.lineWidth=1; ctx.strokeRect(px-0.5,py-0.5,pw+1,totH+1);
    ctx.fillStyle='#f5c64f'; ctx.fillRect(px+2,py+2,pw-4,Math.max(2,ptH-4));
    ctx.fillStyle='#c28c2c';
    for(const hx of [px+22,px+56,px+86]){ctx.fillRect(hx,py+4,16,8);ctx.fillStyle='#0f131a';ctx.strokeRect(hx+0.5,py+4.5,15,7);ctx.fillRect(hx+3,py+6,10,1);ctx.fillRect(hx+3,py+9,10,1);ctx.fillStyle='#c28c2c';}
    ctx.fillStyle='#0f131a'; ctx.fillRect(px,py+ptH-1,pw,1);
    const winY=py+ptH+2, winH=Math.max(3,Math.min(6,pfH-6));
    ctx.fillStyle='#18202c'; ctx.fillRect(px+2,winY,10,winH+2);
    ctx.fillStyle='#4a5360'; for(let gy=winY+1;gy<winY+winH+1;gy+=2) ctx.fillRect(px+4,gy,6,1);
    for(let i=0;i<6;i++){
      const vx=px+16+i*14;
      ctx.fillStyle='#0f131a'; ctx.fillRect(vx-1,winY-1,12,winH+2);
      ctx.fillStyle='#1b2636'; ctx.fillRect(vx,winY,10,winH);
      ctx.fillStyle='#6ba4d9'; ctx.fillRect(vx+1,winY+1,3,1);
    }
    ctx.fillStyle='#0f131a'; ctx.fillRect(px+pw-15,winY-1,13,winH+3);
    ctx.fillStyle='#1b2636'; ctx.fillRect(px+pw-14,winY,11,winH+1);
    ctx.fillStyle='#7fb8e8'; ctx.fillRect(px+pw-12,winY+1,4,2);
    ctx.fillStyle='#fff3a8'; ctx.fillRect(px+pw-2,py+ptH+pfH-5,2,3);
    for(let sx=px+2;sx<px+pw-4;sx+=6){ctx.fillStyle=((sx-px)%12===2)?'#14181f':'#f2b705';ctx.fillRect(sx,py+totH-5,4,2);}
    for(const tx of [px+18,px+pw-30]){ctx.fillStyle='#0f131a';ctx.fillRect(tx,py+totH-3,12,5);ctx.fillStyle='#4a5360';ctx.fillRect(tx+3,py+totH-1,6,2);}
    return;
  }
  if(w.kind==='car_police'){
    draw25DBox(w.x,w.y,w.w,w.h,bz,w.heightZ,'#1f2633','#141922','#0f131a');
    const [wx,wy]=worldToScreen(w.x,w.y,bz+w.heightZ), [,wyF]=worldToScreen(w.x,w.y+w.h,bz+w.heightZ), [,wyB]=worldToScreen(w.x,w.y+w.h,bz);
    const px=Math.round(wx),py=Math.round(wy),pw=Math.round(w.w),ptH=Math.max(4,Math.round(wyF-wy)),pfH=Math.max(3,Math.round(wyB-wyF)),totH=ptH+pfH;
    ctx.strokeStyle='#0f131a'; ctx.lineWidth=1; ctx.strokeRect(px-0.5,py-0.5,pw+1,totH+1);
    ctx.fillStyle='#dce4f0'; ctx.fillRect(px+Math.round(pw*0.26),py+1,Math.round(pw*0.44),ptH-2);
    ctx.fillStyle='#dce4f0'; ctx.fillRect(px+Math.round(pw*0.26),py+ptH+1,Math.round(pw*0.44),pfH-2);
    ctx.fillStyle='#0f131a'; ctx.fillRect(px+Math.round(pw*0.20),py+2,6,ptH-4); ctx.fillRect(px+Math.round(pw*0.66),py+2,7,ptH-4);
    ctx.fillStyle='#1d2c3f'; ctx.fillRect(px+Math.round(pw*0.20)+1,py+3,4,ptH-6); ctx.fillRect(px+Math.round(pw*0.66)+1,py+3,5,ptH-6);
    ctx.fillStyle='#7fb8e8'; ctx.fillRect(px+Math.round(pw*0.66)+2,py+4,2,2);
    const lx=px+Math.round(pw*0.46), ly=py+2;
    ctx.fillStyle='#0f131a'; ctx.fillRect(lx-1,ly-1,6,ptH-2);
    ctx.fillStyle='#ff3b30'; ctx.fillRect(lx,ly,4,Math.max(2,Math.floor((ptH-4)*0.5)));
    ctx.fillStyle='#3ca4ff'; ctx.fillRect(lx,ly+Math.max(2,Math.floor((ptH-4)*0.5)),4,Math.max(2,Math.ceil((ptH-4)*0.5)));
    ctx.fillStyle='#fff3a8'; ctx.fillRect(px+pw-2,py+2,2,4); ctx.fillRect(px+pw-2,py+ptH-6,2,4);
    ctx.fillStyle='#ff3b30'; ctx.fillRect(px,py+2,2,4); ctx.fillRect(px,py+ptH-6,2,4);
    ctx.fillStyle='#0f131a'; ctx.fillRect(px+7,py+totH-3,11,4); ctx.fillRect(px+pw-18,py+totH-3,11,4);
    ctx.fillStyle='#5c6675'; ctx.fillRect(px+10,py+totH-1,5,1); ctx.fillRect(px+pw-15,py+totH-1,5,1);
    return;
  }
  if(w.kind==='sandbag'){
    const [wx,wy]=worldToScreen(w.x,w.y,bz+w.heightZ), [,wyB]=worldToScreen(w.x,w.y+w.h,bz);
    const px=Math.round(wx),py=Math.round(wy),pw=Math.round(w.w),ph=Math.max(6,Math.round(wyB-wy)),rows=2,bh=Math.max(3,Math.ceil(ph/rows)),bw=10;
    ctx.fillStyle='#0f131a'; ctx.fillRect(px-1,py-1,pw+2,ph+2);
    for(let r=0;r<rows;r++){
      const ry=py+r*bh, off=(r%2)*5;
      for(let bx=px-off;bx<px+pw;bx+=bw){
        const sx=Math.max(px,bx), ex=Math.min(px+pw,bx+bw-1), sw=ex-sx; if(sw<=1)continue;
        ctx.fillStyle=r===0?'#a89166':'#84704c'; ctx.fillRect(sx,ry,sw,Math.max(2,bh-1));
        ctx.fillStyle='#c4ae80'; ctx.fillRect(sx+1,ry,Math.max(1,sw-2),1);
        ctx.fillStyle='#5c4d34'; ctx.fillRect(sx,ry+Math.max(1,bh-2),sw,1);
        ctx.fillStyle='#0f131a'; if(ex<px+pw) ctx.fillRect(ex,ry,1,bh);
      }
      ctx.fillStyle='#0f131a'; ctx.fillRect(px,ry+bh-1,pw,1);
    }
    return;
  }
  if(w.kind==='barrier'){
    const [wx,wy]=worldToScreen(w.x,w.y,bz+w.heightZ), [,wyF]=worldToScreen(w.x,w.y+w.h,bz+w.heightZ), [,wyB]=worldToScreen(w.x,w.y+w.h,bz);
    const px=Math.round(wx),py=Math.round(wy),pw=Math.round(w.w),ptH=Math.max(2,Math.round(wyF-wy)),pfH=Math.max(3,Math.round(wyB-wyF)),totH=ptH+pfH;
    ctx.fillStyle='#0f131a'; ctx.fillRect(px-1,py-1,pw+2,totH+2);
    ctx.fillStyle='#8c95a3'; ctx.fillRect(px,py,pw,ptH);
    ctx.fillStyle='#aeb6c4'; ctx.fillRect(px,py,pw,1);
    ctx.fillStyle='#626b78'; ctx.fillRect(px,py+ptH,pw,pfH);
    ctx.fillStyle='#434a54'; ctx.fillRect(px,py+totH-2,pw,2);
    for(let cx=px+3;cx<px+pw-3;cx+=8){
      ctx.fillStyle='#f2b705'; ctx.fillRect(cx,py+ptH+1,4,Math.max(2,pfH-3));
      ctx.fillStyle='#14181f'; ctx.fillRect(cx+4,py+ptH+1,3,Math.max(2,pfH-3));
    }
    for(let sx=px+24;sx<px+pw-4;sx+=24){ctx.fillStyle='#0f131a';ctx.fillRect(sx,py,1,totH);}
    return;
  }
  if(w.kind==='heli_wreck'){draw25DBox(w.x,w.y,76,36,bz,18,'#d4dce6','#697485','#424b58');draw25DBox(w.x+76,w.y+12,48,12,bz+4,9,'#b8c3d1','#5c6675','#3c434f');const[hx,hy]=worldToScreen(w.x+36,w.y+18,bz+19);ctx.fillStyle='#d93d43';ctx.fillRect(Math.round(hx)-3,Math.round(hy)-9,6,16);ctx.fillRect(Math.round(hx)-8,Math.round(hy)-4,16,6);ctx.strokeStyle='#1e2228';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(hx-48,hy-14);ctx.lineTo(hx+46,hy+12);ctx.moveTo(hx-20,hy+34);ctx.lineTo(hx+28,hy-30);ctx.stroke();return;}
  if(w.kind==='fence'){const[sx,syT]=worldToScreen(w.x,w.y,bz+w.heightZ),[,syB]=worldToScreen(w.x,w.y+w.h,bz);ctx.fillStyle='rgba(130,145,160,0.55)';ctx.fillRect(Math.round(sx),Math.round(syT),Math.round(w.w),1);ctx.fillRect(Math.round(sx),Math.round(syB)-1,Math.round(w.w),1);for(let xx=0;xx<w.w;xx+=6)ctx.fillRect(Math.round(sx+xx),Math.round(syT),1,Math.max(2,Math.round(syB-syT)));return;}
  if(w.kind==='bush'){const[sx,sy]=worldToScreen(w.x+w.w*0.5,w.y+w.h*0.5,bz),ix=Math.round(sx),iy=Math.round(sy);ctx.fillStyle='#22351b';ctx.fillRect(ix-Math.round(w.w*0.45),iy-7,Math.round(w.w*0.9),8);ctx.fillStyle='#314d26';ctx.fillRect(ix-Math.round(w.w*0.38),iy-9,Math.round(w.w*0.76),7);return;}
  if(w.kind==='apc_wreck'){draw25DBox(w.x,w.y,w.w,w.h,bz,w.heightZ-3,'#4c5844','#2e362a','#1f241c');draw25DBox(w.x+12,w.y+4,24,14,bz+w.heightZ-3,5,'#5b6851','#384132','#262b22');return;}
  if(w.kind==='mil_truck'){draw25DBox(w.x,w.y+2,18,w.h-4,bz,w.heightZ-2,'#4a5743','#2e3528','#1e241b');draw25DBox(w.x+19,w.y,38,w.h,bz,w.heightZ+1,'#635c47','#403b2d','#2b281e');return;}
  else if(w.kind==='car_burned')draw25DBox(w.x,w.y,w.w,w.h,bz,w.heightZ,'#4a352c','#2c1f1a','#1b1412');
  else if(w.kind==='ac_unit')draw25DBox(w.x,w.y,w.w,w.h,bz,w.heightZ,'#788492','#4f5966','#3c444f');
  else if(w.kind==='ledge'||w.kind==='ledge_low')draw25DBox(w.x,w.y,w.w,w.h,bz,w.heightZ,'#747c88','#4d545e','#3a3f48');
  else draw25DBox(w.x,w.y,w.w,w.h,bz,w.heightZ,dim<1?'#575e69':(DS.state.mapId==='bunker'?'#525864':'#6c7482'),dim<1?'#3b4049':(DS.state.mapId==='bunker'?'#343944':'#4a515d'),'#2c313b');
}
function drawStairs(st) {
  if (!st.diagonal) {
    const steps=8, sh=st.h/steps;
    for(let i=0;i<steps;i++)draw25DBox(st.x+2,st.y+i*sh,st.w-4,sh+1,st.floorLow*C.FLOOR_HEIGHT+(1-i/steps)*C.FLOOR_HEIGHT-3,3,'#8892a2','#525a68',null);
    const [mx,my]=worldToScreen(st.x+st.w*0.5,st.y+st.h*0.5,(st.floorLow+0.55)*C.FLOOR_HEIGHT);
    ctx.fillStyle='rgba(242,155,41,0.92)';ctx.fillRect(Math.round(mx)-6,Math.round(my)-1,12,2);ctx.fillRect(Math.round(mx)-3,Math.round(my)-4,6,3);
    return;
  }
  const isWood=st.style==='wood', topCol=isWood?'#a67446':'#7e8fa6', hiCol=isWood?'#cf9a66':'#b8c7db', riseCol=isWood?'#5e3c22':'#3a4657', railCol=isWood?'#465264':'#58677d';
  const steps=14, bZ=st.floorLow*C.FLOOR_HEIGHT, hZ=(st.floorHigh-st.floorLow)*C.FLOOR_HEIGHT, dx=st.x1-st.x0, dy=st.y1-st.y0, pLen=Math.hypot(dx,dy)||1, nx=(-dy/pLen)*14, ny=(dx/pLen)*14;
  const r0=worldToScreen(st.x0,st.y0,bZ), r1=worldToScreen(st.x1,st.y1,bZ);
  ctx.fillStyle='rgba(12,15,20,0.52)';ctx.beginPath();ctx.moveTo(Math.round(r0[0]-nx),Math.round(r0[1]-ny));ctx.lineTo(Math.round(r1[0]-nx),Math.round(r1[1]-ny));ctx.lineTo(Math.round(r1[0]+nx),Math.round(r1[1]+ny));ctx.lineTo(Math.round(r0[0]+nx),Math.round(r0[1]+ny));ctx.closePath();ctx.fill();
  const drawRail = s => {
    const pA=worldToScreen(st.x0+nx*s,st.y0+ny*s,bZ+10), pB=worldToScreen(st.x1+nx*s,st.y1+ny*s,bZ+hZ+10);
    for(let k=0;k<=5;k++){const t=k/5,wx=st.x0+dx*t+nx*s,wy=st.y0+dy*t+ny*s,wz=bZ+hZ*t,bP=worldToScreen(wx,wy,wz),tP=worldToScreen(wx,wy,wz+11);ctx.fillStyle='#0f131a';ctx.fillRect(Math.round(bP[0])-1,Math.round(tP[1]),3,Math.max(2,Math.round(bP[1]-tP[1])));ctx.fillStyle=railCol;ctx.fillRect(Math.round(bP[0]),Math.round(tP[1]),1,Math.max(2,Math.round(bP[1]-tP[1])));}
    ctx.strokeStyle='#0f131a';ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(Math.round(pA[0]),Math.round(pA[1]));ctx.lineTo(Math.round(pB[0]),Math.round(pB[1]));ctx.stroke();
    ctx.strokeStyle=railCol;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(Math.round(pA[0]),Math.round(pA[1]));ctx.lineTo(Math.round(pB[0]),Math.round(pB[1]));ctx.stroke();
  };
  drawRail(-1);
  for(let i=0;i<steps;i++){
    const t0=i/steps,t1=(i+1)/steps,wz=bZ+hZ*t0,rZ=bZ+Math.max(0,hZ*(t0-1/steps)),ax=st.x0+dx*t0,ay=st.y0+dy*t0,bx=st.x0+dx*t1,by=st.y0+dy*t1;
    const p1=worldToScreen(ax-nx,ay-ny,wz),p2=worldToScreen(ax+nx,ay+ny,wz),p3=worldToScreen(bx+nx,by+ny,wz),p4=worldToScreen(bx-nx,by-ny,wz),d1=worldToScreen(ax-nx,ay-ny,rZ),d2=worldToScreen(ax+nx,ay+ny,rZ);
    ctx.fillStyle=riseCol;ctx.beginPath();ctx.moveTo(Math.round(p1[0]),Math.round(p1[1]));ctx.lineTo(Math.round(p2[0]),Math.round(p2[1]));ctx.lineTo(Math.round(d2[0]),Math.round(d2[1]));ctx.lineTo(Math.round(d1[0]),Math.round(d1[1]));ctx.closePath();ctx.fill();
    ctx.fillStyle=topCol;ctx.beginPath();ctx.moveTo(Math.round(p1[0]),Math.round(p1[1]));ctx.lineTo(Math.round(p2[0]),Math.round(p2[1]));ctx.lineTo(Math.round(p3[0]),Math.round(p3[1]));ctx.lineTo(Math.round(p4[0]),Math.round(p4[1]));ctx.closePath();ctx.fill();
    ctx.strokeStyle='#0f131a';ctx.lineWidth=1;ctx.stroke();
    ctx.strokeStyle=hiCol;ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(Math.round(p1[0]),Math.round(p1[1]));ctx.lineTo(Math.round(p2[0]),Math.round(p2[1]));ctx.stroke();
  }
  drawRail(1);
}
// ===== PROMPT 8.5: CODE-DRIVEN 1:1 PIXEL-ART VFX HELPERS =====
function drawPixDisc(c2, cx, cy, r, col) {
  const ir = Math.max(1, Math.round(r)), ry = Math.max(1, Math.round(ir * C.Y_SQUASH));
  c2.fillStyle = col;
  for (let yy = -ry; yy <= ry; yy++) {
    const f = 1 - (yy * yy) / (ry * ry + 0.01);
    if (f < 0) continue;
    const hw = Math.round(ir * Math.sqrt(f));
    if (hw > 0) c2.fillRect(Math.round(cx - hw), Math.round(cy + yy), hw * 2, 1);
  }
}
function drawPixelExplosion(c2, ex) {
  const prog = Math.max(0, Math.min(1, 1 - ex.life / ex.maxLife));
  const [xx, xy] = worldToScreen(ex.x, ex.y, ex.z + 4), ix = Math.round(xx), iy = Math.round(xy);
  const baseR = Math.max(10, ex.maxR || ex.r || 28);
  const seed = Math.abs(Math.round(ex.x * 7 + ex.y * 13));
  const lobeOffs = [];
  for (let k = 0; k < 5; k++) {
    const a = ((k / 5) * Math.PI * 2) + ((seed % 17) * 0.19);
    lobeOffs.push({ cx: Math.cos(a), cy: Math.sin(a) * C.Y_SQUASH, s: 0.42 + ((seed + k * 5) % 4) * 0.08 });
  }
  if (prog < 0.20) {
    // Stage 1: Blinding white-hot pixel core + yellow blast + jagged spikes
    const f = 0.55 + (prog / 0.20) * 0.45, rad = baseR * 0.58 * f;
    drawPixDisc(c2, ix, iy, rad * 1.18, '#ffbe3b');
    drawPixDisc(c2, ix, iy, rad * 0.92, '#fff3a8');
    drawPixDisc(c2, ix, iy, rad * 0.58, '#ffffff');
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + (seed % 7) * 0.1;
      for (let d = rad * 0.6; d <= rad * 1.45; d += 2) {
        const sx = Math.round(ix + Math.cos(a) * d), sy = Math.round(iy + Math.sin(a) * d * C.Y_SQUASH);
        c2.fillStyle = d < rad * 1.05 ? '#fff3a8' : '#ffbe3b';
        c2.fillRect(sx - 1, sy - 1, 2, 2);
      }
    }
  } else if (prog < 0.55) {
    // Stage 2: Clustered pixel fireball lobes (#ffbe3b -> #ff7b1c -> #d9381e) with #0f131a edges
    const q = (prog - 0.20) / 0.35, spread = baseR * (0.30 + q * 0.28), lobeR = baseR * (0.48 - q * 0.08);
    for (const lb of lobeOffs) drawPixDisc(c2, ix + lb.cx * spread, iy + lb.cy * spread, lobeR * lb.s + 1, '#0f131a');
    drawPixDisc(c2, ix, iy, baseR * 0.55 + 1, '#0f131a');
    for (const lb of lobeOffs) drawPixDisc(c2, ix + lb.cx * spread, iy + lb.cy * spread, lobeR * lb.s, q < 0.5 ? '#d9381e' : '#b82818');
    drawPixDisc(c2, ix, iy, baseR * 0.50, '#ff7b1c');
    for (const lb of lobeOffs) drawPixDisc(c2, ix + lb.cx * spread * 0.72, iy + lb.cy * spread * 0.72 - 1, lobeR * lb.s * 0.68, q < 0.45 ? '#ffbe3b' : '#ff7b1c');
    if (q < 0.5) drawPixDisc(c2, ix, iy - 1, baseR * 0.28 * (1 - q), '#fff3a8');
  } else {
    // Stage 3: Rising charcoal-grey pixel smoke clouds + scattering bright embers
    const q = (prog - 0.55) / 0.45, spread = baseR * (0.46 + q * 0.32), rise = Math.round(q * 14), alpha = Math.max(0.08, (1 - q) * 0.92);
    c2.save(); c2.globalAlpha *= alpha;
    for (let k = 0; k < lobeOffs.length; k++) {
      const lb = lobeOffs[k], sx = Math.round(ix + lb.cx * spread), sy = Math.round(iy + lb.cy * spread - rise - (k % 2) * 3);
      const sr = Math.max(3, baseR * lb.s * (0.52 + q * 0.14));
      drawPixDisc(c2, sx, sy + 1, sr, '#2d333d');
      drawPixDisc(c2, sx, sy, sr * 0.85, '#495261');
      drawPixDisc(c2, sx - 1, sy - 2, sr * 0.48, '#6c7687');
    }
    c2.restore();
    // Bright pixel embers scattering outward
    for (let e = 0; e < 7; e++) {
      const ea = (e / 7) * Math.PI * 2 + (seed % 11) * 0.25, ed = baseR * (0.35 + q * 0.78);
      const exX = Math.round(ix + Math.cos(ea) * ed), exY = Math.round(iy + Math.sin(ea) * ed * C.Y_SQUASH - q * 8 + (e % 3) * 2);
      c2.fillStyle = e % 2 === 0 ? '#ff9838' : '#ffe066';
      c2.fillRect(exX, exY, e % 3 === 0 ? 2 : 1, 1);
    }
  }
}
function drawPixelMuzzleFlash(c2, mf) {
  const [fx, fy] = worldToScreen(mf.x, mf.y, mf.z), ix = Math.round(fx), iy = Math.round(fy);
  const fr = Math.max(0.2, Math.min(1, mf.life / 0.055)), len = Math.max(2, Math.round(2 + fr * 3));
  const outerCol = mf.color || '#fff3a8';
  // #0f131a 1px dark border behind cardinal cross
  c2.fillStyle = '#0f131a';
  c2.fillRect(ix - len - 1, iy - 1, len * 2 + 3, 3);
  c2.fillRect(ix - 1, iy - len - 1, 3, len * 2 + 3);
  // Outer star spikes
  c2.fillStyle = outerCol;
  c2.fillRect(ix - len, iy, len * 2 + 1, 1);
  c2.fillRect(ix, iy - len, 1, len * 2 + 1);
  c2.fillRect(ix - 2, iy - 2, 1, 1); c2.fillRect(ix + 2, iy - 2, 1, 1);
  c2.fillRect(ix - 2, iy + 2, 1, 1); c2.fillRect(ix + 2, iy + 2, 1, 1);
  // Bright yellow inner halo + white hot core
  c2.fillStyle = '#fff3a8';
  c2.fillRect(ix - 1, iy - 1, 3, 3);
  c2.fillStyle = '#ffffff';
  c2.fillRect(ix, iy, 1, 1);
}
function drawPixelSmokePuff(c2, sm) {
  const [sx, sy] = worldToScreen(sm.x, sm.y, sm.z), ix = Math.round(sx), iy = Math.round(sy);
  const lifeF = Math.max(0, sm.life / sm.maxLife), expand = 1 - lifeF;
  const sz = expand < 0.45 ? 4 : 5, half = Math.floor(sz * 0.5);
  c2.save();
  c2.globalAlpha = lifeF * 0.78;
  // Rounded chunky pixel cluster body
  c2.fillStyle = sm.col || '#556070';
  c2.fillRect(ix - half + 1, iy - half, sz - 2, sz);
  c2.fillRect(ix - half, iy - half + 1, sz, sz - 2);
  // Dark bottom shadow pixel strip
  c2.fillStyle = '#1e232b';
  c2.fillRect(ix - half + 1, iy + half - (sz % 2 === 0 ? 1 : 0), sz - 2, 1);
  // Light top highlight pixel
  c2.fillStyle = 'rgba(220,232,245,0.55)';
  c2.fillRect(ix - half + 1, iy - half, Math.max(1, sz - 3), 1);
  c2.restore();
}
function renderFloor(f) {
  const al=DS.fx.floorAlphas[f]; if(al<=0.02) return;
  const lp=DS.state.players.find(pl=>pl.id===DS.net.localPlayerId)||DS.state.players[0], ea=al;
  ctx.save(); if(ea<0.99) ctx.globalAlpha=ea;
  const gCache=DS.map.groundCaches[f];
  if(gCache){if(f===0){ctx.fillStyle=DS.state.mapId==='bunker'?'#13161c':DS.state.mapId==='outpost'?'#2b3d24':'#262b33';ctx.fillRect(0,0,C.VIEW_W,C.VIEW_H);}const[gx,gy]=worldToScreen(0,0,f*C.FLOOR_HEIGHT);ctx.drawImage(gCache,Math.round(gx),Math.round(gy));}
  const S=DS.state;
  for(const d of DS.fx.decals){if(d.floor!==f)continue;const[dx,dy]=worldToScreen(d.x,d.y,d.z);ctx.fillStyle=d.color;ctx.fillRect(Math.round(dx-d.r*0.5),Math.round(dy-d.r*0.3),d.r,Math.max(2,Math.round(d.r*0.6)));}
  for(const n of S.broodNests||[]) if(n.floor===f) drawBroodTerritoryMat(ctx,n,S.time);
  for(const ap of S.acidPools){
    if(ap.floor!==f) continue; const[ax,ay]=worldToScreen(ap.x,ap.y,ap.floor*C.FLOOR_HEIGHT),ix=Math.round(ax),iy=Math.round(ay),fade=ap.timer<0.8?Math.max(0.15,ap.timer/0.8):1,pCv=SPR.arachnid.acidPonds[ap.radius]||SPR.arachnid.acidPonds[26];
    ctx.save(); ctx.globalAlpha*=fade*0.88;
    if(pCv){const sc=(ap.radius===44||ap.radius===26||ap.radius===22)?1:(ap.radius/26),dw=Math.round(pCv.width*sc),dh=Math.round(pCv.height*sc);ctx.drawImage(pCv,Math.round(ix-dw*0.5),Math.round(iy-dh*0.5),dw,dh);}
    for(let b=0;b<4;b++){const ba=S.time*2.1+b*1.6+ap.x,br=(ap.radius*0.50)*((b+1)/4),rise=Math.floor((S.time*6+b*2)%4),bx=Math.round(ix+Math.cos(ba)*br),by=Math.round(iy+Math.sin(ba)*br*C.Y_SQUASH-rise);ctx.fillStyle='#0f131a';ctx.fillRect(bx-1,by-1,4,4);ctx.fillStyle=b%2===0?'#b8ff9e':'#39ff14';ctx.fillRect(bx,by,2,2);}
    ctx.restore();
  }
  for(const cd of S.cryoDomes||[]){if(cd.floor!==f)continue;const[cx,cy]=worldToScreen(cd.x,cd.y,cd.floor*C.FLOOR_HEIGHT);ctx.fillStyle='rgba(122,247,255,0.22)';ctx.beginPath();ctx.ellipse(Math.round(cx),Math.round(cy),cd.radius,cd.radius*C.Y_SQUASH,0,0,Math.PI*2);ctx.fill();ctx.strokeStyle='rgba(168,250,255,0.85)';ctx.lineWidth=1.5;ctx.stroke();drawPixelText(ctx,`CRYO ${Math.ceil(cd.timer)}S`,Math.round(cx),Math.round(cy)-10,'#9ef5ff');}
  for(const sc of S.stimClouds||[]){if(sc.floor!==f)continue;const[sx,sy]=worldToScreen(sc.x,sc.y,sc.floor*C.FLOOR_HEIGHT);ctx.fillStyle='rgba(52,199,104,0.20)';ctx.beginPath();ctx.ellipse(Math.round(sx),Math.round(sy),sc.radius,sc.radius*C.Y_SQUASH,0,0,Math.PI*2);ctx.fill();ctx.strokeStyle='rgba(110,255,155,0.75)';ctx.lineWidth=1;ctx.stroke();drawPixelText(ctx,`STIM ${Math.ceil(sc.timer)}S`,Math.round(sx),Math.round(sy)-10,'#82f3aa');}
  for(const ar of S.artilleryStrikes||[]){if(ar.floor!==f)continue;const[ax,ay]=worldToScreen(ar.x,ar.y,ar.floor*C.FLOOR_HEIGHT),fr=Math.max(0,1-ar.timer/ar.maxTimer);ctx.strokeStyle='rgba(255,212,71,0.95)';ctx.lineWidth=1.5;ctx.beginPath();ctx.ellipse(Math.round(ax),Math.round(ay),ar.radius,ar.radius*C.Y_SQUASH,0,0,Math.PI*2);ctx.stroke();ctx.fillStyle='rgba(255,70,40,0.28)';ctx.beginPath();ctx.ellipse(Math.round(ax),Math.round(ay),ar.radius*fr,ar.radius*fr*C.Y_SQUASH,0,0,Math.PI*2);ctx.fill();drawPixelText(ctx,'AIRSTRIKE',Math.round(ax),Math.round(ay)-3,'#ffd447');}
  for(const b of S.bullets){if(b.kind==='wasp_missile'&&(b.targetFloor||0)===f){const[lx,ly]=worldToScreen(b.tx,b.ty,f*C.FLOOR_HEIGHT),p=10+Math.sin(S.time*18)*3;ctx.strokeStyle='rgba(255,60,60,0.92)';ctx.lineWidth=1;ctx.beginPath();ctx.ellipse(Math.round(lx),Math.round(ly),p,p*C.Y_SQUASH,0,0,Math.PI*2);ctx.stroke();}}
  for(const m of S.mortars){if(m.floor!==f)continue;const[mx,my]=worldToScreen(m.x,m.y,m.floor*C.FLOOR_HEIGHT),fr=1-m.timer/m.maxTimer;ctx.strokeStyle='rgba(255,68,68,0.9)';ctx.lineWidth=1;ctx.beginPath();ctx.ellipse(Math.round(mx),Math.round(my),m.radius,m.radius*C.Y_SQUASH,0,0,Math.PI*2);ctx.stroke();ctx.fillStyle='rgba(255,68,68,0.28)';ctx.beginPath();ctx.ellipse(Math.round(mx),Math.round(my),m.radius*fr,m.radius*fr*C.Y_SQUASH,0,0,Math.PI*2);ctx.fill();}
  for(const ms of S.medStations){if(ms.floor!==f)continue;const[mx,my]=worldToScreen(ms.x,ms.y,ms.z);ctx.strokeStyle=`rgba(52,199,104,${(1-ms.pulse)*0.7})`;ctx.lineWidth=1;ctx.beginPath();ctx.ellipse(Math.round(mx),Math.round(my),ms.radius*ms.pulse,ms.radius*ms.pulse*C.Y_SQUASH,0,0,Math.PI*2);ctx.stroke();}
  for(const z of S.zombies) if(z.floor===f&&z.state&&z.state.endsWith('_windup')) drawBossTelegraph(ctx,z);
  // Prompt 8.5: Crisp 1:1 pixel-stepped shockwave rings (+ inner echo for heavy blasts)
  for(const sw of DS.fx.shockwaves){
    if(sw.floor!==f)continue;
    const[wx,wy]=worldToScreen(sw.x,sw.y,sw.z+4),segs=Math.max(20,Math.min(40,Math.round(sw.r*0.6)));
    ctx.globalAlpha=ea*sw.alpha;
    drawPixelRing(ctx,Math.round(wx),Math.round(wy),sw.r,sw.color,segs);
    if(sw.maxR>=50&&sw.r>12){ctx.globalAlpha=ea*sw.alpha*0.55;drawPixelRing(ctx,Math.round(wx),Math.round(wy),sw.r*0.72,'#fff3a8',Math.max(16,segs-8));}
    ctx.globalAlpha=ea;
  }
  for(const fd of footDust){if(fd.floor!==f)continue;const[dx,dy]=worldToScreen(fd.x,fd.y,fd.z);ctx.save();ctx.globalAlpha=ea*Math.max(0,fd.life/fd.maxLife)*0.78;ctx.fillStyle=fd.col;ctx.fillRect(Math.round(dx),Math.round(dy),fd.size,fd.size);ctx.restore();}
  for(const c of DS.fx.casings){if(Math.abs(c.floorZ-f*C.FLOOR_HEIGHT)>2)continue;const[cx,cy]=worldToScreen(c.x,c.y,c.z);ctx.save();ctx.translate(Math.round(cx),Math.round(cy));ctx.rotate(c.rot||0);ctx.fillStyle=c.color||'#d9b45b';ctx.fillRect(-1.5,-0.5,c.kind==='shell'?3:2,c.kind==='energy'?2:1);ctx.restore();}
  for(const mg of DS.fx.magDrops||[]){if(Math.abs(mg.floorZ-f*C.FLOOR_HEIGHT)>2)continue;const[mx,my]=worldToScreen(mg.x,mg.y,mg.z);ctx.save();ctx.translate(Math.round(mx),Math.round(my));ctx.rotate(mg.rot);ctx.fillStyle='#11161d';ctx.fillRect(-2,-3,4,6);ctx.fillStyle=mg.color||'#3c4654';ctx.fillRect(-1,-2,2,4);ctx.restore();}
  for(const af of DS.fx.afterimages||[]){if(af.floor!==f)continue;const[ax,ay]=worldToScreen(af.x,af.y,af.z),fal=Math.max(0,af.life/af.maxLife);ctx.save();ctx.globalAlpha=ea*fal*0.45;drawCustomBossParts(ctx,af.type,ax,ay,af.angle,DS.ZOMBIE_SCALE[af.type]||2.8,S.time,'stalker_dash',1,true,true);ctx.restore();}
  for(const dt of DS.fx.dashTrails||[]){if(dt.floor!==f)continue;const[tx,ty]=worldToScreen(dt.x,dt.y,dt.z),fal=Math.max(0,dt.life/dt.maxLife),cid=DS.CLASSES[dt.classId]?dt.classId:'assault';ctx.save();ctx.globalAlpha=ea*fal*0.46;drawSoldierLower(ctx,cid,tx,ty,dt.angle,0,0);drawSoldierUpper(ctx,cid,tx,ty,dt.angle,false,0,0);ctx.restore();}
  const dl=[];
  for(const n of S.broodNests||[]){if(n.floor!==f)continue;const grow=Math.min(1,(n.age||1)/0.65);for(let m=0;m<16;m++){const ma=(m/16)*Math.PI*2+(n.seed||0)*0.12,md=(104+(m%2)*12)*grow,wx=n.x+Math.cos(ma)*md,wy=n.y+Math.sin(ma)*md;dl.push({sortY:wy,fn:()=>{const[mx,my]=worldToScreen(wx,wy,n.floor*C.FLOOR_HEIGHT),ix=Math.round(mx),iy=Math.round(my),p=1+Math.sin(S.time*4.2+m*1.4)*0.06;drawShadow(ctx,wx,wy,n.floor*C.FLOOR_HEIGHT,10,4.5);ctx.save();ctx.translate(ix,iy);ctx.scale(p,2-p);ctx.drawImage(SPR.arachnid.nestMounds[m%2],-19,-27);ctx.restore();if(Math.floor(S.time*3+m)%3===0){ctx.fillStyle='#39ff14';ctx.fillRect(ix-1,iy-12,2,2);}}});}}
  for(const eg of S.broodEggs||[]){if(eg.floor!==f)continue;dl.push({sortY:eg.y,fn:()=>{const[ex,ey]=worldToScreen(eg.x,eg.y,eg.z),ix=Math.round(ex),iy=Math.round(ey);if(eg.kind==='guardian'){const fr=Math.max(0,1-eg.timer/Math.max(0.1,eg.maxTimer)),p=1+Math.sin(S.time*(8+fr*12))*(0.06+fr*0.08);drawShadow(ctx,eg.x,eg.y,eg.floor*C.FLOOR_HEIGHT,14,6.5);ctx.save();ctx.translate(ix,iy);ctx.scale(p,2-p*0.98);ctx.drawImage(eg.timer<1.3?SPR.arachnid.guardianPodCrack:SPR.arachnid.guardianPod,-23,-33);ctx.restore();ctx.strokeStyle='#39ff14';ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(ix,iy,16,-Math.PI*0.5,-Math.PI*0.5+fr*Math.PI*2);ctx.stroke();drawPixelText(ctx,`GUARDIAN ${eg.timer.toFixed(1)}S`,ix,iy-25,'#39ff14');}else{drawShadow(ctx,eg.x,eg.y,eg.floor*C.FLOOR_HEIGHT,6,3);const fr=eg.phase==='hatch'?Math.max(0,1-eg.timer/Math.max(0.1,eg.maxTimer)):0,sw=eg.phase==='hatch'?(1+fr*0.25+Math.sin(S.time*26)*0.05):1,cr=eg.phase==='hatch'&&eg.timer<0.28;ctx.save();ctx.translate(ix,iy);ctx.scale(sw,sw);ctx.drawImage(cr?SPR.arachnid.broodPodCrack:SPR.arachnid.broodPod,-14,-20);ctx.restore();}}});}
  for(const wr of mechWrecks){if(wr.floor!==f)continue;dl.push({sortY:wr.y,fn:()=>{const[wx,wy]=worldToScreen(wr.x,wr.y,wr.z);drawShadow(ctx,wr.x,wr.y,wr.z,21,9);ctx.save();ctx.globalAlpha*=wr.timer<0.75?Math.max(0,wr.timer/0.75):1;if(Math.cos(wr.angle)<0){ctx.translate(Math.round(wx),Math.round(wy));ctx.scale(-1,1);ctx.drawImage(SPR.mech.wreck,-20,-14);}else ctx.drawImage(SPR.mech.wreck,Math.round(wx-20),Math.round(wy-14));ctx.restore();}});}
  for(const w of DS.map.walls[f]||[]) dl.push({sortY:w.y+w.h,fn:()=>drawWallBlock(w,f<(lp?lp.floor:0)?0.8:1)});
  for(const d of S.blastDoors||[]){if(d.floor!==f)continue;dl.push({sortY:d.y+d.h,fn:()=>{if(d.hp>0){draw25DBox(d.x,d.y,d.w,d.h,0,24,d.hitFlash>0?'#ffd4a8':'#738091',d.hitFlash>0?'#fff':'#434d5b','#2b323d');const[dx,dy]=worldToScreen(d.x+d.w*0.5,d.y+d.h*0.5,25);ctx.fillStyle='#111';ctx.fillRect(Math.round(dx)-14,Math.round(dy)-4,28,3);ctx.fillStyle='#f29b29';ctx.fillRect(Math.round(dx)-14,Math.round(dy)-4,Math.max(1,Math.round((d.hp/d.maxHp)*28)),3);}else{const[dx,dy]=worldToScreen(d.x+d.w*0.5,d.y+d.h*0.5,0);const ox=d.id==='door_nw_e'?14:0,oy=d.id==='door_se_n'?-12:0;ctx.strokeStyle='rgba(242,155,41,0.45)';ctx.strokeRect(Math.round(dx-d.w*0.45),Math.round(dy-d.h*0.4),Math.round(d.w*0.9),Math.max(3,Math.round(d.h*0.6)));drawPixelText(ctx,`$${C.BLAST_DOOR_COST||75} SEAL`,Math.round(dx+ox),Math.round(dy-4+oy),'#ffe09e');}}});}
  for(const e of S.empTransformers||[]){if(e.floor!==f)continue;dl.push({sortY:e.y,fn:()=>{drawShadow(ctx,e.x,e.y,0,9,4.5);draw25DBox(e.x-8,e.y-8,16,16,0,22,e.cooldown<=0?'#38d2ff':'#3a424e',e.cooldown<=0?'#1d5678':'#232830','#111822');const[ex,ey]=worldToScreen(e.x,e.y,24);if(e.cooldown<=0&&Math.floor(S.time*10)%2===0){ctx.fillStyle='#a8f8ff';ctx.fillRect(Math.round(ex)-2,Math.round(ey)-3,4,4);}drawPixelText(ctx,e.cooldown<=0?'EMP READY':`EMP ${Math.ceil(e.cooldown)}S`,Math.round(ex),Math.round(ey)-9,e.cooldown<=0?'#7af7ff':'#8696ab');}});}
  const oc=DS.map.getOverclockPos(S.mapId); if(f===oc.floor) dl.push({sortY:oc.y,fn:()=>{drawShadow(ctx,oc.x,oc.y,0,7.5,4);const[ox,oy]=worldToScreen(oc.x,oc.y,0);ctx.drawImage(SPR.overclock,Math.round(ox)-14,Math.round(oy)-20);drawPixelText(ctx,'OVERCLOCK',Math.round(ox),Math.round(oy)-25,'#5ce1ff');}});
  for(const bz of S.braziers) if(bz.floor===f) dl.push({sortY:bz.y,fn:()=>{drawShadow(ctx,bz.x,bz.y,0,5,2.8);const[bx,by]=worldToScreen(bz.x,bz.y,0),ix=Math.round(bx),iy=Math.round(by);ctx.drawImage(SPR.brazier,ix-10,iy-14);if(bz.litTimer>0){ctx.fillStyle='#ff8c28';ctx.fillRect(ix-3,iy-16,6,5);ctx.fillStyle='#ffe675';ctx.fillRect(ix-2,Math.round(iy-17+Math.sin(S.time*18+bz.id)*0.7),4,3);}}});
  for(const cd of S.candles) if(cd.floor===f) dl.push({sortY:cd.y,fn:()=>{const[cx,cy]=worldToScreen(cd.x,cd.y,0),ix=Math.round(cx),iy=Math.round(cy);ctx.drawImage(SPR.candle,ix-7,iy-10);if(cd.lit){ctx.fillStyle='#ffaa33';ctx.fillRect(ix-1,iy-11,2,3);}}});
  for(const cn of S.coins) if(cn.floor===f) dl.push({sortY:cn.y,fn:()=>{const[cx,cy]=worldToScreen(cn.x,cn.y,cn.z+1+Math.abs(Math.sin(cn.bob))*2);ctx.drawImage(SPR.coin,Math.round(cx)-6,Math.round(cy)-8);}});
  for(const br of S.barrels) if(!br.dead&&!br.exploded&&br.floor===f) dl.push({sortY:br.y,fn:()=>{drawShadow(ctx,br.x,br.y,br.z,4.5,2.6);const[bx,by]=worldToScreen(br.x,br.y,br.z);ctx.drawImage(SPR.barrel,Math.round(bx)-11,Math.round(by)-16);}});
  for(const dc of S.decoys||[]) if(dc.floor===f) dl.push({sortY:dc.y,fn:()=>{const[sx,sy]=worldToScreen(dc.x,dc.y,dc.z),ix=Math.round(sx),iy=Math.round(sy);ctx.save();ctx.globalAlpha=0.65+Math.sin(S.time*16)*0.2;ctx.strokeStyle='#38d2ff';ctx.lineWidth=1;ctx.beginPath();ctx.ellipse(ix,iy+1,10+(S.time*24)%14,6+(S.time*14)%8,0,0,Math.PI*2);ctx.stroke();drawSoldierLower(ctx,'recon',ix,iy,0,0,0);drawSoldierUpper(ctx,'recon',ix,iy,0,false,0,0);ctx.restore();drawPixelText(ctx,`DECOY ${Math.ceil(dc.timer)}S`,ix,iy-30,'#7af7ff');}});
  for(const pk of S.pickups) if(pk.floor===f) dl.push({sortY:pk.y,fn:()=>{const bz=pk.z+2+Math.sin(pk.bob)*1.6;drawShadow(ctx,pk.x,pk.y,pk.z,5.5,3);const[sx,sy]=worldToScreen(pk.x,pk.y,bz),ix=Math.round(sx),iy=Math.round(sy);if(pk.type==='supply_chest'){ctx.fillStyle=`rgba(255,212,71,${0.28+Math.sin(S.time*8)*0.12})`;ctx.beginPath();ctx.ellipse(ix,iy-4,14,10,0,0,Math.PI*2);ctx.fill();ctx.strokeStyle='rgba(255,212,71,0.55)';ctx.lineWidth=1;ctx.beginPath();ctx.ellipse(ix,iy,28,28*C.Y_SQUASH,0,0,Math.PI*2);ctx.stroke();if(pk.captureProg>0){ctx.strokeStyle='#34c768';ctx.lineWidth=2;ctx.beginPath();ctx.arc(ix,iy,28,-Math.PI*0.5,-Math.PI*0.5+pk.captureProg*Math.PI*2);ctx.stroke();}ctx.drawImage(SPR.goldChest,ix-11,iy-15);drawPixelText(ctx,pk.captureProg>0?`${Math.round(pk.captureProg*100)}%`:'MYSTERY CHEST',ix,iy-24,'#ffd447');}else if(pk.type==='weapon_crate'){if(pk.ttl<10&&Math.floor(pk.ttl*6)%2===0)return;ctx.fillStyle='rgba(72,201,255,0.24)';ctx.fillRect(ix-10,iy-14,20,14);ctx.drawImage(SPR.crate,ix-10,iy-14);if(DS.getWeaponSprite)ctx.drawImage(DS.getWeaponSprite(pk.weaponKey),ix-14,iy-24,28,14);drawPixelText(ctx,DS.WEAPONS[pk.weaponKey].short,ix,iy-31,'#9ef5ff');}else if(pk.type==='medkit'){ctx.fillStyle='#e8eef5';ctx.fillRect(ix-4,iy-5,8,5);ctx.fillStyle='#d93d43';ctx.fillRect(ix-1,iy-4,2,3);ctx.fillRect(ix-2,iy-3,4,1);}else if(pk.type==='candle')ctx.drawImage(SPR.candle,ix-7,iy-10);}});
  for(const ms of S.medStations) if(ms.floor===f) dl.push({sortY:ms.y,fn:()=>{const[mx,my]=worldToScreen(ms.x,ms.y,ms.z);ctx.drawImage(SPR.medStation,Math.round(mx)-12,Math.round(my)-16);}});
  for(const t of S.turrets) if(t.floor===f) dl.push({sortY:t.y,fn:()=>{
    const[sx,sy]=worldToScreen(t.x,t.y,t.z),ix=Math.round(sx),iy=Math.round(sy);
    if(t.kind==='mech'){const sm=mechSummons.find(m=>m.id===t.id),dOff=sm?-Math.max(0,(sm.timer/sm.maxTimer)-0.15)*32:0,tr=animTrack.get('mech_'+t.id),vA=tr?tr.visualAngle:(t.angle||0),mA=tr?tr.moveAngle:vA,wP=tr?tr.walkPhase:(t.stridePhase||0),mv=Math.hypot(t.vx||0,t.vy||0)>3,sO=(t.siloOpenTimer||0)>0||(tr?(tr.specialAnimTimer>0||tr.strikeAnimTimer>0):false);drawShadow(ctx,t.x,t.y,t.z,22,9.5);drawArticulatedMech(ctx,ix,iy,vA,mA,wP,mv,tr?tr.armRecoilL:(t.recoilL||0),tr?tr.armRecoilR:(t.recoilR||0),tr?tr.flashL:0,tr?tr.flashR:0,sO,1,t.hitFlash>0,dOff);const bw=38,bY=Math.round(iy-61+dOff);ctx.fillStyle='#111';ctx.fillRect(ix-bw*0.5,bY,bw,4);ctx.fillStyle='#3ca4ff';ctx.fillRect(ix-bw*0.5,bY,Math.max(0,Math.round(((t.armor||0)/Math.max(1,t.maxArmor||1))*bw)),2);ctx.fillStyle='#34c768';ctx.fillRect(ix-bw*0.5,bY+2,Math.max(1,Math.round((t.hp/Math.max(1,t.maxHp))*bw)),2);drawPixelText(ctx,'TITAN MECH',ix,bY-7,'#f1c40f');}
    else if(t.kind==='mk2'){drawShadow(ctx,t.x,t.y,t.z,6,3.2);ctx.drawImage(SPR.turretBase,ix-12,iy-17);ctx.drawImage(SPR.turretMk2Head[angleToIdx(t.angle)],ix-13,iy-18);ctx.fillStyle='#111';ctx.fillRect(ix-7,iy-19,14,2);ctx.fillStyle='#5ce1ff';ctx.fillRect(ix-7,iy-19,Math.max(1,Math.round((t.hp/Math.max(1,t.maxHp))*14)),2);drawPixelText(ctx,'MK. II',ix,iy-25,'#9ef5ff');}
    else{drawShadow(ctx,t.x,t.y,t.z,5.5,3);ctx.drawImage(SPR.turretBase,ix-12,iy-17);ctx.drawImage(SPR.turretHead[angleToIdx(t.angle)],ix-12,iy-17);ctx.fillStyle='#111';ctx.fillRect(ix-6,iy-18,12,2);ctx.fillStyle='#34c768';ctx.fillRect(ix-6,iy-18,Math.max(1,Math.round((t.hp/Math.max(1,t.maxHp))*12)),2);}
  }});
  for(const g of S.grenades) if(g.floor===f) dl.push({sortY:g.y,fn:()=>{drawShadow(ctx,g.x,g.y,f*C.FLOOR_HEIGHT,3,2);const[gx,gy]=worldToScreen(g.x,g.y,g.z),ix=Math.round(gx),iy=Math.round(gy);ctx.fillStyle='#4e5d43';ctx.fillRect(ix-2,iy-3,4,4);ctx.fillStyle=Math.floor(g.fuse*12)%2?'#ff4444':'#ffe066';ctx.fillRect(ix-1,iy-4,2,1);}});
  for(const z of S.zombies) if(z.floor===f) dl.push({sortY:z.y,fn:()=>{
    const[sx,sy]=worldToScreen(z.x,z.y,z.z),ix=Math.round(sx),iy=Math.round(sy);
    if(z.type==='boss_queen'){drawShadow(ctx,z.x,z.y,z.z,30,13);const p=1+Math.sin(S.time*6)*0.10;ctx.strokeStyle=z.queenPhase===2?'rgba(57,255,20,0.85)':'rgba(255,52,52,0.78)';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(ix,iy+1,32*p,13.5*p,0,0,Math.PI*2);ctx.stroke();const fr=Math.max(0,Math.min(1,1-(z.stateTimer||0)/Math.max(0.1,z.maxStateTimer||0.85)));drawSpitterQueen(ctx,ix,iy,z.upperAngle,z.stridePhase,S.time+z.id*0.2,z.state,fr,z.hitFlash>0,z.queenPhase===2,1.35);if(z.stunTimer>0){ctx.strokeStyle='#7af7ff';ctx.lineWidth=1.5;ctx.beginPath();ctx.ellipse(ix,iy-36,15,6,0,0,Math.PI*2);ctx.stroke();}return;}
    if(z.type==='brood_guardian'){const gS=(z.customScale||1.85)/1.85;drawShadow(ctx,z.x,z.y,z.z,15*gS,7*gS);drawPixelRing(ctx,ix,iy+1,(17+Math.sin(S.time*5)*1.5)*gS,(z.guardianGen||0)>0?'#ffb224':'#39ff14',18);const fr=Math.max(0,Math.min(1,1-(z.stateTimer||0)/Math.max(0.1,z.maxStateTimer||0.7)));drawBroodGuardian(ctx,ix,iy,z.upperAngle,z.stridePhase,gS,S.time+z.id*0.2,z.state,fr,z.hitFlash>0,z.guardianGen||0);if(z.stunTimer>0){ctx.strokeStyle='#7af7ff';ctx.lineWidth=1;ctx.beginPath();ctx.ellipse(ix,iy-Math.round(22*gS),9*gS,4*gS,0,0,Math.PI*2);ctx.stroke();}const bw=Math.round(26*gS),bY=Math.round(iy-28*gS);ctx.fillStyle='#111';ctx.fillRect(ix-bw*0.5,bY,bw,3);ctx.fillStyle=(z.guardianGen||0)>0?'#ffb224':'#39ff14';ctx.fillRect(ix-bw*0.5,bY,Math.max(1,Math.round((z.hp/Math.max(1,z.maxHp))*bw)),3);drawPixelText(ctx,`GUARDIAN${(z.guardianGen||0)>0?` +${z.guardianGen*25}%`:''}`,ix,bY-7,(z.guardianGen||0)>0?'#ffb224':'#39ff14');return;}
    if(z.type==='acid_spiderling'){drawShadow(ctx,z.x,z.y,z.z,5.5,2.8);drawSpiderling(ctx,ix,iy,z.upperAngle,z.stridePhase,Math.hypot(z.vx,z.vy)>4,z.hitFlash>0);if(z.stunTimer>0){ctx.strokeStyle='#7af7ff';ctx.lineWidth=1;ctx.beginPath();ctx.ellipse(ix,iy-9,5,2.5,0,0,Math.PI*2);ctx.stroke();}return;}
    const isTB=z.type.startsWith('boss_'),isM=z.type.startsWith('mini_'),isB=isTB||isM,isT=z.type==='tank',sc=DS.ZOMBIE_SCALE[z.type]||1;
    drawShadow(ctx,z.x,z.y,z.z,5.5*sc,3*sc);
    if(isB){const p=1+Math.sin(S.time*6)*0.10;ctx.strokeStyle=z.apex?'rgba(217,107,255,0.85)':'rgba(255,52,52,0.78)';ctx.lineWidth=isTB?2:1;ctx.beginPath();ctx.ellipse(ix,iy+1,14*sc*p*0.55,7.5*sc*p*0.55,0,0,Math.PI*2);ctx.stroke();drawCustomBossParts(ctx,z.type,ix,iy,z.upperAngle,sc,S.time+z.id*0.2,z.state,Math.max(0,Math.min(1,1-(z.stateTimer||0)/Math.max(0.1,z.maxStateTimer||0.9))),z.hitFlash>0);}
    else{const mv=Math.hypot(z.vx,z.vy)>4,ss=Math.sin(z.stridePhase),pose=!mv?0:(ss>=0?1:2),bc=mv?-Math.abs(ss)*Math.min(1.8,sc*1.2):Math.sin(S.time*3+z.id)*0.5,sq=z.hitSquash||0,rs=isT?32:28,bo=isT?23:20,la=isT?SPR.lower.tank:SPR.lower.zombie,uo=SPR.upper[z.type]||SPR.upper.walker;ctx.save();ctx.translate(ix,iy);ctx.scale(1+sq*0.22,1-sq*0.18);const dw=Math.round(rs*sc),dh=Math.round(rs*sc),dx=Math.round(-rs*0.5*sc),dy=Math.round(-bo*sc+bc);ctx.drawImage(la[angleToIdx(z.angle)][pose],dx,dy,dw,dh);ctx.drawImage((z.hitFlash>0?uo.flash:uo.normal)[angleToIdx(z.upperAngle)],dx,dy,dw,dh);ctx.restore();}
    if(z.stunTimer>0){ctx.strokeStyle='#7af7ff';ctx.lineWidth=1;ctx.beginPath();ctx.ellipse(ix,iy-Math.round(14*sc),6*sc,3*sc,0,0,Math.PI*2);ctx.stroke();}
    if(z.slowTimer>0||z.cryoDomeSlow){ctx.fillStyle='rgba(130,235,255,0.34)';ctx.fillRect(ix-Math.round(5*sc),iy-Math.round(16*sc),Math.round(10*sc),Math.round(12*sc));}
    if(!isTB&&z.hp<z.maxHp&&(isT||isM||z.type==='phalanx'||z.type==='commander'||z.type==='spawner')){const bw=Math.round(14*Math.min(1.5,sc));ctx.fillStyle='#111';ctx.fillRect(ix-bw*0.5,iy-Math.round(23*sc),bw,2);ctx.fillStyle='#e04646';ctx.fillRect(ix-bw*0.5,iy-Math.round(23*sc),Math.max(1,Math.round((z.hp/z.maxHp)*bw)),2);}
  }});
  for(const pl of S.players) if(!pl.dead&&pl.floor===f){
    const pa=getPlayerAnim(pl);
    dl.push({sortY:pa.ry,fn:()=>{
      const cid=DS.CLASSES[pl.classId]?pl.classId:'assault',[sx,sy]=worldToScreen(pa.rx,pa.ry,pa.rz),ix=Math.round(sx),iy=Math.round(sy);
      drawShadow(ctx,pa.rx,pa.ry,pa.rz,cid==='heavy'?6.8:5.5,cid==='heavy'?3.4:3);
      if(pl.reconnecting){ctx.save();ctx.globalAlpha=0.48;drawSoldierLower(ctx,cid,ix,iy,pa.visLegsAngle,0,0);drawSoldierUpper(ctx,cid,ix,iy,pa.visUpperAngle,false,0,0);ctx.restore();drawPixelText(ctx,`${pl.name} [RECON]`,ix,iy-26,'#ffe09e');return;}
      if(pl.downed){ctx.strokeStyle=pl.isBeingRevived?'rgba(52,199,104,0.95)':'rgba(235,70,70,0.85)';ctx.lineWidth=1;ctx.beginPath();ctx.ellipse(ix,iy+1,9,5,0,0,Math.PI*2);ctx.stroke();ctx.fillStyle=pl.isBeingRevived?'#2b8a4e':'#c43b3b';ctx.fillRect(ix-5,iy-5,10,5);if(pl.reviveProgress>0){ctx.fillStyle='#111';ctx.fillRect(ix-8,iy-13,16,2);ctx.fillStyle='#34c768';ctx.fillRect(ix-8,iy-13,Math.round(pl.reviveProgress*16),2);}drawPixelText(ctx,pl.isBeingRevived?'REVIVING':`REV ${Math.ceil(pl.bleedTimer)}S`,ix,iy-22,pl.isBeingRevived?'#6fff9d':'#ff7878');return;}
      const spd=Math.hypot(pa.vx,pa.vy),mv=spd>10,ss=Math.sin(pa.stridePhase),pose=!mv?0:(ss>=0?1:2),bc=mv?-Math.abs(ss)*(cid==='heavy'?1.5:2.0):0,br=!mv?Math.sin(S.time*4.2+pl.id)*0.55:0;
      const anc=getScarfAnchor(pa.rx+pa.leanX*0.5,pa.ry+pa.leanY*0.35,pa.rz,pa.visUpperAngle,cid),aP=worldToScreen(anc.x,anc.y,anc.z-bc*0.4+br*0.4);
      const scarfPts=[{x:aP[0],y:aP[1]}];for(const nd of pa.scarfNodes){const sp=worldToScreen(nd.x,nd.y,nd.z);scarfPts.push({x:sp[0],y:sp[1]});}
      const scarfBehind=Math.sin(pa.visUpperAngle)>=-0.25;
      if(scarfBehind) drawScarfChain(ctx,scarfPts,cid);
      ctx.save();ctx.translate(ix,iy);ctx.scale(pa.squashX,pa.squashY);
      drawSoldierLower(ctx,cid,0,0,pa.visLegsAngle,pose,bc*0.35);
      drawSoldierUpper(ctx,cid,0,0,pa.visUpperAngle,pl.activeSlot===1,pa.leanX,bc+br+pa.leanY);
      ctx.restore();
      if(!scarfBehind) drawScarfChain(ctx,scarfPts,cid);
      if(!mv) drawVisorGlint(ctx,ix+pa.leanX,iy+br+pa.leanY,pa.visUpperAngle,cid,S.time+pl.id*0.8);
      const sl=DS.sim.getActiveSlot(pl); if(sl&&sl.key) drawPlayerWeapon(ctx,ix+Math.cos(pa.visUpperAngle)*3+pa.leanX,iy-9+bc+br+pa.leanY,pa.visUpperAngle,sl.key,pl.recoilKick||0,!!pl.reloading);
      if(pl.overdriveTimer>0){ctx.strokeStyle='#d96bff';ctx.lineWidth=1.5;ctx.beginPath();ctx.ellipse(ix,iy+1,9,5,0,0,Math.PI*2);ctx.stroke();}
      else if(pl.buffTimer>0){ctx.strokeStyle='rgba(72,201,255,0.75)';ctx.lineWidth=1;ctx.beginPath();ctx.ellipse(ix,iy+1,7,4,0,0,Math.PI*2);ctx.stroke();}
      if((pl.poisonTimer||0)>0){for(let b=0;b<5;b++){const ph=((S.time*1.9+b*0.23+pl.id*0.17)%1),bx=Math.round(ix+Math.sin(b*2.4+S.time*4)*5.5),by=Math.round(iy-2-ph*16),sz=(b%2===0&&ph<0.7)?3:2;ctx.fillStyle='#0f131a';ctx.fillRect(bx-1,by-1,sz+1,sz+1);ctx.fillStyle=ph<0.45?'#39ff14':'#b8ff9e';ctx.fillRect(bx,by,sz-1,sz-1);}}
      if(pl.hitFlash>0){ctx.fillStyle='rgba(255,70,70,0.55)';ctx.fillRect(ix-4,iy-15,8,12);}
      drawPixelText(ctx,pl.name,ix,iy-27,pl.id===DS.net.localPlayerId?'#ffe07d':'#9dd4ff');
    }});
  }
  dl.sort((a,b)=>a.sortY-b.sortY); for(let i=0;i<dl.length;i++) dl[i].fn();
  for(const sm of mechSummons) if(sm.floor===f) drawMechSummonFX(sm);
  // Prompt 8.5: Chunky layered 1:1 pixel-art smoke plumes
  for(const sm of DS.fx.smokeTrails||[]) if(sm.floor===undefined||sm.floor===f) drawPixelSmokePuff(ctx,sm);
  for(const b of S.bullets){
    if(b.kind!=='wasp_missile'&&b.floor!==f) continue; const[x1,y1]=worldToScreen(b.prevX,b.prevY,b.prevZ),[x2,y2]=worldToScreen(b.x,b.y,b.z);
    if(b.kind==='wasp_missile'){ctx.strokeStyle='#ff9838';ctx.lineWidth=2.5;ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();ctx.fillStyle='#38d2ff';ctx.fillRect(Math.round(x2)-2,Math.round(y2)-2,4,4);ctx.fillStyle='#fff';ctx.fillRect(Math.round(x2)-1,Math.round(y2)-1,2,2);}
    else if(b.kind==='flame'||b.kind==='thermal'){const t=b.life/b.maxLife;ctx.fillStyle=b.kind==='thermal'?(t>0.55?'#b9f5ff':'#ff6ee6'):(t>0.65?'#fff3a8':t>0.35?'#ff9d2e':'#e03e1a');ctx.fillRect(Math.round(x2)-1,Math.round(y2)-1,t>0.5?2:3,t>0.5?2:3);}
    else if(b.kind==='cryo'){ctx.fillStyle='#bff8ff';ctx.fillRect(Math.round(x2)-1,Math.round(y2)-1,3,3);}
    else if(b.kind==='plasma'){ctx.fillStyle='#5ce1ff';ctx.fillRect(Math.round(x2)-1,Math.round(y2)-1,3,3);ctx.fillStyle='#fff';ctx.fillRect(Math.round(x2),Math.round(y2),1,1);}
    else if(b.kind==='xbolt'||b.kind==='cryo_bolt'||b.kind==='flame_bolt'){ctx.strokeStyle=b.kind==='cryo_bolt'?'#a8f8ff':b.kind==='flame_bolt'?'#ff7b33':'#ffbe55';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();}
    else if(b.kind==='tesla'||b.kind==='gauss'||b.kind==='smart'){ctx.strokeStyle=b.kind==='smart'?'#ffd447':b.kind==='gauss'?'#7af7ff':'#66f0ff';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();}
    else if(b.kind==='rocket'||b.kind==='grenade'||b.kind==='cluster_rocket'||b.kind==='micro_missile'){ctx.strokeStyle=b.color;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();ctx.fillStyle='#fff';ctx.fillRect(Math.round(x2)-1,Math.round(y2)-1,2,2);}
    else{ctx.strokeStyle=b.color;ctx.lineWidth=(b.pierce>1||(b.tier||0)>=3||b.kind==='sniper')?2:1;ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();}
  }
  for(const ep of S.enemyProjectiles){if(ep.floor!==f)continue;const[ex,ey]=worldToScreen(ep.x,ep.y,ep.z);if(ep.isQueenGlob){ctx.fillStyle='#0f131a';ctx.fillRect(Math.round(ex)-4,Math.round(ey)-4,8,8);ctx.fillStyle='#39ff14';ctx.fillRect(Math.round(ex)-3,Math.round(ey)-3,6,6);ctx.fillStyle='#b8ff9e';ctx.fillRect(Math.round(ex)-1,Math.round(ey)-2,2,2);}else{ctx.fillStyle=ep.color||'#8aff59';ctx.fillRect(Math.round(ex)-2,Math.round(ey)-2,4,4);ctx.fillStyle=ep.color?'#ffd8d0':'#ebffd9';ctx.fillRect(Math.round(ex)-1,Math.round(ey)-1,2,2);}}
  // Prompt 8.5: Shaped pixel-art star/cross muzzle flashes & 4-stage fireball explosions
  for(const mf of DS.fx.muzzleFlashes) if(mf.floor===f) drawPixelMuzzleFlash(ctx,mf);
  for(const ex of DS.fx.explosions) if(ex.floor===f) drawPixelExplosion(ctx,ex);
  ctx.restore();
}
function carveCircle(lx,ly,r,str=1){const g=lightCtx.createRadialGradient(lx,ly,1,lx,ly,r);g.addColorStop(0,`rgba(255,255,255,${str})`);g.addColorStop(0.6,`rgba(255,255,255,${str*0.55})`);g.addColorStop(1,'rgba(255,255,255,0)');lightCtx.fillStyle=g;lightCtx.beginPath();lightCtx.arc(lx,ly,r,0,Math.PI*2);lightCtx.fill();}
function carveCone(sx,sy,ang,len,sp){const g=lightCtx.createRadialGradient(sx,sy,4,sx,sy,len);g.addColorStop(0,'rgba(255,255,255,0.98)');g.addColorStop(0.7,'rgba(255,255,255,0.75)');g.addColorStop(1,'rgba(255,255,255,0)');lightCtx.fillStyle=g;lightCtx.beginPath();lightCtx.moveTo(sx,sy);lightCtx.arc(sx,sy,len,ang-sp,ang+sp);lightCtx.closePath();lightCtx.fill();}
function renderLighting() {
  const S=DS.state,isB=S.mapId==='bunker',isO=S.mapId==='outpost',isR=(S.mapId==='city'&&S.wave>=11&&DS.fx.running),lamps=DS.map.getMapLamps?DS.map.getMapLamps(S.mapId):[];
  if(isB||isR){
    lightCtx.globalCompositeOperation='source-over';lightCtx.clearRect(0,0,C.VIEW_W,C.VIEW_H);lightCtx.fillStyle=isB?'rgba(2,3,6,0.97)':'rgba(6,10,18,0.52)';lightCtx.fillRect(0,0,C.VIEW_W,C.VIEW_H);
    lightCtx.globalCompositeOperation='destination-out';
    for(const pl of S.players){if(pl.dead||pl.reconnecting)continue;const pa=playerAnim.get(pl.id),[px,py]=worldToScreen(pa?pa.rx:pl.x,pa?pa.ry:pl.y,(pa?pa.rz:pl.z)+8);carveCircle(px,py+4,isB?14:24,0.85);if(!pl.downed)carveCone(px,py,pa?pa.visUpperAngle:pl.upperAngle,isB?118:112,0.46);}
    const oc=DS.map.getOverclockPos(S.mapId),[ocx,ocy]=worldToScreen(oc.x,oc.y,10);carveCircle(ocx,ocy,34,0.72);
    for(const mf of DS.fx.muzzleFlashes){const[fx,fy]=worldToScreen(mf.x,mf.y,mf.z);carveCircle(fx,fy,17,0.85);}
    for(const el of DS.fx.explosionLights){const[ex,ey]=worldToScreen(el.x,el.y,el.z+4);carveCircle(ex,ey,el.r,Math.min(1,(el.life/el.maxLife)*1.4));}
    for(const b of S.bullets)if(b.kind==='flame'||b.kind==='thermal'){const[bx,by]=worldToScreen(b.x,b.y,b.z);carveCircle(bx,by,42,0.92);}
    for(const bz of S.braziers)if(bz.litTimer>0){const[bx,by]=worldToScreen(bz.x,bz.y,8);carveCircle(bx,by,62,0.96);}
    for(const cd of S.candles)if(cd.lit){const[cx,cy]=worldToScreen(cd.x,cd.y,4);carveCircle(cx,cy,46,0.92);}
    for(const pk of S.pickups)if(pk.type==='supply_chest'){const[px,py]=worldToScreen(pk.x,pk.y,pk.z+4);carveCircle(px,py,36,0.88);}
    for(const n of S.broodNests||[]){const[nx,ny]=worldToScreen(n.x,n.y,n.floor*C.FLOOR_HEIGHT+8);carveCircle(nx,ny,78,0.75);}
    for(const lp of lamps){const fl=Math.sin(S.time*lp.speed+lp.phase)>-0.65?0.58:0.16,[lx,ly]=worldToScreen(lp.x,lp.y,lp.floor*C.FLOOR_HEIGHT+16);carveCircle(lx,ly,lp.rad,isB?fl*0.65:fl);}
    for(const sm of mechSummons){const[sx,sy]=worldToScreen(sm.x,sm.y,sm.z+12);carveCircle(sx,sy,68,0.96);}
    ctx.drawImage(lightCanvas,0,0);
  }
  if(DS.settings.gfxMode!=='phone'&&(isB||isO||isR)){ctx.save();ctx.globalCompositeOperation='lighter';for(const lp of lamps){const fl=Math.sin(S.time*lp.speed+lp.phase)>-0.65?1:0.25,[lx,ly]=worldToScreen(lp.x,lp.y,lp.floor*C.FLOOR_HEIGHT+16);ctx.globalAlpha=fl;ctx.fillStyle=lp.color;ctx.beginPath();ctx.arc(lx,ly,lp.rad*0.72,0,Math.PI*2);ctx.fill();}ctx.restore();}
  if(isR){ctx.strokeStyle='rgba(155,195,255,0.42)';ctx.lineWidth=1;ctx.beginPath();for(const rd of DS.fx.rainDrops){ctx.moveTo(Math.round(rd.x),Math.round(rd.y));ctx.lineTo(Math.round(rd.x-2),Math.round(rd.y+5));}ctx.stroke();}
}
const EMX=24,EXX=C.VIEW_W-24,EMY=38,EXY=C.VIEW_H-36,EW=EXX-EMX,EH=EXY-EMY,EP=2*(EW+EH);
function pointToPerimeter(x,y){const cx=Math.max(EMX,Math.min(EXX,x)),cy=Math.max(EMY,Math.min(EXY,y)),dT=Math.abs(cy-EMY),dB=Math.abs(EXY-cy),dL=Math.abs(cx-EMX),dR=Math.abs(EXX-cx),m=Math.min(dT,dB,dL,dR);if(m===dT)return cx-EMX;if(m===dR)return EW+(cy-EMY);if(m===dB)return EW+EH+(EXX-cx);return 2*EW+EH+(EXY-cy);}
function perimeterToPoint(s){let p=((s%EP)+EP)%EP;if(p<=EW)return[EMX+p,EMY];p-=EW;if(p<=EH)return[EXX,EMY+p];p-=EH;if(p<=EW)return[EXX-p,EXY];return[EMX,EXY-p];}
function renderAllEdgePointers() {
  const S=DS.state,lP=S.players.find(pl=>pl.id===DS.net.localPlayerId)||S.players[0]; if(!lP) return; const badges=[];
  const push=(wx,wy,wz,col,bT,lT,pr,sk=false)=>{const[mx,my]=worldToScreen(wx,wy,wz);if(mx>=-4&&mx<=C.VIEW_W+4&&my>=-4&&my<=C.VIEW_H+4)return;const a=Math.atan2(my-C.VIEW_H*0.5,mx-C.VIEW_W*0.5),dx=Math.cos(a),dy=Math.sin(a),tX=Math.abs(dx)>0.001?((dx>0?EXX:EMX)-C.VIEW_W*0.5)/dx:99999,tY=Math.abs(dy)>0.001?((dy>0?EXY:EMY)-C.VIEW_H*0.5)/dy:99999,t=Math.min(tX,tY),ex=Math.max(EMX,Math.min(EXX,C.VIEW_W*0.5+dx*t)),ey=Math.max(EMY,Math.min(EXY,C.VIEW_H*0.5+dy*t));badges.push({ex,ey,s:pointToPerimeter(ex,ey),ang:a,color:col,badgeText:bT,labelText:`${lT}${Math.max(1,Math.round(Math.hypot(wx-lP.x,wy-lP.y)/14))}M`,prio:pr,isSkull:sk});};
  if(S.players.length>1)for(const m of S.players){if(m.id===lP.id||m.dead)continue;const pd=m.downed&&(Math.floor(S.time*6)%2===0);push(m.x,m.y,m.z+8,m.reconnecting?'#f29b29':m.downed?(pd?'#ff3838':'#ff8c8c'):'#34c768',m.name.slice(0,7),m.downed?'+REV ':'',m.downed?0:4);}
  for(const n of S.broodNests||[])push(n.x,n.y,n.floor*C.FLOOR_HEIGHT,Math.floor(S.time*5)%2===0?'#39ff14':'#ff3b30','NEST',`${n.floor+1}F `,1,true);
  for(const pk of S.pickups)if(pk.type==='supply_chest')push(pk.x,pk.y,pk.z,'#ffd447','CHEST',`${pk.floor+1}F `,1);
  if(S.waveState==='active'&&S.zombiesToSpawn===0&&S.zombies.length>0&&S.zombies.length<=3)for(const z of S.zombies)push(z.x,z.y,z.z,'#ff4d4d','ZOMBIE',`${z.floor+1}F `,2);
  const sl=DS.sim.getActiveSlot(lP);if(sl&&!DS.WEAPONS[sl.key].mythic&&(sl.tier||0)<3){const nx=DS.OVERCLOCK_TIERS[(sl.tier||0)+1];if(nx&&lP.coins>=nx.cost){const oc=DS.map.getOverclockPos(S.mapId);if(Math.hypot(oc.x-lP.x,oc.y-lP.y)>=140)push(oc.x,oc.y,oc.floor*C.FLOOR_HEIGHT,'#38d2ff','OC RDY',`${oc.floor+1}F `,3);}}
  if(!badges.length) return; badges.sort((a,b)=>(a.prio-b.prio)||(a.s-b.s));
  for(let it=0;it<8;it++){let mv=false;for(let i=0;i<badges.length;i++)for(let j=i+1;j<badges.length;j++){const a=badges[i],b=badges[j],d=Math.hypot(a.ex-b.ex,a.ey-b.ey);if(d<42){let ds=b.s-a.s;if(ds>EP*0.5)ds-=EP;if(ds<-EP*0.5)ds+=EP;const dir=ds>=0?1:-1,pu=(42-d)*0.55+1.5;a.s=((a.s-dir*pu)%EP+EP)%EP;b.s=((b.s+dir*pu)%EP+EP)%EP;const pa=perimeterToPoint(a.s),pb=perimeterToPoint(b.s);a.ex=pa[0];a.ey=pa[1];b.ex=pb[0];b.ey=pb[1];mv=true;}}if(!mv)break;}
  for(const bg of badges){const ix=Math.round(bg.ex),iy=Math.round(bg.ey);ctx.save();ctx.translate(ix,iy);ctx.rotate(bg.ang);ctx.fillStyle=bg.color;ctx.beginPath();ctx.moveTo(11,0);ctx.lineTo(5,-3.5);ctx.lineTo(5,3.5);ctx.closePath();ctx.fill();ctx.restore();if(bg.isSkull){ctx.fillStyle='#0f131a';ctx.fillRect(ix-3,iy-15,7,6);ctx.fillStyle=bg.color;ctx.fillRect(ix-2,iy-14,5,4);ctx.fillStyle='#0f131a';ctx.fillRect(ix-1,iy-13,1,1);ctx.fillRect(ix+1,iy-13,1,1);}drawPixelText(ctx,bg.badgeText,ix,iy-8,bg.color,'rgba(8,10,15,0.88)');drawPixelText(ctx,bg.labelText,ix,iy+2,'#fff','rgba(8,10,15,0.82)');}
}
function renderRadar() {
  let p=DS.state.players.find(pl=>pl.id===DS.net.localPlayerId)||DS.state.players[0];if(p&&p.dead)p=DS.state.players.find(pl=>!pl.dead&&!pl.downed)||DS.state.players.find(pl=>!pl.dead)||p;if(!p)return;
  const w=96,c=48,sc=DS.state.mapId==='city'?0.18:0.22;radarCtx.clearRect(0,0,w,w);radarCtx.save();radarCtx.beginPath();radarCtx.arc(c,c,c-2,0,Math.PI*2);radarCtx.clip();
  radarCtx.strokeStyle='rgba(56,210,255,0.16)';radarCtx.lineWidth=1;radarCtx.beginPath();radarCtx.arc(c,c,20,0,Math.PI*2);radarCtx.arc(c,c,36,0,Math.PI*2);radarCtx.stroke();
  radarCtx.fillStyle='rgba(120,150,180,0.45)';for(const wl of DS.map.walls[p.floor]||[])if(wl.kind!=='bush')radarCtx.fillRect(c+(wl.x-p.x)*sc,c+(wl.y-p.y)*sc,Math.max(1.5,wl.w*sc),Math.max(1.5,wl.h*sc));
  for(const n of DS.state.broodNests||[])if(n.floor===p.floor){radarCtx.strokeStyle='rgba(57,255,20,0.6)';radarCtx.lineWidth=1;radarCtx.beginPath();radarCtx.arc(c+(n.x-p.x)*sc,c+(n.y-p.y)*sc,n.radius*sc,0,Math.PI*2);radarCtx.stroke();}
  radarCtx.fillStyle='#38d2ff';for(const st of DS.map.stairs)if(st.floorLow===p.floor||st.floorHigh===p.floor)radarCtx.fillRect(c+(st.x+st.w*0.5-p.x)*sc-2,c+(st.y+st.h*0.5-p.y)*sc-2,4,4);
  for(const pk of DS.state.pickups)if(pk.type==='supply_chest'){radarCtx.fillStyle='#ffd447';radarCtx.fillRect(c+(pk.x-p.x)*sc-2,c+(pk.y-p.y)*sc-2,4,4);}
  for(const z of DS.state.zombies){const isB=z.type.startsWith('boss_')||z.type.startsWith('mini_')||z.type==='brood_guardian';radarCtx.fillStyle=z.type==='acid_spiderling'?'#39ff14':isB?'#ffd447':z.floor!==p.floor?'rgba(255,70,70,0.45)':'#ff4444';radarCtx.beginPath();radarCtx.arc(c+(z.x-p.x)*sc,c+(z.y-p.y)*sc,isB?3.2:1.7,0,Math.PI*2);radarCtx.fill();}
  for(const t of DS.state.turrets)if(t.kind==='mech'){radarCtx.fillStyle='#f1c40f';radarCtx.fillRect(c+(t.x-p.x)*sc-2.5,c+(t.y-p.y)*sc-2.5,5,5);}
  for(const m of DS.state.players)if(!m.dead&&m.id!==p.id){radarCtx.fillStyle=m.downed?'#ff4444':'#48e5ff';radarCtx.fillRect(c+(m.x-p.x)*sc-1.5,c+(m.y-p.y)*sc-1.5,3,3);}
  radarCtx.fillStyle='#34c768';radarCtx.beginPath();radarCtx.arc(c,c,2.5,0,Math.PI*2);radarCtx.fill();radarCtx.restore();
}
function renderHitmarker(hx,hy){if(hitmarkerTimer<=0)return;const k=hitmarkerKill,ri=k?2.5:2,ro=k?6.5:4.8;ctx.save();ctx.strokeStyle=k?'#ff3838':'#fff';ctx.lineWidth=k?1.6:1.2;ctx.globalAlpha=Math.min(1,hitmarkerTimer/0.12);ctx.beginPath();ctx.moveTo(hx-ro,hy-ro);ctx.lineTo(hx-ri,hy-ri);ctx.moveTo(hx+ro,hy-ro);ctx.lineTo(hx+ri,hy-ri);ctx.moveTo(hx-ro,hy+ro);ctx.lineTo(hx-ri,hy+ri);ctx.moveTo(hx+ro,hy+ro);ctx.lineTo(hx+ri,hy+ri);ctx.stroke();ctx.restore();}
function renderGame() {
  ctx.save(); if(DS.fx.shake>0.1)ctx.translate(Math.round((Math.random()-0.5)*DS.fx.shake*2),Math.round((Math.random()-0.5)*DS.fx.shake*2));
  renderFloor(0);
  renderFloor(1);
  for(const st of DS.map.stairs) drawStairs(st);
  renderFloor(2);
  for(const bm of DS.fx.beams){const[x1,y1]=worldToScreen(bm.x1,bm.y1,bm.z1),[x2,y2]=worldToScreen(bm.x2,bm.y2,bm.z2);ctx.save();ctx.globalAlpha=bm.life/bm.maxLife;ctx.strokeStyle=bm.color;ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();ctx.strokeStyle='#fff';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();ctx.restore();}
  // Prompt 8.5: Fast-moving particles streak with a crisp 1-pixel velocity trail
  for(const pt of DS.fx.particles){
    if(!pt.active)continue;
    const[px,py]=worldToScreen(pt.x,pt.y,pt.z),ix=Math.round(px),iy=Math.round(py);
    if(Math.hypot(pt.vx||0,pt.vy||0)>38){
      ctx.save();ctx.globalAlpha=0.52;ctx.fillStyle=pt.color;
      ctx.fillRect(Math.round(px-(pt.vx||0)*0.025),Math.round(py-(pt.vy||0)*0.025*C.Y_SQUASH),1,1);
      ctx.restore();
    }
    ctx.fillStyle=pt.color;ctx.fillRect(ix,iy,pt.size,pt.size);
  }
  renderLighting();
  for(const dn of DS.fx.dmgNums){if(!dn.active)continue;const[dx,dy]=worldToScreen(dn.x,dn.y,dn.z);drawPixelText(ctx,dn.text,dx,dy,dn.color,null);}
  for(const pg of DS.state.pings){const[px,py]=worldToScreen(pg.x,pg.y,pg.z+4),p=1+Math.sin(DS.state.time*10)*0.25;if(px>=6&&px<=C.VIEW_W-6&&py>=6&&py<=C.VIEW_H-6){ctx.strokeStyle='#38d2ff';ctx.lineWidth=1;ctx.beginPath();ctx.ellipse(Math.round(px),Math.round(py),8*p,5*p,0,0,Math.PI*2);ctx.stroke();drawPixelText(ctx,`PING:${pg.loc}`,px,py-14,'#9ef5ff');}}
  renderAllEdgePointers();
  if(DS.fx.spectatingName)drawPixelText(ctx,`SPECTATING ${DS.fx.spectatingName} - RESPAWN NEXT WAVE`,C.VIEW_W*0.5,C.VIEW_H-36,'#ffd447','rgba(10,13,18,0.85)');
  const uMC=DS.fx.running&&!DS.fx.paused&&!DS.fx.isTouch&&!DS.settings.autoAim&&DS.fx.mouseActive,cx=uMC?Math.round(DS.ui.input.mouseScreenX):C.VIEW_W*0.5,cy=uMC?Math.round(DS.ui.input.mouseScreenY):C.VIEW_H*0.5;
  if(uMC){ctx.fillStyle='rgba(242,155,41,0.92)';ctx.fillRect(cx-4,cy,3,1);ctx.fillRect(cx+2,cy,3,1);ctx.fillRect(cx,cy-4,1,3);ctx.fillRect(cx,cy+2,1,3);}
  renderHitmarker(cx,cy); ctx.restore(); renderRadar();
}
function renderMenuBackdrop(ts) {
  const w=C.VIEW_W,h=C.VIEW_H,t=ts*0.001,sky=ctx.createLinearGradient(0,0,0,h);
  sky.addColorStop(0,'#070a10');sky.addColorStop(0.45,'#141d2b');sky.addColorStop(0.68,'#1d2530');sky.addColorStop(1,'#0c0f14');ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
  const mg=ctx.createRadialGradient(255,34,4,255,34,46);mg.addColorStop(0,'rgba(255,140,85,0.28)');mg.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=mg;ctx.beginPath();ctx.arc(255,34,46,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#0c1017';for(let i=0;i<13;i++){const bx=i*26-4,bh=36+((i*41)%44);ctx.fillRect(bx,112-bh,24,bh+8);if(i%3===0){ctx.fillStyle='rgba(242,155,41,0.22)';ctx.fillRect(bx+6,112-bh+9,3,3);ctx.fillStyle='#0c1017';}}
  const bc=(t*0.08)%1;if(bc<0.72){const bx=-40+(bc/0.72)*(w+90),bT=['boss_brute','boss_overlord','boss_goliath','boss_archon'][Math.floor(t/12.5)%4];ctx.save();ctx.globalAlpha=0.28;drawCustomBossParts(ctx,bT,bx,122,0,1.8,t,'chase',0,false,false);ctx.restore();ctx.fillStyle='rgba(255,60,60,0.65)';ctx.fillRect(Math.round(bx)+6,75,2,2);ctx.fillRect(Math.round(bx)+10,75,2,2);}
  const fog=ctx.createLinearGradient(0,82,0,118);fog.addColorStop(0,'rgba(24,34,48,0)');fog.addColorStop(0.55,'rgba(28,38,52,0.52)');fog.addColorStop(1,'rgba(20,25,33,0.92)');ctx.fillStyle=fog;ctx.fillRect(0,82,w,36);
  ctx.fillStyle='#282f3a';ctx.fillRect(0,110,w,4);ctx.fillStyle='#181d25';ctx.fillRect(0,114,w,66);ctx.fillStyle='rgba(181,141,56,0.38)';for(let x=6;x<w;x+=28)ctx.fillRect(x,149,13,2);
  const aX=96,aY=104,rOn=Math.floor(t*4.5)%2===0,rg=ctx.createRadialGradient(aX+18,aY+18,2,aX+18,aY+18,42);rg.addColorStop(0,rOn?'rgba(255,48,56,0.36)':'rgba(56,145,255,0.36)');rg.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=rg;ctx.beginPath();ctx.arc(aX+18,aY+18,42,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#1c2430';ctx.fillRect(aX,aY+10,68,20);ctx.fillStyle='#2c394c';ctx.fillRect(aX+2,aY+8,56,10);ctx.fillStyle='#cfd9e6';ctx.fillRect(aX+18,aY+13,26,7);ctx.fillStyle='#212b3a';ctx.fillRect(aX+24,aY+2,18,7);ctx.fillStyle=rOn?'#ff3c46':'#4a181c';ctx.fillRect(aX+26,aY,6,3);ctx.fillStyle=!rOn?'#3ca4ff':'#182b44';ctx.fillRect(aX+33,aY,6,3);ctx.fillStyle='#0c0e12';for(const wx of [aX+6,aX+26,aX+48]){ctx.beginPath();ctx.arc(wx+5,aY+30,6,0,Math.PI*2);ctx.fill();}
  for(const za of [{type:'walker',spd:9,y:134,off:0,sc:1.15},{type:'runner',spd:17,y:141,off:120,sc:1.15},{type:'tank',spd:7,y:146,off:65,sc:1.28}]){const zx=((t*za.spd+za.off)%(w+48))-24,isT=za.type==='tank',idx=angleToIdx(0),pose=Math.sin(t*(isT?4:7)+za.off)>=0?1:2,rs=isT?32:28,bo=isT?23:20;ctx.drawImage((isT?SPR.lower.tank:SPR.lower.zombie)[idx][pose],Math.round(zx-rs*0.5*za.sc),Math.round(za.y-bo*za.sc),Math.round(rs*za.sc),Math.round(rs*za.sc));ctx.drawImage(SPR.upper[za.type].normal[idx],Math.round(zx-rs*0.5*za.sc),Math.round(za.y-bo*za.sc),Math.round(rs*za.sc),Math.round(rs*za.sc));}
  for(const bx of [180,216]){ctx.fillStyle='#4a525e';ctx.fillRect(bx,152,32,7);ctx.fillStyle='#737d8c';ctx.fillRect(bx+2,148,28,4);ctx.fillStyle='#f29b29';ctx.fillRect(bx+4,150,5,2);ctx.fillRect(bx+14,150,5,2);}
  const cid=DS.CLASSES[DS.ui.selectedClass]?DS.ui.selectedClass:'assault',sweep=Math.PI+Math.sin(t*0.9)*0.24,hB=Math.sin(t*3.5)*0.5;
  ctx.save();ctx.translate(266,158);ctx.scale(2.1,2.1);
  ctx.save();ctx.translate(-4,-9);ctx.rotate(sweep-Math.PI);const fb=ctx.createLinearGradient(0,0,-96,0);fb.addColorStop(0,'rgba(205,242,255,0.34)');fb.addColorStop(1,'rgba(180,230,255,0)');ctx.fillStyle=fb;ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(-98,-28);ctx.lineTo(-98,22);ctx.closePath();ctx.fill();ctx.restore();
  drawScreenScarf(ctx,3.2,-10.5+hB,sweep+Math.PI,cid,t,0.95);
  drawSoldierLower(ctx,cid,0,0,sweep,0,0); drawSoldierUpper(ctx,cid,0,0,sweep,false,0,hB); drawVisorGlint(ctx,0,hB,sweep,cid,t); ctx.restore();
  for(let i=0;i<30;i++){const ax=((i*53-t*(10+(i%5)*3))%w+w)%w,ay=(i*29+t*(5+(i%4)*2))%h,isE=i%4===0;ctx.fillStyle=isE?`rgba(255,${120+(i%60)},40,0.72)`:'rgba(200,215,230,0.34)';ctx.fillRect(Math.round(ax),Math.round(ay),isE?2:1,1);}
}
function animateOpenShowcases(ts) {
  const t=ts*0.001,arm=document.getElementById('scr-armory');if(arm&&!arm.classList.contains('hidden')){const tt=document.getElementById('turntable-canvas');if(tt&&!document.getElementById('armory-tab-class').classList.contains('hidden'))drawTurntable(tt,DS.ui.selectedClass||'assault',t);}
  const man=document.getElementById('scr-manual');if(man&&!man.classList.contains('hidden')){const be=document.getElementById('manual-tab-bestiary');if(be&&!be.classList.contains('hidden'))be.querySelectorAll('canvas[data-beast-type]').forEach(cv=>drawZombieShowcase(cv,cv.dataset.beastType,t));}
}
G.buildCaches();
const origHandleFx = DS.sim.handleFx;
DS.sim.handleFx = function(ev){if(ev&&ev.k==='dmg'&&DS.fx.running&&typeof ev.t==='string'&&ev.t[0]!=='+')triggerHitmarker(false);return origHandleFx(ev);};
DS.ui.init();
let lastTs=performance.now(), acc=0, lastRafTime=performance.now();
function loop(ts) {
  lastRafTime=performance.now(); const dt=Math.min(0.1,(ts-lastTs)/1000); lastTs=ts; DS.audio.tickMusic();
  if(hitmarkerTimer>0){hitmarkerTimer=Math.max(0,hitmarkerTimer-dt);if(hitmarkerTimer<=0)hitmarkerKill=false;}
  if(DS.fx.running){
    if(!lastWasRunning){lastWasRunning=true;lastTrackedKills=(DS.state.stats&&DS.state.stats.kills)||0;lastTrackedDmg=(DS.state.stats&&DS.state.stats.damageDealt)||0;lastTrackedWave=DS.state.wave||1;seenMechs.clear();animTrack.clear();mechSummons.length=0;mechWrecks.length=0;playerAnim.clear();footDust.length=0;}
    if(!DS.fx.paused){
      acc+=dt; let steps=0;
      while(acc>=C.DT&&steps<4){
        const lp=DS.state.players.find(pl=>pl.id===DS.net.localPlayerId)||DS.state.players[0];
        if(DS.fx.godMode&&lp&&!lp.reconnecting){lp.hp=lp.maxHp;lp.armor=lp.maxArmor;lp.invuln=1;lp.downed=false;lp.dead=false;}
        if(DS.net.mode!=='client'){DS.sim.step();if(DS.net.mode==='host'){DS.net.syncAccum+=C.DT;if(DS.net.syncAccum>=1/20){DS.net.syncAccum=0;DS.net.sendSnapshot();}}}
        else{DS.sim.stepGuestClient();DS.net.syncAccum+=C.DT;if(DS.net.syncAccum>=1/20){DS.net.syncAccum=0;DS.net.sendInput();}}
        if(DS.fx.godMode&&lp&&!lp.reconnecting){lp.hp=lp.maxHp;lp.armor=lp.maxArmor;lp.downed=false;lp.dead=false;}
        DS.sim.updateFX(); acc-=C.DT; steps++;
      }
      updatePlayerAnims(dt);
      updateVisualFXLists(dt);
      const st=DS.state.stats||{};
      if((st.kills||0)>lastTrackedKills){lastTrackedKills=st.kills;triggerHitmarker(true);}
      else if((st.damageDealt||0)>lastTrackedDmg){lastTrackedDmg=st.damageDealt;triggerHitmarker(false);}
      if((DS.state.wave||1)>lastTrackedWave&&!DS.state.matchEnded){triggerWaveFanfare(lastTrackedWave);lastTrackedWave=DS.state.wave;}
      if(steps>0) DS.ui.updateHUD();
    }
    renderGame();
  } else {
    lastWasRunning=false;
    renderMenuBackdrop(ts);
  }
  animateOpenShowcases(ts);
  requestAnimationFrame(loop);
}
setInterval(()=>{
  if(!document.hidden||!DS.fx.running||DS.fx.paused||DS.net.mode!=='host') return;
  if(performance.now()-lastRafTime<80) return;
  for(let i=0;i<3;i++) DS.sim.step();
  DS.net.sendSnapshot();
}, 50);
requestAnimationFrame(loop);
})();