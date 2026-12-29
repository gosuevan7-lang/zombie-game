(() => {
'use strict';
const DS = window.DS, C = DS.CONST;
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
const FONT_3X5 = {
  'A':[2,5,7,5,5],'B':[6,5,6,5,6],'C':[3,4,4,4,3],'D':[6,5,5,5,6],'E':[7,4,6,4,7],'F':[7,4,6,4,4],
  'G':[3,4,5,5,3],'H':[5,5,7,5,5],'I':[7,2,2,2,7],'J':[1,1,1,5,2],'K':[5,5,6,5,5],'L':[4,4,4,4,7],
  'M':[5,7,5,5,5],'N':[6,5,5,5,5],'O':[2,5,5,5,2],'P':[6,5,6,4,4],'Q':[2,5,5,7,3],'R':[6,5,6,5,5],
  'S':[3,4,2,1,6],'T':[7,2,2,2,2],'U':[5,5,5,5,7],'V':[5,5,5,5,2],'W':[5,5,5,7,5],'X':[5,5,2,5,5],
  'Y':[5,5,2,2,2],'Z':[7,1,2,4,7],'0':[7,5,5,5,7],'1':[2,6,2,2,7],'2':[6,1,2,4,7],'3':[6,1,2,1,6],
  '4':[5,5,7,1,1],'5':[7,4,6,1,6],'6':[3,4,7,5,7],'7':[7,1,2,2,2],'8':[7,5,7,5,7],'9':[7,5,7,1,6],
  '-':[0,0,7,0,0],'_':[0,0,0,0,7],'.':[0,0,0,0,2],':':[0,2,0,2,0],'$':[3,6,2,3,6],'@':[2,7,5,4,3],
  '!':[2,2,2,0,2],'+':[0,2,7,2,0],'[':[6,4,4,4,6],']':[3,1,1,1,3],'/':[1,1,2,4,4],' ':[0,0,0,0,0]
};
function drawPixelText(c2, text, cx, y, col='#fff', bg='rgba(8,10,15,0.78)') {
  const str = String(text || '').toUpperCase(); if (!str.length) return;
  const tw = str.length * 4 - 1, sx = Math.round(cx - tw * 0.5), sy = Math.round(y);
  if (bg) { c2.fillStyle = bg; c2.fillRect(sx - 1, sy - 1, tw + 2, 7); }
  c2.fillStyle = col;
  for (let i = 0; i < str.length; i++) {
    const g = FONT_3X5[str[i]] || FONT_3X5[' '], gx = sx + i * 4;
    for (let r = 0; r < 5; r++) {
      const b = g[r];
      if (b & 4) c2.fillRect(gx, sy + r, 1, 1);
      if (b & 2) c2.fillRect(gx + 1, sy + r, 1, 1);
      if (b & 1) c2.fillRect(gx + 2, sy + r, 1, 1);
    }
  }
}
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
const wrapAngleDiff = (a, b) => ((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
const lerpAngle = (a, b, t) => a + wrapAngleDiff(a, b) * t;
const SCARF_STYLES = {
  assault:{ dark:'#8f4a0c', main:'#f29b29', hi:'#ffd066', segLen:4.2, width:3.0, windAmp:2.6, windFreq:6.5, split:true, backOffset:3.5 },
  medic:  { dark:'#7e171b', main:'#ce343a', hi:'#ff646a', segLen:4.2, width:3.0, windAmp:2.5, windFreq:6.8, split:true, backOffset:3.8 },
  heavy:  { dark:'#8c5e14', main:'#e2aa3e', hi:'#ffd447', segLen:5.2, width:6.0, windAmp:2.1, windFreq:4.6, split:false, backOffset:4.2 },
  recon:  { dark:'#0e5875', main:'#38d2ff', hi:'#a8f2ff', segLen:5.4, width:2.8, windAmp:3.6, windFreq:8.6, split:true, backOffset:3.4 }
};
const getScarfAnchor = (x, y, z, angle, classId) => {
  const st = SCARF_STYLES[classId] || SCARF_STYLES.assault;
  return { x: x - Math.cos(angle) * st.backOffset, y: y - Math.sin(angle) * st.backOffset, z: z + (classId === 'heavy' ? 11.2 : 10.6) };
};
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
function drawScarfChain(c2, pts, classId) {
  if (pts.length < 2) return;
  const st = SCARF_STYLES[classId] || SCARF_STYLES.assault;
  const seg = (x0,y0,x1,y1,w,col) => { c2.strokeStyle=col; c2.lineWidth=w; c2.beginPath(); c2.moveTo(Math.round(x0),Math.round(y0)); c2.lineTo(Math.round(x1),Math.round(y1)); c2.stroke(); };
  c2.save(); c2.lineCap = 'round'; c2.lineJoin = 'round';
  for (let i = 0; i < pts.length-1; i++) seg(pts[i].x,pts[i].y,pts[i+1].x,pts[i+1].y,Math.max(1.5,st.width-(st.split?i*0.45:-i*0.65))+2,'#0f131a');
  let tx=0,ty=0,bx=0,by=0,p2,p3;
  if (st.split && pts.length>=3) {
    p2 = pts[pts.length-2]; p3 = pts[pts.length-1]; const a = Math.atan2(p3.y-p2.y,p3.x-p2.x);
    tx=p3.x+Math.cos(a+0.45)*3.8; ty=p3.y+Math.sin(a+0.45)*3.2; bx=p3.x+Math.cos(a-0.55)*2.8; by=p3.y+Math.sin(a-0.55)*2.5;
    seg(p2.x,p2.y,tx,ty,3.0,'#0f131a'); seg(p2.x,p2.y,bx,by,2.5,'#0f131a');
  }
  for (let i = 0; i < pts.length-1; i++) seg(pts[i].x,pts[i].y+0.6,pts[i+1].x,pts[i+1].y+0.6,Math.max(1.2,st.width-(st.split?i*0.45:-i*0.65)),st.dark);
  for (let i = 0; i < pts.length-1; i++) seg(pts[i].x,pts[i].y,pts[i+1].x,pts[i+1].y,Math.max(1.0,st.width-(st.split?i*0.55:-i*0.50)),st.main);
  if (st.split && pts.length>=3) { seg(p2.x,p2.y,tx,ty,1.5,st.main); seg(p2.x,p2.y,bx,by,1.2,st.dark); c2.fillStyle=st.hi; c2.fillRect(Math.round(tx)-1,Math.round(ty)-1,1,1); }
  for (let i = 0; i < pts.length-1; i++) seg(pts[i].x,pts[i].y-(st.width>4?1.2:0.7),pts[i+1].x,pts[i+1].y-(st.width>4?1.2:0.7),1.0,st.hi);
  c2.restore();
}
function drawScreenScarf(c2, cx, cy, dirAng, classId, time, scale=1.0) {
  const st = SCARF_STYLES[classId]||SCARF_STYLES.assault, px = -Math.sin(dirAng), py = Math.cos(dirAng), pts = [{x:cx,y:cy}];
  for (let i=1; i<=3; i++) {
    const d = st.segLen*i*scale*0.9, w = Math.sin(time*st.windFreq-i*1.15)*(st.windAmp*(0.45+i*0.28)*scale*0.75);
    pts.push({ x:cx+Math.cos(dirAng)*d+px*w, y:cy+Math.sin(dirAng)*d*0.72+py*w+i*0.65*scale });
  }
  drawScarfChain(c2, pts, classId);
}
function drawVisorGlint(c2, ix, iy, angle, classId, t) {
  if (Math.sin(angle) < -0.15) return;
  const cy = t % 3.2; if (cy > 0.34) return;
  const fx = Math.round(ix+Math.cos(angle)*3.8+(cy/0.34-0.5)*3.0), fy = Math.round(iy-(classId==='heavy'?13.8:13.0)+Math.sin(angle)*1.2);
  c2.fillStyle = classId==='heavy'?'#fff4b8':'#e8ffff'; c2.fillRect(fx,fy,1,1);
  if (cy>0.08 && cy<0.26) c2.fillRect(fx+1,fy-1,1,1);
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
const SPR = {
  lower:{ soldier:[], soldierByClass:{ assault:[], medic:[], heavy:[], recon:[] }, zombie:[], tank:[], boss:[] },
  upper:{
    assault:{default:[],alt:[]}, medic:{default:[],alt:[]}, heavy:{default:[],alt:[]}, recon:{default:[],alt:[]},
    walker:{normal:[],flash:[]}, walker_kevlar:{normal:[],flash:[]}, runner:{normal:[],flash:[]}, runner_kevlar:{normal:[],flash:[]},
    spitter:{normal:[],flash:[]}, tank:{normal:[],flash:[]}, phalanx:{normal:[],flash:[]}, breacher:{normal:[],flash:[]},
    commander:{normal:[],flash:[]}, leaper:{normal:[],flash:[]}, spawner:{normal:[],flash:[]},
    mini_juggernaut:{normal:[],flash:[]}, mini_weaver:{normal:[],flash:[]},
    boss_brute:{normal:[],flash:[]}, boss_queen:{normal:[],flash:[]}, boss_stalker:{normal:[],flash:[]}, boss_overlord:{normal:[],flash:[]}, boss_goliath:{normal:[],flash:[]}, boss_archon:{normal:[],flash:[]}
  },
  mech:{ leg:[], legFlash:[], pelvis:[], pelvisFlash:[], upperClosed:[], upperClosedFlash:[], upperOpen:[], upperOpenFlash:[], gatling:null, gatlingFlash:null, wreck:null },
  arachnid:{ queenBody:[], queenBodyFlash:[], guardianBody:[], guardianBodyFlash:[], guardianAmber:[], spiderBody:[], spiderBodyFlash:[], broodPod:null, broodPodCrack:null, guardianPod:null, guardianPodCrack:null, nestMounds:[], nestMat:null, acidPonds:{} },
  turretBase:null, turretHead:[], turretMk2Head:[], medStation:null, barrel:null, crate:null, goldChest:null, overclock:null, brazier:null, candle:null, coin:null
};
const PAL = {
  K:[24,27,34], G:[66,74,86], L:[115,126,142], S:[220,175,140], W:[232,238,246], M:[195,150,75],
  O1:[58,76,52], O2:[78,102,68], O3:[98,124,84], H1:[48,56,70], H2:[68,80,98], H3:[94,110,134], Y:[226,170,62],
  C1:[112,122,136], C2:[164,174,188], R:[206,52,58], V:[84,198,245], N1:[46,64,78], N2:[66,94,114], N3:[92,132,158],
  Z1:[88,112,86], Z2:[114,142,108], Z3:[138,168,130], ZC:[66,78,96], ZD:[92,68,58], ZB:[152,42,46], RN:[138,86,82], SP:[76,196,88], SG:[134,245,110],
  T1:[76,54,62], T2:[108,74,82], T3:[136,98,104], TB:[186,174,154], TE:[242,68,68],
  B1:[56,26,36], B2:[98,38,52], B3:[148,54,68], BG:[255,160,52], Q1:[42,92,54], Q2:[78,168,76], Q3:[148,248,102],
  S1:[34,28,48], S2:[64,48,88], S3:[116,74,138], P1:[92,42,132], P2:[148,74,210], P3:[204,130,255],
  E:[54,218,118], BR:[198,44,44], BY:[228,176,48], GL:[255,216,75], MK1:[38,54,72], MK2:[64,92,122], MKG:[88,230,255],
  MS0:[43,53,66], MS1:[74,88,104], MS2:[108,126,147], MS3:[149,168,189], MS4:[184,203,224], MDK:[28,40,51], MHY:[241,196,15], MVO:[255,153,0], MVH:[255,224,102],
  MR0:[168,42,36], MR1:[201,56,50], MR2:[232,76,68], MRW:[255,59,48], MRP:[255,159,154], MBC:[56,210,255], MBD:[217,164,56],
  AC0:[24,30,38], AC1:[42,52,64], AC2:[67,81,100], AC3:[104,122,145], QR0:[89,44,24], QR1:[140,74,43], QR2:[181,99,56], QF0:[241,196,15], QF1:[255,230,128], QE0:[31,94,36], QE1:[56,158,52],
  AVG:[38,136,48], AVO:[59,82,65], AVO2:[88,120,92], AVB:[57,255,20], AVH:[184,255,158], AVA:[255,178,36], AFG:[165,178,194], AWB:[143,184,142], AWH:[214,239,208],
  SJ0:[32,38,48], SJ1:[58,68,82],
  AO0:[54,73,48], AO1:[78,102,68], AO2:[98,124,84], AO3:[125,155,107], AB0:[138,99,40], AB1:[195,150,75], AB2:[227,184,104], AT0:[63,49,34], AT1:[92,70,49], AT2:[122,94,66], AV1:[56,168,224], AV2:[84,198,245], AV3:[184,244,255], AS0:[184,99,20], AS1:[242,155,41], AS2:[255,208,102],
  MW0:[108,126,147], MW1:[166,182,200], MW2:[214,224,236], MW3:[232,238,246], MRR:[206,52,58], MRH:[255,90,96], MRD:[142,30,35], MG0:[29,120,61], MG1:[52,199,104], MG2:[140,255,173], MV0:[44,93,120], MV1:[104,184,222], MV2:[184,238,255],
  HS0:[35,42,53], HS1:[48,56,70], HS2:[74,88,108], HS3:[94,110,134], HS4:[142,162,190], HY0:[156,108,24], HY1:[226,170,62], HY2:[255,212,71], HV1:[84,198,245], HV2:[255,224,102],
  RN0:[23,32,40], RN1:[46,64,78], RN2:[66,94,114], RN3:[92,130,158], RH0:[28,37,46], RH1:[45,59,72], RH2:[66,85,102], RC0:[19,109,143], RC1:[56,210,255], RC2:[166,242,255], RG1:[84,198,245], RG2:[214,251,255]
};
const bv = (defs, cm) => defs.map(d => ({ w:d[0].length, h:d.length, grid:d.map(r => [...r].map(c => c==='.'?null:(cm[c]||c))) }));
function stackSprite(layers, ang, opts={}) {
  const sz=opts.canvasSize||28, zs=opts.zStart||0, sh=opts.sliceH||0.6, sub=opts.subSteps||2, wf=!!opts.whiteFlash;
  const c=document.createElement('canvas'); c.width=sz; c.height=sz;
  const c2=c.getContext('2d'), img=c2.createImageData(sz,sz), data=img.data;
  const cos=Math.cos(ang), sin=Math.sin(ang), cx=sz*0.5, by=opts.baseY!==undefined?opts.baseY:sz*0.72;
  const cb=new Uint8ClampedArray(sz*sz*4), norm=opts.totalNormSteps||layers.length*sub, ol=opts.outline||[16,19,26,225], noShade=opts.unshadedKeys||null;
  for (let li=0; li<layers.length; li++) {
    const L=layers[li], hw=L.w*0.5, hh=L.h*0.5, rMax=opts.tightBounds?Math.ceil(Math.hypot(L.w,L.h)*0.5)+1:sz;
    const x0=Math.max(0,Math.floor(cx-rMax)), x1=Math.min(sz,Math.ceil(cx+rMax)), rY=opts.tightBounds?Math.ceil(rMax*0.72)+1:sz;
    for (let s=0; s<sub; s++) {
      const si=li*sub+s, zOff=(zs+si)*sh, shade=opts.flatShade?(0.86+((zs+si)/Math.max(1,norm))*0.22):(0.78+((zs+si)/Math.max(1,norm))*0.30);
      const y0=opts.tightBounds?Math.max(0,Math.floor(by-zOff-rY)):0, y1=opts.tightBounds?Math.min(sz,Math.ceil(by-zOff+rY)):sz;
      for (let py=y0; py<y1; py++) {
        const dy=(py-(by-zOff))/0.72;
        for (let px=x0; px<x1; px++) {
          const dx=px-cx, ix=Math.floor(dx*cos+dy*sin+hw), iy=Math.floor(-dx*sin+dy*cos+hh);
          if (ix<0||ix>=L.w||iy<0||iy>=L.h) continue;
          const pk=L.grid[iy][ix]; if (!pk) continue; const rgb=PAL[pk]; if (!rgb) continue;
          const idx=(py*sz+px)*4;
          if (wf) { cb[idx]=255; cb[idx+1]=250; cb[idx+2]=240; cb[idx+3]=255; }
          else if (noShade&&noShade.has(pk)) { cb[idx]=rgb[0]; cb[idx+1]=rgb[1]; cb[idx+2]=rgb[2]; cb[idx+3]=255; }
          else { const b=(dx<0?1.04:0.96)*shade; cb[idx]=Math.min(255,Math.round(rgb[0]*b)); cb[idx+1]=Math.min(255,Math.round(rgb[1]*b)); cb[idx+2]=Math.min(255,Math.round(rgb[2]*b)); cb[idx+3]=255; }
        }
      }
    }
  }
  for (let py=0; py<sz; py++) for (let px=0; px<sz; px++) {
    const idx=(py*sz+px)*4;
    if (cb[idx+3]>0) { data[idx]=cb[idx]; data[idx+1]=cb[idx+1]; data[idx+2]=cb[idx+2]; data[idx+3]=255; }
    else if (!wf) {
      const n=(px>0&&cb[(py*sz+px-1)*4+3]>0)||(px<sz-1&&cb[(py*sz+px+1)*4+3]>0)||(py>0&&cb[((py-1)*sz+px)*4+3]>0)||(py<sz-1&&cb[((py+1)*sz+px)*4+3]>0);
      if (n) { data[idx]=ol[0]; data[idx+1]=ol[1]; data[idx+2]=ol[2]; data[idx+3]=ol[3]; }
    }
  }
  c2.putImageData(img,0,0); return c;
}
function mkVox(w, h) {
  const g=Array.from({length:h},()=>new Array(w).fill(null)), cx=(w-1)*0.5, cy=(h-1)*0.5;
  const set=(x,y,c)=>{ const ix=Math.round(cx+x), iy=Math.round(cy+y); if(ix>=0&&ix<w&&iy>=0&&iy<h) g[iy][ix]=c; };
  const box=(x0,y0,x1,y1,c)=>{ for(let y=y0;y<=y1;y++) for(let x=x0;x<=x1;x++) set(x,y,c); };
  const ell=(ex,ey,rx,ry,c)=>{ for(let y=Math.floor(ey-ry);y<=Math.ceil(ey+ry);y++) for(let x=Math.floor(ex-rx);x<=Math.ceil(ex+rx);x++) if(((x-ex)*(x-ex))/(rx*rx)+((y-ey)*(y-ey))/(ry*ry)<=1) set(x,y,c); };
  return {w,h,grid:g,set,box,ell};
}
function bakeGrid(rows, pm, ol='#0f131a') {
  const h=rows.length, w=Math.max(...rows.map(r=>r.length)), c=document.createElement('canvas'); c.width=w+2; c.height=h+2;
  const c2=c.getContext('2d'); c2.imageSmoothingEnabled=false;
  const solid=Array.from({length:h},(_,y)=>Uint8Array.from({length:w},(_,x)=>(rows[y][x]&&rows[y][x]!=='.'&&pm[rows[y][x]])?1:0));
  if (ol) { c2.fillStyle=ol; for(let y=0;y<h;y++) for(let x=0;x<w;x++) if(solid[y][x]){ if(!x||!solid[y][x-1])c2.fillRect(x,y+1,1,1); if(x===w-1||!solid[y][x+1])c2.fillRect(x+2,y+1,1,1); if(!y||!solid[y-1][x])c2.fillRect(x+1,y,1,1); if(y===h-1||!solid[y+1][x])c2.fillRect(x+1,y+2,1,1); } }
  for(let y=0;y<h;y++) for(let x=0;x<w;x++) if(solid[y][x]){ c2.fillStyle=pm[rows[y][x]]; c2.fillRect(x+1,y+1,1,1); }
  return c;
}
function buildSoldierCaches() {
  const ol=[15,19,26,255], unsh=new Set(['AV2','AV3','AS1','AS2','MRR','MRH','MG1','MG2','MV1','MV2','HY2','HV1','HV2','RC1','RC2','RG1','RG2']);
  const mkLegs=(cid,pose)=>{
    const lx=pose===1?2:pose===2?-2:0, rx=pose===1?-2:pose===2?2:0, sy=cid==='heavy'?3:2, arr=[];
    for (let z=0; z<5; z++) {
      const v=mkVox(21,21);
      for (const s of [-1,1]) {
        const ox=s<0?lx:rx, oy=s*sy;
        if (cid==='heavy') {
          if (z<=1){v.box(ox-1,oy-1,ox+2,oy+1,'HS0');v.box(ox+1,oy-1,ox+2,oy+1,'HY1');v.set(ox+2,oy,'HY2');}
          else if (z<=3){v.box(ox-1,oy-1,ox+1,oy+1,z===3?'HS3':'HS2');v.box(ox+1,oy-1,ox+1,oy+1,'HY1');}
          else v.box(-1,oy-1,1,oy+1,'HS1');
        } else if (cid==='medic') {
          if (z<=1){v.box(ox-1,oy-1,ox+2,oy,'MW0');v.set(ox+2,oy,'MRR');v.set(ox-1,oy,'SJ0');}
          else if (z<=3){v.box(ox-1,oy-1,ox+1,oy,z===3?'MW3':'MW2');if(z===2)v.set(ox+1,oy,'MRR');}
          else{v.box(-1,oy-1,1,oy,'MW2');v.set(0,s<0?oy-1:oy+1,'MW1');}
        } else if (cid==='recon') {
          if (z<=1){v.box(ox-1,oy,ox+2,oy,'RN0');v.set(ox+2,oy,'RN2');if(z===1)v.set(ox-1,oy,'RC1');}
          else if (z<=3){v.box(ox-1,oy,ox+1,oy,z===3?'RN2':'RN1');if(z===2)v.set(ox+1,oy,'RN3');}
          else{v.box(-1,oy,1,oy,'RN1');v.set(0,s<0?oy-1:oy+1,'RN0');}
        } else {
          if (z<=1){v.box(ox-1,oy-1,ox+2,oy,'AT0');v.box(ox+1,oy-1,ox+2,oy,'AT1');}
          else if (z<=3){v.box(ox-1,oy-1,ox+1,oy,z===3?'AO2':'AO1');if(z===2)v.set(ox+1,oy,'AB1');}
          else{v.box(-1,oy-1,1,oy,'AO1');v.set(0,s<0?oy-1:oy+1,'AT1');}
        }
      }
      if (z===4) { if(cid==='heavy')v.box(-2,-4,2,4,'HS1'); else if(cid==='medic')v.box(-1,-3,1,3,'MW1'); else if(cid==='recon')v.box(-1,-2,1,2,'RN0'); else v.box(-1,-3,1,3,'AO0'); }
      arr.push(v);
    }
    return arr;
  };
  const mkUp=(cid,alt)=>{
    const arr=[], topZ=cid==='heavy'?15:14;
    for (let z=5; z<=topZ; z++) {
      const v=mkVox(21,21);
      if (cid==='assault') {
        if (z<=6){v.box(-2,-3,2,3,'AO1');v.box(2,-2,2,2,'AT1');v.set(2,0,'AB1');v.set(-2,-2,'AT1');v.set(-2,2,'AT1');}
        else if (z<=9){v.box(-2,-3,2,3,z>=8?'AO3':'AO2');v.box(2,-2,3,2,'AO1');v.set(3,-1,'AB0');v.set(3,1,'AB0');v.box(-4,-2,-3,2,z===9?'AO2':'AT1');v.box(1,-5,4,-4,'AO1');v.box(1,4,4,5,'AO1');v.set(4,-4,alt?'AB1':'AT0');v.set(4,4,alt?'AB1':'AT0');if(z>=8){v.box(-2,-6,1,-4,z===9?'AB2':'AB1');v.box(-2,4,1,6,z===9?'AB2':'AB1');v.set(-1,-6,'AB0');v.set(-1,6,'AB0');}}
        else if (z===10){v.ell(0,0,3.3,3.8,'AS1');v.ell(0,0,2.1,2.4,'AS0');v.box(-4,-2,-2,2,'AS2');}
        else if (z<=13){v.ell(0,0,z===13?2.6:3.2,z===13?2.6:3.2,z>=12?'AO3':'AO2');v.box(-3,-2,-2,2,'AO1');if(z===11||z===12){v.box(2,-2,3,2,z===12?'AV3':'AV2');v.set(3,-2,'AV1');v.set(3,2,'AV1');}v.set(0,-3,'AB1');v.set(0,3,'AB1');}
        else{v.ell(0,0,1.8,1.8,'AO3');v.box(-1,0,1,0,'AO2');}
      } else if (cid==='medic') {
        if (z<=6){v.box(-2,-3,2,3,'MW2');v.box(2,-2,2,2,'SJ0');v.set(2,-1,'MW1');v.set(2,1,'MW1');v.box(-5,-2,-3,2,'SJ0');v.box(-5,-1,-4,1,'MG0');}
        else if (z<=9){v.box(-2,-3,2,3,z>=8?'MW3':'MW2');v.box(2,-2,3,2,'MW2');if(z===8){v.set(3,-1,'MRR');v.set(3,0,'MRR');v.set(3,1,'MRR');}if(z===7||z===9)v.set(3,0,'MRR');v.box(-6,-3,-3,3,'MW1');v.box(-6,-2,-4,2,z===9?'MG2':'MG1');v.set(-6,-3,'SJ0');v.set(-6,3,'SJ0');v.set(-5,0,'MG2');v.box(1,-5,4,-4,'MW2');v.box(1,4,4,5,'MW2');v.set(4,-4,'SJ0');v.set(4,4,'SJ0');if(z>=8){v.box(-2,-6,1,-4,'MW3');v.box(-2,4,1,6,'MW3');v.set(0,-6,'MRR');v.set(0,6,'MRR');if(z===9){v.set(-1,-6,'MRR');v.set(1,-6,'MRR');v.set(-1,6,'MRR');v.set(1,6,'MRR');}}}
        else if (z===10){v.ell(0,0,3.2,3.6,'MRR');v.box(-4,-2,-2,2,'MRH');v.box(-6,-2,-4,2,'MG2');}
        else if (z<=13){v.ell(0,0,z===13?2.6:3.2,z===13?2.6:3.2,z>=12?'MW3':'MW2');if(z===11){v.box(2,-2,3,2,'MV1');v.set(3,-1,'MV2');v.set(3,1,'MV2');}if(z===12){v.box(2,-1,3,1,'MW3');v.set(3,0,'MRR');}if(z===13){v.set(2,0,'MRR');v.set(1,0,'MRR');v.set(1,-1,'MRR');v.set(1,1,'MRR');}v.set(0,-3,'MW0');v.set(0,3,'MW0');}
        else{v.ell(0,0,2,2,'MW3');v.set(0,0,'MRR');v.set(1,0,'MRR');v.set(-1,0,'MRR');v.set(0,-1,'MRR');v.set(0,1,'MRR');}
      } else if (cid==='heavy') {
        if (z<=6){v.box(-3,-4,3,4,'HS1');v.box(3,-3,3,3,'HY0');v.set(3,-2,'HY1');v.set(3,0,'HY1');v.set(3,2,'HY1');v.box(-5,-3,-3,3,'HS0');}
        else if (z<=10){v.box(-3,-5,3,5,z>=9?'HS3':'HS2');v.box(3,-3,4,3,z>=9?'HS4':'HS3');if(z===8||z===9){v.set(4,-2,'HY1');v.set(4,2,'HY1');}v.box(-6,-3,-3,3,z>=9?'HS2':'HS1');if(z===8){v.set(-6,-2,'HY2');v.set(-6,2,'HY2');}v.box(0,-6,4,-5,'HS1');v.box(0,5,4,6,'HS1');v.set(4,-5,'HS3');v.set(4,5,'HS3');if(z>=8){v.box(-3,-8,2,-5,z===10?'HY2':'HY1');v.box(-3,5,2,8,z===10?'HY2':'HY1');v.box(-1,-8,0,-5,'HS1');v.box(-1,5,0,8,'HS1');}}
        else if (z===11){v.ell(0,0,3.8,4.6,'HY1');v.box(-5,-4,-2,4,'HY2');v.box(-3,-4,2,4,'HS2');}
        else if (z<=14){v.ell(0,0,z===14?2.8:3.4,z===14?2.8:3.4,z>=13?'HS4':'HS3');v.box(-3,-3,-2,3,'HS2');if(z===12){v.box(2,-2,4,2,'HS0');v.box(3,-2,4,2,'HV1');v.set(4,0,'HV2');}if(z===13)v.box(2,-2,3,2,'HS4');}
        else{v.ell(0,0,2.1,2.1,'HS4');v.box(-1,-1,1,1,'HS3');}
      } else {
        if (z<=6){v.box(-2,-2,2,2,'RN1');v.box(-2,-3,1,-3,'RN0');v.box(-2,3,1,3,'RN0');v.set(2,-1,'RN0');v.set(2,1,'RN0');}
        else if (z<=9){v.box(-2,-3,2,3,z>=8?'RN2':'RN1');v.box(2,-2,3,2,'RN1');v.box(-4,-2,-3,2,'RN0');if(z===8)v.set(-4,0,'RC1');v.box(1,-4,4,-3,'RN1');v.box(1,3,4,4,'RN1');v.set(4,-3,'RN0');v.set(4,3,'RN0');if(z>=8){v.box(-1,-5,1,-4,'RN2');v.box(-1,4,1,5,'RN2');v.set(0,-5,'RC1');v.set(0,5,'RC1');}}
        else if (z===10){v.ell(0,0,3.0,3.3,'RC1');v.box(-4,-2,-2,2,'RC2');}
        else if (z<=13){v.ell(-0.5,0,z===13?2.6:3.3,z===13?2.5:3.1,z>=12?'RH2':'RH1');v.box(-4,-1,-3,1,z===11?'RH1':'RH0');if(z===11||z===12){v.box(2,-2,3,2,'RN0');if(z===12){v.set(3,-2,'RG1');v.set(3,-1,'RG2');v.set(3,1,'RG2');v.set(3,2,'RG1');}}if(z===13)v.box(1,-2,3,2,'RH2');}
        else{v.ell(-0.5,0,1.9,1.7,'RH2');v.set(-2,0,'RH1');}
      }
      arr.push(v);
    }
    return arr;
  };
  const lOpts={outline:ol,unshadedKeys:unsh,canvasSize:32,baseY:23,zStart:0,sliceH:0.52,subSteps:2,tightBounds:true,totalNormSteps:32};
  const uOpts={outline:ol,unshadedKeys:unsh,canvasSize:32,baseY:23,zStart:10,sliceH:0.52,subSteps:2,tightBounds:true,totalNormSteps:32};
  for (const cid of ['assault','medic','heavy','recon']) {
    const l0=mkLegs(cid,0), l1=mkLegs(cid,1), l2=mkLegs(cid,2), u0=mkUp(cid,false), u1=mkUp(cid,true);
    const lOut=[], uOut0=[], uOut1=[];
    for (let i=0; i<C.ANGLE_STEPS; i++) {
      const a=(i/C.ANGLE_STEPS)*Math.PI*2;
      lOut.push([stackSprite(l0,a,lOpts),stackSprite(l1,a,lOpts),stackSprite(l2,a,lOpts)]);
      uOut0.push(stackSprite(u0,a,uOpts)); uOut1.push(stackSprite(u1,a,uOpts));
    }
    SPR.lower.soldierByClass[cid]=lOut; SPR.upper[cid].default=uOut0; SPR.upper[cid].alt=uOut1;
  }
  SPR.lower.soldier = SPR.lower.soldierByClass.assault;
}
function buildMechCaches() {
  const mechOl=[15,19,26,255], mechUnshaded=new Set(['MHY','MVO','MVH','MRW','MRP','MBC','MDK']), legLayers=[];
  for (let z=0; z<19; z++) {
    const v=mkVox(16,12);
    if (z<=1){v.box(-4,-3,-1,3,'MS0');v.box(-1,-4,2,4,'MS1');v.box(3,-4,5,-3,z===0?'MS2':'MS1');v.box(3,-1,6,1,z===0?'MS3':'MS2');v.box(3,3,5,4,z===0?'MS2':'MS1');v.set(5,-3,'MS3');v.set(6,0,'MS4');v.set(5,3,'MS3');}
    else if (z<=3){v.box(-3,-3,3,3,'MS1');v.box(3,-2,4,2,'MS2');v.box(4,-1,4,1,'MS3');}
    else if (z<=9){v.box(-3,-3,3,3,'MS1');v.box(1,-3,3,3,'MS2');v.box(3,-2,3,2,z%2===0?'MS3':'MS4');v.box(-4,-2,-4,2,'MDK');v.box(-4,-1,-4,1,'MS0');}
    else if (z<=12){v.box(-3,-3,3,3,'MS1');v.box(3,-3,4,3,'MS2');v.box(4,-2,4,2,'MS4');v.set(-3,-3,'MDK');v.set(-3,3,'MDK');}
    else{v.box(-4,-3,3,3,z>=17?'MS2':'MS1');v.box(1,-3,3,3,'MS2');v.box(3,-2,3,2,'MS3');v.box(-4,-2,-4,2,'MDK');v.box(-2,-3,1,-3,'MS0');v.box(-2,3,1,3,'MS0');}
    legLayers.push(v);
  }
  const pelvisLayers=[];
  for (let z=16; z<23; z++) {
    const v=mkVox(16,26);
    if (z<=19){v.box(-3,-11,3,11,'MDK');v.box(-2,-10,2,10,'MS0');v.box(-2,-12,2,-10,'MS2');v.box(-2,10,2,12,'MS2');v.box(-1,-12,1,-12,'MS3');v.box(-1,12,1,12,'MS3');}
    v.box(-5,-6,5,6,z>=21?'MS2':'MS1');v.box(5,-4,6,4,'MS2');v.box(6,-3,6,3,z>=20?'MS3':'MS2');v.box(-6,-4,-5,4,'MS0');
    pelvisLayers.push(v);
  }
  const mkUpperLayers=siloOpen=>{
    const arr=[];
    for (let z=22; z<=50; z++) {
      const v=mkVox(24,42);
      if (z<=24){v.box(-5,-7,5,7,'MDK');v.box(-4,-6,4,6,'MS0');v.box(4,-5,5,5,'MS1');}
      if (z>=25&&z<=34){const hw=Math.min(11,6+Math.floor((z-25)*0.6));v.box(-7,-hw,7,hw,z>=32?'MS2':'MS1');v.box(6,-hw+1,8,hw-1,z>=31?'MS3':'MS2');v.box(9,-Math.max(3,hw-3),9,Math.max(3,hw-3),'MS4');if(z>=26&&z<=33)v.set(9,0,'MDK');if(z===28||z===29){v.set(9,-4,'MBC');v.set(9,4,'MBC');}}
      if (z>=25&&z<=38){v.box(-10,-7,-6,7,z>=36?'MS2':z>=29?'MS1':'MS0');v.box(-10,-6,-9,6,z>=37?'MS3':'MS0');v.box(-10,-1,-10,1,'MDK');if(z>=36&&z<=38){v.box(-9,-5,-7,-3,'MS3');v.box(-9,3,-7,5,'MS3');}if(z>=27&&z<=33){v.box(-10,-5,-10,-3,z===30?'MVH':'MVO');v.box(-10,3,-10,5,z===30?'MVH':'MVO');}}
      if (z>=29&&z<=40)for(const s of [-1,1]){const y0=s<0?-19:11,y1=s<0?-11:19;v.box(-7,y0,7,y1,z>=38?'MS2':'MS1');if(z>=39)v.box(-6,y0+1,6,y1-1,'MS3');if(z===40)v.box(-4,y0+2,4,y1-2,'MS4');if(z>=30&&z<=38){for(let yy=y0+1;yy<=y1-1;yy++)v.set(7,yy,((z+Math.abs(yy))%4<2)?'MHY':'MDK');const oy=s<0?-19:19;for(let xx=-5;xx<=5;xx++)v.set(xx,oy,((z+xx+10)%4<2)?'MHY':'MDK');}}
      if (z>=35&&z<=41){v.box(-6,-6,3,6,z>=40?'MS2':'MS1');v.box(-5,-5,4,5,'MDK');}
      if (z>=36&&z<=42){v.box(-4,-4,5,4,z>=41?'MS3':'MS2');v.box(5,-3,6,3,'MS1');if(z===42)v.box(-3,-3,4,3,'MS4');if(z>=37&&z<=41)v.box(6,-3,6,3,'MDK');if(z>=37&&z<=39)v.set(6,0,z===38?'MVH':'MVO');if(z===40||z===41){v.box(6,-3,6,3,'MVO');v.box(6,-2,6,2,'MVH');}}
      if (z>=41&&z<=(siloOpen?50:48))for(const s of [-1,1]){const y0=s<0?-16:8,y1=s<0?-8:16;if(z<=47){v.box(-6,y0,5,y1,z>=46?'MR2':z>=43?'MR1':'MR0');v.box(-7,y0+1,-5,y1-1,'MS1');if(z>=42&&z<=46)v.box(5,y0+1,5,y1-1,'MDK');if(z===43||z===45)for(const wy of [y0+2,y0+4,y0+6]){v.set(5,wy,siloOpen?'MVH':'MRW');if(siloOpen)v.set(6,wy,'MRW');}}else{if(siloOpen)v.box(-6,y0,-1,y1,'MR2');else v.box(-5,y0+1,4,y1-1,'MR2');}}
      arr.push(v);
    }
    return arr;
  };
  const upperClosed=mkUpperLayers(false), upperOpen=mkUpperLayers(true);
  const gatCv=bakeGrid(['.12232..................','01bb231.223322.23k3k3k3.','01bb22k3344333k3k3k3k3k.','012332k2233222.23k3k3k3.','01bb22k3344333k3k3k3k3k.','01bb231.223322.23k3k3k3.','.12232..................'],{'0':'#2b3542','1':'#4a5868','2':'#6c7e93','3':'#95a8bd','4':'#b8cbe0','k':'#0f131a','b':'#d9a438'});
  const gatFlash=document.createElement('canvas'); gatFlash.width=gatCv.width; gatFlash.height=gatCv.height;
  const gfc=gatFlash.getContext('2d'); gfc.imageSmoothingEnabled=false; gfc.drawImage(gatCv,0,0); gfc.globalCompositeOperation='source-in'; gfc.fillStyle='#fff8eb'; gfc.fillRect(0,0,gatFlash.width,gatFlash.height);
  SPR.mech.wreck=bakeGrid(['.............01122332210..............','............0122kkoeek210.............','.....yyyy..0122kkoeee2210...01rr20....','....ykyk10.01222kkwwk2210..01rwrr20...','...01223210.0112kkkk1110..01rwwr10...','..012332210..0122332210...001rr100...','.012kk22110..01ykykyky0..0kk23k2k2k..','.0122332110.01222kk2210.01kk23k2k2k..','..00112200..0122332210...001221000...','0122210.....011222210...01223210.....','0123210.012210.0000....01233210......','012k10..0123210......012kk210.......','.0110...012210.......0112210........','..00.....0000.........00000.........'],{'0':'#2b3542','1':'#4a5868','2':'#6c7e93','3':'#95a8bd','k':'#1c2833','y':'#f1c40f','o':'#ff9900','e':'#ffe066','r':'#c93832','w':'#ff3b30'});
  SPR.mech.gatling=gatCv; SPR.mech.gatlingFlash=gatFlash;
  const bOpts={outline:mechOl,unshadedKeys:mechUnshaded,sliceH:0.5,subSteps:2,tightBounds:true,flatShade:true,totalNormSteps:100};
  for (let i=0; i<C.ANGLE_STEPS; i++) {
    const a=(i/C.ANGLE_STEPS)*Math.PI*2;
    SPR.mech.leg.push(stackSprite(legLayers,a,{...bOpts,canvasSize:36,zStart:0,baseY:27}));
    SPR.mech.legFlash.push(stackSprite(legLayers,a,{...bOpts,canvasSize:36,zStart:0,baseY:27,whiteFlash:true}));
    SPR.mech.pelvis.push(stackSprite(pelvisLayers,a,{...bOpts,canvasSize:46,zStart:32,baseY:38}));
    SPR.mech.pelvisFlash.push(stackSprite(pelvisLayers,a,{...bOpts,canvasSize:46,zStart:32,baseY:38,whiteFlash:true}));
    SPR.mech.upperClosed.push(stackSprite(upperClosed,a,{...bOpts,canvasSize:80,zStart:44,baseY:70}));
    SPR.mech.upperClosedFlash.push(stackSprite(upperClosed,a,{...bOpts,canvasSize:80,zStart:44,baseY:70,whiteFlash:true}));
    SPR.mech.upperOpen.push(stackSprite(upperOpen,a,{...bOpts,canvasSize:80,zStart:44,baseY:70}));
    SPR.mech.upperOpenFlash.push(stackSprite(upperOpen,a,{...bOpts,canvasSize:80,zStart:44,baseY:70,whiteFlash:true}));
  }
}
function buildArachnidCaches() {
  const arOl=[15,19,26,255], arUn=new Set(['AVB','AVH','AVA','AVG','AWH','QF0','QF1','QE1']);
  const qEggs=[{x:-7,y:0,z:12,r:4.2},{x:-3,y:-4,z:11,r:3.6},{x:-3,y:4,z:11,r:3.6},{x:-11,y:-3,z:10,r:3.5},{x:-11,y:3,z:10,r:3.5},{x:-7,y:-6,z:8,r:3.2},{x:-7,y:6,z:8,r:3.2},{x:-13,y:0,z:8,r:3.2},{x:-1,y:0,z:10,r:3}];
  const qLayers=[];
  for (let z=0; z<19; z++) {
    const v=mkVox(34,26);
    if (z>=1&&z<=15){const dz=(z-7.5)/7.5,f=Math.sqrt(Math.max(0.08,1-dz*dz));v.ell(-7,0,8.8*f,8.4*f,z>=10?'QE1':'QE0');}
    for (const eg of qEggs){const dz=(z-eg.z)/eg.r;if(Math.abs(dz)<=1){const rf=Math.sqrt(Math.max(0.05,1-dz*dz))*eg.r;v.ell(eg.x,eg.y,rf,rf,dz>0.55?'AVH':dz>0.05?'AVB':dz>-0.4?'QE1':'QE0');if(dz>0.72)v.set(eg.x,eg.y,'AVH');}}
    if (z>=2&&z<=12){const dz=(z-6.5)/5.5,f=Math.sqrt(Math.max(0.15,1-dz*dz));v.ell(6,0,5.4*f,5.2*f,z>=10?'QR2':z>=6?'QR1':'QR0');if(z>=6&&z<=11){v.ell(3,-3,2.5,2.4,z>=9?'QR2':'QR1');v.ell(3,3,2.5,2.4,z>=9?'QR2':'QR1');}if(z===10||z===11){v.set(5,-2,'AC0');v.set(5,2,'AC0');v.set(3,-3,'AC0');v.set(3,3,'AC0');v.set(8,0,'AC0');}if(z>=4&&z<=9){v.box(10,-3,12,3,'AC0');if(z===7||z===8){v.set(12,-2,'AVB');v.set(12,0,'QF0');v.set(12,2,'AVB');v.set(11,-3,'QR2');v.set(11,3,'QR2');}}}
    if (z>=1&&z<=5){v.box(11,-4,14,-2,z===1?'QF1':'QF0');v.box(11,2,14,4,z===1?'QF1':'QF0');v.set(15,-2,'QF1');v.set(15,2,'QF1');}
    qLayers.push(v);
  }
  const mkG=amb=>{
    const arr=[];
    for (let z=0; z<14; z++) {
      const v=mkVox(24,20);
      if (z>=1&&z<=11){const f=z>=9?0.72:z<=2?0.78:1;v.ell(-1,0,8.2*f,7.2*f,z>=9?'AC2':z>=4?'AC1':'AC0');if(z>=7)v.ell(0,0,6.2*f,5.2*f,'AC3');if(z>=5&&z<=9){v.box(1,-8,3,-7,'AC2');v.box(1,7,3,8,'AC2');}}
      if (z>=7&&z<=13){const c=amb?'AVA':'AVH';v.ell(-3,-2,2.5,2.2,z>=11?c:'AVB');v.ell(-3,2,2.5,2.2,z>=11?c:'AVB');v.ell(-6,0,2.4,2.4,z>=11?c:'AVG');}
      if (z>=4&&z<=8){v.box(5,-4,7,4,'AC2');if(z===6||z===7){v.set(7,-2,'AVB');v.set(7,0,'AVH');v.set(7,2,'AVB');}}
      if (z>=1&&z<=6)for(const s of [-1,1]){v.box(5,s<0?-7:4,8,s<0?-4:7,z>=5?'AC3':'AC1');v.box(8,s<0?-6:3,10,s<0?-3:6,'AC2');v.set(11,s<0?-4:4,'AFG');v.set(11,s<0?-3:3,'AVB');}
      arr.push(v);
    }
    return arr;
  };
  const sLayers=[];
  for (let z=0; z<6; z++){const v=mkVox(10,8);if(z>=1&&z<=5){v.ell(-2,0,2.6,2.4,z>=4?'AVH':z>=2?'AVB':'AVG');v.box(1,-2,3,2,z>=4?'AC2':'AC1');if(z===3||z===4){v.set(4,-1,'AVB');v.set(4,1,'AVB');}}sLayers.push(v);}
  const gN=mkG(false), gA=mkG(true);
  const qO={outline:arOl,unshadedKeys:arUn,sliceH:0.55,subSteps:2,tightBounds:true,flatShade:true,totalNormSteps:38};
  const gO={outline:arOl,unshadedKeys:arUn,sliceH:0.55,subSteps:2,tightBounds:true,flatShade:true,totalNormSteps:28};
  const sO={outline:arOl,unshadedKeys:arUn,sliceH:0.55,subSteps:2,tightBounds:true,flatShade:true,totalNormSteps:12};
  for (let i=0; i<C.ANGLE_STEPS; i++) {
    const a=(i/C.ANGLE_STEPS)*Math.PI*2;
    SPR.arachnid.queenBody.push(stackSprite(qLayers,a,{...qO,canvasSize:76,zStart:2,baseY:52}));
    SPR.arachnid.queenBodyFlash.push(stackSprite(qLayers,a,{...qO,canvasSize:76,zStart:2,baseY:52,whiteFlash:true}));
    SPR.arachnid.guardianBody.push(stackSprite(gN,a,{...gO,canvasSize:48,zStart:2,baseY:34}));
    SPR.arachnid.guardianBodyFlash.push(stackSprite(gN,a,{...gO,canvasSize:48,zStart:2,baseY:34,whiteFlash:true}));
    SPR.arachnid.guardianAmber.push(stackSprite(gA,a,{...gO,canvasSize:48,zStart:2,baseY:34}));
    SPR.arachnid.spiderBody.push(stackSprite(sLayers,a,{...sO,canvasSize:22,zStart:1,baseY:15}));
    SPR.arachnid.spiderBodyFlash.push(stackSprite(sLayers,a,{...sO,canvasSize:22,zStart:1,baseY:15,whiteFlash:true}));
  }
  const mkPod=(cr,big)=>{
    const eggs=big?[{x:-3,y:-2,z:6,r:3.5},{x:3,y:-2,z:6,r:3.4},{x:0,y:3,z:6,r:3.5},{x:0,y:-1,z:9,r:3.8}]:[{x:-2,y:-2,z:4,r:2.4},{x:2,y:-1,z:4,r:2.2},{x:0,y:2,z:4,r:2.3},{x:-1,y:0,z:6,r:2.2}];
    const arr=[], top=big?15:9;
    for (let z=0; z<top; z++) {
      const v=mkVox(big?22:14,big?20:14);
      if (z<=(big?3:2)){v.ell(0,0,big?8.2:5.2,big?7.6:5,'AWB');if(big)for(const a of [0,1,2,3.1,4.2,5.2])v.set(Math.round(Math.cos(a)*9),Math.round(Math.sin(a)*8),'AWH');else{v.set(-6,0,'AWH');v.set(6,0,'AWH');v.set(0,-6,'AWH');v.set(0,6,'AWH');}v.ell(0,0,big?6.6:4,big?6:3.8,'AVO');}
      for(const e of eggs){const dz=(z-e.z)/e.r;if(Math.abs(dz)<=1){const rf=Math.sqrt(Math.max(0.05,1-dz*dz))*e.r;v.ell(e.x,e.y,rf,rf,cr?(dz>0.2?'AVH':'AVB'):(big?(dz>0.4?'AVA':dz>0?'AVB':'QE1'):(dz>0.35?'AVB':'QE1')));}}
      if(big?(z===5||z===8):(z===3||z===5)){if(big){v.set(-5,0,'AWH');v.set(5,0,'AWH');v.set(0,5,'AWB');}else{v.set(-3,1,'AWH');v.set(3,-1,'AWH');v.set(0,-3,'AWB');}}
      arr.push(v);
    }
    return stackSprite(arr,big?0.3:0.4,{outline:arOl,unshadedKeys:arUn,sliceH:0.65,subSteps:2,tightBounds:true,flatShade:true,canvasSize:big?46:28,zStart:0,baseY:big?33:20,totalNormSteps:big?30:18});
  };
  SPR.arachnid.broodPod=mkPod(false,false); SPR.arachnid.broodPodCrack=mkPod(true,false);
  SPR.arachnid.guardianPod=mkPod(false,true); SPR.arachnid.guardianPodCrack=mkPod(true,true);
  const mkM=vr=>{
    const arr=[];
    for(let z=0;z<11;z++){const v=mkVox(18,16);if(z<=2){v.ell(0,0,7.2,6.2,'AWB');v.ell(0,0,6,5.2,'AVO');v.set(-7,0,'AWH');v.set(7,0,'AWH');v.set(0,-6,'AWH');v.set(0,6,'AWH');}else if(z<=8){const f=1-(z-2)*0.12;v.ell(0,0,6*f,5.2*f,z>=6?'AVO2':'AVO');if(vr===0){v.ell(-2,-1,2.2*f,2*f,z>=6?'AVB':'AVO2');v.ell(2,1,2*f,2*f,z>=7?'AVH':'AVB');}else{v.ell(0,0,2.8*f,2.6*f,z>=7?'AVH':'AVB');v.ell(-3,2,1.8*f,1.8*f,'AVO2');}if(z===4||z===6){v.set(-Math.round(5*f),0,'AWH');v.set(Math.round(5*f),0,'AWH');}}else v.ell(0,0,2.2,2,'AWH');arr.push(v);}
    return stackSprite(arr,0.25+vr*1.1,{outline:arOl,unshadedKeys:arUn,sliceH:0.62,subSteps:2,tightBounds:true,flatShade:true,canvasSize:38,zStart:0,baseY:27,totalNormSteps:22});
  };
  SPR.arachnid.nestMounds=[mkM(0),mkM(1)];
  const nw=256,nh=202,ncx=128,ncy=101,nc=document.createElement('canvas'); nc.width=nw; nc.height=nh;
  const n2=nc.getContext('2d'); n2.imageSmoothingEnabled=false;
  const pE=(cx,cy,rx,ry,col,step=2)=>{n2.fillStyle=col;for(let yy=-ry;yy<=ry;yy+=step){const sp=Math.floor(rx*Math.sqrt(Math.max(0,1-(yy*yy)/(ry*ry)))/step)*step;if(sp>0)n2.fillRect(Math.round(cx-sp),Math.round(cy+yy),sp*2,step);}};
  const pL=(x0,y0,x1,y1,col,sz=1)=>{n2.fillStyle=col;const st=Math.max(1,Math.ceil(Math.hypot(x1-x0,y1-y0)/1.5));for(let i=0;i<=st;i++){const t=i/st;n2.fillRect(Math.round(x0+(x1-x0)*t),Math.round(y0+(y1-y0)*t),sz,sz);}};
  pE(ncx,ncy,122,95,'rgba(15,19,26,0.65)',2);pE(ncx,ncy,114,88,'#28382e',2);pE(ncx,ncy,88,68,'#344c3a',2);
  for(let s=0;s<24;s++){const a0=(s/24)*Math.PI*2,a1=((s+1)/24)*Math.PI*2,r0=56+((s*13)%14),r1=56+(((s+1)*13)%14);pL(ncx+Math.cos(a0)*32,ncy+Math.sin(a0)*25,ncx+Math.cos(a0)*r0,ncy+Math.sin(a0)*r0*C.Y_SQUASH,'#8fa88c',2);pL(ncx+Math.cos(a0)*r0,ncy+Math.sin(a0)*r0*C.Y_SQUASH,ncx+Math.cos(a1)*r1,ncy+Math.sin(a1)*r1*C.Y_SQUASH,'#c8dcc4',2);}
  pE(ncx,ncy,48,37,'#1f5e24',2);pE(ncx,ncy,36,28,'#389e34',2);pE(ncx,ncy,24,18,'#39ff14',2);pE(ncx,ncy,12,9,'#b8ff9e',2);
  for(let k=0;k<10;k++){const a=k*0.63;pL(ncx+Math.cos(a)*6,ncy+Math.sin(a)*5,ncx+Math.cos(a+0.5)*40,ncy+Math.sin(a+0.5)*31,'#d8ecd4',1);}
  SPR.arachnid.nestMat=nc;
  const bakeAP=rad=>{
    const rw=rad*2+6,rh=Math.round(rad*C.Y_SQUASH)*2+6,c=document.createElement('canvas');c.width=rw;c.height=rh;
    const p2=c.getContext('2d');p2.imageSmoothingEnabled=false;const cx=Math.floor(rw*0.5),cy=Math.floor(rh*0.5),gr=Array.from({length:rh},()=>new Uint8Array(rw));
    const bl=[{ox:0,oy:0,rx:rad*0.92,ry:rad*C.Y_SQUASH*0.92},{ox:rad*0.34,oy:-rad*0.14,rx:rad*0.56,ry:rad*C.Y_SQUASH*0.52},{ox:-rad*0.32,oy:rad*0.16,rx:rad*0.54,ry:rad*C.Y_SQUASH*0.52},{ox:-rad*0.12,oy:-rad*0.24,rx:rad*0.48,ry:rad*C.Y_SQUASH*0.48}];
    for(let y=1;y<rh-1;y++)for(let x=1;x<rw-1;x++){let best=9;for(const b of bl){const d=((x-cx-b.ox)**2)/(b.rx*b.rx)+((y-cy-b.oy)**2)/(b.ry*b.ry);if(d<best)best=d;}if(best<=1)gr[y][x]=best<0.36?3:best<0.72?2:1;}
    p2.fillStyle='#0f131a';for(let y=1;y<rh-1;y++)for(let x=1;x<rw-1;x++)if(gr[y][x]===0&&(gr[y-1][x]||gr[y+1][x]||gr[y][x-1]||gr[y][x+1]))p2.fillRect(x,y,1,1);
    const cols=['','#1d5e18','#2c9624','#39ff14'];for(let y=1;y<rh-1;y++)for(let x=1;x<rw-1;x++)if(gr[y][x]>0){p2.fillStyle=cols[gr[y][x]];p2.fillRect(x,y,1,1);}
    p2.fillStyle='#b8ff9e';p2.fillRect(cx-Math.round(rad*0.32),cy-Math.round(rad*0.14),Math.max(3,Math.round(rad*0.25)),1);p2.fillRect(cx+Math.round(rad*0.12),cy+Math.round(rad*0.12),Math.max(2,Math.round(rad*0.18)),1);
    return c;
  };
  SPR.arachnid.acidPonds[44]=bakeAP(44); SPR.arachnid.acidPonds[26]=bakeAP(26); SPR.arachnid.acidPonds[22]=bakeAP(22);
}
function buildCaches() {
  const lM={K:'K',P:'O1',B:'M'};
  const lA=bv([['........','....KK..','....KK..','........','........','.KK.....','.KK.....','........'],['........','...PP...','...PP...','........','........','..PP....','..PP....','........'],['........','..PPP...','..PPP...','..PPP...','..PPP...','..PPP...','..PPP...','........'],['........','..BBB...','..BBB...','..BBB...','..BBB...','..BBB...','..BBB...','........']],lM);
  const lB=bv([['........','.KK.....','.KK.....','........','........','....KK..','....KK..','........'],['........','..PP....','..PP....','........','........','...PP...','...PP...','........'],['........','..PPP...','..PPP...','..PPP...','..PPP...','..PPP...','..PPP...','........'],['........','..BBB...','..BBB...','..BBB...','..BBB...','..BBB...','..BBB...','........']],lM);
  const zlIdle=bv([['........','..KK....','..KK....','........','........','..KK....','..KK....','........'],['........','..PP....','..PP....','........','........','..PB....','..PP....','........'],['........','..PPP...','..PBP...','..PPP...','..PPP...','..PPP...','..PPP...','........'],['........','..PPP...','..PPP...','..PBP...','..PPP...','..PPP...','..PPP...','........']],{K:'ZD',P:'ZD',B:'ZB'});
  const zlA=lA.map(l=>({...l,grid:l.grid.map(r=>r.map(c=>c?'ZD':null))})), zlB=lB.map(l=>({...l,grid:l.grid.map(r=>r.map(c=>c?'ZD':null))}));
  const mkZ=(s1,s2,s3,sh,e,hS=false)=>{const r=hS?'.........LL.':'............',a=hS?'....CCCCZZGL':'....CCCCZZZ.',f=hS?'....CCCCZZVL':'....CCCCZZZZ';return bv([['............','............','....CCCC....','....CCCC....','....CCBC....','....CCBC....','....CCCC....','....CCCC....','............','............'],['............','............','....CCCC....','....CBCC....','....CCCC....','....CCCC....','....CCBC....','....CCCC....','............','............'],['............',r,a,'....CCBC.GL.','....CCCC.VL.','....CCBC.VL.',a,r,'............','............'],['............',r,f,'....CCBC.GL.','....CCCC.GL.','....CCCC.GL.',f,r,'............','............'],['............','............','.....ZZZ....','....ZZZZ....','....ZZZZ....','.....ZZZ....','............','............','............','............'],['............','............','.....Z11....','....Z222E...','....Z222E...','.....Z11....','............','............','............','............'],['............','............','.....Z22....','....Z233....','....Z233....','.....Z22....','............','............','............','............'],['............','............','............','.....Z3.....','.....Z3.....','............','............','............','............','............']],{C:sh,B:'ZB',Z:s2,'1':s1,'2':s2,'3':s3,E:e,G:'G',L:'L',V:'V'});};
  const zV={walker:mkZ('Z1','Z2','Z3','ZC','TE'),walker_kevlar:mkZ('Z1','Z2','H3','H1','TE'),runner:mkZ('ZB','RN','RN','ZB','BG'),runner_kevlar:mkZ('ZB','RN','H3','H2','BG'),spitter:mkZ('Z1','SP','SG','ZC','SG'),phalanx:mkZ('H1','H2','H3','H1','TE',true),breacher:mkZ('BR','BY','BG','BR','BY'),commander:mkZ('P1','P2','P3','P1','P3'),leaper:mkZ('S1','RN','ZB','S2','TE'),spawner:mkZ('Q1','Q2','Q3','Q1','SG')};
  const tL=bv([['..........','..KKK.....','..KKK.....','..........','..........','..........','..KKK.....','..KKK.....','..........','..........'],['..........','..TTT.....','..TTT.....','..........','..........','..........','..TTT.....','..TTT.....','..........','..........'],['..........','..TTTT....','..TTTT....','..TTTT....','..TTTT....','..TTTT....','..TTTT....','..TTTT....','..........','..........'],['..........','..TTTTT...','..TTTTT...','..TTTTT...','..TTTTT...','..TTTTT...','..TTTTT...','..TTTTT...','..........','..........']],{K:'T1',T:'T2'});
  const tU=bv([['..............','..............','...TTTTTTTT...','...TBBTTTTT...','...TTTTTTTT...','...TTTBBTTT...','...TTTTTTTT...','...TTTTTTTT...','..............','..............'],['..............','..TTTTTTTTTT..','..T22222222T..','..T22BB2222T..','..T22222222T..','..T2222BB22T..','..T22222222T..','..TTTTTTTTTT..','..............','..............'],['..............','..T2222222222.','..T22222222222','..T2222BB222..','..T222222222..','..T222222222..','..T22222222222','..T2222222222.','..............','..............'],['..............','..T2222222222.','..T223322222BB','..T2233BB222..','..T222222222..','..T222222222..','..T223322222BB','..T2222222222.','..............','..............'],['..............','...T2222222...','...T2333222...','...T2333222...','...T2333222...','...T2333222...','...T2222222...','..............','..............','..............'],['..............','....TTTTTT....','....T22222....','....T2332EE...','....T2332EE...','....T22222....','....TTTTTT....','..............','..............','..............'],['..............','.....T2222....','....T23332....','....T23BB2....','....T23BB2....','....T23332....','.....T2222....','..............','..............','..............'],['..............','..............','.....T333.....','.....T3B3.....','.....T3B3.....','.....T333.....','..............','..............','..............','..............']],{T:'T1','2':'T2','3':'T3',B:'TB',E:'TE'});
  const bL=bv([['............','..KKKK......','..KKKK......','............','............','............','............','..KKKK......','..KKKK......','............','............','............'],['............','..BBBB......','..BBBB......','............','............','............','............','..BBBB......','..BBBB......','............','............','............'],['............','..BBBBB.....','..BBBBB.....','..BBBBB.....','..BBBBB.....','..BBBBB.....','..BBBBB.....','..BBBBB.....','..BBBBB.....','............','............','............'],['............','..BBBBBB....','..BBBBBB....','..BBBBBB....','..BBBBBB....','..BBBBBB....','..BBBBBB....','..BBBBBB....','..BBBBBB....','............','............','............']],{K:'B1',B:'B2'});
  const mkB=(c1,c2,c3,g,e)=>bv([['................','................','...BBBBBBBBBB...','...BGGGBBBBBB...','...BBBBBBBBBB...','...BBBBBBGGGB...','...BBBBBBBBBB...','...BBBBBBBBBB...','...BBBBBBBBBB...','...BBBBBBBBBB...','................','................'],['................','..BBBBBBBBBBBB..','..B2222222222B..','..B22GG222222B..','..B2222222222B..','..B222222GG22B..','..B2222222222B..','..B2222222222B..','..B2222222222B..','..BBBBBBBBBBBB..','................','................'],['................','.B2222222222222.','.B22222222222222','.B22222GG222222.','.B222222222222GG','................','................','.B222222222222GG','.B22222GG222222.','.B22222222222222','.B2222222222222.','................'],['................','.B22332222222GG.','.B223322222222GG','.B222222222222..','.B222222222222GG','................','................','.B222222222222GG','.B222222222222..','.B223322222222GG','.B22332222222GG.','................'],['................','..BB22222222BB..','..BB23332222BB..','..BB23332222BB..','..BB23332222BB..','..BB23332222BB..','..BB23332222BB..','..BB23332222BB..','..BB22222222BB..','................','................','................'],['................','....BBBBBBBB....','....B2222222....','....B2333EEE....','....B2333222....','....B2333222....','....B2333EEE....','....B2222222....','....BBBBBBBB....','................','................','................'],['................','.....B22222.....','....B233332.....','....B23GG32.....','....B233332.....','....B233332.....','....B23GG32.....','....B233332.....','.....B22222.....','................','................','................'],['................','......B333......','.....B3GG3B.....','.....B3333B.....','.....B3333B.....','.....B3333B.....','.....B3GG3B.....','......B333......','................','................','................','................']],{B:c1,'2':c2,'3':c3,G:g,E:e});
  const bV={mini_juggernaut:mkB('T1','T2','T3','TB','TE'),mini_weaver:mkB('Q1','Q2','Q3','SG','SG'),boss_brute:mkB('B1','B2','B3','BG','TE'),boss_queen:mkB('Q1','Q2','Q3','SG','SG'),boss_stalker:mkB('S1','S2','S3','TE','TE'),boss_overlord:mkB('K','B2','Y','Y','TE'),boss_goliath:mkB('H1','H2','H3','V','TE'),boss_archon:mkB('P1','P2','P3','Y','TE')};
  const tb=bv([['K........K','.K......K.','..K....K..','...KKKK...','...KKKK...','..K....K..','.K......K.','K........K'],['..........','..G....G..','..G....G..','...GGGG...','...GGGG...','..G....G..','..G....G..','..........'],['..........','..........','...KKKK...','...KLLK...','...KLLK...','...KKKK...','..........','..........']],{K:'K',G:'G',L:'L'});
  const th=bv([['............','............','...GGGGGG...','...GLLLLGGGG','...GLLLLGGGG','...GGGGGG...','............','............'],['............','............','...KKKKKK...','...KGGGGK...','...KGGEEK...','...KKKKKK...','............','............'],['............','............','....GGGG....','....GLLG....','....GEEG....','....GGGG....','............','............']],{K:'K',G:'G',L:'L',E:'E'});
  const thMk2=bv([['............','..MMMMMMMM..','..MAAMMAAMGG','..MKKMMAAMGG','..MKKMMAAMGG','..MAAMMAAMGG','..MMMMMMMM..','............'],['............','..KKKKKKKK..','..KLLKKLLKGG','..KLGKKGLKGG','..KLGKKGLKGG','..KLLKKLLKGG','..KKKKKKKK..','............'],['............','...KKKKKK...','...KGGGGK...','...KGVVGK...','...KGVVGK...','...KGGGGK...','...KKKKKK...','............']],{K:'K',M:'MK1',A:'MK2',G:'MKG',L:'L',V:'V'});
  const medL=bv([['..KKKKKK..','.KGGGGGGK.','KGGWWWWGGK','KGWWRRWWGK','KGWWRRWWGK','KGGWWWWGGK','.KGGGGGGK.','..KKKKKK..'],['..........','..GGGGGG..','.GWWWWWWG.','.GWWRRWWG.','.GWWRRWWG.','.GWWWWWWG.','..GGGGGG..','..........'],['..........','..........','...EEEE...','...EWWE...','...EWWE...','...EEEE...','..........','..........']],{K:'K',G:'G',W:'W',R:'R',E:'E'});
  const barL=bv([['..KKKK..','.KRRRRK.','KRRRRRRK','KRRRRRRK','KRRRRRRK','KRRRRRRK','.KRRRRK.','..KKKK..'],['..RRRR..','.RYYYYR.','RYYYYYYR','RYYYYYYR','RYYYYYYR','RYYYYYYR','.RYYYYR.','..RRRR..'],['..KKKK..','.KRRRRK.','KRRRRRRK','KRRRRRRK','KRRRRRRK','KRRRRRRK','.KRRRRK.','..KKKK..'],['..KKKK..','.KRRRRK.','KRRRRRRK','KRRRRRRK','KRRRRRRK','KRRRRRRK','.KRRRRK.','..KKKK..'],['..GGGG..','.GRRRRG.','GRRRRRRG','GRRRRRRG','GRRRRRRG','GRRRRRRG','.GRRRRG.','..GGGG..']],{K:'K',R:'BR',Y:'BY',G:'G'});
  const crtL=bv([['KKKKKKKKKK','KGGGGGGGGK','KGYYYYYYGK','KGYYYYYYGK','KGYYYYYYGK','KGGGGGGGGK','KKKKKKKKKK'],['KKKKKKKKKK','KGGGGGGGGK','KGYVVVVYGK','KGYVVVVYGK','KGYVVVVYGK','KGGGGGGGGK','KKKKKKKKKK'],['.KKKKKKKK.','.KLLLLLLK.','.KLWWWWLK.','.KLWWWWLK.','.KLWWWWLK.','.KLLLLLLK.','.KKKKKKKK.']],{K:'K',G:'G',Y:'BY',V:'V',L:'L',W:'W'});
  const gcL=bv([['KKKKKKKKKKKK','KGGGGGGGGGGK','KGYGGGGGGYGK','KGGGGLLGGGGK','KGGGGGGGGGGK','KKKKKKKKKKKK'],['KKKKKKKKKKKK','KYYGGGGGGYYK','KGGLLLLLLGGK','KGGWWGGWWGGK','KYYGGGGGGYYK','KKKKKKKKKKKK'],['KGGGGGGGGGGK','KWWYYYYYYWWK','KYYGGWWGGYYK','KYYGGWWGGYYK','KWWYYYYYYWWK','KGGGGGGGGGGK'],['KKKKKKKKKKKK','KWWYYWWYYWWK','KWWWWWWWWWWK','KWWWWWWWWWWK','KWWYYWWYYWWK','KKKKKKKKKKKK']],{K:'K',G:'GL',Y:'BY',L:'M',W:'W'});
  const ocL=bv([['KKKKKKKKKKKKKK','KGGGGGGGGGGGGK','KGLLLLLLLLLLGK','KGGGGGGGGGGGGK','KKKKKKKKKKKKKK'],['KKKKKKKKKKKKKK','KGGGGGGGGGGGGK','KGLVVVVVVVVLGK','KGLVVWWWWVVLGK','KKKKKKKKKKKKKK'],['.KKKKKKKKKKKK.','.KGGGGGGGGGGK.','.KGVVVVVVVVGK.','.KLLLLLLLLLLK.','.KKKKKKKKKKKK.'],['..KKKKKKKKKK..','..KGGGGGGGGK..','..KGVVVVVVGK..','..KKKKKKKKKK..','..............']],{K:'K',G:'G',L:'L',V:'V',W:'W'});
  const brzL=bv([['..KKKKKK..','.KGGGGGGK.','KGGGGGGGGK','KGGGGGGGGK','.KGGGGGGK.','..KKKKKK..'],['..KKKKKK..','.KGGGGGGK.','KGGKKKKGGK','KGGKKKKGGK','.KGGGGGGK.','..KKKKKK..'],['...KKKK...','..KLLLLK..','.KLKKKKLK.','.KLKKKKLK.','..KLLLLK..','...KKKK...']],{K:'K',G:'G',L:'L'});
  const cndL=bv([['..KKKK..','.KGGGGK.','KGWWWWGK','.KGGGGK.','..KKKK..'],['........','..WWWW..','.WWWWWW.','..WWWW..','........'],['........','...WW...','..WWWW..','...WW...','........']],{K:'K',G:'G',W:'W'});
  const coinL=bv([['.GGGG.','GGGGGG','GGYYGG','GGGGGG','.GGGG.'],['.YYYY.','YYGGYY','YYWWYY','YYGGYY','.YYYY.']],{G:'GL',Y:'BY',W:'W'});
  for (let i=0; i<C.ANGLE_STEPS; i++) {
    const a=(i/C.ANGLE_STEPS)*Math.PI*2;
    SPR.lower.zombie.push([stackSprite(zlIdle,a,{canvasSize:28,zStart:0,totalNormSteps:24}),stackSprite(zlA,a,{canvasSize:28,zStart:0,totalNormSteps:24}),stackSprite(zlB,a,{canvasSize:28,zStart:0,totalNormSteps:24})]);
    SPR.lower.tank.push([stackSprite(tL,a,{canvasSize:32,zStart:0,totalNormSteps:24,baseY:23}),stackSprite(tL,a+0.14,{canvasSize:32,zStart:0,totalNormSteps:24,baseY:23}),stackSprite(tL,a-0.14,{canvasSize:32,zStart:0,totalNormSteps:24,baseY:23})]);
    SPR.lower.boss.push([stackSprite(bL,a,{canvasSize:36,zStart:0,totalNormSteps:28,baseY:27}),stackSprite(bL,a+0.14,{canvasSize:36,zStart:0,totalNormSteps:28,baseY:27}),stackSprite(bL,a-0.14,{canvasSize:36,zStart:0,totalNormSteps:28,baseY:27})]);
    for(const [zk,ul] of Object.entries(zV)){SPR.upper[zk].normal.push(stackSprite(ul,a,{canvasSize:28,zStart:8,totalNormSteps:24}));SPR.upper[zk].flash.push(stackSprite(ul,a,{canvasSize:28,zStart:8,totalNormSteps:24,whiteFlash:true}));}
    SPR.upper.tank.normal.push(stackSprite(tU,a,{canvasSize:32,zStart:8,totalNormSteps:26,baseY:23}));SPR.upper.tank.flash.push(stackSprite(tU,a,{canvasSize:32,zStart:8,totalNormSteps:26,baseY:23,whiteFlash:true}));
    for(const [bk,bl] of Object.entries(bV)){SPR.upper[bk].normal.push(stackSprite(bl,a,{canvasSize:36,zStart:8,totalNormSteps:28,baseY:27}));SPR.upper[bk].flash.push(stackSprite(bl,a,{canvasSize:36,zStart:8,totalNormSteps:28,baseY:27,whiteFlash:true}));}
    SPR.turretHead.push(stackSprite(th,a,{canvasSize:24,zStart:6,totalNormSteps:14,baseY:17}));
    SPR.turretMk2Head.push(stackSprite(thMk2,a,{canvasSize:26,zStart:6,totalNormSteps:16,baseY:18}));
  }
  SPR.turretBase=stackSprite(tb,0,{canvasSize:24,zStart:0,totalNormSteps:14,baseY:17});
  SPR.medStation=stackSprite(medL,0,{canvasSize:24,zStart:0,totalNormSteps:10,baseY:16});
  SPR.barrel=stackSprite(barL,0,{canvasSize:22,zStart:0,totalNormSteps:10,baseY:16});
  SPR.crate=stackSprite(crtL,0,{canvasSize:20,zStart:0,totalNormSteps:8,baseY:14});
  SPR.goldChest=stackSprite(gcL,0,{canvasSize:22,zStart:0,totalNormSteps:10,baseY:16});
  SPR.overclock=stackSprite(ocL,0,{canvasSize:28,zStart:0,totalNormSteps:12,baseY:20});
  SPR.brazier=stackSprite(brzL,0,{canvasSize:20,zStart:0,totalNormSteps:8,baseY:14});
  SPR.candle=stackSprite(cndL,0,{canvasSize:14,zStart:0,totalNormSteps:6,baseY:10});
  SPR.coin=stackSprite(coinL,0,{canvasSize:12,zStart:0,totalNormSteps:4,baseY:8});
  buildSoldierCaches(); buildMechCaches(); buildArachnidCaches();
}
const angleToIdx = a => { let r=a%(Math.PI*2); if(r<0)r+=Math.PI*2; return Math.round((r/(Math.PI*2))*C.ANGLE_STEPS)%C.ANGLE_STEPS; };
const worldToScreen = (wx, wy, wz) => [C.VIEW_W*0.5+(wx-DS.fx.cam.x), C.VIEW_H*0.5+(wy-DS.fx.cam.y)*C.Y_SQUASH-(wz-DS.fx.cam.z*0.55)*C.Z_SCALE];
const drawSoldierLower = (c2,cid,ix,iy,lA,pose,bc=0) => c2.drawImage((SPR.lower.soldierByClass[cid]||SPR.lower.soldierByClass.assault)[angleToIdx(lA)][pose], Math.round(ix-16), Math.round(iy-23+bc));
const drawSoldierUpper = (c2,cid,ix,iy,uA,alt=false,ox=0,oy=0) => { const g=SPR.upper[cid]||SPR.upper.assault; c2.drawImage((alt?g.alt:g.default)[angleToIdx(uA)], Math.round(ix-16+ox), Math.round(iy-23+oy)); };
function drawArachnidLegs(c2,ix,iy,angle,sp,reach,hS,kH,sW,uC,lC,kC,hF,back) {
  const fX=Math.cos(angle),fY=Math.sin(angle),pX=-fY,pY=fX,legs=[];
  for(const side of [-1,1]) for(let li=0;li<3;li++){
    const alt=((li+(side>0?1:0))%2===0)?1:-1,sw=Math.sin(sp)*alt,lf=Math.max(0,Math.cos(sp)*alt)*(kH*0.45),fan=(1-li)*0.48+sw*0.22,la=angle+side*(Math.PI*0.5)-fan*side;
    const hx=ix+(fX*(1-li)*hS*0.45+pX*side*hS*0.42),hy=iy-kH*0.35+(fY*(1-li)*hS*0.45+pY*side*hS*0.42)*C.Y_SQUASH;
    const kx=hx+Math.cos(la)*(reach*0.52),ky=hy+Math.sin(la)*(reach*0.52)*C.Y_SQUASH-kH*0.65-lf*0.4,fx=hx+Math.cos(la)*reach,fy=hy+Math.sin(la)*reach*C.Y_SQUASH-lf;
    if(((hy+fy)*0.5<iy-1)!==back) continue; legs.push({sy:fy,hx,hy,kx,ky,fx,fy});
  }
  legs.sort((a,b)=>a.sy-b.sy); c2.lineCap='round'; c2.lineJoin='round';
  for(const lg of legs){
    c2.strokeStyle='#0f131a';c2.lineWidth=sW+2;c2.beginPath();c2.moveTo(Math.round(lg.hx),Math.round(lg.hy));c2.lineTo(Math.round(lg.kx),Math.round(lg.ky));c2.lineTo(Math.round(lg.fx),Math.round(lg.fy));c2.stroke();
    c2.strokeStyle=hF?'#fff8eb':uC;c2.lineWidth=sW;c2.beginPath();c2.moveTo(Math.round(lg.hx),Math.round(lg.hy));c2.lineTo(Math.round(lg.kx),Math.round(lg.ky));c2.stroke();
    c2.strokeStyle=hF?'#fff8eb':lC;c2.lineWidth=Math.max(1,sW-0.5);c2.beginPath();c2.moveTo(Math.round(lg.kx),Math.round(lg.ky));c2.lineTo(Math.round(lg.fx),Math.round(lg.fy));c2.stroke();
    if(!hF){c2.fillStyle='#0f131a';c2.fillRect(Math.round(lg.kx)-1,Math.round(lg.ky)-3,2,2);c2.fillStyle=kC;c2.fillRect(Math.round(lg.kx)-1,Math.round(lg.ky)-1,2,2);}
  }
}
function drawSpitterQueen(c2,ix,iy,angle,sp,t,state,sf,hF,p2,sc=1.35) {
  c2.save();c2.imageSmoothingEnabled=false;c2.translate(Math.round(ix),Math.round(iy));if(sc!==1)c2.scale(sc,sc);
  const bob=-Math.abs(Math.sin(sp))*1.4+(state==='queen_acid_windup'?-sf*2.5:0);
  drawArachnidLegs(c2,0,0,angle,sp,25,11,10,3,'#202838','#a82a24','#4b5d7a',hF,true);
  c2.drawImage((hF?SPR.arachnid.queenBodyFlash:SPR.arachnid.queenBody)[angleToIdx(angle)],-38,Math.round(-52+bob));
  drawArachnidLegs(c2,0,0,angle,sp,25,11,10,3,'#29344a','#d93d43','#5c7296',hF,false);
  const fx=Math.round(Math.cos(angle)*16),fy=Math.round(Math.sin(angle)*12*C.Y_SQUASH-8+bob),drip=Math.floor((t*14)%6);
  c2.fillStyle='#39ff14';c2.fillRect(fx,fy+drip,2,2);
  if(p2&&Math.floor(t*8)%2===0){c2.strokeStyle='rgba(57,255,20,0.45)';c2.lineWidth=1;c2.beginPath();c2.ellipse(0,1,22,10,0,0,Math.PI*2);c2.stroke();}
  c2.restore();
}
function drawBroodGuardian(c2,ix,iy,angle,sp,sc,t,state,sf,hF,gen=0) {
  c2.save();c2.imageSmoothingEnabled=false;c2.translate(Math.round(ix),Math.round(iy));if(sc!==1)c2.scale(sc,sc);
  const bob=-Math.abs(Math.sin(sp))*1.1+(state==='guardian_slam_windup'?-sf*4.5:0);
  drawArachnidLegs(c2,0,0,angle,sp,17,8,7,2.5,'#1d242e','#28313d','#526275',hF,true);
  c2.drawImage((hF?SPR.arachnid.guardianBodyFlash:(gen>0?SPR.arachnid.guardianAmber:SPR.arachnid.guardianBody))[angleToIdx(angle)],-24,Math.round(-34+bob));
  drawArachnidLegs(c2,0,0,angle,sp,17,8,7,2.5,'#2b3442','#384454','#6c7e93',hF,false);
  c2.restore();
}
function drawSpiderling(c2,ix,iy,angle,sp,mv,hF) {
  c2.save();c2.imageSmoothingEnabled=false;c2.translate(Math.round(ix),Math.round(iy));
  const bob=mv?-Math.abs(Math.sin(sp)):0;
  drawArachnidLegs(c2,0,0,angle,sp,7.5,4,3.5,1,'#228b22','#2eb82e','#39ff14',hF,true);
  c2.drawImage((hF?SPR.arachnid.spiderBodyFlash:SPR.arachnid.spiderBody)[angleToIdx(angle)],-11,Math.round(-15+bob));
  drawArachnidLegs(c2,0,0,angle,sp,7.5,4,3.5,1,'#2eb82e','#39ff14','#b8ff9e',hF,false);
  c2.restore();
}
function drawArticulatedMech(c2,cx,cy,vA,mA,wP,mv,rL,rR,fL,fR,sO,sc=1,hF=false,dropOff=0) {
  c2.save();c2.imageSmoothingEnabled=false;c2.translate(Math.round(cx),Math.round(cy+dropOff));if(sc!==1)c2.scale(sc,sc);
  const li=angleToIdx(mA),ti=angleToIdx(vA),lfX=Math.cos(mA),lfY=Math.sin(mA),lpX=-lfY,lpY=lfX,ss=Math.sin(wP),amp=mv?5.8:0;
  const liftL=mv?Math.max(0,Math.cos(wP))*3:0,liftR=mv?Math.max(0,-Math.cos(wP))*3:0,bob=mv?Math.abs(ss)*1.4:0;
  const lX=-lpX*9+lfX*(ss*amp),lY=(-lpY*9+lfY*(ss*amp))*C.Y_SQUASH,rX=lpX*9-lfX*(ss*amp),rY=(lpY*9-lfY*(ss*amp))*C.Y_SQUASH;
  const legS=(hF?SPR.mech.legFlash:SPR.mech.leg)[li],pelS=(hF?SPR.mech.pelvisFlash:SPR.mech.pelvis)[li];
  [{sy:lY,d:()=>c2.drawImage(legS,Math.round(lX-18),Math.round(lY-27-liftL))},{sy:0,d:()=>c2.drawImage(pelS,-23,Math.round(-38-bob*0.5))},{sy:rY,d:()=>c2.drawImage(legS,Math.round(rX-18),Math.round(rY-27-liftR))}].sort((a,b)=>a.sy-b.sy).forEach(p=>p.d());
  const upA=sO?(hF?SPR.mech.upperOpenFlash:SPR.mech.upperOpen):(hF?SPR.mech.upperClosedFlash:SPR.mech.upperClosed),gatS=hF?SPR.mech.gatlingFlash:SPR.mech.gatling,tpX=-Math.sin(vA),tpY=Math.cos(vA);
  const dG=(side,rec,ft)=>{const px=Math.round(tpX*17.5*side),py=Math.round(tpY*17.5*side*C.Y_SQUASH-25-bob);c2.save();c2.translate(px,py);c2.rotate(vA);if(Math.cos(vA)<0)c2.scale(1,-1);c2.drawImage(gatS,Math.round(-5-rec),-4);if(ft>0){const mx=Math.round(20-rec);c2.fillStyle='#ff9900';c2.fillRect(mx-2,-3,7,6);c2.fillStyle='#ffe066';c2.fillRect(mx-1,-2,5,4);c2.fillStyle='#fff';c2.fillRect(mx,-1,3,2);}c2.restore();};
  [{sy:-tpY*17.5,d:()=>dG(-1,rL,fL)},{sy:0,d:()=>c2.drawImage(upA[ti],-40,Math.round(-70-bob))},{sy:tpY*17.5,d:()=>dG(1,rR,fR)}].sort((a,b)=>a.sy-b.sy).forEach(p=>p.d());
  c2.restore();
}
function drawCustomBossParts(c2,zT,ix,iy,ang,sc,t,state,sf,hF,sil=false) {
  if(zT==='boss_queen'){drawSpitterQueen(c2,ix,iy,ang,t*5.2,t,state,sf,hF||sil,false,sc<1.5?sc*0.78:1.35);return;}
  const sin=Math.sin(ang),cos=Math.cos(ang),pX=-sin,pY=cos;
  const dB=(hz=0,cr=1)=>{const idx=angleToIdx(ang),pose=Math.sin(t*(zT==='boss_stalker'?8:4.2))>=0?1:2,dw=Math.round(36*sc),dh=Math.round(36*sc*cr),dx=Math.round(ix-18*sc),dy=Math.round(iy-27*sc*cr-hz),uo=SPR.upper[zT]||SPR.upper.boss_brute;if(zT!=='boss_archon')c2.drawImage(SPR.lower.boss[idx][pose],dx,dy,dw,dh);c2.drawImage(((hF||sil)?uo.flash:uo.normal)[idx],dx,dy,dw,dh);};
  if(zT==='boss_brute'){dB(0,1);const aA=ang+0.55+(state==='brute_charge_windup'?-1:Math.sin(t*4.5)*0.22),sx=ix+pX*7*sc,sy=iy-9*sc,ex=sx+Math.cos(aA)*10*sc,ey=sy+Math.sin(aA)*7*sc;c2.strokeStyle=hF?'#fff':'#a84452';c2.lineWidth=Math.max(2,Math.round(1.5*sc));c2.beginPath();c2.moveTo(Math.round(sx),Math.round(sy));c2.lineTo(Math.round(ex),Math.round(ey));c2.stroke();c2.fillStyle=hF?'#fff':'#d9ccb2';c2.fillRect(Math.round(ex-4),Math.round(ey-4),8,8);c2.strokeStyle='#0d1017';c2.lineWidth=1;c2.strokeRect(Math.round(ex-4),Math.round(ey-4),8,8);}
  else if(zT==='boss_stalker'){dB(0,0.84);for(const s of [-1,1]){const bx=Math.round(ix+pX*s*7*sc),by=Math.round(iy-8*sc);c2.strokeStyle=hF?'#fff':'#d866ff';c2.lineWidth=2;c2.beginPath();c2.moveTo(bx,by);c2.lineTo(Math.round(bx+cos*11*sc+pX*s*2*sc),Math.round(by+sin*8*sc));c2.stroke();}}
  else if(zT==='boss_overlord'){dB(0,1.06);const sl=state==='overlord_slam_windup'?-sf*12:0;for(const s of [-1,1]){const gx=Math.round(ix+pX*s*9*sc+cos*3*sc),gy=Math.round(iy-11*sc+sl+pY*s*3);c2.fillStyle=hF?'#fff':'#2a222a';c2.fillRect(gx-4,gy-4,8,8);c2.fillStyle=hF?'#fff':'#e2aa3e';c2.fillRect(gx-3,gy-3,6,3);}}
  else if(zT==='boss_goliath'){dB(0,1.05);const sX=ix+cos*9*sc,sY=iy-10*sc+sin*6*sc;c2.save();c2.strokeStyle=hF?'#fff':'#38d2ff';c2.lineWidth=3;c2.beginPath();c2.arc(Math.round(sX),Math.round(sY),Math.round(6.05*sc),ang-0.78,ang+0.78);c2.stroke();c2.strokeStyle='rgba(122,247,255,0.45)';c2.lineWidth=6;c2.beginPath();c2.arc(Math.round(sX),Math.round(sY),Math.round(5.5*sc),ang-0.72,ang+0.72);c2.stroke();c2.restore();}
  else if(zT==='boss_archon'){const hz=10+Math.sin(t*2.8)*6;dB(hz,1);for(let k=0;k<3;k++){const oa=t*2.8+(k*Math.PI*2)/3,ox=Math.round(ix+Math.cos(oa)*20),oy=Math.round(iy-hz-16+Math.sin(oa)*7);c2.fillStyle=hF?'#fff':'#d96bff';c2.fillRect(ox-3,oy-3,6,6);c2.fillStyle='#fff';c2.fillRect(ox-1,oy-1,2,2);}}
  else dB(0,1);
}
function drawPlayerWeapon(c2,cx,cy,ang,wKey,kick=0,rel=false) {
  if(!DS.getWeaponSprite) return; const spr=DS.getWeaponSprite(wKey);
  c2.save();c2.translate(Math.round(cx-Math.cos(ang)*kick),Math.round(cy-Math.sin(ang)*kick*0.75));
  const fL=Math.cos(ang)<0; c2.rotate(ang+(rel?(fL?-0.58:0.58):0)); if(fL)c2.scale(1,-1);
  c2.drawImage(spr,-4,-5,22,11); c2.restore();
}
function drawPortrait(cv, classId) {
  if(!cv) return; const cid=DS.CLASSES[classId]?classId:'assault', c2=cv.getContext('2d'); c2.imageSmoothingEnabled=false; c2.clearRect(0,0,cv.width,cv.height);
  const g=c2.createRadialGradient(24,24,4,24,24,24); g.addColorStop(0,cid==='heavy'?'rgba(226,170,62,0.26)':cid==='recon'?'rgba(56,210,255,0.26)':cid==='medic'?'rgba(52,199,104,0.24)':'rgba(242,155,41,0.26)'); g.addColorStop(1,'rgba(10,14,20,0.95)'); c2.fillStyle=g; c2.fillRect(0,0,48,48);
  const ang=Math.PI*0.30; c2.save(); c2.translate(24,38); c2.scale(1.55,1.55);
  c2.fillStyle='rgba(0,0,0,0.45)'; c2.beginPath(); c2.ellipse(0,1,6.5,3,0,0,Math.PI*2); c2.fill();
  drawScreenScarf(c2,-Math.cos(ang)*3,-10.5,ang+Math.PI,cid,0.4,0.85);
  drawSoldierLower(c2,cid,0,0,ang,0,0); drawSoldierUpper(c2,cid,0,0,ang,false,0,0); drawVisorGlint(c2,0,0,ang,cid,0.14); c2.restore();
}
function drawTurntable(cv, classId, time) {
  if(!cv) return; const cid=DS.CLASSES[classId]?classId:'assault', c2=cv.getContext('2d'), w=cv.width, h=cv.height; c2.imageSmoothingEnabled=false; c2.clearRect(0,0,w,h);
  c2.fillStyle='#090e15'; c2.fillRect(0,0,w,h); c2.strokeStyle='rgba(56,210,255,0.09)'; c2.lineWidth=1;
  for(let x=0;x<w;x+=16){c2.beginPath();c2.moveTo(x,0);c2.lineTo(x,h);c2.stroke();} for(let y=0;y<h;y+=16){c2.beginPath();c2.moveTo(0,y);c2.lineTo(w,y);c2.stroke();}
  const ang=time*1.15, idx=angleToIdx(ang), pulse=0.6+Math.sin(time*3.5)*0.2;
  const pad=(px,py,rx,col)=>{c2.strokeStyle=col;c2.lineWidth=1.5;c2.beginPath();c2.ellipse(px,py,rx,rx*0.42,0,0,Math.PI*2);c2.stroke();c2.fillStyle='rgba(0,0,0,0.5)';c2.beginPath();c2.ellipse(px,py,rx*0.78,rx*0.30,0,0,Math.PI*2);c2.fill();};
  pad(44,128,25,`rgba(56,210,255,${pulse})`);
  const sBob=Math.sin(time*4)*0.55, sBack=Math.sin(ang)>=-0.25;
  c2.save(); c2.translate(44,124); c2.scale(2.1,2.1);
  if(sBack)drawScreenScarf(c2,-Math.cos(ang)*3.2,-10.5+sBob,ang+Math.PI,cid,time,0.95);
  drawSoldierLower(c2,cid,0,0,ang,0,0); drawSoldierUpper(c2,cid,0,0,ang,false,0,sBob);
  if(!sBack)drawScreenScarf(c2,-Math.cos(ang)*3.2,-10.5+sBob,ang+Math.PI,cid,time,0.95);
  drawVisorGlint(c2,0,sBob,ang,cid,time); c2.restore();
  const cls=DS.CLASSES[cid]||DS.CLASSES.assault; if(DS.getWeaponSprite)c2.drawImage(DS.getWeaponSprite(cls.primaryKey),26,Math.round(62+Math.sin(time*3)*2),36,18);
  pad(118,128,24,`rgba(242,155,41,${pulse})`);
  c2.save(); c2.translate(118,124); c2.scale(2.2,2.2); c2.drawImage(SPR.turretBase,-12,-17); const mk2=Math.floor(time*0.4)%2===1; c2.drawImage((mk2?SPR.turretMk2Head:SPR.turretHead)[idx],-12,mk2?-18:-17); c2.restore();
  pad(208,134,42,`rgba(241,196,15,${pulse})`);
  const mc=(time*0.55)%4, fir=mc>=1.5&&mc<2.8, so=mc>=2.8, fw=Math.sin(time*24);
  drawArticulatedMech(c2,208,132,ang,ang,time*5.2,true,fir&&fw>0?fw*3.8:0,fir&&fw<0?-fw*3.8:0,fir&&fw>0.65?0.05:0,fir&&fw<-0.65?0.05:0,so,1.42,false,0);
}
function drawMapPreview(cv, mapId) {
  if(!cv) return; const c2=cv.getContext('2d'),w=cv.width,h=cv.height; c2.imageSmoothingEnabled=false;
  const mw=mapId==='city'?2000:800, mh=mapId==='city'?1500:540, sx=w/mw, sy=h/mh;
  c2.fillStyle=mapId==='bunker'?'#151922':mapId==='outpost'?'#273922':'#181c23'; c2.fillRect(0,0,w,h);
  if(mapId==='city'){
    c2.fillStyle='#b58d38'; for(let x=80;x<1920;x+=140){c2.fillRect(x*sx,138*sy,60*sx,1);c2.fillRect(x*sx,1360*sy,60*sx,1);}
    const mb=DS.map.CITY_MAIN_BLDG,ob=DS.map.CITY_OUTPOST_BLDG,sb=DS.map.CITY_SKYBRIDGE,ah=DS.map.CITY_ATRIUM_HOLE;
    c2.fillStyle='#475062';c2.fillRect(mb.x*sx,mb.y*sy,mb.w*sx,mb.h*sy);c2.fillStyle='#2d333d';c2.fillRect(ah.x*sx,ah.y*sy,ah.w*sx,ah.h*sy);
    c2.fillStyle='#404b5e';c2.fillRect(ob.x*sx,ob.y*sy,ob.w*sx,ob.h*sy);c2.fillStyle='#627084';c2.fillRect(sb.x*sx,sb.y*sy,sb.w*sx,sb.h*sy);
    c2.fillStyle='#f29b29';c2.fillRect(390*sx,410*sy,150*sx,240*sy);c2.fillRect(1110*sx,840*sy,150*sx,240*sy);c2.fillRect(1510*sx,810*sy,150*sx,165*sy);
    c2.strokeStyle='#ffd447';c2.lineWidth=1;c2.beginPath();c2.ellipse(830*sx,760*sy,130*sx,130*sy,0,0,Math.PI*2);c2.stroke();
    c2.fillStyle='#ff9838';for(const d of DS.map.getBlastDoorDefs('city'))c2.fillRect(d.x*sx,d.y*sy,Math.max(2,d.w*sx),Math.max(2,d.h*sy));
    c2.fillStyle='#38d2ff';for(const e of DS.map.getEmpDefs('city'))c2.fillRect(e.x*sx-1.5,e.y*sy-1.5,3,3);
  } else if(mapId==='bunker'){c2.fillStyle='#2c3340';c2.fillRect(40*sx,40*sy,720*sx,460*sy);c2.fillStyle='#384152';c2.fillRect(300*sx,175*sy,200*sx,190*sy);}
  else{c2.fillStyle='#5a4e39';c2.fillRect(50*sx,250*sy,700*sx,40*sy);c2.fillRect(380*sx,44*sy,40*sx,452*sy);c2.fillStyle='#575044';c2.fillRect(DS.map.WATCHTOWER.x*sx,DS.map.WATCHTOWER.y*sy,DS.map.WATCHTOWER.w*sx,DS.map.WATCHTOWER.h*sy);}
  const oc=DS.map.getOverclockPos(mapId); c2.fillStyle='rgba(56,210,255,0.48)'; c2.beginPath(); c2.arc(oc.x*sx,oc.y*sy,5,0,Math.PI*2); c2.fill(); c2.fillStyle='#38d2ff'; c2.fillRect(oc.x*sx-1.5,oc.y*sy-1.5,3,3);
}
function drawZombieShowcase(cv,zType,time) {
  if(!cv||cv.style.display==='none') return; const c2=cv.getContext('2d'),w=cv.width,h=cv.height; c2.imageSmoothingEnabled=false; c2.clearRect(0,0,w,h);
  const isB=zType.startsWith('boss_')||zType.startsWith('mini_'), isT=zType==='tank';
  c2.fillStyle='rgba(0,0,0,0.48)'; c2.beginPath(); c2.ellipse(w*0.5,h*0.82,16,7,0,0,Math.PI*2); c2.fill();
  if(zType==='boss_queen') drawSpitterQueen(c2,w*0.5,h*0.78,time*1.1,time*5.2,time,'chase',0,false,false,1.05);
  else if(isB) drawCustomBossParts(c2,zType,w*0.5,h*0.80,time*1.1,zType.startsWith('mini_')?1.05:0.92,time,'chase',0,false);
  else { const idx=angleToIdx(time*1.1),rs=isT?32:28,bo=isT?23:20,sc=isT?1.75:1.95,pose=Math.sin(time*4.5)>=0?1:2,dw=Math.round(rs*sc),dh=Math.round(rs*sc),dx=Math.round(w*0.5-rs*0.5*sc),dy=Math.round(h*0.80-bo*sc+Math.sin(time*4.5)*0.6); c2.drawImage((isT?SPR.lower.tank:SPR.lower.zombie)[idx][pose],dx,dy,dw,dh); c2.drawImage((SPR.upper[zType]||SPR.upper.walker).normal[idx],dx,dy,dw,dh); }
}
DS.art = { drawPortrait, drawTurntable, drawMapPreview, drawZombieShowcase, triggerHitmarker, triggerWaveFanfare };
function draw25DBox(rx,ry,rw,rh,bz,hz,tc,fc,sc) {
  const [sx,syt]=worldToScreen(rx,ry,bz+hz),[,syb]=worldToScreen(rx,ry+rh,bz),[,syft]=worldToScreen(rx,ry+rh,bz+hz);
  const px=Math.round(sx),pyt=Math.round(syt),pw=Math.round(rw),pht=Math.max(1,Math.round(syft-syt)),phf=Math.max(1,Math.round(syb-syft));
  ctx.fillStyle=fc;ctx.fillRect(px,pyt+pht,pw,phf);ctx.fillStyle=tc;ctx.fillRect(px,pyt,pw,pht);ctx.fillStyle='rgba(0,0,0,0.28)';ctx.fillRect(px,pyt+pht-1,pw,1);if(sc){ctx.fillStyle=sc;ctx.fillRect(px+pw-2,pyt,2,pht+phf);}
}
function drawWallBlock(w,dim=1) {
  const bz=w.floor*C.FLOOR_HEIGHT;
  if(w.kind==='bus_burned'){draw25DBox(w.x,w.y,w.w,w.h,bz,w.heightZ,'#5e4532','#332419','#1f1610');const[wx,wy]=worldToScreen(w.x+8,w.y+4,bz+w.heightZ);ctx.fillStyle='#181412';for(let i=0;i<6;i++)ctx.fillRect(Math.round(wx+i*17),Math.round(wy+3),11,6);return;}
  if(w.kind==='heli_wreck'){draw25DBox(w.x,w.y,76,36,bz,18,'#d4dce6','#697485','#424b58');draw25DBox(w.x+76,w.y+12,48,12,bz+4,9,'#b8c3d1','#5c6675','#3c434f');const[hx,hy]=worldToScreen(w.x+36,w.y+18,bz+19);ctx.fillStyle='#d93d43';ctx.fillRect(Math.round(hx)-3,Math.round(hy)-9,6,16);ctx.fillRect(Math.round(hx)-8,Math.round(hy)-4,16,6);ctx.strokeStyle='#1e2228';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(hx-48,hy-14);ctx.lineTo(hx+46,hy+12);ctx.moveTo(hx-20,hy+34);ctx.lineTo(hx+28,hy-30);ctx.stroke();return;}
  if(w.kind==='fence'){const[sx,syT]=worldToScreen(w.x,w.y,bz+w.heightZ),[,syB]=worldToScreen(w.x,w.y+w.h,bz);ctx.fillStyle='rgba(130,145,160,0.55)';ctx.fillRect(Math.round(sx),Math.round(syT),Math.round(w.w),1);ctx.fillRect(Math.round(sx),Math.round(syB)-1,Math.round(w.w),1);for(let xx=0;xx<w.w;xx+=6)ctx.fillRect(Math.round(sx+xx),Math.round(syT),1,Math.max(2,Math.round(syB-syT)));return;}
  if(w.kind==='bush'){const[sx,sy]=worldToScreen(w.x+w.w*0.5,w.y+w.h*0.5,bz),ix=Math.round(sx),iy=Math.round(sy);ctx.fillStyle='#22351b';ctx.fillRect(ix-Math.round(w.w*0.45),iy-7,Math.round(w.w*0.9),8);ctx.fillStyle='#314d26';ctx.fillRect(ix-Math.round(w.w*0.38),iy-9,Math.round(w.w*0.76),7);return;}
  if(w.kind==='apc_wreck'){draw25DBox(w.x,w.y,w.w,w.h,bz,w.heightZ-3,'#4c5844','#2e362a','#1f241c');draw25DBox(w.x+12,w.y+4,24,14,bz+w.heightZ-3,5,'#5b6851','#384132','#262b22');return;}
  if(w.kind==='mil_truck'){draw25DBox(w.x,w.y+2,18,w.h-4,bz,w.heightZ-2,'#4a5743','#2e3528','#1e241b');draw25DBox(w.x+19,w.y,38,w.h,bz,w.heightZ+1,'#635c47','#403b2d','#2b281e');return;}
  if(w.kind==='car_police'){draw25DBox(w.x,w.y,w.w,w.h,bz,w.heightZ,'#2f3b4d','#1c232e','#141922');const[sx,sy]=worldToScreen(w.x+10,w.y+6,bz+w.heightZ);ctx.fillStyle='#d4dde8';ctx.fillRect(Math.round(sx),Math.round(sy),Math.min(20,w.w-14),8);ctx.fillStyle='#4888d4';ctx.fillRect(Math.round(sx)+4,Math.round(sy)+2,3,4);ctx.fillStyle='#d64545';ctx.fillRect(Math.round(sx)+8,Math.round(sy)+2,3,4);}
  else if(w.kind==='car_burned')draw25DBox(w.x,w.y,w.w,w.h,bz,w.heightZ,'#4a352c','#2c1f1a','#1b1412');
  else if(w.kind==='barrier')draw25DBox(w.x,w.y,w.w,w.h,bz,w.heightZ,'#7e8691','#535a64','#40464f');
  else if(w.kind==='sandbag')draw25DBox(w.x,w.y,w.w,w.h,bz,w.heightZ,'#9b8662','#6e5e44','#554834');
  else if(w.kind==='ac_unit')draw25DBox(w.x,w.y,w.w,w.h,bz,w.heightZ,'#788492','#4f5966','#3c444f');
  else if(w.kind==='ledge'||w.kind==='ledge_low')draw25DBox(w.x,w.y,w.w,w.h,bz,w.heightZ,'#747c88','#4d545e','#3a3f48');
  else draw25DBox(w.x,w.y,w.w,w.h,bz,w.heightZ,dim<1?'#575e69':(DS.state.mapId==='bunker'?'#525864':'#6c7482'),dim<1?'#3b4049':(DS.state.mapId==='bunker'?'#343944':'#4a515d'),'#2c313b');
}
function drawShadow(x,y,z,rx,ry) {
  const [sx,sy]=worldToScreen(x,y,z);
  if(DS.settings.gfxMode==='phone'){ctx.fillStyle='rgba(8,10,14,0.38)';ctx.fillRect(Math.round(sx-rx),Math.round(sy-1),Math.round(rx*2),Math.max(2,Math.round(ry)));return;}
  ctx.fillStyle='rgba(8,10,14,0.48)';ctx.beginPath();ctx.ellipse(Math.round(sx),Math.round(sy)+1,rx,ry,0,0,Math.PI*2);ctx.fill();
}
function drawStairs(st) {
  const steps=8, sh=st.h/steps;
  for(let i=0;i<steps;i++)draw25DBox(st.x+2,st.y+i*sh,st.w-4,sh+1,st.floorLow*C.FLOOR_HEIGHT+(1-i/steps)*C.FLOOR_HEIGHT-3,3,'#8892a2','#525a68',null);
  const [mx,my]=worldToScreen(st.x+st.w*0.5,st.y+st.h*0.5,(st.floorLow+0.55)*C.FLOOR_HEIGHT);
  ctx.fillStyle='rgba(242,155,41,0.92)';ctx.fillRect(Math.round(mx)-6,Math.round(my)-1,12,2);ctx.fillRect(Math.round(mx)-3,Math.round(my)-4,6,3);
  if(st.w>=100)drawPixelText(ctx,`▲ ${st.floorHigh+1}F`,Math.round(mx),Math.round(my)+4,'#ffd447');
}
function drawBroodTerritoryMat(n,time) {
  const [cx,cy]=worldToScreen(n.x,n.y,n.floor*C.FLOOR_HEIGHT),grow=Math.min(1,(n.age||1)/0.65),dw=Math.round(256*grow),dh=Math.round(202*grow);
  if(SPR.arachnid.nestMat&&dw>4&&dh>4){ctx.save();ctx.imageSmoothingEnabled=false;ctx.drawImage(SPR.arachnid.nestMat,Math.round(cx-dw*0.5),Math.round(cy-dh*0.5),dw,dh);ctx.restore();}
  for(let b=0;b<5;b++){const ba=time*1.8+b*1.25,bd=(8+(b%3)*10)*grow,bx=Math.round(cx+Math.cos(ba)*bd),by=Math.round(cy+Math.sin(ba)*bd*C.Y_SQUASH),pop=Math.floor((time*4+b*1.3)%4);ctx.fillStyle=pop===0?'#b8ff9e':'#39ff14';ctx.fillRect(bx,by-pop,2,2);}
}
function drawPixelRing(c2,cx,cy,r,col,segs=28){c2.fillStyle=col;for(let i=0;i<segs;i++){const a=(i/segs)*Math.PI*2;c2.fillRect(Math.round(cx+Math.cos(a)*r)-1,Math.round(cy+Math.sin(a)*r*C.Y_SQUASH)-1,2,2);}}
function drawBossTelegraph(z) {
  const [ix,iy]=worldToScreen(z.x,z.y,z.z+2),maxT=Math.max(0.1,z.maxStateTimer||0.9),fr=Math.max(0,Math.min(1,1-(z.stateTimer||0)/maxT));
  if(z.state==='queen_acid_windup'){for(const tg of z.acidTargets||[]){const[tx,ty]=worldToScreen(tg.x,tg.y,z.floor*C.FLOOR_HEIGHT+2),r=tg.r||44;drawPixelRing(ctx,tx,ty,r,'#39ff14',28);drawPixelRing(ctx,tx,ty,Math.max(4,r*fr),'#b8ff9e',20);}}
  else if(z.state==='guardian_slam_windup'){drawPixelRing(ctx,ix,iy,62,'#ff3b30',32);drawPixelRing(ctx,ix,iy,Math.max(5,62*fr),'#39ff14',24);ctx.fillStyle='rgba(57,255,20,0.20)';ctx.fillRect(Math.round(ix-30*fr),Math.round(iy-22*fr),Math.round(60*fr),Math.round(44*fr));}
  else if(z.state==='guardian_charge_windup'){const len=165,dx=z.lungeDirX,dy=z.lungeDirY,px=-dy;for(let d=10;d<=len;d+=6){const[sx,sy]=worldToScreen(z.x+dx*d,z.y+dy*d,z.z+2),[lx,ly]=worldToScreen(z.x+dx*d-px*14,z.y+dy*d-dx*14,z.z+2),[rx,ry]=worldToScreen(z.x+dx*d+px*14,z.y+dy*d+dx*14,z.z+2);ctx.fillStyle='#ff3b30';ctx.fillRect(Math.round(lx),Math.round(ly),2,2);ctx.fillRect(Math.round(rx),Math.round(ry),2,2);if(d<=len*fr){ctx.fillStyle='#39ff14';ctx.fillRect(Math.round(sx)-2,Math.round(sy)-1,4,3);}}}
  else if(z.state==='brute_charge_windup'||z.state==='stalker_dash_windup'||z.state==='leap_windup'){const len=z.state==='leap_windup'?76:135,[tx,ty]=worldToScreen(z.x+z.lungeDirX*len,z.y+z.lungeDirY*len,z.z+2);ctx.save();ctx.strokeStyle='rgba(255,55,55,0.45)';ctx.lineWidth=z.state==='brute_charge_windup'?18:11;ctx.beginPath();ctx.moveTo(ix,iy);ctx.lineTo(tx,ty);ctx.stroke();ctx.strokeStyle='#ff3838';ctx.lineWidth=2;ctx.setLineDash([4,3]);ctx.beginPath();ctx.moveTo(ix,iy);ctx.lineTo(ix+(tx-ix)*fr,iy+(ty-iy)*fr);ctx.stroke();if(z.state==='brute_charge_windup'){ctx.setLineDash([]);ctx.fillStyle=`rgba(255,55,55,${0.18+fr*0.25})`;ctx.beginPath();ctx.ellipse(tx,ty,32*fr,32*fr*C.Y_SQUASH,0,0,Math.PI*2);ctx.fill();}ctx.restore();}
  else if(z.state==='queen_spit_windup'||z.state==='goliath_barrage_windup'){const isQ=z.state==='queen_spit_windup',sp=isQ?0.36:0.30;ctx.save();ctx.fillStyle=isQ?`rgba(112,232,102,${0.16+fr*0.22})`:`rgba(56,210,255,${0.16+fr*0.22})`;ctx.strokeStyle=isQ?'#84ff66':'#38d2ff';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(ix,iy);ctx.arc(ix,iy,145,z.angle-sp,z.angle+sp);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();}
  else if(z.state==='overlord_slam_windup'){ctx.save();ctx.strokeStyle='#ff3838';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(ix,iy,88,88*C.Y_SQUASH,0,0,Math.PI*2);ctx.stroke();ctx.fillStyle=`rgba(255,56,56,${0.18+fr*0.25})`;ctx.beginPath();ctx.ellipse(ix,iy,88*fr,88*fr*C.Y_SQUASH,0,0,Math.PI*2);ctx.fill();ctx.restore();}
  else if(z.state==='archon_laser_windup'){const[tx,ty]=worldToScreen(z.x+z.lungeDirX*260,z.y+z.lungeDirY*260,z.z+4);ctx.save();ctx.strokeStyle=`rgba(217,107,255,${0.32+fr*0.55})`;ctx.lineWidth=3+fr*9;ctx.beginPath();ctx.moveTo(ix,iy);ctx.lineTo(tx,ty);ctx.stroke();ctx.restore();}
}
function renderFloor(f) {
  const al=DS.fx.floorAlphas[f]; if(al<=0.02) return;
  const lp=DS.state.players.find(pl=>pl.id===DS.net.localPlayerId)||DS.state.players[0];
  const ea=(f===1&&lp&&lp.floor===0&&al>0.9&&DS.state.mapId!=='outpost')?0.92:al;
  ctx.save(); if(ea<0.99) ctx.globalAlpha=ea;
  const gCache=DS.map.groundCaches[f];
  if(gCache){if(f===0){ctx.fillStyle=DS.state.mapId==='bunker'?'#13161c':DS.state.mapId==='outpost'?'#2b3d24':'#181c23';ctx.fillRect(0,0,C.VIEW_W,C.VIEW_H);}const[gx,gy]=worldToScreen(0,0,f*C.FLOOR_HEIGHT);ctx.drawImage(gCache,Math.round(gx),Math.round(gy));}
  const S=DS.state;
  for(const d of DS.fx.decals){if(d.floor!==f)continue;const[dx,dy]=worldToScreen(d.x,d.y,d.z);ctx.fillStyle=d.color;ctx.fillRect(Math.round(dx-d.r*0.5),Math.round(dy-d.r*0.3),d.r,Math.max(2,Math.round(d.r*0.6)));}
  for(const n of S.broodNests||[]) if(n.floor===f) drawBroodTerritoryMat(n,S.time);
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
  for(const z of S.zombies) if(z.floor===f&&z.state&&z.state.endsWith('_windup')) drawBossTelegraph(z);
  for(const sw of DS.fx.shockwaves){if(sw.floor!==f)continue;const[wx,wy]=worldToScreen(sw.x,sw.y,sw.z+4);ctx.strokeStyle=sw.color;ctx.globalAlpha=ea*sw.alpha;ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(Math.round(wx),Math.round(wy),sw.r,sw.r*C.Y_SQUASH,0,0,Math.PI*2);ctx.stroke();ctx.globalAlpha=ea;}
  for(const st of DS.map.stairs) if(st.floorLow===f) drawStairs(st);
  for(const fd of footDust){if(fd.floor!==f)continue;const[dx,dy]=worldToScreen(fd.x,fd.y,fd.z);ctx.save();ctx.globalAlpha=ea*Math.max(0,fd.life/fd.maxLife)*0.78;ctx.fillStyle=fd.col;ctx.fillRect(Math.round(dx),Math.round(dy),fd.size,fd.size);ctx.restore();}
  for(const c of DS.fx.casings){if(Math.abs(c.floorZ-f*C.FLOOR_HEIGHT)>2)continue;const[cx,cy]=worldToScreen(c.x,c.y,c.z);ctx.save();ctx.translate(Math.round(cx),Math.round(cy));ctx.rotate(c.rot||0);ctx.fillStyle=c.color||'#d9b45b';ctx.fillRect(-1.5,-0.5,c.kind==='shell'?3:2,c.kind==='energy'?2:1);ctx.restore();}
  for(const mg of DS.fx.magDrops||[]){if(Math.abs(mg.floorZ-f*C.FLOOR_HEIGHT)>2)continue;const[mx,my]=worldToScreen(mg.x,mg.y,mg.z);ctx.save();ctx.translate(Math.round(mx),Math.round(my));ctx.rotate(mg.rot);ctx.fillStyle='#11161d';ctx.fillRect(-2,-3,4,6);ctx.fillStyle=mg.color||'#3c4654';ctx.fillRect(-1,-2,2,4);ctx.restore();}
  for(const af of DS.fx.afterimages||[]){if(af.floor!==f)continue;const[ax,ay]=worldToScreen(af.x,af.y,af.z),fal=Math.max(0,af.life/af.maxLife);ctx.save();ctx.globalAlpha=ea*fal*0.45;drawCustomBossParts(ctx,af.type,ax,ay,af.angle,DS.ZOMBIE_SCALE[af.type]||2.8,S.time,'stalker_dash',1,true,true);ctx.restore();}
  for(const dt of DS.fx.dashTrails||[]){if(dt.floor!==f)continue;const[tx,ty]=worldToScreen(dt.x,dt.y,dt.z),fal=Math.max(0,dt.life/dt.maxLife),cid=DS.CLASSES[dt.classId]?dt.classId:'assault';ctx.save();ctx.globalAlpha=ea*fal*0.46;drawSoldierLower(ctx,cid,tx,ty,dt.angle,0,0);drawSoldierUpper(ctx,cid,tx,ty,dt.angle,false,0,0);ctx.restore();}
  const dl=[];
  for(const n of S.broodNests||[]){if(n.floor!==f)continue;const grow=Math.min(1,(n.age||1)/0.65);for(let m=0;m<16;m++){const ma=(m/16)*Math.PI*2+(n.seed||0)*0.12,md=(104+(m%2)*12)*grow,wx=n.x+Math.cos(ma)*md,wy=n.y+Math.sin(ma)*md;dl.push({sortY:wy,fn:()=>{const[mx,my]=worldToScreen(wx,wy,n.floor*C.FLOOR_HEIGHT),ix=Math.round(mx),iy=Math.round(my),p=1+Math.sin(S.time*4.2+m*1.4)*0.06;drawShadow(wx,wy,n.floor*C.FLOOR_HEIGHT,10,4.5);ctx.save();ctx.translate(ix,iy);ctx.scale(p,2-p);ctx.drawImage(SPR.arachnid.nestMounds[m%2],-19,-27);ctx.restore();if(Math.floor(S.time*3+m)%3===0){ctx.fillStyle='#39ff14';ctx.fillRect(ix-1,iy-12,2,2);}}});}}
  for(const eg of S.broodEggs||[]){if(eg.floor!==f)continue;dl.push({sortY:eg.y,fn:()=>{const[ex,ey]=worldToScreen(eg.x,eg.y,eg.z),ix=Math.round(ex),iy=Math.round(ey);if(eg.kind==='guardian'){const fr=Math.max(0,1-eg.timer/Math.max(0.1,eg.maxTimer)),p=1+Math.sin(S.time*(8+fr*12))*(0.06+fr*0.08);drawShadow(eg.x,eg.y,eg.floor*C.FLOOR_HEIGHT,14,6.5);ctx.save();ctx.translate(ix,iy);ctx.scale(p,2-p*0.98);ctx.drawImage(eg.timer<1.3?SPR.arachnid.guardianPodCrack:SPR.arachnid.guardianPod,-23,-33);ctx.restore();ctx.strokeStyle='#39ff14';ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(ix,iy,16,-Math.PI*0.5,-Math.PI*0.5+fr*Math.PI*2);ctx.stroke();drawPixelText(ctx,`GUARDIAN ${eg.timer.toFixed(1)}S`,ix,iy-25,'#39ff14');}else{drawShadow(eg.x,eg.y,eg.floor*C.FLOOR_HEIGHT,6,3);const fr=eg.phase==='hatch'?Math.max(0,1-eg.timer/Math.max(0.1,eg.maxTimer)):0,sw=eg.phase==='hatch'?(1+fr*0.25+Math.sin(S.time*26)*0.05):1,cr=eg.phase==='hatch'&&eg.timer<0.28;ctx.save();ctx.translate(ix,iy);ctx.scale(sw,sw);ctx.drawImage(cr?SPR.arachnid.broodPodCrack:SPR.arachnid.broodPod,-14,-20);ctx.restore();}}});}
  for(const wr of mechWrecks){if(wr.floor!==f)continue;dl.push({sortY:wr.y,fn:()=>{const[wx,wy]=worldToScreen(wr.x,wr.y,wr.z);drawShadow(wr.x,wr.y,wr.z,21,9);ctx.save();ctx.globalAlpha*=wr.timer<0.75?Math.max(0,wr.timer/0.75):1;if(Math.cos(wr.angle)<0){ctx.translate(Math.round(wx),Math.round(wy));ctx.scale(-1,1);ctx.drawImage(SPR.mech.wreck,-20,-14);}else ctx.drawImage(SPR.mech.wreck,Math.round(wx-20),Math.round(wy-14));ctx.restore();}});}
  for(const w of DS.map.walls[f]||[]) dl.push({sortY:w.y+w.h,fn:()=>drawWallBlock(w,f<(lp?lp.floor:0)?0.8:1)});
  for(const d of S.blastDoors||[]){if(d.floor!==f)continue;dl.push({sortY:d.y+d.h,fn:()=>{if(d.hp>0){draw25DBox(d.x,d.y,d.w,d.h,0,24,d.hitFlash>0?'#ffd4a8':'#738091',d.hitFlash>0?'#fff':'#434d5b','#2b323d');const[dx,dy]=worldToScreen(d.x+d.w*0.5,d.y+d.h*0.5,25);ctx.fillStyle='#111';ctx.fillRect(Math.round(dx)-14,Math.round(dy)-4,28,3);ctx.fillStyle='#f29b29';ctx.fillRect(Math.round(dx)-14,Math.round(dy)-4,Math.max(1,Math.round((d.hp/d.maxHp)*28)),3);}else{const[dx,dy]=worldToScreen(d.x+d.w*0.5,d.y+d.h*0.5,0);ctx.strokeStyle='rgba(242,155,41,0.45)';ctx.strokeRect(Math.round(dx-d.w*0.45),Math.round(dy-d.h*0.4),Math.round(d.w*0.9),Math.max(3,Math.round(d.h*0.6)));drawPixelText(ctx,`$${C.BLAST_DOOR_COST||75} SEAL`,Math.round(dx),Math.round(dy)-4,'#ffe09e');}}});}
  for(const e of S.empTransformers||[]){if(e.floor!==f)continue;dl.push({sortY:e.y,fn:()=>{drawShadow(e.x,e.y,0,9,4.5);draw25DBox(e.x-8,e.y-8,16,16,0,22,e.cooldown<=0?'#38d2ff':'#3a424e',e.cooldown<=0?'#1d5678':'#232830','#111822');const[ex,ey]=worldToScreen(e.x,e.y,24);if(e.cooldown<=0&&Math.floor(S.time*10)%2===0){ctx.fillStyle='#a8f8ff';ctx.fillRect(Math.round(ex)-2,Math.round(ey)-3,4,4);}drawPixelText(ctx,e.cooldown<=0?'EMP READY':`EMP ${Math.ceil(e.cooldown)}S`,Math.round(ex),Math.round(ey)-9,e.cooldown<=0?'#7af7ff':'#8696ab');}});}
  const oc=DS.map.getOverclockPos(S.mapId); if(f===oc.floor) dl.push({sortY:oc.y,fn:()=>{drawShadow(oc.x,oc.y,0,7.5,4);const[ox,oy]=worldToScreen(oc.x,oc.y,0);ctx.drawImage(SPR.overclock,Math.round(ox)-14,Math.round(oy)-20);drawPixelText(ctx,'OVERCLOCK',Math.round(ox),Math.round(oy)-25,'#5ce1ff');}});
  for(const bz of S.braziers) if(bz.floor===f) dl.push({sortY:bz.y,fn:()=>{drawShadow(bz.x,bz.y,0,5,2.8);const[bx,by]=worldToScreen(bz.x,bz.y,0),ix=Math.round(bx),iy=Math.round(by);ctx.drawImage(SPR.brazier,ix-10,iy-14);if(bz.litTimer>0){ctx.fillStyle='#ff8c28';ctx.fillRect(ix-3,iy-16,6,5);ctx.fillStyle='#ffe675';ctx.fillRect(ix-2,Math.round(iy-17+Math.sin(S.time*18+bz.id)*0.7),4,3);}}});
  for(const cd of S.candles) if(cd.floor===f) dl.push({sortY:cd.y,fn:()=>{const[cx,cy]=worldToScreen(cd.x,cd.y,0),ix=Math.round(cx),iy=Math.round(cy);ctx.drawImage(SPR.candle,ix-7,iy-10);if(cd.lit){ctx.fillStyle='#ffaa33';ctx.fillRect(ix-1,iy-11,2,3);}}});
  for(const cn of S.coins) if(cn.floor===f) dl.push({sortY:cn.y,fn:()=>{const[cx,cy]=worldToScreen(cn.x,cn.y,cn.z+1+Math.abs(Math.sin(cn.bob))*2);ctx.drawImage(SPR.coin,Math.round(cx)-6,Math.round(cy)-8);}});
  for(const br of S.barrels) if(!br.dead&&!br.exploded&&br.floor===f) dl.push({sortY:br.y,fn:()=>{drawShadow(br.x,br.y,br.z,4.5,2.6);const[bx,by]=worldToScreen(br.x,br.y,br.z);ctx.drawImage(SPR.barrel,Math.round(bx)-11,Math.round(by)-16);}});
  for(const dc of S.decoys||[]) if(dc.floor===f) dl.push({sortY:dc.y,fn:()=>{const[sx,sy]=worldToScreen(dc.x,dc.y,dc.z),ix=Math.round(sx),iy=Math.round(sy);ctx.save();ctx.globalAlpha=0.65+Math.sin(S.time*16)*0.2;ctx.strokeStyle='#38d2ff';ctx.lineWidth=1;ctx.beginPath();ctx.ellipse(ix,iy+1,10+(S.time*24)%14,6+(S.time*14)%8,0,0,Math.PI*2);ctx.stroke();drawSoldierLower(ctx,'recon',ix,iy,0,0,0);drawSoldierUpper(ctx,'recon',ix,iy,0,false,0,0);ctx.restore();drawPixelText(ctx,`DECOY ${Math.ceil(dc.timer)}S`,ix,iy-30,'#7af7ff');}});
  for(const pk of S.pickups) if(pk.floor===f) dl.push({sortY:pk.y,fn:()=>{const bz=pk.z+2+Math.sin(pk.bob)*1.6;drawShadow(pk.x,pk.y,pk.z,5.5,3);const[sx,sy]=worldToScreen(pk.x,pk.y,bz),ix=Math.round(sx),iy=Math.round(sy);if(pk.type==='supply_chest'){ctx.fillStyle=`rgba(255,212,71,${0.28+Math.sin(S.time*8)*0.12})`;ctx.beginPath();ctx.ellipse(ix,iy-4,14,10,0,0,Math.PI*2);ctx.fill();ctx.strokeStyle='rgba(255,212,71,0.55)';ctx.lineWidth=1;ctx.beginPath();ctx.ellipse(ix,iy,28,28*C.Y_SQUASH,0,0,Math.PI*2);ctx.stroke();if(pk.captureProg>0){ctx.strokeStyle='#34c768';ctx.lineWidth=2;ctx.beginPath();ctx.arc(ix,iy,28,-Math.PI*0.5,-Math.PI*0.5+pk.captureProg*Math.PI*2);ctx.stroke();}ctx.drawImage(SPR.goldChest,ix-11,iy-15);drawPixelText(ctx,pk.captureProg>0?`${Math.round(pk.captureProg*100)}%`:'MYSTERY CHEST',ix,iy-24,'#ffd447');}else if(pk.type==='weapon_crate'){if(pk.ttl<10&&Math.floor(pk.ttl*6)%2===0)return;ctx.fillStyle='rgba(72,201,255,0.24)';ctx.fillRect(ix-10,iy-14,20,14);ctx.drawImage(SPR.crate,ix-10,iy-14);if(DS.getWeaponSprite)ctx.drawImage(DS.getWeaponSprite(pk.weaponKey),ix-14,iy-24,28,14);drawPixelText(ctx,DS.WEAPONS[pk.weaponKey].short,ix,iy-31,'#9ef5ff');}else if(pk.type==='medkit'){ctx.fillStyle='#e8eef5';ctx.fillRect(ix-4,iy-5,8,5);ctx.fillStyle='#d93d43';ctx.fillRect(ix-1,iy-4,2,3);ctx.fillRect(ix-2,iy-3,4,1);}else if(pk.type==='candle')ctx.drawImage(SPR.candle,ix-7,iy-10);}});
  for(const ms of S.medStations) if(ms.floor===f) dl.push({sortY:ms.y,fn:()=>{const[mx,my]=worldToScreen(ms.x,ms.y,ms.z);ctx.drawImage(SPR.medStation,Math.round(mx)-12,Math.round(my)-16);}});
  for(const t of S.turrets) if(t.floor===f) dl.push({sortY:t.y,fn:()=>{
    const[sx,sy]=worldToScreen(t.x,t.y,t.z),ix=Math.round(sx),iy=Math.round(sy);
    if(t.kind==='mech'){const sm=mechSummons.find(m=>m.id===t.id),dOff=sm?-Math.max(0,(sm.timer/sm.maxTimer)-0.15)*32:0,tr=animTrack.get('mech_'+t.id),vA=tr?tr.visualAngle:(t.angle||0),mA=tr?tr.moveAngle:vA,wP=tr?tr.walkPhase:(t.stridePhase||0),mv=Math.hypot(t.vx||0,t.vy||0)>3,sO=(t.siloOpenTimer||0)>0||(tr?(tr.specialAnimTimer>0||tr.strikeAnimTimer>0):false);drawShadow(t.x,t.y,t.z,22,9.5);drawArticulatedMech(ctx,ix,iy,vA,mA,wP,mv,tr?tr.armRecoilL:(t.recoilL||0),tr?tr.armRecoilR:(t.recoilR||0),tr?tr.flashL:0,tr?tr.flashR:0,sO,1,t.hitFlash>0,dOff);const bw=38,bY=Math.round(iy-61+dOff);ctx.fillStyle='#111';ctx.fillRect(ix-bw*0.5,bY,bw,4);ctx.fillStyle='#3ca4ff';ctx.fillRect(ix-bw*0.5,bY,Math.max(0,Math.round(((t.armor||0)/Math.max(1,t.maxArmor||1))*bw)),2);ctx.fillStyle='#34c768';ctx.fillRect(ix-bw*0.5,bY+2,Math.max(1,Math.round((t.hp/Math.max(1,t.maxHp))*bw)),2);drawPixelText(ctx,'TITAN MECH',ix,bY-7,'#f1c40f');}
    else if(t.kind==='mk2'){drawShadow(t.x,t.y,t.z,6,3.2);ctx.drawImage(SPR.turretBase,ix-12,iy-17);ctx.drawImage(SPR.turretMk2Head[angleToIdx(t.angle)],ix-13,iy-18);ctx.fillStyle='#111';ctx.fillRect(ix-7,iy-19,14,2);ctx.fillStyle='#5ce1ff';ctx.fillRect(ix-7,iy-19,Math.max(1,Math.round((t.hp/Math.max(1,t.maxHp))*14)),2);drawPixelText(ctx,'MK. II',ix,iy-25,'#9ef5ff');}
    else{drawShadow(t.x,t.y,t.z,5.5,3);ctx.drawImage(SPR.turretBase,ix-12,iy-17);ctx.drawImage(SPR.turretHead[angleToIdx(t.angle)],ix-12,iy-17);ctx.fillStyle='#111';ctx.fillRect(ix-6,iy-18,12,2);ctx.fillStyle='#34c768';ctx.fillRect(ix-6,iy-18,Math.max(1,Math.round((t.hp/Math.max(1,t.maxHp))*12)),2);}
  }});
  for(const g of S.grenades) if(g.floor===f) dl.push({sortY:g.y,fn:()=>{drawShadow(g.x,g.y,f*C.FLOOR_HEIGHT,3,2);const[gx,gy]=worldToScreen(g.x,g.y,g.z),ix=Math.round(gx),iy=Math.round(gy);ctx.fillStyle='#4e5d43';ctx.fillRect(ix-2,iy-3,4,4);ctx.fillStyle=Math.floor(g.fuse*12)%2?'#ff4444':'#ffe066';ctx.fillRect(ix-1,iy-4,2,1);}});
  for(const z of S.zombies) if(z.floor===f) dl.push({sortY:z.y,fn:()=>{
    const[sx,sy]=worldToScreen(z.x,z.y,z.z),ix=Math.round(sx),iy=Math.round(sy);
    if(z.type==='boss_queen'){drawShadow(z.x,z.y,z.z,30,13);const p=1+Math.sin(S.time*6)*0.10;ctx.strokeStyle=z.queenPhase===2?'rgba(57,255,20,0.85)':'rgba(255,52,52,0.78)';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(ix,iy+1,32*p,13.5*p,0,0,Math.PI*2);ctx.stroke();const fr=Math.max(0,Math.min(1,1-(z.stateTimer||0)/Math.max(0.1,z.maxStateTimer||0.85)));drawSpitterQueen(ctx,ix,iy,z.upperAngle,z.stridePhase,S.time+z.id*0.2,z.state,fr,z.hitFlash>0,z.queenPhase===2,1.35);if(z.stunTimer>0){ctx.strokeStyle='#7af7ff';ctx.lineWidth=1.5;ctx.beginPath();ctx.ellipse(ix,iy-36,15,6,0,0,Math.PI*2);ctx.stroke();}return;}
    if(z.type==='brood_guardian'){const gS=(z.customScale||1.85)/1.85;drawShadow(z.x,z.y,z.z,15*gS,7*gS);drawPixelRing(ctx,ix,iy+1,(17+Math.sin(S.time*5)*1.5)*gS,(z.guardianGen||0)>0?'#ffb224':'#39ff14',18);const fr=Math.max(0,Math.min(1,1-(z.stateTimer||0)/Math.max(0.1,z.maxStateTimer||0.7)));drawBroodGuardian(ctx,ix,iy,z.upperAngle,z.stridePhase,gS,S.time+z.id*0.2,z.state,fr,z.hitFlash>0,z.guardianGen||0);if(z.stunTimer>0){ctx.strokeStyle='#7af7ff';ctx.lineWidth=1;ctx.beginPath();ctx.ellipse(ix,iy-Math.round(22*gS),9*gS,4*gS,0,0,Math.PI*2);ctx.stroke();}const bw=Math.round(26*gS),bY=Math.round(iy-28*gS);ctx.fillStyle='#111';ctx.fillRect(ix-bw*0.5,bY,bw,3);ctx.fillStyle=(z.guardianGen||0)>0?'#ffb224':'#39ff14';ctx.fillRect(ix-bw*0.5,bY,Math.max(1,Math.round((z.hp/Math.max(1,z.maxHp))*bw)),3);drawPixelText(ctx,`GUARDIAN${(z.guardianGen||0)>0?` +${z.guardianGen*25}%`:''}`,ix,bY-7,(z.guardianGen||0)>0?'#ffb224':'#39ff14');return;}
    if(z.type==='acid_spiderling'){drawShadow(z.x,z.y,z.z,5.5,2.8);drawSpiderling(ctx,ix,iy,z.upperAngle,z.stridePhase,Math.hypot(z.vx,z.vy)>4,z.hitFlash>0);if(z.stunTimer>0){ctx.strokeStyle='#7af7ff';ctx.lineWidth=1;ctx.beginPath();ctx.ellipse(ix,iy-9,5,2.5,0,0,Math.PI*2);ctx.stroke();}return;}
    const isTB=z.type.startsWith('boss_'),isM=z.type.startsWith('mini_'),isB=isTB||isM,isT=z.type==='tank',sc=DS.ZOMBIE_SCALE[z.type]||1;
    drawShadow(z.x,z.y,z.z,5.5*sc,3*sc);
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
      drawShadow(pa.rx,pa.ry,pa.rz,cid==='heavy'?6.8:5.5,cid==='heavy'?3.4:3);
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
  for(const sm of DS.fx.smokeTrails||[]){const[sx,sy]=worldToScreen(sm.x,sm.y,sm.z);ctx.save();ctx.globalAlpha=Math.max(0,sm.life/sm.maxLife)*0.72;ctx.fillStyle=sm.col;ctx.fillRect(Math.round(sx)-1,Math.round(sy)-1,3,3);ctx.restore();}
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
  for(const mf of DS.fx.muzzleFlashes){if(mf.floor!==f)continue;const[fx,fy]=worldToScreen(mf.x,mf.y,mf.z);ctx.fillStyle=mf.color;ctx.fillRect(Math.round(fx)-2,Math.round(fy)-2,4,4);ctx.fillStyle='#fff';ctx.fillRect(Math.round(fx)-1,Math.round(fy)-1,2,2);}
  for(const ex of DS.fx.explosions){if(ex.floor!==f)continue;const[xx,xy]=worldToScreen(ex.x,ex.y,ex.z+4),fr=ex.life/ex.maxLife;ctx.fillStyle=`rgba(255,130,40,${fr*0.65})`;ctx.beginPath();ctx.ellipse(Math.round(xx),Math.round(xy),ex.r,ex.r*C.Y_SQUASH,0,0,Math.PI*2);ctx.fill();ctx.strokeStyle=`rgba(255,240,150,${fr})`;ctx.lineWidth=2;ctx.stroke();}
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
  const push=(wx,wy,wz,col,bT,lT,pr,sk=false)=>{const[mx,my]=worldToScreen(wx,wy,wz);if(mx>=10&&mx<=C.VIEW_W-10&&my>=14&&my<=C.VIEW_H-14)return;const a=Math.atan2(my-C.VIEW_H*0.5,mx-C.VIEW_W*0.5),dx=Math.cos(a),dy=Math.sin(a),tX=Math.abs(dx)>0.001?((dx>0?EXX:EMX)-C.VIEW_W*0.5)/dx:99999,tY=Math.abs(dy)>0.001?((dy>0?EXY:EMY)-C.VIEW_H*0.5)/dy:99999,t=Math.min(tX,tY),ex=Math.max(EMX,Math.min(EXX,C.VIEW_W*0.5+dx*t)),ey=Math.max(EMY,Math.min(EXY,C.VIEW_H*0.5+dy*t));badges.push({ex,ey,s:pointToPerimeter(ex,ey),ang:a,color:col,badgeText:bT,labelText:`${lT}${Math.max(1,Math.round(Math.hypot(wx-lP.x,wy-lP.y)/14))}M`,prio:pr,isSkull:sk});};
  if(S.players.length>1)for(const m of S.players){if(m.id===lP.id||m.dead)continue;const pd=m.downed&&(Math.floor(S.time*6)%2===0);push(m.x,m.y,m.z+8,m.reconnecting?'#f29b29':m.downed?(pd?'#ff3838':'#ff8c8c'):'#34c768',m.name.slice(0,7),m.downed?'+REV ':'',m.downed?0:4);}
  for(const n of S.broodNests||[])push(n.x,n.y,n.floor*C.FLOOR_HEIGHT,Math.floor(S.time*5)%2===0?'#39ff14':'#ff3b30','NEST',`${n.floor+1}F `,1,true);
  for(const pk of S.pickups)if(pk.type==='supply_chest')push(pk.x,pk.y,pk.z,'#ffd447','CHEST',`${pk.floor+1}F `,1);
  if(S.waveState==='active'&&S.zombiesToSpawn===0&&S.zombies.length>0&&S.zombies.length<=3)for(const z of S.zombies)push(z.x,z.y,z.z,'#ff4d4d','ZOMBIE',`${z.floor+1}F `,2);
  const sl=DS.sim.getActiveSlot(lP);if(sl&&!DS.WEAPONS[sl.key].mythic&&(sl.tier||0)<3){const nx=DS.OVERCLOCK_TIERS[(sl.tier||0)+1];if(nx&&lP.coins>=nx.cost){const oc=DS.map.getOverclockPos(S.mapId);push(oc.x,oc.y,oc.floor*C.FLOOR_HEIGHT,'#38d2ff','OC RDY',`${oc.floor+1}F `,3);}}
  if(!badges.length) return; badges.sort((a,b)=>(a.prio-b.prio)||(a.s-b.s));
  for(let it=0;it<8;it++){let mv=false;for(let i=0;i<badges.length;i++)for(let j=i+1;j<badges.length;j++){const a=badges[i],b=badges[j],d=Math.hypot(a.ex-b.ex,a.ey-b.ey);if(d<42){let ds=b.s-a.s;if(ds>EP*0.5)ds-=EP;if(ds<-EP*0.5)ds+=EP;const dir=ds>=0?1:-1,pu=(42-d)*0.55+1.5;a.s=((a.s-dir*pu)%EP+EP)%EP;b.s=((b.s+dir*pu)%EP+EP)%EP;const pa=perimeterToPoint(a.s),pb=perimeterToPoint(b.s);a.ex=pa[0];a.ey=pa[1];b.ex=pb[0];b.ey=pb[1];mv=true;}}if(!mv)break;}
  for(const bg of badges){const ix=Math.round(bg.ex),iy=Math.round(bg.ey);ctx.save();ctx.translate(ix,iy);ctx.rotate(bg.ang);ctx.fillStyle=bg.color;ctx.beginPath();ctx.moveTo(11,0);ctx.lineTo(5,-3.5);ctx.lineTo(5,3.5);ctx.closePath();ctx.fill();ctx.restore();if(bg.isSkull){ctx.fillStyle='#0f131a';ctx.fillRect(ix-3,iy-15,7,6);ctx.fillStyle=bg.color;ctx.fillRect(ix-2,iy-14,5,4);ctx.fillStyle='#0f131a';ctx.fillRect(ix-1,iy-13,1,1);ctx.fillRect(ix+1,iy-13,1,1);}drawPixelText(ctx,bg.badgeText,ix,iy-8,bg.color,'rgba(8,10,15,0.88)');drawPixelText(ctx,bg.labelText,ix,iy+2,'#fff','rgba(8,10,15,0.82)');}
}
function renderRadar() {
  let p=DS.state.players.find(pl=>pl.id===DS.net.localPlayerId)||DS.state.players[0];if(p&&p.dead)p=DS.state.players.find(pl=>!pl.dead&&!pl.downed)||DS.state.players.find(pl=>!pl.dead)||p;if(!p)return;
  const w=96,c=48,sc=DS.state.mapId==='city'?0.14:0.22;radarCtx.clearRect(0,0,w,w);radarCtx.save();radarCtx.beginPath();radarCtx.arc(c,c,c-2,0,Math.PI*2);radarCtx.clip();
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
  for(let f=0;f<3;f++) renderFloor(f);
  for(const bm of DS.fx.beams){const[x1,y1]=worldToScreen(bm.x1,bm.y1,bm.z1),[x2,y2]=worldToScreen(bm.x2,bm.y2,bm.z2);ctx.save();ctx.globalAlpha=bm.life/bm.maxLife;ctx.strokeStyle=bm.color;ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();ctx.strokeStyle='#fff';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();ctx.restore();}
  for(const pt of DS.fx.particles){if(!pt.active)continue;const[px,py]=worldToScreen(pt.x,pt.y,pt.z);ctx.fillStyle=pt.color;ctx.fillRect(Math.round(px),Math.round(py),pt.size,pt.size);}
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
buildCaches();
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