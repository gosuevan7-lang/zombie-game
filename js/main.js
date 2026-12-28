(() => {
  'use strict';

  const DS = window.DS;
  const C = DS.CONST;

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d', { alpha:false });
  ctx.imageSmoothingEnabled = false;

  const lightCanvas = document.createElement('canvas');
  lightCanvas.width = C.VIEW_W; lightCanvas.height = C.VIEW_H;
  const lightCtx = lightCanvas.getContext('2d');

  const radarCanvas = document.getElementById('radarCanvas');
  const radarCtx = radarCanvas.getContext('2d');

  // Compatibility stub preserving DS.Sprites API contract with zero external PNG loading
  DS.Sprites = {
    imgs: Object.create(null),
    paths: Object.create(null),
    map: Object.create(null),
    get: () => null,
    isSheet: () => false,
    isReady: () => false
  };

  // Visual animation state maps (kept purely client-side inside main.js)
  const animTrack = new Map();
  const seenMechs = new Map();
  const mechSummons = [];
  const mechWrecks = [];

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
  function drawPixelText(c2, text, cx, y, col = '#fff', bg = 'rgba(8,10,15,0.78)') {
    const str = String(text || '').toUpperCase();
    if (!str.length) return;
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

  let hitmarkerTimer = 0, hitmarkerKill = false;
  let lastTrackedKills = 0, lastTrackedDmg = 0, lastTrackedWave = 1, lastWasRunning = false;
  let fanfareHideTimer = null;

  function triggerHitmarker(isKill = false) {
    hitmarkerTimer = isKill ? 0.24 : 0.12;
    hitmarkerKill = (hitmarkerKill && hitmarkerTimer > 0.08) ? true : !!isKill;
  }

  function triggerWaveFanfare(clearedWave) {
    const el = document.getElementById('wave-fanfare');
    const title = document.getElementById('fanfare-title');
    if (title) title.textContent = `WAVE ${String(clearedWave).padStart(2, '0')} CLEARED!`;
    if (el) {
      el.classList.remove('hidden'); el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
      clearTimeout(fanfareHideTimer);
      fanfareHideTimer = setTimeout(() => el.classList.add('hidden'), 2050);
    }
    if (DS.audio) { DS.audio.play('perk_buy', false); setTimeout(() => DS.audio.play('overclock', false), 140); }
  }

  const wrapAngleDiff = (a, b) => ((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;

  function getAnimTracker(key, initX, initY, initAngle) {
    let tr = animTrack.get(key);
    if (!tr) {
      tr = {
        visualAngle: initAngle, moveAngle: initAngle, walkPhase: 0, lastStepIdx: 0,
        armRecoilL: 0, armRecoilR: 0, flashL: 0, flashR: 0,
        prevRecoilL: 0, prevRecoilR: 0, prevFireTimer: 0, fireAlt: 0,
        strikeAnimTimer: 0, specialAnimTimer: 0, prevMicroCd: 0, prevMissileCd: 0,
        lastX: initX, lastY: initY, lastPivotDust: 0, lastCasing: 0
      };
      animTrack.set(key, tr);
    }
    return tr;
  }

  function updateVisualFXLists(dt) {
    const S = DS.state;
    const activeMechIds = new Set();

    for (const t of S.turrets) {
      if (t.kind !== 'mech') continue;
      activeMechIds.add(t.id);
      if (!seenMechs.has(t.id)) {
        mechSummons.push({ id:t.id, x:t.x, y:t.y, z:t.z, floor:t.floor, timer:0.85, maxTimer:0.85, angle:t.angle || 0 });
        if (DS.sim && DS.sim.spawnBurst) DS.sim.spawnBurst(t.x, t.y, t.z + 10, '#38d2ff', 14, 65);
        DS.fx.shake = Math.max(DS.fx.shake, 3.8);
      }

      const tr = getAnimTracker('mech_' + t.id, t.x, t.y, t.angle || 0);
      const diff = wrapAngleDiff(tr.visualAngle, t.angle || 0);
      tr.visualAngle += diff * Math.min(1, dt * 10);
      const angVel = Math.max(-10, Math.min(10, diff / Math.max(0.001, dt)));

      const dx = t.x - tr.lastX, dy = t.y - tr.lastY, dStep = Math.hypot(dx, dy);
      tr.lastX = t.x; tr.lastY = t.y;
      const vx = t.vx !== undefined ? t.vx : (dx / Math.max(0.001, dt));
      const vy = t.vy !== undefined ? t.vy : (dy / Math.max(0.001, dt));
      const spd = Math.hypot(vx, vy);

      if (spd > 3 || dStep > 0.04) {
        const moveVecAngle = Math.atan2(spd > 3 ? vy : dy, spd > 3 ? vx : dx);
        const fwdDot = Math.cos(tr.visualAngle) * Math.cos(moveVecAngle) + Math.sin(tr.visualAngle) * Math.sin(moveVecAngle);
        const backpedaling = fwdDot < -0.25;
        const targetLegAngle = backpedaling ? (moveVecAngle + Math.PI) : moveVecAngle;
        tr.moveAngle += wrapAngleDiff(tr.moveAngle, targetLegAngle) * Math.min(1, dt * 9.5);

        const stepDelta = Math.max(dStep, spd * dt * 0.55) * 0.24;
        tr.walkPhase += backpedaling ? -stepDelta : stepDelta;

        const stepIdx = Math.floor(tr.walkPhase / Math.PI);
        if (stepIdx !== tr.lastStepIdx) {
          tr.lastStepIdx = stepIdx;
          const side = (stepIdx % 2 === 0) ? -1 : 1;
          const px = -Math.sin(tr.moveAngle) * 6.5 * side, py = Math.cos(tr.moveAngle) * 6.5 * side;
          if (DS.sim && DS.sim.spawnBurst) DS.sim.spawnBurst(t.x + px, t.y + py, t.z, '#95a0af', 3, 24);
        }
      } else {
        tr.moveAngle += wrapAngleDiff(tr.moveAngle, tr.visualAngle) * Math.min(1, dt * 2.2);
        if (Math.abs(angVel) > 2.8 && S.time - tr.lastPivotDust > 0.20) {
          tr.lastPivotDust = S.time;
          if (DS.sim && DS.sim.spawnBurst) DS.sim.spawnBurst(t.x, t.y, t.z, '#9aa6b5', 2, 22);
        }
      }

      const curRL = t.recoilL || 0, curRR = t.recoilR || 0;
      let firedLeft = curRL > tr.prevRecoilL + 0.45;
      let firedRight = curRR > tr.prevRecoilR + 0.45;
      if (!firedLeft && !firedRight && (t.fireTimer || 0) > tr.prevFireTimer + 0.04) {
        tr.fireAlt = 1 - tr.fireAlt;
        if (tr.fireAlt === 0) firedLeft = true; else firedRight = true;
      }

      const spawnMechCasing = sideSign => {
        if (S.time - tr.lastCasing < 0.08 || DS.fx.casings.length >= 54 || DS.settings.gfxMode === 'phone') return;
        tr.lastCasing = S.time;
        const perpX = -Math.sin(tr.visualAngle), perpY = Math.cos(tr.visualAngle);
        const ejAng = tr.visualAngle + sideSign * Math.PI * 0.56;
        DS.fx.casings.push({
          x: t.x + perpX * (13 * sideSign), y: t.y + perpY * (13 * sideSign), z: t.z + 18,
          floorZ: t.floor * C.FLOOR_HEIGHT,
          vx: Math.cos(ejAng) * (34 + Math.random() * 18), vy: Math.sin(ejAng) * (24 + Math.random() * 14), vz: 42,
          rot: 0, vrot: 18, color: '#ffd447', kind: 'brass', life: 1.25
        });
      };

      if (firedLeft) { tr.armRecoilL = 3.8; tr.flashL = 0.075; spawnMechCasing(-1); }
      if (firedRight) { tr.armRecoilR = 3.8; tr.flashR = 0.075; spawnMechCasing(1); }
      tr.armRecoilL = Math.max(curRL * 0.85, Math.max(0, tr.armRecoilL - dt * 22));
      tr.armRecoilR = Math.max(curRR * 0.85, Math.max(0, tr.armRecoilR - dt * 22));
      tr.flashL = Math.max(0, tr.flashL - dt);
      tr.flashR = Math.max(0, tr.flashR - dt);
      tr.prevRecoilL = curRL; tr.prevRecoilR = curRR; tr.prevFireTimer = t.fireTimer || 0;

      if ((t.microCd || 0) > tr.prevMicroCd + 1.0) tr.strikeAnimTimer = 0.65;
      if ((t.siloOpenTimer || 0) > 0.1 || (t.missileCd || 0) > tr.prevMissileCd + 1.0) tr.specialAnimTimer = 0.85;
      tr.prevMicroCd = t.microCd || 0; tr.prevMissileCd = t.missileCd || 0;
      if (tr.strikeAnimTimer > 0) tr.strikeAnimTimer = Math.max(0, tr.strikeAnimTimer - dt);
      if (tr.specialAnimTimer > 0) tr.specialAnimTimer = Math.max(0, tr.specialAnimTimer - dt);

      seenMechs.set(t.id, { x:t.x, y:t.y, z:t.z, floor:t.floor, angle:tr.visualAngle });
    }

    for (const [id, info] of seenMechs.entries()) {
      if (!activeMechIds.has(id)) {
        seenMechs.delete(id);
        animTrack.delete('mech_' + id);
        DS.fx.shake = Math.max(DS.fx.shake, 5.2);
        if (DS.audio) DS.audio.play('explosion', false);
        if (DS.sim && DS.sim.handleFx) DS.sim.handleFx({ k:'explosion', x:info.x, y:info.y, z:info.z + 8, f:info.floor, maxR:76, shk:5.0 });
        mechWrecks.push({ x:info.x, y:info.y, z:info.z, floor:info.floor, angle:info.angle, timer:2.5, maxTimer:2.5, nextSmoke:0.08, nextBurst:0.22 });
      }
    }

    for (let i = mechSummons.length - 1; i >= 0; i--) {
      mechSummons[i].timer -= dt;
      if (mechSummons[i].timer <= 0) mechSummons.splice(i, 1);
    }

    for (let i = mechWrecks.length - 1; i >= 0; i--) {
      const wr = mechWrecks[i];
      wr.timer -= dt; wr.nextSmoke -= dt;
      if (wr.nextSmoke <= 0) {
        wr.nextSmoke = 0.13;
        if (DS.fx.smokeTrails.length < 100) {
          DS.fx.smokeTrails.push({
            x: wr.x + (Math.random() - 0.5) * 18, y: wr.y + (Math.random() - 0.5) * 9, z: wr.z + 14 + Math.random() * 10,
            floor: wr.floor, col: Math.random() < 0.32 ? 'rgba(255,140,40,0.85)' : 'rgba(65,72,82,0.78)', life: 0.65, maxLife: 0.65
          });
        }
      }
      if (wr.timer > 1.2) {
        wr.nextBurst -= dt;
        if (wr.nextBurst <= 0) {
          wr.nextBurst = 0.36;
          if (DS.sim && DS.sim.spawnBurst) DS.sim.spawnBurst(wr.x + (Math.random() - 0.5) * 24, wr.y + (Math.random() - 0.5) * 12, wr.z + 10, Math.random() < 0.5 ? '#ff9838' : '#38d2ff', 8, 50);
          if (DS.audio) DS.audio.play('Bang 2', false);
        }
      }
      if (wr.timer <= 0) mechWrecks.splice(i, 1);
    }
  }

  function drawMechSummonFX(sm) {
    const [ix, iy] = worldToScreen(sm.x, sm.y, sm.z);
    const fr = 1 - sm.timer / sm.maxTimer;
    if (fr < 0.65) {
      const ba = (1 - fr / 0.65) * 0.65;
      const bg = ctx.createLinearGradient(ix - 20, 0, ix + 20, 0);
      bg.addColorStop(0, 'rgba(56,210,255,0)'); bg.addColorStop(0.5, `rgba(180,245,255,${ba})`); bg.addColorStop(1, 'rgba(56,210,255,0)');
      ctx.fillStyle = bg; ctx.fillRect(Math.round(ix - 22), 0, 44, Math.round(iy + 4));
    }
    for (let k = 0; k < 5; k++) {
      const a = DS.state.time * 16 + (k * Math.PI * 2) / 5, rad = (1 - fr) * 34 + 7;
      const ox = ix + Math.cos(a) * rad, oy = iy - 18 + Math.sin(a) * rad * 0.65;
      const tx = ix + (Math.random() - 0.5) * 16, ty = iy - 10 - Math.random() * 20;
      ctx.strokeStyle = k % 2 === 0 ? '#38d2ff' : '#ffd447'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo((ox + tx) * 0.5 + (Math.random() - 0.5) * 8, (oy + ty) * 0.5 + (Math.random() - 0.5) * 8); ctx.lineTo(tx, ty); ctx.stroke();
    }
    const rr = 10 + fr * 48;
    ctx.strokeStyle = `rgba(255,212,71,${(1 - fr) * 0.9})`; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.ellipse(Math.round(ix), Math.round(iy), rr, rr * C.Y_SQUASH, 0, 0, Math.PI * 2); ctx.stroke();
  }

  // ===== 2.5D SOLID PIXEL-ART SPRITE STACKER (36 cached angles, 1:1 pixel density) =====
  const SPR = {
    lower:{ soldier:[], zombie:[], tank:[], boss:[] },
    upper:{
      assault:{ default:[], alt:[] }, medic:{ default:[], alt:[] }, heavy:{ default:[], alt:[] }, recon:{ default:[], alt:[] },
      walker:{ normal:[], flash:[] }, walker_kevlar:{ normal:[], flash:[] },
      runner:{ normal:[], flash:[] }, runner_kevlar:{ normal:[], flash:[] },
      spitter:{ normal:[], flash:[] }, tank:{ normal:[], flash:[] },
      phalanx:{ normal:[], flash:[] }, breacher:{ normal:[], flash:[] },
      commander:{ normal:[], flash:[] }, leaper:{ normal:[], flash:[] }, spawner:{ normal:[], flash:[] },
      mini_juggernaut:{ normal:[], flash:[] }, mini_weaver:{ normal:[], flash:[] },
      boss_brute:{ normal:[], flash:[] }, boss_queen:{ normal:[], flash:[] },
      boss_stalker:{ normal:[], flash:[] }, boss_overlord:{ normal:[], flash:[] },
      boss_goliath:{ normal:[], flash:[] }, boss_archon:{ normal:[], flash:[] }
    },
    mech:{
      leg:[], legFlash:[], pelvis:[], pelvisFlash:[], torso:[], torsoFlash:[],
      armL:[], armLFlash:[], armR:[], armRFlash:[],
      siloClosed:[], siloClosedFlash:[], siloOpen:[], siloOpenFlash:[], wreck:[]
    },
    turretBase:null, turretHead:[], turretMk2Head:[],
    medStation:null, barrel:null, crate:null, goldChest:null, overclock:null, brazier:null, candle:null, coin:null
  };

  const PAL = {
    K:[24,27,34], G:[66,74,86], L:[115,126,142], S:[220,175,140], W:[232,238,246], M:[195,150,75],
    O1:[58,76,52], O2:[78,102,68], O3:[98,124,84],
    H1:[48,56,70], H2:[68,80,98], H3:[94,110,134], Y:[226,170,62],
    C1:[112,122,136], C2:[164,174,188], R:[206,52,58], V:[84,198,245],
    N1:[46,64,78], N2:[66,94,114], N3:[92,132,158],
    Z1:[88,112,86], Z2:[114,142,108], Z3:[138,168,130], ZC:[66,78,96], ZD:[92,68,58], ZB:[152,42,46],
    RN:[138,86,82], SP:[76,196,88], SG:[134,245,110],
    T1:[76,54,62], T2:[108,74,82], T3:[136,98,104], TB:[186,174,154], TE:[242,68,68],
    B1:[56,26,36], B2:[98,38,52], B3:[148,54,68], BG:[255,160,52],
    Q1:[42,92,54], Q2:[78,168,76], Q3:[148,248,102],
    S1:[34,28,48], S2:[64,48,88], S3:[116,74,138],
    P1:[92,42,132], P2:[148,74,210], P3:[204,130,255],
    E:[54,218,118], BR:[198,44,44], BY:[228,176,48], GL:[255,216,75],
    MK1:[38,54,72], MK2:[64,92,122], MKG:[88,230,255],
    M0:[27,34,44], M1:[42,52,66], M2:[59,71,86], M3:[100,118,140], M4:[142,161,184],
    MV:[255,170,34], MH:[255,240,153], MR:[224,56,56], MC:[56,210,255], MB:[217,164,56], MK:[13,16,23]
  };
  const bv = (defs, cm) => defs.map(d => ({ w:d[0].length, h:d.length, grid:d.map(r => [...r].map(c => c === '.' ? null : (cm[c] || c))) }));

  function stackSprite(layers, ang, opts = {}) {
    const sz = opts.canvasSize || 28, zs = opts.zStart || 0, sh = 0.6, sub = 2, wf = !!opts.whiteFlash;
    const c = document.createElement('canvas'); c.width = sz; c.height = sz;
    const c2 = c.getContext('2d'), img = c2.createImageData(sz, sz), data = img.data;
    const cos = Math.cos(ang), sin = Math.sin(ang), cx = sz * 0.5, by = opts.baseY !== undefined ? opts.baseY : sz * 0.72;
    const cb = new Uint8ClampedArray(sz * sz * 4), norm = opts.totalNormSteps || layers.length * sub;
    const ol = opts.outline || [16, 19, 26, 225], noShade = opts.unshadedKeys || null;
    for (let li = 0; li < layers.length; li++) {
      const L = layers[li], hw = L.w * 0.5, hh = L.h * 0.5;
      for (let s = 0; s < sub; s++) {
        const si = li * sub + s, zOff = (zs + si) * sh, shade = 0.78 + ((zs + si) / Math.max(1, norm)) * 0.30;
        for (let py = 0; py < sz; py++) {
          const dy = (py - (by - zOff)) / 0.72;
          for (let px = 0; px < sz; px++) {
            const dx = px - cx, ix = Math.floor(dx * cos + dy * sin + hw), iy = Math.floor(-dx * sin + dy * cos + hh);
            if (ix < 0 || ix >= L.w || iy < 0 || iy >= L.h) continue;
            const pk = L.grid[iy][ix]; if (!pk) continue; const rgb = PAL[pk]; if (!rgb) continue;
            const idx = (py * sz + px) * 4;
            if (wf) { cb[idx]=255; cb[idx+1]=250; cb[idx+2]=240; cb[idx+3]=255; }
            else if (noShade && noShade.has(pk)) { cb[idx]=rgb[0]; cb[idx+1]=rgb[1]; cb[idx+2]=rgb[2]; cb[idx+3]=255; }
            else { const b = (dx < 0 ? 1.04 : 0.96) * shade; cb[idx]=Math.min(255,Math.round(rgb[0]*b)); cb[idx+1]=Math.min(255,Math.round(rgb[1]*b)); cb[idx+2]=Math.min(255,Math.round(rgb[2]*b)); cb[idx+3]=255; }
          }
        }
      }
    }
    for (let py = 0; py < sz; py++) for (let px = 0; px < sz; px++) {
      const idx = (py * sz + px) * 4;
      if (cb[idx+3] > 0) { data[idx]=cb[idx]; data[idx+1]=cb[idx+1]; data[idx+2]=cb[idx+2]; data[idx+3]=255; }
      else if (!wf) {
        const n = (px>0&&cb[(py*sz+px-1)*4+3]>0)||(px<sz-1&&cb[(py*sz+px+1)*4+3]>0)||(py>0&&cb[((py-1)*sz+px)*4+3]>0)||(py<sz-1&&cb[((py+1)*sz+px)*4+3]>0);
        if (n) { data[idx]=ol[0]; data[idx+1]=ol[1]; data[idx+2]=ol[2]; data[idx+3]=ol[3]; }
      }
    }
    c2.putImageData(img, 0, 0); return c;
  }

  function buildCaches() {
    const lM = { K:'K', P:'O1', B:'M' };
    const lIdle = bv([['........','..KK....','..KK....','........','........','..KK....','..KK....','........'],['........','..PP....','..PP....','........','........','..PP....','..PP....','........'],['........','..PPP...','..PPP...','..PPP...','..PPP...','..PPP...','..PPP...','........'],['........','..BBB...','..BBB...','..BBB...','..BBB...','..BBB...','..BBB...','........']], lM);
    const lA = bv([['........','....KK..','....KK..','........','........','.KK.....','.KK.....','........'],['........','...PP...','...PP...','........','........','..PP....','..PP....','........'],['........','..PPP...','..PPP...','..PPP...','..PPP...','..PPP...','..PPP...','........'],['........','..BBB...','..BBB...','..BBB...','..BBB...','..BBB...','..BBB...','........']], lM);
    const lB = bv([['........','.KK.....','.KK.....','........','........','....KK..','....KK..','........'],['........','..PP....','..PP....','........','........','...PP...','...PP...','........'],['........','..PPP...','..PPP...','..PPP...','..PPP...','..PPP...','..PPP...','........'],['........','..BBB...','..BBB...','..BBB...','..BBB...','..BBB...','..BBB...','........']], lM);

    const mkSol = ck => {
      const m = ck === 'assault' ? { A:'O1',B:'O2',C:'O3',P:'M',G:'G',L:'L',S:'S',V:'V',K:'K',X:'O2' }
        : ck === 'heavy' ? { A:'H1',B:'H2',C:'H3',P:'Y',G:'G',L:'L',S:'S',V:'V',K:'K',X:'Y' }
        : ck === 'recon' ? { A:'N1',B:'N2',C:'N3',P:'V',G:'G',L:'L',S:'S',V:'V',K:'K',X:'V' }
        : { A:'C1',B:'C2',C:'W',P:'R',G:'G',L:'L',S:'S',V:'V',K:'K',X:'R' };
      return bv([['..............','..............','....PAAAP.....','....PBBBP.....','....PBBBP.....','....PBBBP.....','....PBBBP.....','....PAAAP.....','..............','..............'],['..............','...XAAAA......','...XBBBB......','...XBBBB......','...XCCCC......','...XCCCC......','...XBBBB......','...XAAAA......','..............','..............'],['..............','..XABBB.......','..XBBBB.......','..XCCCC.......','..XCCCC.......','..XBBBB.......','..XABBB.......','..............','..............','..............'],['..............','..AABBB.......','..ABBBBSS.....','..ACCCC.......','..ACCCC.......','..ABBBBSS.....','..............','..............','..............','..............'],['..............','....AAA.......','....BBB.......','....SSS.......','....SSS.......','....BBB.......','....AAA.......','..............','..............','..............'],['..............','..............','....AAAA......','....SSSVV.....','....SSSVV.....','....AAAA......','..............','..............','..............','..............'],['..............','..............','....AAAAA.....','....BBBBBV....','....BBBBBV....','....AAAAA.....','..............','..............','..............','..............'],['..............','..............','.....BBB......','.....CXC......','.....CCC......','.....BBB......','..............','..............','..............','..............']], m);
    };

    const zlIdle = bv([['........','..KK....','..KK....','........','........','..KK....','..KK....','........'],['........','..PP....','..PP....','........','........','..PB....','..PP....','........'],['........','..PPP...','..PBP...','..PPP...','..PPP...','..PPP...','..PPP...','........'],['........','..PPP...','..PPP...','..PBP...','..PPP...','..PPP...','..PPP...','........']], { K:'ZD',P:'ZD',B:'ZB' });
    const zlA = lA.map(l => ({ ...l, grid:l.grid.map(r => r.map(c => c ? 'ZD' : null)) }));
    const zlB = lB.map(l => ({ ...l, grid:l.grid.map(r => r.map(c => c ? 'ZD' : null)) }));

    const mkZ = (s1,s2,s3,sh,e,hasShield=false) => {
      const shRow = hasShield ? '.........LL.' : '............';
      const shArm = hasShield ? '....CCCCZZGL' : '....CCCCZZZ.';
      const shFrt = hasShield ? '....CCCCZZVL' : '....CCCCZZZZ';
      return bv([['............','............','....CCCC....','....CCCC....','....CCBC....','....CCBC....','....CCCC....','....CCCC....','............','............'],['............','............','....CCCC....','....CBCC....','....CCCC....','....CCCC....','....CCBC....','....CCCC....','............','............'],['............',shRow,shArm,'....CCBC.GL.','....CCCC.VL.','....CCBC.VL.',shArm,shRow,'............','............'],['............',shRow,shFrt,'....CCBC.GL.','....CCCC.GL.','....CCCC.GL.',shFrt,shRow,'............','............'],['............','............','.....ZZZ....','....ZZZZ....','....ZZZZ....','.....ZZZ....','............','............','............','............'],['............','............','.....Z11....','....Z222E...','....Z222E...','.....Z11....','............','............','............','............'],['............','............','.....Z22....','....Z233....','....Z233....','.....Z22....','............','............','............','............'],['............','............','............','.....Z3.....','.....Z3.....','............','............','............','............','............']], { C:sh,B:'ZB',Z:s2,'1':s1,'2':s2,'3':s3,E:e,G:'G',L:'L',V:'V' });
    };

    const zVariants = {
      walker: mkZ('Z1','Z2','Z3','ZC','TE',false), walker_kevlar: mkZ('Z1','Z2','H3','H1','TE',false),
      runner: mkZ('ZB','RN','RN','ZB','BG',false), runner_kevlar: mkZ('ZB','RN','H3','H2','BG',false),
      spitter: mkZ('Z1','SP','SG','ZC','SG',false), phalanx: mkZ('H1','H2','H3','H1','TE',true),
      breacher: mkZ('BR','BY','BG','BR','BY',false), commander: mkZ('P1','P2','P3','P1','P3',false),
      leaper: mkZ('S1','RN','ZB','S2','TE',false), spawner: mkZ('Q1','Q2','Q3','Q1','SG',false)
    };

    const tL = bv([['..........','..KKK.....','..KKK.....','..........','..........','..........','..KKK.....','..KKK.....','..........','..........'],['..........','..TTT.....','..TTT.....','..........','..........','..........','..TTT.....','..TTT.....','..........','..........'],['..........','..TTTT....','..TTTT....','..TTTT....','..TTTT....','..TTTT....','..TTTT....','..TTTT....','..........','..........'],['..........','..TTTTT...','..TTTTT...','..TTTTT...','..TTTTT...','..TTTTT...','..TTTTT...','..TTTTT...','..........','..........']], { K:'T1',T:'T2' });
    const tU = bv([['..............','..............','...TTTTTTTT...','...TBBTTTTT...','...TTTTTTTT...','...TTTBBTTT...','...TTTTTTTT...','...TTTTTTTT...','..............','..............'],['..............','..TTTTTTTTTT..','..T22222222T..','..T22BB2222T..','..T22222222T..','..T2222BB22T..','..T22222222T..','..TTTTTTTTTT..','..............','..............'],['..............','..T2222222222.','..T22222222222','..T2222BB222..','..T222222222..','..T222222222..','..T22222222222','..T2222222222.','..............','..............'],['..............','..T2222222222.','..T223322222BB','..T2233BB222..','..T222222222..','..T222222222..','..T223322222BB','..T2222222222.','..............','..............'],['..............','...T2222222...','...T2333222...','...T2333222...','...T2333222...','...T2333222...','...T2222222...','..............','..............','..............'],['..............','....TTTTTT....','....T22222....','....T2332EE...','....T2332EE...','....T22222....','....TTTTTT....','..............','..............','..............'],['..............','.....T2222....','....T23332....','....T23BB2....','....T23BB2....','....T23332....','.....T2222....','..............','..............','..............'],['..............','..............','.....T333.....','.....T3B3.....','.....T3B3.....','.....T333.....','..............','..............','..............','..............']], { T:'T1','2':'T2','3':'T3',B:'TB',E:'TE' });

    const bL = bv([['............','..KKKK......','..KKKK......','............','............','............','............','..KKKK......','..KKKK......','............','............','............'],['............','..BBBB......','..BBBB......','............','............','............','............','..BBBB......','..BBBB......','............','............','............'],['............','..BBBBB.....','..BBBBB.....','..BBBBB.....','..BBBBB.....','..BBBBB.....','..BBBBB.....','..BBBBB.....','..BBBBB.....','............','............','............'],['............','..BBBBBB....','..BBBBBB....','..BBBBBB....','..BBBBBB....','..BBBBBB....','..BBBBBB....','..BBBBBB....','..BBBBBB....','............','............','............']], { K:'B1',B:'B2' });
    const mkB = (c1,c2,c3,g,e) => bv([
      ['................','................','...BBBBBBBBBB...','...BGGGBBBBBB...','...BBBBBBBBBB...','...BBBBBBGGGB...','...BBBBBBBBBB...','...BBBBBBBBBB...','...BBBBBBBBBB...','...BBBBBBBBBB...','................','................'],
      ['................','..BBBBBBBBBBBB..','..B2222222222B..','..B22GG222222B..','..B2222222222B..','..B222222GG22B..','..B2222222222B..','..B2222222222B..','..B2222222222B..','..BBBBBBBBBBBB..','................','................'],
      ['................','.B2222222222222.','.B22222222222222','.B22222GG222222.','.B222222222222GG','................','................','.B222222222222GG','.B22222GG222222.','.B22222222222222','.B2222222222222.','................'],
      ['................','.B22332222222GG.','.B223322222222GG','.B222222222222..','.B222222222222GG','................','................','.B222222222222GG','.B222222222222..','.B223322222222GG','.B22332222222GG.','................'],
      ['................','..BB22222222BB..','..BB23332222BB..','..BB23332222BB..','..BB23332222BB..','..BB23332222BB..','..BB23332222BB..','..BB23332222BB..','..BB22222222BB..','................','................','................'],
      ['................','....BBBBBBBB....','....B2222222....','....B2333EEE....','....B2333222....','....B2333222....','....B2333EEE....','....B2222222....','....BBBBBBBB....','................','................','................'],
      ['................','.....B22222.....','....B233332.....','....B23GG32.....','....B233332.....','....B233332.....','....B23GG32.....','....B233332.....','.....B22222.....','................','................','................'],
      ['................','......B333......','.....B3GG3B.....','.....B3333B.....','.....B3333B.....','.....B3333B.....','.....B3GG3B.....','......B333......','................','................','................','................']
    ], { B:c1,'2':c2,'3':c3,G:g,E:e });

    const bossVariants = {
      mini_juggernaut: mkB('T1','T2','T3','TB','TE'), mini_weaver: mkB('Q1','Q2','Q3','SG','SG'),
      boss_brute: mkB('B1','B2','B3','BG','TE'), boss_queen: mkB('Q1','Q2','Q3','SG','SG'),
      boss_stalker: mkB('S1','S2','S3','TE','TE'), boss_overlord: mkB('K','B2','Y','Y','TE'),
      boss_goliath: mkB('H1','H2','H3','V','TE'), boss_archon: mkB('P1','P2','P3','Y','TE')
    };

    // ===== TITAN SIEGE MECH: ARTICULATED 4-PART 1:1 PIXEL-ART VOXEL LAYERS =====
    const mechMap = { '0':'M0', '1':'M1', '2':'M2', '3':'M3', '4':'M4', 'V':'MV', 'H':'MH', 'R':'MR', 'C':'MC', 'B':'MB', 'K':'MK' };
    const mechUnshaded = new Set(['MV', 'MH', 'MR', 'MC']);
    const mechOutline = [13, 16, 23, 255];

    const mLegL = bv([
      ['..........','.....1234.','..011222..','...12232..','.01223344.','...12232..','..011222..','.....1234.','..........'],
      ['..........','.....0123.','..011222..','...12232..','.01223344.','...12232..','..011222..','.....0123.','..........'],
      ['..........','..........','...0112...','..012334..','..012344..','..012334..','...0112...','..........','..........'],
      ['..........','..........','...0112...','..012334..','..012344..','..012334..','...0112...','..........','..........'],
      ['..........','..........','...01122..','..012334..','..012344..','..012334..','...01122..','..........','..........'],
      ['..........','...0011...','..012233..','..012344..','..012344..','..012233..','...0011...','..........','..........'],
      ['..........','...0011...','..012233..','..012344..','..012344..','..012233..','...0011...','..........','..........'],
      ['..........','....011...','...01223..','...01233..','...01233..','...01223..','....011...','..........','..........']
    ], mechMap);

    const mPelvisL = bv([
      ['..............','....01110.....','....12231.....','....01220.....','....01110.....','...0122321....','..012334321...','..012334321...','..012334321...','..012334321...','...0122321....','....01110.....','....01220.....','....12231.....','....01110.....','..............'],
      ['..............','.....0110.....','....01231.....','....01221.....','...0122321....','..012334321...','..012344432...','..012344432...','..012344432...','..012344432...','..012334321...','...0122321....','....01221.....','....01231.....','.....0110.....','..............'],
      ['..............','..............','..............','....011110....','...01223321...','..0123344321..','..0123444432..','..0123444432..','..0123444432..','..0123444432..','..0123344321..','...01223321...','....011110....','..............','..............','..............'],
      ['..............','..............','..............','....011110....','...01223321...','..0123344321..','..0123444432..','..0123444432..','..0123444432..','..0123444432..','..0123344321..','...01223321...','....011110....','..............','..............','..............']
    ], mechMap);

    const mTorsoL = bv([
      ['........................','........................','........................','.....001111100..........','....01122222110.........','....01222332210.........','...0122333332210........','...C1223344332210.......','...C1223344332210.......','...01223344332210.......','...01223344332210.......','...01223344332210.......','...01223344332210.......','...01223344332210.......','...01223344332210.......','...C1223344332210.......','...C1223344332210.......','...0122333332210........','....01222332210.........','....01122222110.........','.....001111100..........','........................','........................','........................'],
      ['........................','........................','....0011111100..........','...011222222110.........','...012223332210.........','..01223334332210........','..012233444332210.......','..C12233444332210.......','..C12233444332210.......','..012233444332210.......','..012233444332210.......','..012233444332210.......','..012233444332210.......','..012233444332210.......','..012233444332210.......','..C12233444332210.......','..C12233444332210.......','..012233444332210.......','..01223334332210........','...012223332210.........','...011222222110.........','....0011111100..........','........................','........................'],
      ['........................','...00112221100..........','..0112233322110.........','..01223344332210........','..012233444332210.......','..012233444332210.......','..0122333333322100......','..01223334433222110.....','..V12233344332233210....','..012233344332233210....','..0122333443322333210...','..0122333443322333210...','..0122333443322333210...','..0122333443322333210...','..012233344332233210....','..V12233344332233210....','..01223334433222110.....','..0122333333322100......','..012233444332210.......','..012233444332210.......','..01223344332210........','..0112233322110.........','...00112221100..........','........................'],
      ['........................','...00112221100..........','..0112233322110.........','..01223444433210........','..012234444332210.......','..012233444332210.......','..0122333333322100......','..01223334433222110.....','..V12233344332233210....','..0122333443322343210...','..01223334433223443210..','..01223334433223443210..','..01223334433223443210..','..01223334433223443210..','..0122333443322343210...','..V12233344332233210....','..01223334433222110.....','..0122333333322100......','..012233444332210.......','..012234444332210.......','..01223444433210........','..0112233322110.........','...00112221100..........','........................'],
      ['........................','....011222110...........','...01223332210..........','...012334433210.........','...0123344332210........','...0122333332210........','...01223333322210.......','...012233443322210......','...0122334433323210.....','...012233443333KVV0.....','...012233443333KVH0.....','...012233443333KVH0.....','...012233443333KVH0.....','...012233443333KVH0.....','...012233443333KVV0.....','...0122334433323210.....','...012233443322210......','...01223333322210.......','...0122333332210........','...0123344332210........','...012334433210.........','...01223332210..........','....011222110...........','........................'],
      ['........................','........................','....011222110...........','....0123332210..........','....01234433210.........','....01223332210.........','....012233322210........','....0122333332210.......','....012233443322KVV.....','....012233443322KVH.....','....012233443322KHH.....','....012233443322KHH.....','....012233443322KHH.....','....012233443322KHH.....','....012233443322KVH.....','....012233443322KVV.....','....0122333332210.......','....012233322210........','....01223332210.........','....01234433210.........','....0123332210..........','....011222110...........','........................','........................'],
      ['........................','........................','....011222110...........','....0123332210..........','....01234433210.........','....01223332210.........','....012233322210........','....0122333332210.......','....012233443322KVV.....','....012233443322KVH.....','....012233443322KHH.....','....012233443322KHH.....','....012233443322KHH.....','....012233443322KHH.....','....012233443322KVH.....','....012233443322KVV.....','....0122333332210.......','....012233322210........','....01223332210.........','....01234433210.........','....0123332210..........','....011222110...........','........................','........................'],
      ['........................','........................','.....01122110...........','.....012332210..........','.....0123332210.........','.....0122332210.........','.....01223332210........','.....012233332210.......','.....0122334332232......','.....0122334433234......','.....0122334433234......','.....0122334433234......','.....0122334433234......','.....0122334433234......','.....0122334433234......','.....0122334332232......','.....012233332210.......','.....01223332210........','.....0122332210.........','.....0123332210.........','.....012332210..........','.....01122110...........','........................','........................'],
      ['........................','........................','........................','.....011222110..........','.....0123332210.........','.....01223332210........','.....012233332210.......','.....0122344332210......','.....0122344433221......','.....0122344433221......','.....0122344433221......','.....0122344433221......','.....0122344433221......','.....0122344433221......','.....0122344433221......','.....0122344433221......','.....0122344332210......','.....012233332210.......','.....01223332210........','.....0123332210.........','.....011222110..........','........................','........................','........................'],
      ['........................','........................','........................','........................','......01122210..........','......012333210.........','......0123443210........','......0123444321........','......0123444321........','......0123444321........','......0123444321........','......0123444321........','......0123444321........','......0123444321........','......0123444321........','......0123444321........','......0123443210........','......012333210.........','......01122210..........','........................','........................','........................','........................','........................'],
      ['........................','........................','........................','........................','........................','.......0112210..........','.......01233210.........','.......01234321.........','.......01234321.........','.......01234321.........','.......01234321.........','.......01234321.........','.......01234321.........','.......01234321.........','.......01234321.........','.......01234321.........','.......01233210.........','.......0112210..........','........................','........................','........................','........................','........................','........................']
    ], mechMap);

    const mkMechArm = isRight => {
      const topF = isRight ? '.BBBB...............' : '....................';
      const botF = isRight ? '....................' : '.BBBB...............';
      const topS = isRight ? '.123322V1...........' : '....................';
      const botS = isRight ? '....................' : '.123322V1...........';
      return bv([
        [topF, '.0112221............', '..1233432.222222332.', '..0122222.000000000.', '..1233432.333333443.', '..1233432.333333443.', '..0122222.000000000.', '..1233432.222222332.', '.0112221............', botF],
        [topF, '.01223321...........', '..12344432333333443.', '..01223222000000000.', '..12344432444444444.', '..12344432444444444.', '..01223222000000000.', '..12344432333333443.', '.01223321...........', botF],
        [topS, '.012344321..........', '..12344442333333443.', '..01223322000000300.', '..12344442444444444.', '..12344442444444444.', '..01223322000000300.', '..12344442333333443.', '.012344321..........', botS],
        ['....................', '.012344321..........', '..12334432222222332.', '..01223222000000000.', '..12334432333333443.', '..12334432333333443.', '..01223222000000000.', '..12334432222222332.', '.012344321..........', '....................'],
        ['....................', '..0123321...........', '...123332.111111221.', '...012221...........', '...123332.222222332.', '...123332.222222332.', '...012221...........', '...123332.111111221.', '..0123321...........', '....................']
      ], mechMap);
    };

    const mSiloClosedL = bv([
      ['..0122210.........','..1233321.........','..0122210.........','..................','..011222222110....','..122333333221....','..123444444321....','..1234V44V4321....','..123333333321....','..011222222110....','..011222222110....','..123333333321....','..1234V44V4321....','..123444444321....','..122333333221....','..011222222110....','..................','..0122210.........','..1233321.........','..0122210.........'],
      ['..01233210........','..12344321........','..01233210........','..................','..011223332210....','..122344443321....','..123444444321....','..1234V44V4321....','..123333333321....','..011222222110....','..011222222110....','..123333333321....','..1234V44V4321....','..123444444321....','..122344443321....','..011223332210....','..................','..01233210........','..12344321........','..01233210........'],
      ['...123321.........','...234432.........','...123321.........','..................','...1122333221.....','...2234444332.....','...2344VV4432.....','...2344VV4432.....','...2333333332.....','...1122222211.....','...1122222211.....','...2333333332.....','...2344VV4432.....','...2344VV4432.....','...2234444332.....','...1122333221.....','..................','...123321.........','...234432.........','...123321.........'],
      ['..................','..................','..................','..................','....122333221.....','....233444332.....','....234444432.....','....234444432.....','....233333332.....','..................','..................','....233333332.....','....234444432.....','....234444432.....','....233444332.....','....122333221.....','..................','..................','..................','..................']
    ], mechMap);

    const mSiloOpenL = bv([
      ['..01222210........','..123RR321........','..01222210........','..................','..011222222110....','..12KKKKKKK221....','..12KRRRRRK321....','..12KRHRHRK321....','..12KRRRRRK321....','..01KKKKKKK110....','..01KKKKKKK110....','..12KRRRRRK321....','..12KRHRHRK321....','..12KRRRRRK321....','..12KKKKKKK221....','..011222222110....','..................','..01222210........','..123RR321........','..01222210........'],
      ['..01233210........','..123RH321........','..01233210........','..................','..011222222110....','..12KKKKKKK221....','..12KRHRHRK321....','..12KHHHHHK321....','..12KRHRHRK321....','..01KKKKKKK110....','..01KKKKKKK110....','..12KRHRHRK321....','..12KHHHHHK321....','..12KRHRHRK321....','..12KKKKKKK221....','..011222222110....','..................','..01233210........','..123RH321........','..01233210........'],
      ['...123321.........','...234R32.........','...123321.........','...344444443......','...233444432......','..................','.....RRRRRR.......','.....RHRHRH.......','.....RRRRRR.......','..................','..................','.....RRRRRR.......','.....RHRHRH.......','.....RRRRRR.......','..................','...233444432......','...344444443......','...123321.........','...234R32.........','...123321.........'],
      ['..................','..................','...344444443......','...234444432......','..................','..................','..................','..................','..................','..................','..................','..................','..................','..................','..................','..................','...234444432......','...344444443......','..................','..................']
    ], mechMap);

    const mWreckL = bv([
      ['........................','.....001100.............','....011KK110............','......0110....11223322..','..0011100....012334321..','.01122210...0112222210..','0122KK210..0122KKK2210..','.0112210..011222K2210...','..00110...0122KK2210....','..........0122VV2210....','...01110..01222R2210....','..0123321..01222210.....','..01234321..011110......','...01223210.............','....0011100..0112210....','............01223321....','......0011..01122210....','.....012210..001110.....','.....012321.............','......0110..............','........................','........................'],
      ['........................','........................','........................','......0110....01223321..','.....01100...012233210..','..0112210...0112KK2210..','.0122K210..0122KKK2210..','..011210..01122KK2210...','..........01222V2210....','..........0122VV2210....','..........0122KR2210....','...012210..01222210.....','...012321...011110......','....012210..............','............0112210.....','............0122321.....','............0112210.....','........................','........................','........................','........................','........................'],
      ['........................','........................','........................','........................','.............01122210...','............012233210...','...........0122KKK221...','...........01122K2210...','...........01222V2210...','...........0122VH2210...','...........0122KR2210...','............01222210....','............0111110.....','........................','........................','........................','........................','........................','........................','........................','........................','........................'],
      ['........................','........................','........................','........................','........................','.............0112210....','............0122K2210...','............0112KK210...','............01222210....','............0122V210....','............01222210....','.............011110.....','........................','........................','........................','........................','........................','........................','........................','........................','........................','........................'],
      ['........................','........................','........................','........................','........................','........................','.............0112210....','.............012K210....','.............0122210....','.............0122210....','..............01110.....','........................','........................','........................','........................','........................','........................','........................','........................','........................','........................','........................']
    ], mechMap);

    const tb = bv([['K........K','.K......K.','..K....K..','...KKKK...','...KKKK...','..K....K..','.K......K.','K........K'],['..........','..G....G..','..G....G..','...GGGG...','...GGGG...','..G....G..','..G....G..','..........'],['..........','..........','...KKKK...','...KLLK...','...KLLK...','...KKKK...','..........','..........']], { K:'K',G:'G',L:'L' });
    const th = bv([['............','............','...GGGGGG...','...GLLLLGGGG','...GLLLLGGGG','...GGGGGG...','............','............'],['............','............','...KKKKKK...','...KGGGGK...','...KGGEEK...','...KKKKKK...','............','............'],['............','............','....GGGG....','....GLLG....','....GEEG....','....GGGG....','............','............']], { K:'K',G:'G',L:'L',E:'E' });
    const thMk2 = bv([['............','..MMMMMMMM..','..MAAMMAAMGG','..MKKMMAAMGG','..MKKMMAAMGG','..MAAMMAAMGG','..MMMMMMMM..','............'],['............','..KKKKKKKK..','..KLLKKLLKGG','..KLGKKGLKGG','..KLGKKGLKGG','..KLLKKLLKGG','..KKKKKKKK..','............'],['............','...KKKKKK...','...KGGGGK...','...KGVVGK...','...KGVVGK...','...KGGGGK...','...KKKKKK...','............']], { K:'K', M:'MK1', A:'MK2', G:'MKG', L:'L', V:'V' });
    const medL = bv([['..KKKKKK..','.KGGGGGGK.','KGGWWWWGGK','KGWWRRWWGK','KGWWRRWWGK','KGGWWWWGGK','.KGGGGGGK.','..KKKKKK..'],['..........','..GGGGGG..','.GWWWWWWG.','.GWWRRWWG.','.GWWRRWWG.','.GWWWWWWG.','..GGGGGG..','..........'],['..........','..........','...EEEE...','...EWWE...','...EWWE...','...EEEE...','..........','..........']], { K:'K',G:'G',W:'W',R:'R',E:'E' });
    const barL = bv([['..KKKK..','.KRRRRK.','KRRRRRRK','KRRRRRRK','KRRRRRRK','KRRRRRRK','.KRRRRK.','..KKKK..'],['..RRRR..','.RYYYYR.','RYYYYYYR','RYYYYYYR','RYYYYYYR','RYYYYYYR','.RYYYYR.','..RRRR..'],['..KKKK..','.KRRRRK.','KRRRRRRK','KRRRRRRK','KRRRRRRK','KRRRRRRK','.KRRRRK.','..KKKK..'],['..KKKK..','.KRRRRK.','KRRRRRRK','KRRRRRRK','KRRRRRRK','KRRRRRRK','.KRRRRK.','..KKKK..'],['..GGGG..','.GRRRRG.','GRRRRRRG','GRRRRRRG','GRRRRRRG','GRRRRRRG','.GRRRRG.','..GGGG..']], { K:'K',R:'BR',Y:'BY',G:'G' });
    const crtL = bv([['KKKKKKKKKK','KGGGGGGGGK','KGYYYYYYGK','KGYYYYYYGK','KGYYYYYYGK','KGGGGGGGGK','KKKKKKKKKK'],['KKKKKKKKKK','KGGGGGGGGK','KGYVVVVYGK','KGYVVVVYGK','KGYVVVVYGK','KGGGGGGGGK','KKKKKKKKKK'],['.KKKKKKKK.','.KLLLLLLK.','.KLWWWWLK.','.KLWWWWLK.','.KLWWWWLK.','.KLLLLLLK.','.KKKKKKKK.']], { K:'K',G:'G',Y:'BY',V:'V',L:'L',W:'W' });
    const gcL  = bv([['KKKKKKKKKKKK','KGGGGGGGGGGK','KGYGGGGGGYGK','KGGGGLLGGGGK','KGGGGGGGGGGK','KKKKKKKKKKKK'],['KKKKKKKKKKKK','KYYGGGGGGYYK','KGGLLLLLLGGK','KGGWWGGWWGGK','KYYGGGGGGYYK','KKKKKKKKKKKK'],['KGGGGGGGGGGK','KWWYYYYYYWWK','KYYGGWWGGYYK','KYYGGWWGGYYK','KWWYYYYYYWWK','KGGGGGGGGGGK'],['KKKKKKKKKKKK','KWWYYWWYYWWK','KWWWWWWWWWWK','KWWWWWWWWWWK','KWWYYWWYYWWK','KKKKKKKKKKKK']], { K:'K', G:'GL', Y:'BY', L:'M', W:'W' });
    const ocL = bv([['KKKKKKKKKKKKKK','KGGGGGGGGGGGGK','KGLLLLLLLLLLGK','KGGGGGGGGGGGGK','KKKKKKKKKKKKKK'],['KKKKKKKKKKKKKK','KGGGGGGGGGGGGK','KGLVVVVVVVVLGK','KGLVVWWWWVVLGK','KKKKKKKKKKKKKK'],['.KKKKKKKKKKKK.','.KGGGGGGGGGGK.','.KGVVVVVVVVGK.','.KLLLLLLLLLLK.','.KKKKKKKKKKKK.'],['..KKKKKKKKKK..','..KGGGGGGGGK..','..KGVVVVVVGK..','..KKKKKKKKKK..','..............']], { K:'K',G:'G',L:'L',V:'V',W:'W' });
    const brzL = bv([['..KKKKKK..','.KGGGGGGK.','KGGGGGGGGK','KGGGGGGGGK','.KGGGGGGK.','..KKKKKK..'],['..KKKKKK..','.KGGGGGGK.','KGGKKKKGGK','KGGKKKKGGK','.KGGGGGGK.','..KKKKKK..'],['...KKKK...','..KLLLLK..','.KLKKKKLK.','.KLKKKKLK.','..KLLLLK..','...KKKK...']], { K:'K',G:'G',L:'L' });
    const cndL = bv([['..KKKK..','.KGGGGK.','KGWWWWGK','.KGGGGK.','..KKKK..'],['........','..WWWW..','.WWWWWW.','..WWWW..','........'],['........','...WW...','..WWWW..','...WW...','........']], { K:'K',G:'G',W:'W' });
    const coinL = bv([['.GGGG.','GGGGGG','GGYYGG','GGGGGG','.GGGG.'],['.YYYY.','YYGGYY','YYWWYY','YYGGYY','.YYYY.']], { G:'GL',Y:'BY',W:'W' });

    const mArmLDef = mkMechArm(false), mArmRDef = mkMechArm(true);

    for (let i = 0; i < C.ANGLE_STEPS; i++) {
      const a = (i / C.ANGLE_STEPS) * Math.PI * 2;
      SPR.lower.soldier.push([stackSprite(lIdle,a,{canvasSize:28,zStart:0,totalNormSteps:24}), stackSprite(lA,a,{canvasSize:28,zStart:0,totalNormSteps:24}), stackSprite(lB,a,{canvasSize:28,zStart:0,totalNormSteps:24})]);
      SPR.lower.zombie.push([stackSprite(zlIdle,a,{canvasSize:28,zStart:0,totalNormSteps:24}), stackSprite(zlA,a,{canvasSize:28,zStart:0,totalNormSteps:24}), stackSprite(zlB,a,{canvasSize:28,zStart:0,totalNormSteps:24})]);
      SPR.lower.tank.push([stackSprite(tL,a,{canvasSize:32,zStart:0,totalNormSteps:24,baseY:23}), stackSprite(tL,a+0.14,{canvasSize:32,zStart:0,totalNormSteps:24,baseY:23}), stackSprite(tL,a-0.14,{canvasSize:32,zStart:0,totalNormSteps:24,baseY:23})]);
      SPR.lower.boss.push([stackSprite(bL,a,{canvasSize:36,zStart:0,totalNormSteps:28,baseY:27}), stackSprite(bL,a+0.14,{canvasSize:36,zStart:0,totalNormSteps:28,baseY:27}), stackSprite(bL,a-0.14,{canvasSize:36,zStart:0,totalNormSteps:28,baseY:27})]);
      for (const cid of ['assault','medic','heavy','recon']) { SPR.upper[cid].default.push(stackSprite(mkSol(cid),a,{canvasSize:28,zStart:8,totalNormSteps:24})); SPR.upper[cid].alt.push(stackSprite(mkSol(cid),a,{canvasSize:28,zStart:8,totalNormSteps:24})); }
      for (const [zk, ul] of Object.entries(zVariants)) { SPR.upper[zk].normal.push(stackSprite(ul,a,{canvasSize:28,zStart:8,totalNormSteps:24})); SPR.upper[zk].flash.push(stackSprite(ul,a,{canvasSize:28,zStart:8,totalNormSteps:24,whiteFlash:true})); }
      SPR.upper.tank.normal.push(stackSprite(tU,a,{canvasSize:32,zStart:8,totalNormSteps:26,baseY:23})); SPR.upper.tank.flash.push(stackSprite(tU,a,{canvasSize:32,zStart:8,totalNormSteps:26,baseY:23,whiteFlash:true}));
      for (const [bk, bl] of Object.entries(bossVariants)) { SPR.upper[bk].normal.push(stackSprite(bl,a,{canvasSize:36,zStart:8,totalNormSteps:28,baseY:27})); SPR.upper[bk].flash.push(stackSprite(bl,a,{canvasSize:36,zStart:8,totalNormSteps:28,baseY:27,whiteFlash:true})); }
      SPR.turretHead.push(stackSprite(th,a,{canvasSize:24,zStart:6,totalNormSteps:14,baseY:17}));
      SPR.turretMk2Head.push(stackSprite(thMk2,a,{canvasSize:26,zStart:6,totalNormSteps:16,baseY:18}));

      const mOpts = { outline:mechOutline, unshadedKeys:mechUnshaded, totalNormSteps:50 };
      SPR.mech.leg.push(stackSprite(mLegL, a, { ...mOpts, canvasSize:28, zStart:0, baseY:20 }));
      SPR.mech.legFlash.push(stackSprite(mLegL, a, { ...mOpts, canvasSize:28, zStart:0, baseY:20, whiteFlash:true }));
      SPR.mech.pelvis.push(stackSprite(mPelvisL, a, { ...mOpts, canvasSize:32, zStart:14, baseY:25 }));
      SPR.mech.pelvisFlash.push(stackSprite(mPelvisL, a, { ...mOpts, canvasSize:32, zStart:14, baseY:25, whiteFlash:true }));
      SPR.mech.torso.push(stackSprite(mTorsoL, a, { ...mOpts, canvasSize:48, zStart:20, baseY:42 }));
      SPR.mech.torsoFlash.push(stackSprite(mTorsoL, a, { ...mOpts, canvasSize:48, zStart:20, baseY:42, whiteFlash:true }));
      SPR.mech.armL.push(stackSprite(mArmLDef, a, { ...mOpts, canvasSize:36, zStart:22, baseY:31 }));
      SPR.mech.armLFlash.push(stackSprite(mArmLDef, a, { ...mOpts, canvasSize:36, zStart:22, baseY:31, whiteFlash:true }));
      SPR.mech.armR.push(stackSprite(mArmRDef, a, { ...mOpts, canvasSize:36, zStart:22, baseY:31 }));
      SPR.mech.armRFlash.push(stackSprite(mArmRDef, a, { ...mOpts, canvasSize:36, zStart:22, baseY:31, whiteFlash:true }));
      SPR.mech.siloClosed.push(stackSprite(mSiloClosedL, a, { ...mOpts, canvasSize:46, zStart:42, baseY:43 }));
      SPR.mech.siloClosedFlash.push(stackSprite(mSiloClosedL, a, { ...mOpts, canvasSize:46, zStart:42, baseY:43, whiteFlash:true }));
      SPR.mech.siloOpen.push(stackSprite(mSiloOpenL, a, { ...mOpts, canvasSize:46, zStart:42, baseY:43 }));
      SPR.mech.siloOpenFlash.push(stackSprite(mSiloOpenL, a, { ...mOpts, canvasSize:46, zStart:42, baseY:43, whiteFlash:true }));
      SPR.mech.wreck.push(stackSprite(mWreckL, a, { ...mOpts, canvasSize:40, zStart:0, baseY:28, totalNormSteps:14 }));
    }
    SPR.turretBase = stackSprite(tb,0,{canvasSize:24,zStart:0,totalNormSteps:14,baseY:17});
    SPR.medStation = stackSprite(medL,0,{canvasSize:24,zStart:0,totalNormSteps:10,baseY:16});
    SPR.barrel = stackSprite(barL,0,{canvasSize:22,zStart:0,totalNormSteps:10,baseY:16});
    SPR.crate = stackSprite(crtL,0,{canvasSize:20,zStart:0,totalNormSteps:8,baseY:14});
    SPR.goldChest = stackSprite(gcL,0,{canvasSize:22,zStart:0,totalNormSteps:10,baseY:16});
    SPR.overclock = stackSprite(ocL,0,{canvasSize:28,zStart:0,totalNormSteps:12,baseY:20});
    SPR.brazier = stackSprite(brzL,0,{canvasSize:20,zStart:0,totalNormSteps:8,baseY:14});
    SPR.candle = stackSprite(cndL,0,{canvasSize:14,zStart:0,totalNormSteps:6,baseY:10});
    SPR.coin = stackSprite(coinL,0,{canvasSize:12,zStart:0,totalNormSteps:4,baseY:8});
  }

  const angleToIdx = a => { let r = a % (Math.PI * 2); if (r < 0) r += Math.PI * 2; return Math.round((r / (Math.PI * 2)) * C.ANGLE_STEPS) % C.ANGLE_STEPS; };
  const worldToScreen = (wx, wy, wz) => [C.VIEW_W * 0.5 + (wx - DS.fx.cam.x), C.VIEW_H * 0.5 + (wy - DS.fx.cam.y) * C.Y_SQUASH - (wz - DS.fx.cam.z * 0.55) * C.Z_SCALE];

  // ===== ARTICULATED 4-PART 2.5D SPRITE-STACKED TITAN SIEGE MECH RENDERER =====
  function drawArticulatedMech(c2, cx, cy, visualAngle, moveAngle, walkPhase, moving, recoilL, recoilR, flashL, flashR, siloOpen, scale = 1.0, hitFlash = false, dropOffsetPx = 0) {
    c2.save();
    c2.imageSmoothingEnabled = false;
    c2.translate(Math.round(cx), Math.round(cy + dropOffsetPx));
    if (scale !== 1.0) c2.scale(scale, scale);

    const legIdx = angleToIdx(moveAngle), torsoIdx = angleToIdx(visualAngle);
    const legFwdX = Math.cos(moveAngle), legFwdY = Math.sin(moveAngle), legPerpX = -legFwdY, legPerpY = legFwdX;
    const strideSin = Math.sin(walkPhase), strideAmp = moving ? 5.2 : 0.4;
    const liftL = moving ? Math.max(0, Math.cos(walkPhase)) * 2.6 : 0;
    const liftR = moving ? Math.max(0, -Math.cos(walkPhase)) * 2.6 : 0;
    const torsoBob = moving ? Math.abs(strideSin) * 1.4 : 0;

    // 1. Independent Striding Walker Legs + Wide 3-Toed Steel Feet & Pelvis (Z-sorted)
    const legLOffX = -legPerpX * 6.5 + legFwdX * (strideSin * strideAmp);
    const legLOffY = (-legPerpY * 6.5 + legFwdY * (strideSin * strideAmp)) * C.Y_SQUASH;
    const legROffX = legPerpX * 6.5 - legFwdX * (strideSin * strideAmp);
    const legROffY = (legPerpY * 6.5 - legFwdY * (strideSin * strideAmp)) * C.Y_SQUASH;
    const legSpr = (hitFlash ? SPR.mech.legFlash : SPR.mech.leg)[legIdx];
    const pelSpr = (hitFlash ? SPR.mech.pelvisFlash : SPR.mech.pelvis)[legIdx];
    const lowerParts = [
      { sy: legLOffY, draw: () => c2.drawImage(legSpr, Math.round(legLOffX - 14), Math.round(legLOffY - 20 - liftL)) },
      { sy: 0,        draw: () => c2.drawImage(pelSpr, -16, Math.round(-25 - torsoBob * 0.5)) },
      { sy: legROffY, draw: () => c2.drawImage(legSpr, Math.round(legROffX - 14), Math.round(legROffY - 20 - liftR)) }
    ];
    lowerParts.sort((a, b) => a.sy - b.sy);
    for (let i = 0; i < lowerParts.length; i++) lowerParts[i].draw();

    // 2. Smooth 360° Gunmetal Torso + 3. Independent Recoiling Forearm Rotary Gatlings (Z-sorted)
    const tFwdX = Math.cos(visualAngle), tFwdY = Math.sin(visualAngle), tPerpX = -tFwdY, tPerpY = tFwdX;
    const armLOffX = -tPerpX * 13.5 + tFwdX * (2.0 - recoilL);
    const armLOffY = (-tPerpY * 13.5 + tFwdY * (2.0 - recoilL)) * C.Y_SQUASH;
    const armROffX = tPerpX * 13.5 + tFwdX * (2.0 - recoilR);
    const armROffY = (tPerpY * 13.5 + tFwdY * (2.0 - recoilR)) * C.Y_SQUASH;
    const torsoSpr = (hitFlash ? SPR.mech.torsoFlash : SPR.mech.torso)[torsoIdx];
    const armLSpr = (hitFlash ? SPR.mech.armLFlash : SPR.mech.armL)[torsoIdx];
    const armRSpr = (hitFlash ? SPR.mech.armRFlash : SPR.mech.armR)[torsoIdx];

    const drawMuzzleBurst = (ax, ay, flashTimer) => {
      if (flashTimer <= 0) return;
      const mx = Math.round(ax + tFwdX * 11), my = Math.round(ay + tFwdY * 11 * C.Y_SQUASH - 16 - torsoBob);
      c2.fillStyle = '#ff9a22'; c2.fillRect(mx - 3, my - 2, 6, 4);
      c2.fillStyle = '#fff5a8'; c2.fillRect(mx - 2, my - 1, 4, 2);
      c2.fillStyle = '#ffffff'; c2.fillRect(mx - 1, my - 1, 2, 2);
    };

    const upperParts = [
      { sy: armLOffY, draw: () => { c2.drawImage(armLSpr, Math.round(armLOffX - 18), Math.round(armLOffY - 31 - torsoBob)); drawMuzzleBurst(armLOffX, armLOffY, flashL); } },
      { sy: 0,        draw: () => { c2.drawImage(torsoSpr, -24, Math.round(-42 - torsoBob)); } },
      { sy: armROffY, draw: () => { c2.drawImage(armRSpr, Math.round(armROffX - 18), Math.round(armROffY - 31 - torsoBob)); drawMuzzleBurst(armROffX, armROffY, flashR); } }
    ];
    upperParts.sort((a, b) => a.sy - b.sy);
    for (let i = 0; i < upperParts.length; i++) upperParts[i].draw();

    // 4. Dorsal Wasp Missile Silo & Close-Defense Grenade Pods
    const siloArr = siloOpen ? (hitFlash ? SPR.mech.siloOpenFlash : SPR.mech.siloOpen) : (hitFlash ? SPR.mech.siloClosedFlash : SPR.mech.siloClosed);
    c2.drawImage(siloArr[torsoIdx], -23, Math.round(-43 - torsoBob - (siloOpen ? 1 : 0)));
    c2.restore();
  }

  // ===== NATIVE CHUNKY 2.5D MULTI-PART BOSS & MINI-BOSS RENDERER =====
  function drawCustomBossParts(c2, zType, ix, iy, angle, sc, t, state, stateFrac, hitFlash, silhouette = false) {
    const sin = Math.sin(angle), cos = Math.cos(angle), perpX = -sin, perpY = cos;
    const drawBase = (hoverZ = 0, crouch = 1.0) => {
      const idx = angleToIdx(angle), pose = Math.sin(t * (zType === 'boss_stalker' ? 8 : 4.2)) >= 0 ? 1 : 2;
      const dw = Math.round(36 * sc), dh = Math.round(36 * sc * crouch), dx = Math.round(ix - 18 * sc), dy = Math.round(iy - 27 * sc * crouch - hoverZ);
      const uo = SPR.upper[zType] || SPR.upper.boss_brute;
      if (zType !== 'boss_archon') c2.drawImage(SPR.lower.boss[idx][pose], dx, dy, dw, dh);
      c2.drawImage(((hitFlash || silhouette) ? uo.flash : uo.normal)[idx], dx, dy, dw, dh);
    };

    if (zType === 'boss_brute') {
      drawBase(0, 1.0);
      const armA = angle + 0.55 + (state === 'brute_charge_windup' ? -1.0 : Math.sin(t * 4.5) * 0.22);
      const sx = ix + perpX * 7 * sc, sy = iy - 9 * sc, ex = sx + Math.cos(armA) * 10 * sc, ey = sy + Math.sin(armA) * 7 * sc;
      c2.strokeStyle = hitFlash ? '#fff' : '#a84452'; c2.lineWidth = Math.max(2, Math.round(3 * sc * 0.5));
      c2.beginPath(); c2.moveTo(Math.round(sx), Math.round(sy)); c2.lineTo(Math.round(ex), Math.round(ey)); c2.stroke();
      c2.fillStyle = hitFlash ? '#fff' : '#d9ccb2'; c2.fillRect(Math.round(ex - 4), Math.round(ey - 4), 8, 8);
      c2.strokeStyle = '#0d1017'; c2.lineWidth = 1; c2.strokeRect(Math.round(ex - 4), Math.round(ey - 4), 8, 8);
    } else if (zType === 'boss_queen') {
      drawBase(0, 1.0);
      const sacPulse = 1 + Math.sin(t * 6) * 0.14 + (state === 'queen_spit_windup' ? 0.24 * stateFrac : 0);
      const bx = Math.round(ix - cos * 6 * sc), by = Math.round(iy - 10 * sc - sin * 3 * sc);
      c2.fillStyle = hitFlash ? '#fff' : '#6de858';
      c2.beginPath(); c2.ellipse(bx, by, Math.round(5.5 * sc * sacPulse), Math.round(4 * sc * sacPulse), 0, 0, Math.PI * 2); c2.fill();
      c2.strokeStyle = '#183a14'; c2.lineWidth = 1; c2.stroke();
    } else if (zType === 'boss_stalker') {
      drawBase(0, 0.84);
      for (const side of [-1, 1]) {
        const bx = Math.round(ix + perpX * side * 7 * sc), by = Math.round(iy - 8 * sc);
        const tx = Math.round(bx + cos * 11 * sc + perpX * side * 2 * sc), ty = Math.round(by + sin * 8 * sc);
        c2.strokeStyle = hitFlash ? '#fff' : '#d866ff'; c2.lineWidth = 2;
        c2.beginPath(); c2.moveTo(bx, by); c2.lineTo(tx, ty); c2.stroke();
      }
    } else if (zType === 'boss_overlord') {
      drawBase(0, 1.06);
      const slamLift = state === 'overlord_slam_windup' ? -stateFrac * 12 : 0;
      for (const side of [-1, 1]) {
        const gx = Math.round(ix + perpX * side * 9 * sc + cos * 3 * sc), gy = Math.round(iy - 11 * sc + slamLift + perpY * side * 3);
        c2.fillStyle = hitFlash ? '#fff' : '#2a222a'; c2.fillRect(gx - 4, gy - 4, 8, 8);
        c2.fillStyle = hitFlash ? '#fff' : '#e2aa3e'; c2.fillRect(gx - 3, gy - 3, 6, 3);
      }
    } else if (zType === 'boss_goliath') {
      drawBase(0, 1.05);
      const shX = ix + cos * 9 * sc, shY = iy - 10 * sc + sin * 6 * sc;
      c2.save();
      c2.strokeStyle = hitFlash ? '#ffffff' : '#38d2ff'; c2.lineWidth = 3;
      c2.beginPath(); c2.arc(Math.round(shX), Math.round(shY), Math.round(11 * sc * 0.55), angle - 0.78, angle + 0.78); c2.stroke();
      c2.strokeStyle = 'rgba(122,247,255,0.45)'; c2.lineWidth = 6;
      c2.beginPath(); c2.arc(Math.round(shX), Math.round(shY), Math.round(10 * sc * 0.55), angle - 0.72, angle + 0.72); c2.stroke();
      c2.restore();
    } else if (zType === 'boss_archon') {
      const hoverZ = 10 + Math.sin(t * 2.8) * 6;
      drawBase(hoverZ, 1.0);
      for (let k = 0; k < 3; k++) {
        const oa = t * 2.8 + (k * Math.PI * 2) / 3;
        const ox = Math.round(ix + Math.cos(oa) * 20), oy = Math.round(iy - hoverZ - 16 + Math.sin(oa) * 7);
        c2.fillStyle = hitFlash ? '#fff' : '#d96bff'; c2.fillRect(ox - 3, oy - 3, 6, 6);
        c2.fillStyle = '#fff'; c2.fillRect(ox - 1, oy - 1, 2, 2);
      }
    } else {
      drawBase(0, 1.0);
    }
  }

  function drawPlayerWeapon(c2, cx, cy, angle, weaponKey, recoilKick = 0, reloading = false) {
    if (!DS.getWeaponSprite) return;
    const spr = DS.getWeaponSprite(weaponKey);
    c2.save(); c2.translate(Math.round(cx - Math.cos(angle) * recoilKick), Math.round(cy - Math.sin(angle) * recoilKick * 0.75));
    const facingLeft = Math.cos(angle) < 0;
    c2.rotate(angle + (reloading ? (facingLeft ? -0.58 : 0.58) : 0));
    if (facingLeft) c2.scale(1, -1);
    c2.drawImage(spr, -4, -5, 22, 11); c2.restore();
  }

  function drawPortrait(cv, classId) {
    if (!cv) return;
    const c2 = cv.getContext('2d'); c2.imageSmoothingEnabled = false; c2.clearRect(0, 0, cv.width, cv.height);
    const g = c2.createRadialGradient(24, 24, 4, 24, 24, 24);
    g.addColorStop(0, classId === 'heavy' ? 'rgba(226,170,62,0.22)' : classId === 'recon' ? 'rgba(56,210,255,0.24)' : classId === 'medic' ? 'rgba(52,199,104,0.22)' : 'rgba(242,155,41,0.22)');
    g.addColorStop(1, 'rgba(10,14,20,0.95)'); c2.fillStyle = g; c2.fillRect(0, 0, 48, 48);
    const idx = angleToIdx(Math.PI * 0.35);
    c2.save(); c2.translate(24, 34); c2.scale(1.65, 1.65);
    c2.fillStyle = 'rgba(0,0,0,0.45)'; c2.beginPath(); c2.ellipse(0, 1, 6, 3, 0, 0, Math.PI * 2); c2.fill();
    c2.drawImage(SPR.lower.soldier[idx][0], -14, -20); c2.drawImage((SPR.upper[classId] || SPR.upper.assault).default[idx], -14, -20);
    c2.restore();
  }

  function drawTurntable(cv, classId, time) {
    if (!cv) return;
    const c2 = cv.getContext('2d'), w = cv.width, h = cv.height;
    c2.imageSmoothingEnabled = false; c2.clearRect(0, 0, w, h);
    c2.fillStyle = '#090e15'; c2.fillRect(0, 0, w, h);
    c2.strokeStyle = 'rgba(56,210,255,0.09)'; c2.lineWidth = 1;
    for (let x = 0; x < w; x += 16) { c2.beginPath(); c2.moveTo(x, 0); c2.lineTo(x, h); c2.stroke(); }
    for (let y = 0; y < h; y += 16) { c2.beginPath(); c2.moveTo(0, y); c2.lineTo(w, y); c2.stroke(); }
    const ang = time * 1.15, idx = angleToIdx(ang), pulse = 0.6 + Math.sin(time * 3.5) * 0.2;
    const drawPad = (px, py, rx, color) => { c2.strokeStyle = color; c2.lineWidth = 1.5; c2.beginPath(); c2.ellipse(px, py, rx, rx * 0.42, 0, 0, Math.PI * 2); c2.stroke(); c2.fillStyle = 'rgba(0,0,0,0.5)'; c2.beginPath(); c2.ellipse(px, py, rx * 0.78, rx * 0.30, 0, 0, Math.PI * 2); c2.fill(); };
    drawPad(44, 128, 25, `rgba(56,210,255,${pulse})`);
    c2.save(); c2.translate(44, 124); c2.scale(2.2, 2.2);
    c2.drawImage(SPR.lower.soldier[idx][0], -14, -20); c2.drawImage((SPR.upper[classId] || SPR.upper.assault).default[idx], -14, -20 + Math.sin(time * 4) * 0.5);
    c2.restore();
    const cls = DS.CLASSES[classId] || DS.CLASSES.assault;
    if (DS.getWeaponSprite) c2.drawImage(DS.getWeaponSprite(cls.primaryKey), 26, Math.round(62 + Math.sin(time * 3) * 2), 36, 18);
    drawPad(118, 128, 24, `rgba(242,155,41,${pulse})`);
    c2.save(); c2.translate(118, 124); c2.scale(2.2, 2.2); c2.drawImage(SPR.turretBase, -12, -17);
    const showMk2 = Math.floor(time * 0.4) % 2 === 1; c2.drawImage((showMk2 ? SPR.turretMk2Head : SPR.turretHead)[idx], -12, showMk2 ? -18 : -17); c2.restore();

    drawPad(208, 134, 38, `rgba(255,212,71,${pulse})`);
    const mechCycle = (time * 0.55) % 4, isFiring = mechCycle >= 1.5 && mechCycle < 2.8, isSiloOpen = mechCycle >= 2.8, fWave = Math.sin(time * 24);
    drawArticulatedMech(
      c2, 208, 134, ang, ang, time * 5.2, true,
      isFiring && fWave > 0 ? fWave * 3.4 : 0, isFiring && fWave < 0 ? -fWave * 3.4 : 0,
      isFiring && fWave > 0.65 ? 0.05 : 0, isFiring && fWave < -0.65 ? 0.05 : 0,
      isSiloOpen, 2.0, false, 0
    );
  }

  function drawMapPreview(cv, mapId) {
    if (!cv) return;
    const c2 = cv.getContext('2d'), w = cv.width, h = cv.height; c2.imageSmoothingEnabled = false;
    const mw = mapId === 'city' ? 2000 : 800, mh = mapId === 'city' ? 1500 : 540, sx = w / mw, sy = h / mh;
    c2.fillStyle = mapId === 'bunker' ? '#151922' : mapId === 'outpost' ? '#273922' : '#181c23'; c2.fillRect(0, 0, w, h);
    if (mapId === 'city') {
      c2.fillStyle = '#b58d38'; for (let x = 80; x < 1920; x += 140) { c2.fillRect(x * sx, 138 * sy, 60 * sx, 1); c2.fillRect(x * sx, 1360 * sy, 60 * sx, 1); }
      const mb = DS.map.CITY_MAIN_BLDG, ob = DS.map.CITY_OUTPOST_BLDG, sb = DS.map.CITY_SKYBRIDGE, ah = DS.map.CITY_ATRIUM_HOLE;
      c2.fillStyle = '#475062'; c2.fillRect(mb.x * sx, mb.y * sy, mb.w * sx, mb.h * sy); c2.fillStyle = '#2d333d'; c2.fillRect(ah.x * sx, ah.y * sy, ah.w * sx, ah.h * sy);
      c2.fillStyle = '#404b5e'; c2.fillRect(ob.x * sx, ob.y * sy, ob.w * sx, ob.h * sy); c2.fillStyle = '#627084'; c2.fillRect(sb.x * sx, sb.y * sy, sb.w * sx, sb.h * sy);
      c2.fillStyle = '#f29b29'; c2.fillRect(390 * sx, 410 * sy, 150 * sx, 240 * sy); c2.fillRect(1110 * sx, 840 * sy, 150 * sx, 240 * sy); c2.fillRect(1510 * sx, 810 * sy, 150 * sx, 165 * sy);
      c2.strokeStyle = '#ffd447'; c2.lineWidth = 1; c2.beginPath(); c2.ellipse(830 * sx, 760 * sy, 130 * sx, 130 * sy, 0, 0, Math.PI * 2); c2.stroke();
      c2.fillStyle = '#ff9838'; for (const d of DS.map.getBlastDoorDefs('city')) c2.fillRect(d.x * sx, d.y * sy, Math.max(2, d.w * sx), Math.max(2, d.h * sy));
      c2.fillStyle = '#38d2ff'; for (const e of DS.map.getEmpDefs('city')) c2.fillRect(e.x * sx - 1.5, e.y * sy - 1.5, 3, 3);
    } else if (mapId === 'bunker') { c2.fillStyle = '#2c3340'; c2.fillRect(40 * sx, 40 * sy, 720 * sx, 460 * sy); c2.fillStyle = '#384152'; c2.fillRect(300 * sx, 175 * sy, 200 * sx, 190 * sy); }
    else { c2.fillStyle = '#5a4e39'; c2.fillRect(50 * sx, 250 * sy, 700 * sx, 40 * sy); c2.fillRect(380 * sx, 44 * sy, 40 * sx, 452 * sy); c2.fillStyle = '#575044'; c2.fillRect(DS.map.WATCHTOWER.x * sx, DS.map.WATCHTOWER.y * sy, DS.map.WATCHTOWER.w * sx, DS.map.WATCHTOWER.h * sy); }
    const oc = DS.map.getOverclockPos(mapId); c2.fillStyle = 'rgba(56,210,255,0.48)'; c2.beginPath(); c2.arc(oc.x * sx, oc.y * sy, 5, 0, Math.PI * 2); c2.fill(); c2.fillStyle = '#38d2ff'; c2.fillRect(oc.x * sx - 1.5, oc.y * sy - 1.5, 3, 3);
  }

  function drawZombieShowcase(cv, zType, time) {
    if (!cv || cv.style.display === 'none') return;
    const c2 = cv.getContext('2d'), w = cv.width, h = cv.height; c2.imageSmoothingEnabled = false; c2.clearRect(0, 0, w, h);
    const isBoss = zType.startsWith('boss_') || zType.startsWith('mini_'), isT = zType === 'tank';
    c2.fillStyle = 'rgba(0,0,0,0.48)'; c2.beginPath(); c2.ellipse(w * 0.5, h * 0.82, 16, 7, 0, 0, Math.PI * 2); c2.fill();
    if (isBoss) {
      drawCustomBossParts(c2, zType, w * 0.5, h * 0.80, time * 1.1, zType.startsWith('mini_') ? 1.05 : 0.92, time, 'chase', 0, false);
    } else {
      const idx = angleToIdx(time * 1.1), rawSz = isT ? 32 : 28, baseOff = isT ? 23 : 20, sc = isT ? 1.75 : 1.95, pose = Math.sin(time * 4.5) >= 0 ? 1 : 2;
      const dw = Math.round(rawSz * sc), dh = Math.round(rawSz * sc), dx = Math.round(w * 0.5 - (rawSz * 0.5) * sc), dy = Math.round(h * 0.80 - baseOff * sc + Math.sin(time * 4.5) * 0.6);
      c2.drawImage((isT ? SPR.lower.tank : SPR.lower.zombie)[idx][pose], dx, dy, dw, dh); c2.drawImage((SPR.upper[zType] || SPR.upper.walker).normal[idx], dx, dy, dw, dh);
    }
  }

  DS.art = { drawPortrait, drawTurntable, drawMapPreview, drawZombieShowcase, triggerHitmarker, triggerWaveFanfare };

  function draw25DBox(rx, ry, rw, rh, bz, hz, tc, fc, sc) {
    const [sx, syt] = worldToScreen(rx, ry, bz + hz), [, syb] = worldToScreen(rx, ry + rh, bz), [, syft] = worldToScreen(rx, ry + rh, bz + hz);
    const px = Math.round(sx), pyt = Math.round(syt), pw = Math.round(rw), pht = Math.max(1, Math.round(syft - syt)), phf = Math.max(1, Math.round(syb - syft));
    ctx.fillStyle = fc; ctx.fillRect(px, pyt + pht, pw, phf); ctx.fillStyle = tc; ctx.fillRect(px, pyt, pw, pht);
    ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.fillRect(px, pyt + pht - 1, pw, 1); if (sc) { ctx.fillStyle = sc; ctx.fillRect(px + pw - 2, pyt, 2, pht + phf); }
  }

  function drawWallBlock(w, dim = 1) {
    const bz = w.floor * C.FLOOR_HEIGHT;
    if (w.kind === 'bus_burned') { draw25DBox(w.x, w.y, w.w, w.h, bz, w.heightZ, '#5e4532', '#332419', '#1f1610'); const [wx, wy] = worldToScreen(w.x + 8, w.y + 4, bz + w.heightZ); ctx.fillStyle = '#181412'; for (let i = 0; i < 6; i++) ctx.fillRect(Math.round(wx + i * 17), Math.round(wy + 3), 11, 6); return; }
    if (w.kind === 'heli_wreck') { draw25DBox(w.x, w.y, 76, 36, bz, 18, '#d4dce6', '#697485', '#424b58'); draw25DBox(w.x + 76, w.y + 12, 48, 12, bz + 4, 9, '#b8c3d1', '#5c6675', '#3c434f'); const [hx, hy] = worldToScreen(w.x + 36, w.y + 18, bz + 19); ctx.fillStyle = '#d93d43'; ctx.fillRect(Math.round(hx) - 3, Math.round(hy) - 9, 6, 16); ctx.fillRect(Math.round(hx) - 8, Math.round(hy) - 4, 16, 6); ctx.strokeStyle = '#1e2228'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(hx - 48, hy - 14); ctx.lineTo(hx + 46, hy + 12); ctx.moveTo(hx - 20, hy + 34); ctx.lineTo(hx + 28, hy - 30); ctx.stroke(); return; }
    if (w.kind === 'fence') { const [sx, syTop] = worldToScreen(w.x, w.y, bz + w.heightZ), [, syBot] = worldToScreen(w.x, w.y + w.h, bz); ctx.fillStyle = 'rgba(130,145,160,0.55)'; ctx.fillRect(Math.round(sx), Math.round(syTop), Math.round(w.w), 1); ctx.fillRect(Math.round(sx), Math.round(syBot) - 1, Math.round(w.w), 1); for (let xx = 0; xx < w.w; xx += 6) ctx.fillRect(Math.round(sx + xx), Math.round(syTop), 1, Math.max(2, Math.round(syBot - syTop))); return; }
    if (w.kind === 'bush') { const [sx, sy] = worldToScreen(w.x + w.w * 0.5, w.y + w.h * 0.5, bz), ix = Math.round(sx), iy = Math.round(sy); ctx.fillStyle = '#22351b'; ctx.fillRect(ix - Math.round(w.w * 0.45), iy - 7, Math.round(w.w * 0.9), 8); ctx.fillStyle = '#314d26'; ctx.fillRect(ix - Math.round(w.w * 0.38), iy - 9, Math.round(w.w * 0.76), 7); return; }
    if (w.kind === 'apc_wreck') { draw25DBox(w.x, w.y, w.w, w.h, bz, w.heightZ - 3, '#4c5844', '#2e362a', '#1f241c'); draw25DBox(w.x + 12, w.y + 4, 24, 14, bz + w.heightZ - 3, 5, '#5b6851', '#384132', '#262b22'); return; }
    if (w.kind === 'mil_truck') { draw25DBox(w.x, w.y + 2, 18, w.h - 4, bz, w.heightZ - 2, '#4a5743', '#2e3528', '#1e241b'); draw25DBox(w.x + 19, w.y, 38, w.h, bz, w.heightZ + 1, '#635c47', '#403b2d', '#2b281e'); return; }
    if (w.kind === 'car_police') { draw25DBox(w.x, w.y, w.w, w.h, bz, w.heightZ, '#2f3b4d', '#1c232e', '#141922'); const [sx, sy] = worldToScreen(w.x + 10, w.y + 6, bz + w.heightZ); ctx.fillStyle = '#d4dde8'; ctx.fillRect(Math.round(sx), Math.round(sy), Math.min(20, w.w - 14), 8); ctx.fillStyle = '#4888d4'; ctx.fillRect(Math.round(sx) + 4, Math.round(sy) + 2, 3, 4); ctx.fillStyle = '#d64545'; ctx.fillRect(Math.round(sx) + 8, Math.round(sy) + 2, 3, 4); }
    else if (w.kind === 'car_burned') draw25DBox(w.x, w.y, w.w, w.h, bz, w.heightZ, '#4a352c', '#2c1f1a', '#1b1412');
    else if (w.kind === 'barrier') draw25DBox(w.x, w.y, w.w, w.h, bz, w.heightZ, '#7e8691', '#535a64', '#40464f');
    else if (w.kind === 'sandbag') draw25DBox(w.x, w.y, w.w, w.h, bz, w.heightZ, '#9b8662', '#6e5e44', '#554834');
    else if (w.kind === 'ac_unit') draw25DBox(w.x, w.y, w.w, w.h, bz, w.heightZ, '#788492', '#4f5966', '#3c444f');
    else if (w.kind === 'ledge' || w.kind === 'ledge_low') draw25DBox(w.x, w.y, w.w, w.h, bz, w.heightZ, '#747c88', '#4d545e', '#3a3f48');
    else draw25DBox(w.x, w.y, w.w, w.h, bz, w.heightZ, dim < 1 ? '#575e69' : (DS.state.mapId === 'bunker' ? '#525864' : '#6c7482'), dim < 1 ? '#3b4049' : (DS.state.mapId === 'bunker' ? '#343944' : '#4a515d'), '#2c313b');
  }

  function drawShadow(x, y, z, rx, ry) {
    const [sx, sy] = worldToScreen(x, y, z);
    if (DS.settings.gfxMode === 'phone') { ctx.fillStyle = 'rgba(8,10,14,0.38)'; ctx.fillRect(Math.round(sx - rx), Math.round(sy - 1), Math.round(rx * 2), Math.max(2, Math.round(ry))); return; }
    ctx.fillStyle = 'rgba(8,10,14,0.48)'; ctx.beginPath(); ctx.ellipse(Math.round(sx), Math.round(sy) + 1, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
  }

  function drawStairs(st) {
    const steps = 8, sh = st.h / steps;
    for (let i = 0; i < steps; i++) draw25DBox(st.x + 2, st.y + i * sh, st.w - 4, sh + 1, st.floorLow * C.FLOOR_HEIGHT + (1 - i / steps) * C.FLOOR_HEIGHT - 3, 3, '#8892a2', '#525a68', null);
    const [mx, my] = worldToScreen(st.x + st.w * 0.5, st.y + st.h * 0.5, (st.floorLow + 0.55) * C.FLOOR_HEIGHT);
    ctx.fillStyle = 'rgba(242,155,41,0.92)'; ctx.fillRect(Math.round(mx) - 6, Math.round(my) - 1, 12, 2); ctx.fillRect(Math.round(mx) - 3, Math.round(my) - 4, 6, 3);
    if (st.w >= 100) drawPixelText(ctx, `▲ ${st.floorHigh + 1}F`, Math.round(mx), Math.round(my) + 4, '#ffd447');
  }

  function drawBossTelegraph(z) {
    const [ix, iy] = worldToScreen(z.x, z.y, z.z + 2);
    const maxT = Math.max(0.1, z.maxStateTimer || 0.9), fr = Math.max(0, Math.min(1, 1 - (z.stateTimer || 0) / maxT));
    if (z.state === 'brute_charge_windup' || z.state === 'stalker_dash_windup' || z.state === 'leap_windup') {
      const len = z.state === 'leap_windup' ? 76 : 135, [tx, ty] = worldToScreen(z.x + z.lungeDirX * len, z.y + z.lungeDirY * len, z.z + 2);
      ctx.save(); ctx.strokeStyle = 'rgba(255,55,55,0.45)'; ctx.lineWidth = z.state === 'brute_charge_windup' ? 18 : 11;
      ctx.beginPath(); ctx.moveTo(ix, iy); ctx.lineTo(tx, ty); ctx.stroke();
      ctx.strokeStyle = '#ff3838'; ctx.lineWidth = 2; ctx.setLineDash([4, 3]);
      ctx.beginPath(); ctx.moveTo(ix, iy); ctx.lineTo(ix + (tx - ix) * fr, iy + (ty - iy) * fr); ctx.stroke();
      if (z.state === 'brute_charge_windup') { ctx.setLineDash([]); ctx.fillStyle = `rgba(255,55,55,${0.18 + fr * 0.25})`; ctx.beginPath(); ctx.ellipse(tx, ty, 32 * fr, 32 * fr * C.Y_SQUASH, 0, 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
    } else if (z.state === 'queen_spit_windup' || z.state === 'goliath_barrage_windup') {
      const isQ = z.state === 'queen_spit_windup', spread = isQ ? 0.36 : 0.30;
      ctx.save(); ctx.fillStyle = isQ ? `rgba(112,232,102,${0.16 + fr * 0.22})` : `rgba(56,210,255,${0.16 + fr * 0.22})`;
      ctx.strokeStyle = isQ ? '#84ff66' : '#38d2ff'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(ix, iy); ctx.arc(ix, iy, 145, z.angle - spread, z.angle + spread); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
    } else if (z.state === 'overlord_slam_windup') {
      ctx.save(); ctx.strokeStyle = '#ff3838'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(ix, iy, 88, 88 * C.Y_SQUASH, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = `rgba(255,56,56,${0.18 + fr * 0.25})`; ctx.beginPath(); ctx.ellipse(ix, iy, 88 * fr, 88 * fr * C.Y_SQUASH, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    } else if (z.state === 'archon_laser_windup') {
      const [tx, ty] = worldToScreen(z.x + z.lungeDirX * 260, z.y + z.lungeDirY * 260, z.z + 4);
      ctx.save(); ctx.strokeStyle = `rgba(217,107,255,${0.32 + fr * 0.55})`; ctx.lineWidth = 3 + fr * 9; ctx.beginPath(); ctx.moveTo(ix, iy); ctx.lineTo(tx, ty); ctx.stroke(); ctx.restore();
    }
  }

  function renderFloor(f) {
    const al = DS.fx.floorAlphas[f]; if (al <= 0.02) return;
    const lp = DS.state.players.find(pl => pl.id === DS.net.localPlayerId) || DS.state.players[0];
    const ea = (f === 1 && lp && lp.floor === 0 && al > 0.9 && DS.state.mapId !== 'outpost') ? 0.92 : al;
    ctx.save(); if (ea < 0.99) ctx.globalAlpha = ea;

    const gCache = DS.map.groundCaches[f];
    if (gCache) { if (f === 0) { ctx.fillStyle = DS.state.mapId === 'bunker' ? '#13161c' : DS.state.mapId === 'outpost' ? '#2b3d24' : '#181c23'; ctx.fillRect(0, 0, C.VIEW_W, C.VIEW_H); } const [gx, gy] = worldToScreen(0, 0, f * C.FLOOR_HEIGHT); ctx.drawImage(gCache, Math.round(gx), Math.round(gy)); }

    const S = DS.state;
    for (const d of DS.fx.decals) { if (d.floor !== f) continue; const [dx, dy] = worldToScreen(d.x, d.y, d.z); ctx.fillStyle = d.color; ctx.fillRect(Math.round(dx - d.r * 0.5), Math.round(dy - d.r * 0.3), d.r, Math.max(2, Math.round(d.r * 0.6))); }
    for (const ap of S.acidPools) { if (ap.floor !== f) continue; const [ax, ay] = worldToScreen(ap.x, ap.y, ap.floor * C.FLOOR_HEIGHT); ctx.fillStyle = 'rgba(108,235,84,0.34)'; ctx.beginPath(); ctx.ellipse(Math.round(ax), Math.round(ay), ap.radius, ap.radius * C.Y_SQUASH, 0, 0, Math.PI * 2); ctx.fill(); }
    for (const cd of S.cryoDomes || []) { if (cd.floor !== f) continue; const [cx, cy] = worldToScreen(cd.x, cd.y, cd.floor * C.FLOOR_HEIGHT); ctx.fillStyle = 'rgba(122,247,255,0.22)'; ctx.beginPath(); ctx.ellipse(Math.round(cx), Math.round(cy), cd.radius, cd.radius * C.Y_SQUASH, 0, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = 'rgba(168,250,255,0.85)'; ctx.lineWidth = 1.5; ctx.stroke(); drawPixelText(ctx, `CRYO ${Math.ceil(cd.timer)}S`, Math.round(cx), Math.round(cy) - 10, '#9ef5ff'); }
    for (const sc of S.stimClouds || []) { if (sc.floor !== f) continue; const [sx, sy] = worldToScreen(sc.x, sc.y, sc.floor * C.FLOOR_HEIGHT); ctx.fillStyle = 'rgba(52,199,104,0.20)'; ctx.beginPath(); ctx.ellipse(Math.round(sx), Math.round(sy), sc.radius, sc.radius * C.Y_SQUASH, 0, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = 'rgba(110,255,155,0.75)'; ctx.lineWidth = 1; ctx.stroke(); drawPixelText(ctx, `STIM ${Math.ceil(sc.timer)}S`, Math.round(sx), Math.round(sy) - 10, '#82f3aa'); }
    for (const ar of S.artilleryStrikes || []) { if (ar.floor !== f) continue; const [ax, ay] = worldToScreen(ar.x, ar.y, ar.floor * C.FLOOR_HEIGHT), fr = Math.max(0, 1 - ar.timer / ar.maxTimer); ctx.strokeStyle = 'rgba(255,212,71,0.95)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(Math.round(ax), Math.round(ay), ar.radius, ar.radius * C.Y_SQUASH, 0, 0, Math.PI * 2); ctx.stroke(); ctx.fillStyle = 'rgba(255,70,40,0.28)'; ctx.beginPath(); ctx.ellipse(Math.round(ax), Math.round(ay), ar.radius * fr, ar.radius * fr * C.Y_SQUASH, 0, 0, Math.PI * 2); ctx.fill(); drawPixelText(ctx, 'AIRSTRIKE', Math.round(ax), Math.round(ay) - 3, '#ffd447'); }
    for (const b of S.bullets) { if (b.kind === 'wasp_missile' && (b.targetFloor || 0) === f) { const [lx, ly] = worldToScreen(b.tx, b.ty, f * C.FLOOR_HEIGHT), pulse = 10 + Math.sin(S.time * 18) * 3; ctx.strokeStyle = 'rgba(255,60,60,0.92)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(Math.round(lx), Math.round(ly), pulse, pulse * C.Y_SQUASH, 0, 0, Math.PI * 2); ctx.stroke(); } }
    for (const m of S.mortars) { if (m.floor !== f) continue; const [mx, my] = worldToScreen(m.x, m.y, m.floor * C.FLOOR_HEIGHT), fr = 1 - m.timer / m.maxTimer; ctx.strokeStyle = 'rgba(255,68,68,0.9)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(Math.round(mx), Math.round(my), m.radius, m.radius * C.Y_SQUASH, 0, 0, Math.PI * 2); ctx.stroke(); ctx.fillStyle = 'rgba(255,68,68,0.28)'; ctx.beginPath(); ctx.ellipse(Math.round(mx), Math.round(my), m.radius * fr, m.radius * fr * C.Y_SQUASH, 0, 0, Math.PI * 2); ctx.fill(); }
    for (const ms of S.medStations) { if (ms.floor !== f) continue; const [mx, my] = worldToScreen(ms.x, ms.y, ms.z); ctx.strokeStyle = `rgba(52,199,104,${(1 - ms.pulse) * 0.7})`; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(Math.round(mx), Math.round(my), ms.radius * ms.pulse, ms.radius * ms.pulse * C.Y_SQUASH, 0, 0, Math.PI * 2); ctx.stroke(); }
    for (const z of S.zombies) if (z.floor === f && z.state && z.state.endsWith('_windup')) drawBossTelegraph(z);
    for (const sw of DS.fx.shockwaves) { if (sw.floor !== f) continue; const [wx, wy] = worldToScreen(sw.x, sw.y, sw.z + 4); ctx.strokeStyle = sw.color; ctx.globalAlpha = ea * sw.alpha; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(Math.round(wx), Math.round(wy), sw.r, sw.r * C.Y_SQUASH, 0, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = ea; }
    for (const st of DS.map.stairs) if (st.floorLow === f) drawStairs(st);

    for (const c of DS.fx.casings) { if (Math.abs(c.floorZ - f * C.FLOOR_HEIGHT) > 2) continue; const [cx, cy] = worldToScreen(c.x, c.y, c.z); ctx.save(); ctx.translate(Math.round(cx), Math.round(cy)); ctx.rotate(c.rot || 0); ctx.fillStyle = c.color || '#d9b45b'; ctx.fillRect(-1.5, -0.5, c.kind === 'shell' ? 3 : 2, c.kind === 'energy' ? 2 : 1); ctx.restore(); }
    for (const mg of DS.fx.magDrops || []) { if (Math.abs(mg.floorZ - f * C.FLOOR_HEIGHT) > 2) continue; const [mx, my] = worldToScreen(mg.x, mg.y, mg.z); ctx.save(); ctx.translate(Math.round(mx), Math.round(my)); ctx.rotate(mg.rot); ctx.fillStyle = '#11161d'; ctx.fillRect(-2, -3, 4, 6); ctx.fillStyle = mg.color || '#3c4654'; ctx.fillRect(-1, -2, 2, 4); ctx.restore(); }

    for (const af of DS.fx.afterimages || []) {
      if (af.floor !== f) continue;
      const [ax, ay] = worldToScreen(af.x, af.y, af.z), fal = Math.max(0, af.life / af.maxLife);
      ctx.save(); ctx.globalAlpha = ea * fal * 0.45;
      drawCustomBossParts(ctx, af.type, ax, ay, af.angle, DS.ZOMBIE_SCALE[af.type] || 2.8, S.time, 'stalker_dash', 1, true, true);
      ctx.restore();
    }
    for (const dt of DS.fx.dashTrails || []) {
      if (dt.floor !== f) continue;
      const [tx, ty] = worldToScreen(dt.x, dt.y, dt.z), fal = Math.max(0, dt.life / dt.maxLife);
      ctx.save(); ctx.globalAlpha = ea * fal * 0.50;
      ctx.drawImage((SPR.upper[dt.classId] || SPR.upper.assault).default[angleToIdx(dt.angle)], Math.round(tx) - 14, Math.round(ty) - 20);
      ctx.restore();
    }

    const dl = [];

    for (const wr of mechWrecks) {
      if (wr.floor !== f) continue;
      dl.push({ sortY: wr.y, fn: () => {
        const [wx, wy] = worldToScreen(wr.x, wr.y, wr.z);
        const fadeAlpha = wr.timer < 0.75 ? Math.max(0, wr.timer / 0.75) : 1.0;
        drawShadow(wr.x, wr.y, wr.z, 17, 8);
        ctx.save(); ctx.globalAlpha *= fadeAlpha;
        ctx.drawImage(SPR.mech.wreck[angleToIdx(wr.angle)], Math.round(wx - 20), Math.round(wy - 28));
        ctx.restore();
      } });
    }

    for (const w of DS.map.walls[f] || []) dl.push({ sortY:w.y + w.h, fn:() => drawWallBlock(w, f < (lp ? lp.floor : 0) ? 0.8 : 1) });
    for (const d of S.blastDoors || []) { if (d.floor !== f) continue; dl.push({ sortY:d.y + d.h, fn:() => { if (d.hp > 0) { draw25DBox(d.x, d.y, d.w, d.h, 0, 24, d.hitFlash > 0 ? '#ffd4a8' : '#738091', d.hitFlash > 0 ? '#fff' : '#434d5b', '#2b323d'); const [dx, dy] = worldToScreen(d.x + d.w * 0.5, d.y + d.h * 0.5, 25); ctx.fillStyle = '#111'; ctx.fillRect(Math.round(dx) - 14, Math.round(dy) - 4, 28, 3); ctx.fillStyle = '#f29b29'; ctx.fillRect(Math.round(dx) - 14, Math.round(dy) - 4, Math.max(1, Math.round((d.hp / d.maxHp) * 28)), 3); } else { const [dx, dy] = worldToScreen(d.x + d.w * 0.5, d.y + d.h * 0.5, 0); ctx.strokeStyle = 'rgba(242,155,41,0.45)'; ctx.strokeRect(Math.round(dx - d.w * 0.45), Math.round(dy - d.h * 0.4), Math.round(d.w * 0.9), Math.max(3, Math.round(d.h * 0.6))); drawPixelText(ctx, `$${C.BLAST_DOOR_COST || 75} SEAL`, Math.round(dx), Math.round(dy) - 4, '#ffe09e'); } } }); }
    for (const e of S.empTransformers || []) { if (e.floor !== f) continue; dl.push({ sortY:e.y, fn:() => { drawShadow(e.x, e.y, 0, 9, 4.5); draw25DBox(e.x - 8, e.y - 8, 16, 16, 0, 22, e.cooldown <= 0 ? '#38d2ff' : '#3a424e', e.cooldown <= 0 ? '#1d5678' : '#232830', '#111822'); const [ex, ey] = worldToScreen(e.x, e.y, 24); if (e.cooldown <= 0 && Math.floor(S.time * 10) % 2 === 0) { ctx.fillStyle = '#a8f8ff'; ctx.fillRect(Math.round(ex) - 2, Math.round(ey) - 3, 4, 4); } drawPixelText(ctx, e.cooldown <= 0 ? 'EMP READY' : `EMP ${Math.ceil(e.cooldown)}S`, Math.round(ex), Math.round(ey) - 9, e.cooldown <= 0 ? '#7af7ff' : '#8696ab'); } }); }

    const oc = DS.map.getOverclockPos(S.mapId); if (f === oc.floor) dl.push({ sortY:oc.y, fn:() => { drawShadow(oc.x, oc.y, 0, 7.5, 4); const [ox, oy] = worldToScreen(oc.x, oc.y, 0); ctx.drawImage(SPR.overclock, Math.round(ox) - 14, Math.round(oy) - 20); drawPixelText(ctx, 'OVERCLOCK', Math.round(ox), Math.round(oy) - 25, '#5ce1ff'); } });
    for (const bz of S.braziers) if (bz.floor === f) dl.push({ sortY:bz.y, fn:() => { drawShadow(bz.x, bz.y, 0, 5, 2.8); const [bx, by] = worldToScreen(bz.x, bz.y, 0), ix = Math.round(bx), iy = Math.round(by); ctx.drawImage(SPR.brazier, ix - 10, iy - 14); if (bz.litTimer > 0) { ctx.fillStyle = '#ff8c28'; ctx.fillRect(ix - 3, iy - 16, 6, 5); ctx.fillStyle = '#ffe675'; ctx.fillRect(ix - 2, Math.round(iy - 17 + Math.sin(S.time * 18 + bz.id) * 0.7), 4, 3); } } });
    for (const cd of S.candles) if (cd.floor === f) dl.push({ sortY:cd.y, fn:() => { const [cx, cy] = worldToScreen(cd.x, cd.y, 0), ix = Math.round(cx), iy = Math.round(cy); ctx.drawImage(SPR.candle, ix - 7, iy - 10); if (cd.lit) { ctx.fillStyle = '#ffaa33'; ctx.fillRect(ix - 1, iy - 11, 2, 3); } } });
    for (const cn of S.coins) if (cn.floor === f) dl.push({ sortY:cn.y, fn:() => { const [cx, cy] = worldToScreen(cn.x, cn.y, cn.z + 1 + Math.abs(Math.sin(cn.bob)) * 2); ctx.drawImage(SPR.coin, Math.round(cx) - 6, Math.round(cy) - 8); } });
    for (const br of S.barrels) if (!br.dead && !br.exploded && br.floor === f) dl.push({ sortY:br.y, fn:() => { drawShadow(br.x, br.y, br.z, 4.5, 2.6); const [bx, by] = worldToScreen(br.x, br.y, br.z); ctx.drawImage(SPR.barrel, Math.round(bx) - 11, Math.round(by) - 16); } });
    for (const dc of S.decoys || []) if (dc.floor === f) dl.push({ sortY:dc.y, fn:() => { const [sx, sy] = worldToScreen(dc.x, dc.y, dc.z), ix = Math.round(sx), iy = Math.round(sy); ctx.save(); ctx.globalAlpha = 0.65 + Math.sin(S.time * 16) * 0.2; ctx.strokeStyle = '#38d2ff'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(ix, iy + 1, 10 + (S.time * 24) % 14, 6 + (S.time * 14) % 8, 0, 0, Math.PI * 2); ctx.stroke(); ctx.drawImage(SPR.lower.soldier[0][0], ix - 14, iy - 20); ctx.drawImage(SPR.upper.recon.default[0], ix - 14, iy - 20); ctx.restore(); drawPixelText(ctx, `DECOY ${Math.ceil(dc.timer)}S`, ix, iy - 30, '#7af7ff'); } });

    for (const pk of S.pickups) if (pk.floor === f) dl.push({ sortY:pk.y, fn:() => {
      const bz = pk.z + 2 + Math.sin(pk.bob) * 1.6; drawShadow(pk.x, pk.y, pk.z, 5.5, 3);
      const [sx, sy] = worldToScreen(pk.x, pk.y, bz), ix = Math.round(sx), iy = Math.round(sy);
      if (pk.type === 'supply_chest') {
        ctx.fillStyle = `rgba(255,212,71,${0.28 + Math.sin(S.time * 8) * 0.12})`; ctx.beginPath(); ctx.ellipse(ix, iy - 4, 14, 10, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(255,212,71,0.55)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(ix, iy, 28, 28 * C.Y_SQUASH, 0, 0, Math.PI * 2); ctx.stroke();
        if (pk.captureProg > 0) { ctx.strokeStyle = '#34c768'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(ix, iy, 28, -Math.PI * 0.5, -Math.PI * 0.5 + pk.captureProg * Math.PI * 2); ctx.stroke(); }
        ctx.drawImage(SPR.goldChest, ix - 11, iy - 15);
        drawPixelText(ctx, pk.captureProg > 0 ? `${Math.round(pk.captureProg * 100)}%` : 'MYSTERY CHEST', ix, iy - 24, '#ffd447');
      } else if (pk.type === 'weapon_crate') {
        if (pk.ttl < 10 && Math.floor(pk.ttl * 6) % 2 === 0) return;
        ctx.fillStyle = 'rgba(72,201,255,0.24)'; ctx.fillRect(ix - 10, iy - 14, 20, 14);
        ctx.drawImage(SPR.crate, ix - 10, iy - 14);
        if (DS.getWeaponSprite) ctx.drawImage(DS.getWeaponSprite(pk.weaponKey), ix - 14, iy - 24, 28, 14);
        drawPixelText(ctx, DS.WEAPONS[pk.weaponKey].short, ix, iy - 31, '#9ef5ff');
      } else if (pk.type === 'medkit') { ctx.fillStyle = '#e8eef5'; ctx.fillRect(ix - 4, iy - 5, 8, 5); ctx.fillStyle = '#d93d43'; ctx.fillRect(ix - 1, iy - 4, 2, 3); ctx.fillRect(ix - 2, iy - 3, 4, 1); }
      else if (pk.type === 'candle') { ctx.drawImage(SPR.candle, ix - 7, iy - 10); }
    } });

    for (const ms of S.medStations) if (ms.floor === f) dl.push({ sortY:ms.y, fn:() => { const [mx, my] = worldToScreen(ms.x, ms.y, ms.z); ctx.drawImage(SPR.medStation, Math.round(mx) - 12, Math.round(my) - 16); } });

    for (const t of S.turrets) if (t.floor === f) dl.push({ sortY:t.y, fn:() => {
      const [sx, sy] = worldToScreen(t.x, t.y, t.z), ix = Math.round(sx), iy = Math.round(sy);
      if (t.kind === 'mech') {
        const sm = mechSummons.find(m => m.id === t.id);
        const dropOffsetPx = sm ? -Math.max(0, (sm.timer / sm.maxTimer) - 0.15) * 32 : 0;
        const tr = animTrack.get('mech_' + t.id);
        const visualAngle = tr ? tr.visualAngle : (t.angle || 0);
        const moveAngle = tr ? tr.moveAngle : visualAngle;
        const walkPhase = tr ? tr.walkPhase : (t.stridePhase || 0);
        const moving = Math.hypot(t.vx || 0, t.vy || 0) > 3;
        const recoilL = tr ? tr.armRecoilL : (t.recoilL || 0);
        const recoilR = tr ? tr.armRecoilR : (t.recoilR || 0);
        const flashL = tr ? tr.flashL : 0;
        const flashR = tr ? tr.flashR : 0;
        const siloOpen = (t.siloOpenTimer || 0) > 0 || (tr ? (tr.specialAnimTimer > 0 || tr.strikeAnimTimer > 0) : false);

        drawShadow(t.x, t.y, t.z, 16, 8);
        drawArticulatedMech(ctx, ix, iy, visualAngle, moveAngle, walkPhase, moving, recoilL, recoilR, flashL, flashR, siloOpen, 1.0, t.hitFlash > 0, dropOffsetPx);

        const bw = 34, barY = Math.round(iy - 44 + dropOffsetPx);
        ctx.fillStyle = '#111'; ctx.fillRect(ix - bw * 0.5, barY, bw, 4);
        ctx.fillStyle = '#3ca4ff'; ctx.fillRect(ix - bw * 0.5, barY, Math.max(0, Math.round(((t.armor || 0) / Math.max(1, t.maxArmor || 1)) * bw)), 2);
        ctx.fillStyle = '#34c768'; ctx.fillRect(ix - bw * 0.5, barY + 2, Math.max(1, Math.round((t.hp / Math.max(1, t.maxHp)) * bw)), 2);
        drawPixelText(ctx, 'TITAN MECH', ix, barY - 7, '#ffd447');
      } else if (t.kind === 'mk2') {
        drawShadow(t.x, t.y, t.z, 6, 3.2); ctx.drawImage(SPR.turretBase, ix - 12, iy - 17); ctx.drawImage(SPR.turretMk2Head[angleToIdx(t.angle)], ix - 13, iy - 18);
        ctx.fillStyle = '#111'; ctx.fillRect(ix - 7, iy - 19, 14, 2); ctx.fillStyle = '#5ce1ff'; ctx.fillRect(ix - 7, iy - 19, Math.max(1, Math.round((t.hp / Math.max(1, t.maxHp)) * 14)), 2); drawPixelText(ctx, 'MK. II', ix, iy - 25, '#9ef5ff');
      } else {
        drawShadow(t.x, t.y, t.z, 5.5, 3); ctx.drawImage(SPR.turretBase, ix - 12, iy - 17); ctx.drawImage(SPR.turretHead[angleToIdx(t.angle)], ix - 12, iy - 17);
        ctx.fillStyle = '#111'; ctx.fillRect(ix - 6, iy - 18, 12, 2); ctx.fillStyle = '#34c768'; ctx.fillRect(ix - 6, iy - 18, Math.max(1, Math.round((t.hp / Math.max(1, t.maxHp)) * 12)), 2);
      }
    } });

    for (const g of S.grenades) if (g.floor === f) dl.push({ sortY:g.y, fn:() => { drawShadow(g.x, g.y, f * C.FLOOR_HEIGHT, 3, 2); const [gx, gy] = worldToScreen(g.x, g.y, g.z), ix = Math.round(gx), iy = Math.round(gy); ctx.fillStyle = '#4e5d43'; ctx.fillRect(ix - 2, iy - 3, 4, 4); ctx.fillStyle = Math.floor(g.fuse * 12) % 2 ? '#ff4444' : '#ffe066'; ctx.fillRect(ix - 1, iy - 4, 2, 1); } });

    for (const z of S.zombies) if (z.floor === f) dl.push({ sortY:z.y, fn:() => {
      const [sx, sy] = worldToScreen(z.x, z.y, z.z), ix = Math.round(sx), iy = Math.round(sy);
      const isTrueBoss = z.type.startsWith('boss_'), isMini = z.type.startsWith('mini_'), isBoss = isTrueBoss || isMini, isT = z.type === 'tank';
      const sc = DS.ZOMBIE_SCALE[z.type] || 1.0;

      drawShadow(z.x, z.y, z.z, 5.5 * sc, 3 * sc);
      if (isBoss) {
        const pulse = 1 + Math.sin(S.time * 6) * 0.10;
        ctx.strokeStyle = z.apex ? 'rgba(217,107,255,0.85)' : 'rgba(255,52,52,0.78)'; ctx.lineWidth = isTrueBoss ? 2 : 1;
        ctx.beginPath(); ctx.ellipse(ix, iy + 1, 14 * sc * pulse * 0.55, 7.5 * sc * pulse * 0.55, 0, 0, Math.PI * 2); ctx.stroke();
        const maxT = Math.max(0.1, z.maxStateTimer || 0.9), fr = Math.max(0, Math.min(1, 1 - (z.stateTimer || 0) / maxT));
        drawCustomBossParts(ctx, z.type, ix, iy, z.upperAngle, sc, S.time + z.id * 0.2, z.state, fr, z.hitFlash > 0);
      } else {
        const mv = Math.hypot(z.vx, z.vy) > 4, ss = Math.sin(z.stridePhase), pose = !mv ? 0 : (ss >= 0 ? 1 : 2);
        const bc = mv ? -Math.abs(ss) * Math.min(1.8, sc * 1.2) : Math.sin(S.time * 3 + z.id) * 0.5;
        const sq = z.hitSquash || 0, sxScale = 1 + sq * 0.22, syScale = 1 - sq * 0.18;
        const rawSz = isT ? 32 : 28, baseOff = isT ? 23 : 20, la = isT ? SPR.lower.tank : SPR.lower.zombie, uo = SPR.upper[z.type] || SPR.upper.walker;
        ctx.save(); ctx.translate(ix, iy); ctx.scale(sxScale, syScale);
        const dw = Math.round(rawSz * sc), dh = Math.round(rawSz * sc), dx = Math.round(-(rawSz * 0.5) * sc), dy = Math.round(-baseOff * sc + bc);
        ctx.drawImage(la[angleToIdx(z.angle)][pose], dx, dy, dw, dh);
        ctx.drawImage((z.hitFlash > 0 ? uo.flash : uo.normal)[angleToIdx(z.upperAngle)], dx, dy, dw, dh);
        ctx.restore();
      }
      if (z.stunTimer > 0) { ctx.strokeStyle = '#7af7ff'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(ix, iy - Math.round(14 * sc), 6 * sc, 3 * sc, 0, 0, Math.PI * 2); ctx.stroke(); }
      if (z.slowTimer > 0 || z.cryoDomeSlow) { ctx.fillStyle = 'rgba(130,235,255,0.34)'; ctx.fillRect(ix - Math.round(5 * sc), iy - Math.round(16 * sc), Math.round(10 * sc), Math.round(12 * sc)); }
      if (!isTrueBoss && z.hp < z.maxHp && (isT || isMini || z.type === 'phalanx' || z.type === 'commander' || z.type === 'spawner')) {
        const bw = Math.round(14 * Math.min(1.5, sc)); ctx.fillStyle = '#111'; ctx.fillRect(ix - bw * 0.5, iy - Math.round(23 * sc), bw, 2); ctx.fillStyle = '#e04646'; ctx.fillRect(ix - bw * 0.5, iy - Math.round(23 * sc), Math.max(1, Math.round((z.hp / z.maxHp) * bw)), 2);
      }
    } });

    for (const pl of S.players) if (!pl.dead && pl.floor === f) dl.push({ sortY:pl.y, fn:() => {
      const [sx, sy] = worldToScreen(pl.x, pl.y, pl.z), ix = Math.round(sx), iy = Math.round(sy);
      drawShadow(pl.x, pl.y, pl.z, 5.5, 3);
      if (pl.reconnecting) { ctx.save(); ctx.globalAlpha = 0.48; ctx.drawImage(SPR.lower.soldier[angleToIdx(pl.legsAngle)][0], ix - 14, iy - 20); ctx.drawImage((SPR.upper[pl.classId] || SPR.upper.assault).default[angleToIdx(pl.upperAngle)], ix - 14, iy - 20); ctx.restore(); drawPixelText(ctx, `${pl.name} [RECON]`, ix, iy - 26, '#ffe09e'); return; }
      if (pl.downed) {
        ctx.strokeStyle = pl.isBeingRevived ? 'rgba(52,199,104,0.95)' : 'rgba(235,70,70,0.85)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(ix, iy + 1, 9, 5, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = pl.isBeingRevived ? '#2b8a4e' : '#c43b3b'; ctx.fillRect(ix - 5, iy - 5, 10, 5);
        if (pl.reviveProgress > 0) { ctx.fillStyle = '#111'; ctx.fillRect(ix - 8, iy - 13, 16, 2); ctx.fillStyle = '#34c768'; ctx.fillRect(ix - 8, iy - 13, Math.round(pl.reviveProgress * 16), 2); }
        drawPixelText(ctx, pl.isBeingRevived ? 'REVIVING' : `REV ${Math.ceil(pl.bleedTimer)}S`, ix, iy - 22, pl.isBeingRevived ? '#6fff9d' : '#ff7878'); return;
      }
      const mv = Math.hypot(pl.vx, pl.vy) > 10, ss = Math.sin(pl.stridePhase), pose = !mv ? 0 : (ss >= 0 ? 1 : 2);
      const bc = mv ? -Math.abs(ss) * 1.6 : 0, br = !mv ? Math.sin(S.time * 4.2) * 0.55 : 0;
      const cls = DS.CLASSES[pl.classId] || DS.CLASSES.assault;
      const scA = Math.atan2(-(pl.vy || 0) - 1, -(pl.vx || 0) - Math.cos(pl.upperAngle) * 18);
      const sway = Math.sin((pl.scarfPhase || 0) * 6.5) * 2.2;
      ctx.strokeStyle = cls.scarf || '#f29b29'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(ix, Math.round(iy - 11 + bc)); ctx.lineTo(Math.round(ix + Math.cos(scA) * 6 + sway * 0.5), Math.round(iy - 9 + Math.sin(scA) * 3 + bc + sway * 0.3)); ctx.stroke();
      ctx.save(); ctx.translate(ix, iy); ctx.scale(pl.squashX || 1, pl.squashY || 1);
      ctx.drawImage(SPR.lower.soldier[angleToIdx(pl.legsAngle)][pose], -14, Math.round(-20 + bc));
      ctx.drawImage((SPR.upper[pl.classId] || SPR.upper.assault)[pl.activeSlot === 1 ? 'alt' : 'default'][angleToIdx(pl.upperAngle)], Math.round(-14 + pl.leanX), Math.round(-20 + bc + br + pl.leanY));
      ctx.restore();
      const sl = DS.sim.getActiveSlot(pl);
      if (sl && sl.key) drawPlayerWeapon(ctx, ix + Math.cos(pl.upperAngle) * 3 + pl.leanX, iy - 9 + bc + br + pl.leanY, pl.upperAngle, sl.key, pl.recoilKick || 0, !!pl.reloading);
      if (pl.overdriveTimer > 0) { ctx.strokeStyle = '#d96bff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(ix, iy + 1, 9, 5, 0, 0, Math.PI * 2); ctx.stroke(); }
      else if (pl.buffTimer > 0) { ctx.strokeStyle = 'rgba(72,201,255,0.75)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(ix, iy + 1, 7, 4, 0, 0, Math.PI * 2); ctx.stroke(); }
      if (pl.hitFlash > 0) { ctx.fillStyle = 'rgba(255,70,70,0.55)'; ctx.fillRect(ix - 4, iy - 15, 8, 12); }
      drawPixelText(ctx, pl.name, ix, iy - 27, pl.id === DS.net.localPlayerId ? '#ffe07d' : '#9dd4ff');
    } });

    dl.sort((a, b) => a.sortY - b.sortY);
    for (let i = 0; i < dl.length; i++) dl[i].fn();

    for (const sm of mechSummons) if (sm.floor === f) drawMechSummonFX(sm);
    for (const sm of DS.fx.smokeTrails || []) { const [sx, sy] = worldToScreen(sm.x, sm.y, sm.z); ctx.save(); ctx.globalAlpha = Math.max(0, sm.life / sm.maxLife) * 0.72; ctx.fillStyle = sm.col; ctx.fillRect(Math.round(sx) - 1, Math.round(sy) - 1, 3, 3); ctx.restore(); }

    for (const b of S.bullets) {
      if (b.kind !== 'wasp_missile' && b.floor !== f) continue;
      const [bx1, by1] = worldToScreen(b.prevX, b.prevY, b.prevZ), [bx2, by2] = worldToScreen(b.x, b.y, b.z);
      if (b.kind === 'wasp_missile') { ctx.strokeStyle = '#ff9838'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(bx1, by1); ctx.lineTo(bx2, by2); ctx.stroke(); ctx.fillStyle = '#38d2ff'; ctx.fillRect(Math.round(bx2) - 2, Math.round(by2) - 2, 4, 4); ctx.fillStyle = '#fff'; ctx.fillRect(Math.round(bx2) - 1, Math.round(by2) - 1, 2, 2); }
      else if (b.kind === 'flame' || b.kind === 'thermal') { const t = b.life / b.maxLife; ctx.fillStyle = b.kind === 'thermal' ? (t > 0.55 ? '#b9f5ff' : '#ff6ee6') : (t > 0.65 ? '#fff3a8' : t > 0.35 ? '#ff9d2e' : '#e03e1a'); ctx.fillRect(Math.round(bx2) - 1, Math.round(by2) - 1, t > 0.5 ? 2 : 3, t > 0.5 ? 2 : 3); }
      else if (b.kind === 'cryo') { ctx.fillStyle = '#bff8ff'; ctx.fillRect(Math.round(bx2) - 1, Math.round(by2) - 1, 3, 3); }
      else if (b.kind === 'plasma') { ctx.fillStyle = '#5ce1ff'; ctx.fillRect(Math.round(bx2) - 1, Math.round(by2) - 1, 3, 3); ctx.fillStyle = '#fff'; ctx.fillRect(Math.round(bx2), Math.round(by2), 1, 1); }
      else if (b.kind === 'xbolt' || b.kind === 'cryo_bolt' || b.kind === 'flame_bolt') { ctx.strokeStyle = b.kind === 'cryo_bolt' ? '#a8f8ff' : b.kind === 'flame_bolt' ? '#ff7b33' : '#ffbe55'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(bx1, by1); ctx.lineTo(bx2, by2); ctx.stroke(); }
      else if (b.kind === 'tesla' || b.kind === 'gauss' || b.kind === 'smart') { ctx.strokeStyle = b.kind === 'smart' ? '#ffd447' : b.kind === 'gauss' ? '#7af7ff' : '#66f0ff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(bx1, by1); ctx.lineTo(bx2, by2); ctx.stroke(); }
      else if (b.kind === 'rocket' || b.kind === 'grenade' || b.kind === 'cluster_rocket' || b.kind === 'micro_missile') { ctx.strokeStyle = b.color; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(bx1, by1); ctx.lineTo(bx2, by2); ctx.stroke(); ctx.fillStyle = '#fff'; ctx.fillRect(Math.round(bx2) - 1, Math.round(by2) - 1, 2, 2); }
      else { ctx.strokeStyle = b.color; ctx.lineWidth = (b.pierce > 1 || (b.tier || 0) >= 3 || b.kind === 'sniper') ? 2 : 1; ctx.beginPath(); ctx.moveTo(bx1, by1); ctx.lineTo(bx2, by2); ctx.stroke(); }
    }
    for (const ep of S.enemyProjectiles) { if (ep.floor !== f) continue; const [ex, ey] = worldToScreen(ep.x, ep.y, ep.z); ctx.fillStyle = ep.color || '#8aff59'; ctx.fillRect(Math.round(ex) - 2, Math.round(ey) - 2, 4, 4); ctx.fillStyle = ep.color ? '#ffd8d0' : '#ebffd9'; ctx.fillRect(Math.round(ex) - 1, Math.round(ey) - 1, 2, 2); }
    for (const mf of DS.fx.muzzleFlashes) { if (mf.floor !== f) continue; const [fx, fy] = worldToScreen(mf.x, mf.y, mf.z); ctx.fillStyle = mf.color; ctx.fillRect(Math.round(fx) - 2, Math.round(fy) - 2, 4, 4); ctx.fillStyle = '#fff'; ctx.fillRect(Math.round(fx) - 1, Math.round(fy) - 1, 2, 2); }
    for (const ex of DS.fx.explosions) { if (ex.floor !== f) continue; const [xx, xy] = worldToScreen(ex.x, ex.y, ex.z + 4), fr = ex.life / ex.maxLife; ctx.fillStyle = `rgba(255,130,40,${fr * 0.65})`; ctx.beginPath(); ctx.ellipse(Math.round(xx), Math.round(xy), ex.r, ex.r * C.Y_SQUASH, 0, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = `rgba(255,240,150,${fr})`; ctx.lineWidth = 2; ctx.stroke(); }
    ctx.restore();
  }

  function carveCircle(lx, ly, r, strength = 1) { const g = lightCtx.createRadialGradient(lx, ly, 1, lx, ly, r); g.addColorStop(0, `rgba(255,255,255,${strength})`); g.addColorStop(0.6, `rgba(255,255,255,${strength * 0.55})`); g.addColorStop(1, 'rgba(255,255,255,0)'); lightCtx.fillStyle = g; lightCtx.beginPath(); lightCtx.arc(lx, ly, r, 0, Math.PI * 2); lightCtx.fill(); }
  function carveCone(sx, sy, ang, len, spread) { const g = lightCtx.createRadialGradient(sx, sy, 4, sx, sy, len); g.addColorStop(0, 'rgba(255,255,255,0.98)'); g.addColorStop(0.7, 'rgba(255,255,255,0.75)'); g.addColorStop(1, 'rgba(255,255,255,0)'); lightCtx.fillStyle = g; lightCtx.beginPath(); lightCtx.moveTo(sx, sy); lightCtx.arc(sx, sy, len, ang - spread, ang + spread); lightCtx.closePath(); lightCtx.fill(); }

  function renderLighting() {
    const S = DS.state, isBunker = S.mapId === 'bunker', isOutpost = S.mapId === 'outpost', isRain = (S.mapId === 'city' && S.wave >= 11 && DS.fx.running);
    const lamps = DS.map.getMapLamps ? DS.map.getMapLamps(S.mapId) : [];
    if (isBunker || isRain) {
      lightCtx.globalCompositeOperation = 'source-over'; lightCtx.clearRect(0, 0, C.VIEW_W, C.VIEW_H);
      lightCtx.fillStyle = isBunker ? 'rgba(2,3,6,0.97)' : 'rgba(6,10,18,0.52)'; lightCtx.fillRect(0, 0, C.VIEW_W, C.VIEW_H);
      lightCtx.globalCompositeOperation = 'destination-out';
      for (const pl of S.players) { if (pl.dead || pl.reconnecting) continue; const [px, py] = worldToScreen(pl.x, pl.y, pl.z + 8); carveCircle(px, py + 4, isBunker ? 14 : 24, 0.85); if (!pl.downed) carveCone(px, py, pl.upperAngle, isBunker ? 118 : 112, 0.46); }
      const oc = DS.map.getOverclockPos(S.mapId), [ocx, ocy] = worldToScreen(oc.x, oc.y, 10); carveCircle(ocx, ocy, 34, 0.72);
      for (const mf of DS.fx.muzzleFlashes) { const [fx, fy] = worldToScreen(mf.x, mf.y, mf.z); carveCircle(fx, fy, 17, 0.85); }
      for (const el of DS.fx.explosionLights) { const [ex, ey] = worldToScreen(el.x, el.y, el.z + 4); carveCircle(ex, ey, el.r, Math.min(1, (el.life / el.maxLife) * 1.4)); }
      for (const b of S.bullets) if (b.kind === 'flame' || b.kind === 'thermal') { const [bx, by] = worldToScreen(b.x, b.y, b.z); carveCircle(bx, by, 42, 0.92); }
      for (const bz of S.braziers) if (bz.litTimer > 0) { const [bx, by] = worldToScreen(bz.x, bz.y, 8); carveCircle(bx, by, 62, 0.96); }
      for (const cd of S.candles) if (cd.lit) { const [cx, cy] = worldToScreen(cd.x, cd.y, 4); carveCircle(cx, cy, 46, 0.92); }
      for (const pk of S.pickups) if (pk.type === 'supply_chest') { const [px, py] = worldToScreen(pk.x, pk.y, pk.z + 4); carveCircle(px, py, 36, 0.88); }
      for (const lp of lamps) { const fl = Math.sin(S.time * lp.speed + lp.phase) > -0.65 ? 0.58 : 0.16; const [lx, ly] = worldToScreen(lp.x, lp.y, lp.floor * C.FLOOR_HEIGHT + 16); carveCircle(lx, ly, lp.rad, isBunker ? fl * 0.65 : fl); }
      for (const sm of mechSummons) { const [sx, sy] = worldToScreen(sm.x, sm.y, sm.z + 12); carveCircle(sx, sy, 68, 0.96); }
      ctx.drawImage(lightCanvas, 0, 0);
    }
    if (DS.settings.gfxMode !== 'phone' && (isBunker || isOutpost || isRain)) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; for (const lp of lamps) { const fl = Math.sin(S.time * lp.speed + lp.phase) > -0.65 ? 1 : 0.25; const [lx, ly] = worldToScreen(lp.x, lp.y, lp.floor * C.FLOOR_HEIGHT + 16); ctx.globalAlpha = fl; ctx.fillStyle = lp.color; ctx.beginPath(); ctx.arc(lx, ly, lp.rad * 0.72, 0, Math.PI * 2); ctx.fill(); } ctx.restore(); }
    if (isRain) { ctx.strokeStyle = 'rgba(155,195,255,0.42)'; ctx.lineWidth = 1; ctx.beginPath(); for (const rd of DS.fx.rainDrops) { ctx.moveTo(Math.round(rd.x), Math.round(rd.y)); ctx.lineTo(Math.round(rd.x - 2), Math.round(rd.y + 5)); } ctx.stroke(); }
  }

  // ===== DE-OVERLAPPED SMART EDGE-OF-SCREEN POINTERS =====
  const EDGE_MIN_X = 24, EDGE_MAX_X = C.VIEW_W - 24, EDGE_MIN_Y = 38, EDGE_MAX_Y = C.VIEW_H - 36;
  const EDGE_W = EDGE_MAX_X - EDGE_MIN_X, EDGE_H = EDGE_MAX_Y - EDGE_MIN_Y, EDGE_PERIM = 2 * (EDGE_W + EDGE_H);

  function pointToPerimeter(x, y) {
    const cx = Math.max(EDGE_MIN_X, Math.min(EDGE_MAX_X, x)), cy = Math.max(EDGE_MIN_Y, Math.min(EDGE_MAX_Y, y));
    const dTop = Math.abs(cy - EDGE_MIN_Y), dBot = Math.abs(EDGE_MAX_Y - cy), dLeft = Math.abs(cx - EDGE_MIN_X), dRight = Math.abs(EDGE_MAX_X - cx);
    const m = Math.min(dTop, dBot, dLeft, dRight);
    if (m === dTop) return cx - EDGE_MIN_X;
    if (m === dRight) return EDGE_W + (cy - EDGE_MIN_Y);
    if (m === dBot) return EDGE_W + EDGE_H + (EDGE_MAX_X - cx);
    return 2 * EDGE_W + EDGE_H + (EDGE_MAX_Y - cy);
  }

  function perimeterToPoint(s) {
    let p = ((s % EDGE_PERIM) + EDGE_PERIM) % EDGE_PERIM;
    if (p <= EDGE_W) return [EDGE_MIN_X + p, EDGE_MIN_Y]; p -= EDGE_W;
    if (p <= EDGE_H) return [EDGE_MAX_X, EDGE_MIN_Y + p]; p -= EDGE_H;
    if (p <= EDGE_W) return [EDGE_MAX_X - p, EDGE_MAX_Y]; p -= EDGE_W;
    return [EDGE_MIN_X, EDGE_MAX_Y - p];
  }

  function renderAllEdgePointers() {
    const S = DS.state, localP = S.players.find(pl => pl.id === DS.net.localPlayerId) || S.players[0];
    if (!localP) return;
    const badges = [];
    const pushBadge = (wx, wy, wz, color, badgeText, labelText, prio) => {
      const [mx, my] = worldToScreen(wx, wy, wz);
      if (mx >= 10 && mx <= C.VIEW_W - 10 && my >= 14 && my <= C.VIEW_H - 14) return;
      const ang = Math.atan2(my - C.VIEW_H * 0.5, mx - C.VIEW_W * 0.5), dx = Math.cos(ang), dy = Math.sin(ang);
      const tX = Math.abs(dx) > 0.001 ? ((dx > 0 ? EDGE_MAX_X : EDGE_MIN_X) - C.VIEW_W * 0.5) / dx : 99999;
      const tY = Math.abs(dy) > 0.001 ? ((dy > 0 ? EDGE_MAX_Y : EDGE_MIN_Y) - C.VIEW_H * 0.5) / dy : 99999;
      const t = Math.min(tX, tY);
      const ex = Math.max(EDGE_MIN_X, Math.min(EDGE_MAX_X, C.VIEW_W * 0.5 + dx * t));
      const ey = Math.max(EDGE_MIN_Y, Math.min(EDGE_MAX_Y, C.VIEW_H * 0.5 + dy * t));
      const distM = Math.max(1, Math.round(Math.hypot(wx - localP.x, wy - localP.y) / 14));
      badges.push({ ex, ey, s: pointToPerimeter(ex, ey), ang, color, badgeText, labelText: `${labelText}${distM}M`, prio });
    };

    if (S.players.length > 1) {
      for (const m of S.players) {
        if (m.id === localP.id || m.dead) continue;
        const pulseDown = m.downed && (Math.floor(S.time * 6) % 2 === 0);
        pushBadge(m.x, m.y, m.z + 8, m.reconnecting ? '#f29b29' : m.downed ? (pulseDown ? '#ff3838' : '#ff8c8c') : '#34c768', m.name.slice(0, 7), m.downed ? '+REV ' : '', m.downed ? 0 : 4);
      }
    }
    for (const pk of S.pickups) if (pk.type === 'supply_chest') pushBadge(pk.x, pk.y, pk.z, '#ffd447', 'CHEST', `${pk.floor + 1}F `, 1);
    if (S.waveState === 'active' && S.zombiesToSpawn === 0 && S.zombies.length > 0 && S.zombies.length <= 3) {
      for (const z of S.zombies) pushBadge(z.x, z.y, z.z, '#ff4d4d', 'ZOMBIE', `${z.floor + 1}F `, 2);
    }
    const sl = DS.sim.getActiveSlot(localP);
    if (sl && !DS.WEAPONS[sl.key].mythic && (sl.tier || 0) < 3) {
      const next = DS.OVERCLOCK_TIERS[(sl.tier || 0) + 1];
      if (next && localP.coins >= next.cost) {
        const oc = DS.map.getOverclockPos(S.mapId);
        pushBadge(oc.x, oc.y, oc.floor * C.FLOOR_HEIGHT, '#38d2ff', 'OC RDY', `${oc.floor + 1}F `, 3);
      }
    }

    if (!badges.length) return;
    badges.sort((a, b) => (a.prio - b.prio) || (a.s - b.s));
    const MIN_SEP = 42;
    for (let iter = 0; iter < 8; iter++) {
      let moved = false;
      for (let i = 0; i < badges.length; i++) {
        for (let j = i + 1; j < badges.length; j++) {
          const a = badges[i], b = badges[j], dist = Math.hypot(a.ex - b.ex, a.ey - b.ey);
          if (dist < MIN_SEP) {
            let ds = b.s - a.s; if (ds > EDGE_PERIM * 0.5) ds -= EDGE_PERIM; if (ds < -EDGE_PERIM * 0.5) ds += EDGE_PERIM;
            const dir = ds >= 0 ? 1 : -1, push = (MIN_SEP - dist) * 0.55 + 1.5;
            a.s = ((a.s - dir * push) % EDGE_PERIM + EDGE_PERIM) % EDGE_PERIM;
            b.s = ((b.s + dir * push) % EDGE_PERIM + EDGE_PERIM) % EDGE_PERIM;
            const pa = perimeterToPoint(a.s), pb = perimeterToPoint(b.s);
            a.ex = pa[0]; a.ey = pa[1]; b.ex = pb[0]; b.ey = pb[1];
            moved = true;
          }
        }
      }
      if (!moved) break;
    }

    for (const bg of badges) {
      const ix = Math.round(bg.ex), iy = Math.round(bg.ey);
      ctx.save(); ctx.translate(ix, iy); ctx.rotate(bg.ang); ctx.fillStyle = bg.color;
      ctx.beginPath(); ctx.moveTo(11, 0); ctx.lineTo(5, -3.5); ctx.lineTo(5, 3.5); ctx.closePath(); ctx.fill(); ctx.restore();
      drawPixelText(ctx, bg.badgeText, ix, iy - 8, bg.color, 'rgba(8,10,15,0.88)');
      drawPixelText(ctx, bg.labelText, ix, iy + 2, '#fff', 'rgba(8,10,15,0.82)');
    }
  }

  function renderRadar() {
    let p = DS.state.players.find(pl => pl.id === DS.net.localPlayerId) || DS.state.players[0];
    if (p && p.dead) p = DS.state.players.find(pl => !pl.dead && !pl.downed) || DS.state.players.find(pl => !pl.dead) || p;
    if (!p) return;
    const w = 96, c = 48, scale = DS.state.mapId === 'city' ? 0.14 : 0.22;
    radarCtx.clearRect(0, 0, w, w); radarCtx.save(); radarCtx.beginPath(); radarCtx.arc(c, c, c - 2, 0, Math.PI * 2); radarCtx.clip();
    radarCtx.strokeStyle = 'rgba(56,210,255,0.16)'; radarCtx.lineWidth = 1; radarCtx.beginPath(); radarCtx.arc(c, c, 20, 0, Math.PI * 2); radarCtx.arc(c, c, 36, 0, Math.PI * 2); radarCtx.stroke();
    radarCtx.fillStyle = 'rgba(120,150,180,0.45)'; for (const wl of DS.map.walls[p.floor] || []) { if (wl.kind === 'bush') continue; radarCtx.fillRect(c + (wl.x - p.x) * scale, c + (wl.y - p.y) * scale, Math.max(1.5, wl.w * scale), Math.max(1.5, wl.h * scale)); }
    radarCtx.fillStyle = '#38d2ff'; for (const st of DS.map.stairs) if (st.floorLow === p.floor || st.floorHigh === p.floor) radarCtx.fillRect(c + (st.x + st.w * 0.5 - p.x) * scale - 2, c + (st.y + st.h * 0.5 - p.y) * scale - 2, 4, 4);
    for (const pk of DS.state.pickups) if (pk.type === 'supply_chest') { radarCtx.fillStyle = '#ffd447'; radarCtx.fillRect(c + (pk.x - p.x) * scale - 2, c + (pk.y - p.y) * scale - 2, 4, 4); }
    for (const z of DS.state.zombies) { const isB = z.type.startsWith('boss_') || z.type.startsWith('mini_'); radarCtx.fillStyle = isB ? '#ffd447' : z.floor !== p.floor ? 'rgba(255,70,70,0.45)' : '#ff4444'; radarCtx.beginPath(); radarCtx.arc(c + (z.x - p.x) * scale, c + (z.y - p.y) * scale, isB ? 3.2 : 1.7, 0, Math.PI * 2); radarCtx.fill(); }
    for (const t of DS.state.turrets) if (t.kind === 'mech') { radarCtx.fillStyle = '#ffaa22'; radarCtx.fillRect(c + (t.x - p.x) * scale - 2.5, c + (t.y - p.y) * scale - 2.5, 5, 5); }
    for (const m of DS.state.players) { if (m.dead || m.id === p.id) continue; radarCtx.fillStyle = m.downed ? '#ff4444' : '#48e5ff'; radarCtx.fillRect(c + (m.x - p.x) * scale - 1.5, c + (m.y - p.y) * scale - 1.5, 3, 3); }
    radarCtx.fillStyle = '#34c768'; radarCtx.beginPath(); radarCtx.arc(c, c, 2.5, 0, Math.PI * 2); radarCtx.fill(); radarCtx.restore();
  }

  function renderHitmarker(hx, hy) {
    if (hitmarkerTimer <= 0) return;
    const isKill = hitmarkerKill, rIn = isKill ? 2.5 : 2, rOut = isKill ? 6.5 : 4.8;
    ctx.save(); ctx.strokeStyle = isKill ? '#ff3838' : '#ffffff'; ctx.lineWidth = isKill ? 1.6 : 1.2; ctx.globalAlpha = Math.min(1, hitmarkerTimer / 0.12);
    ctx.beginPath(); ctx.moveTo(hx - rOut, hy - rOut); ctx.lineTo(hx - rIn, hy - rIn); ctx.moveTo(hx + rOut, hy - rOut); ctx.lineTo(hx + rIn, hy - rIn); ctx.moveTo(hx - rOut, hy + rOut); ctx.lineTo(hx - rIn, hy + rIn); ctx.moveTo(hx + rOut, hy + rOut); ctx.lineTo(hx + rIn, hy + rIn); ctx.stroke(); ctx.restore();
  }

  function renderGame() {
    ctx.save();
    if (DS.fx.shake > 0.1) ctx.translate(Math.round((Math.random() - 0.5) * DS.fx.shake * 2), Math.round((Math.random() - 0.5) * DS.fx.shake * 2));
    for (let f = 0; f < 3; f++) renderFloor(f);
    for (const bm of DS.fx.beams) { const [x1, y1] = worldToScreen(bm.x1, bm.y1, bm.z1), [x2, y2] = worldToScreen(bm.x2, bm.y2, bm.z2); ctx.save(); ctx.globalAlpha = bm.life / bm.maxLife; ctx.strokeStyle = bm.color; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.restore(); }
    for (const pt of DS.fx.particles) { if (!pt.active) continue; const [px, py] = worldToScreen(pt.x, pt.y, pt.z); ctx.fillStyle = pt.color; ctx.fillRect(Math.round(px), Math.round(py), pt.size, pt.size); }
    renderLighting();
    for (const dn of DS.fx.dmgNums) { if (!dn.active) continue; const [dx, dy] = worldToScreen(dn.x, dn.y, dn.z); drawPixelText(ctx, dn.text, dx, dy, dn.color, null); }
    for (const pg of DS.state.pings) { const [px, py] = worldToScreen(pg.x, pg.y, pg.z + 4), pulse = 1 + Math.sin(DS.state.time * 10) * 0.25; if (px >= 6 && px <= C.VIEW_W - 6 && py >= 6 && py <= C.VIEW_H - 6) { ctx.strokeStyle = '#38d2ff'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(Math.round(px), Math.round(py), 8 * pulse, 5 * pulse, 0, 0, Math.PI * 2); ctx.stroke(); drawPixelText(ctx, `PING:${pg.loc}`, px, py - 14, '#9ef5ff'); } }
    renderAllEdgePointers();
    if (DS.fx.spectatingName) drawPixelText(ctx, `SPECTATING ${DS.fx.spectatingName} - RESPAWN NEXT WAVE`, C.VIEW_W * 0.5, C.VIEW_H - 36, '#ffd447', 'rgba(10,13,18,0.85)');
    const useMouseCross = DS.fx.running && !DS.fx.paused && !DS.fx.isTouch && !DS.settings.autoAim && DS.fx.mouseActive;
    const cx = useMouseCross ? Math.round(DS.ui.input.mouseScreenX) : C.VIEW_W * 0.5, cy = useMouseCross ? Math.round(DS.ui.input.mouseScreenY) : C.VIEW_H * 0.5;
    if (useMouseCross) { ctx.fillStyle = 'rgba(242,155,41,0.92)'; ctx.fillRect(cx - 4, cy, 3, 1); ctx.fillRect(cx + 2, cy, 3, 1); ctx.fillRect(cx, cy - 4, 1, 3); ctx.fillRect(cx, cy + 2, 1, 3); }
    renderHitmarker(cx, cy); ctx.restore(); renderRadar();
  }

  function renderMenuBackdrop(ts) {
    const w = C.VIEW_W, h = C.VIEW_H, t = ts * 0.001;
    const sky = ctx.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#070a10'); sky.addColorStop(0.45, '#141d2b'); sky.addColorStop(0.68, '#1d2530'); sky.addColorStop(1, '#0c0f14');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
    const mg = ctx.createRadialGradient(255, 34, 4, 255, 34, 46); mg.addColorStop(0, 'rgba(255,140,85,0.28)'); mg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(255, 34, 46, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#0c1017'; for (let i = 0; i < 13; i++) { const bx = i * 26 - 4, bh = 36 + ((i * 41) % 44); ctx.fillRect(bx, 112 - bh, 24, bh + 8); if (i % 3 === 0) { ctx.fillStyle = 'rgba(242,155,41,0.22)'; ctx.fillRect(bx + 6, 112 - bh + 9, 3, 3); ctx.fillStyle = '#0c1017'; } }

    const bossCycle = (t * 0.08) % 1;
    if (bossCycle < 0.72) {
      const bx = -40 + (bossCycle / 0.72) * (w + 90), bType = ['boss_brute','boss_overlord','boss_goliath','boss_archon'][Math.floor(t / 12.5) % 4];
      ctx.save(); ctx.globalAlpha = 0.28;
      drawCustomBossParts(ctx, bType, bx, 122, 0, 1.8, t, 'chase', 0, false, false);
      ctx.restore();
      ctx.fillStyle = 'rgba(255,60,60,0.65)'; ctx.fillRect(Math.round(bx) + 6, 75, 2, 2); ctx.fillRect(Math.round(bx) + 10, 75, 2, 2);
    }

    const fog = ctx.createLinearGradient(0, 82, 0, 118); fog.addColorStop(0, 'rgba(24,34,48,0)'); fog.addColorStop(0.55, 'rgba(28,38,52,0.52)'); fog.addColorStop(1, 'rgba(20,25,33,0.92)'); ctx.fillStyle = fog; ctx.fillRect(0, 82, w, 36);
    ctx.fillStyle = '#282f3a'; ctx.fillRect(0, 110, w, 4); ctx.fillStyle = '#181d25'; ctx.fillRect(0, 114, w, 66); ctx.fillStyle = 'rgba(181,141,56,0.38)'; for (let x = 6; x < w; x += 28) ctx.fillRect(x, 149, 13, 2);

    const apcX = 96, apcY = 104, redOn = Math.floor(t * 4.5) % 2 === 0;
    const rg = ctx.createRadialGradient(apcX + 18, apcY + 18, 2, apcX + 18, apcY + 18, 42); rg.addColorStop(0, redOn ? 'rgba(255,48,56,0.36)' : 'rgba(56,145,255,0.36)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(apcX + 18, apcY + 18, 42, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1c2430'; ctx.fillRect(apcX, apcY + 10, 68, 20); ctx.fillStyle = '#2c394c'; ctx.fillRect(apcX + 2, apcY + 8, 56, 10); ctx.fillStyle = '#cfd9e6'; ctx.fillRect(apcX + 18, apcY + 13, 26, 7);
    ctx.fillStyle = '#212b3a'; ctx.fillRect(apcX + 24, apcY + 2, 18, 7); ctx.fillStyle = redOn ? '#ff3c46' : '#4a181c'; ctx.fillRect(apcX + 26, apcY, 6, 3); ctx.fillStyle = !redOn ? '#3ca4ff' : '#182b44'; ctx.fillRect(apcX + 33, apcY, 6, 3);
    ctx.fillStyle = '#0c0e12'; for (const wx of [apcX + 6, apcX + 26, apcX + 48]) { ctx.beginPath(); ctx.arc(wx + 5, apcY + 30, 6, 0, Math.PI * 2); ctx.fill(); }

    for (const za of [{ type:'walker', spd:9, y:134, off:0, sc:1.15 }, { type:'runner', spd:17, y:141, off:120, sc:1.15 }, { type:'tank', spd:7, y:146, off:65, sc:1.28 }]) {
      const zx = ((t * za.spd + za.off) % (w + 48)) - 24, isT = za.type === 'tank', idx = angleToIdx(0), pose = Math.sin(t * (isT ? 4 : 7) + za.off) >= 0 ? 1 : 2, rawSz = isT ? 32 : 28, baseOff = isT ? 23 : 20;
      ctx.drawImage((isT ? SPR.lower.tank : SPR.lower.zombie)[idx][pose], Math.round(zx - rawSz * 0.5 * za.sc), Math.round(za.y - baseOff * za.sc), Math.round(rawSz * za.sc), Math.round(rawSz * za.sc));
      ctx.drawImage(SPR.upper[za.type].normal[idx], Math.round(zx - rawSz * 0.5 * za.sc), Math.round(za.y - baseOff * za.sc), Math.round(rawSz * za.sc), Math.round(rawSz * za.sc));
    }
    for (const bx of [180, 216]) { ctx.fillStyle = '#4a525e'; ctx.fillRect(bx, 152, 32, 7); ctx.fillStyle = '#737d8c'; ctx.fillRect(bx + 2, 148, 28, 4); ctx.fillStyle = '#f29b29'; ctx.fillRect(bx + 4, 150, 5, 2); ctx.fillRect(bx + 14, 150, 5, 2); }

    const sx = 266, sy = 158, sweep = Math.PI + Math.sin(t * 0.9) * 0.24, sIdx = angleToIdx(sweep);
    ctx.save(); ctx.translate(sx, sy); ctx.scale(2.2, 2.2);
    ctx.save(); ctx.translate(-4, -9); ctx.rotate(sweep - Math.PI);
    const fb = ctx.createLinearGradient(0, 0, -96, 0); fb.addColorStop(0, 'rgba(205,242,255,0.34)'); fb.addColorStop(1, 'rgba(180,230,255,0)');
    ctx.fillStyle = fb; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-98, -28); ctx.lineTo(-98, 22); ctx.closePath(); ctx.fill(); ctx.restore();
    ctx.drawImage(SPR.lower.soldier[sIdx][0], -14, -20); ctx.drawImage((SPR.upper[DS.ui.selectedClass || 'assault'] || SPR.upper.assault).default[sIdx], -14, -20 + Math.round(Math.sin(t * 3.5) * 0.5));
    ctx.restore();

    for (let i = 0; i < 30; i++) { const ax = ((i * 53 - t * (10 + (i % 5) * 3)) % w + w) % w, ay = ((i * 29 + t * (5 + (i % 4) * 2)) % h), isE = i % 4 === 0; ctx.fillStyle = isE ? `rgba(255,${120 + (i % 60)},40,0.72)` : 'rgba(200,215,230,0.34)'; ctx.fillRect(Math.round(ax), Math.round(ay), isE ? 2 : 1, 1); }
  }

  function animateOpenShowcases(ts) {
    const t = ts * 0.001, armEl = document.getElementById('scr-armory');
    if (armEl && !armEl.classList.contains('hidden')) { const ttCv = document.getElementById('turntable-canvas'); if (ttCv && !document.getElementById('armory-tab-class').classList.contains('hidden')) drawTurntable(ttCv, DS.ui.selectedClass || 'assault', t); }
    const manEl = document.getElementById('scr-manual');
    if (manEl && !manEl.classList.contains('hidden')) { const bestEl = document.getElementById('manual-tab-bestiary'); if (bestEl && !bestEl.classList.contains('hidden')) bestEl.querySelectorAll('canvas[data-beast-type]').forEach(cv => drawZombieShowcase(cv, cv.dataset.beastType, t)); }
  }

  buildCaches();
  const origHandleFx = DS.sim.handleFx;
  DS.sim.handleFx = function (ev) { if (ev && ev.k === 'dmg' && DS.fx.running && typeof ev.t === 'string' && ev.t[0] !== '+') triggerHitmarker(false); return origHandleFx(ev); };
  DS.ui.init();

  let lastTs = performance.now(), acc = 0, lastRafTime = performance.now();
  function loop(ts) {
    lastRafTime = performance.now();
    const dt = Math.min(0.1, (ts - lastTs) / 1000); lastTs = ts;
    DS.audio.tickMusic();
    if (hitmarkerTimer > 0) { hitmarkerTimer = Math.max(0, hitmarkerTimer - dt); if (hitmarkerTimer <= 0) hitmarkerKill = false; }

    if (DS.fx.running) {
      if (!lastWasRunning) {
        lastWasRunning = true;
        lastTrackedKills = (DS.state.stats && DS.state.stats.kills) || 0;
        lastTrackedDmg = (DS.state.stats && DS.state.stats.damageDealt) || 0;
        lastTrackedWave = DS.state.wave || 1;
        seenMechs.clear(); animTrack.clear();
        mechSummons.length = 0; mechWrecks.length = 0;
      }
      if (!DS.fx.paused) {
        acc += dt; let steps = 0;
        while (acc >= C.DT && steps < 4) {
          const lp = DS.state.players.find(pl => pl.id === DS.net.localPlayerId) || DS.state.players[0];
          if (DS.fx.godMode && lp && !lp.reconnecting) { lp.hp = lp.maxHp; lp.armor = lp.maxArmor; lp.invuln = 1.0; lp.downed = false; lp.dead = false; }
          if (DS.net.mode !== 'client') {
            DS.sim.step();
            if (DS.net.mode === 'host') { DS.net.syncAccum += C.DT; if (DS.net.syncAccum >= 1 / 20) { DS.net.syncAccum = 0; DS.net.sendSnapshot(); } }
          } else {
            DS.sim.stepGuestClient();
            DS.net.syncAccum += C.DT; if (DS.net.syncAccum >= 1 / 20) { DS.net.syncAccum = 0; DS.net.sendInput(); }
          }
          if (DS.fx.godMode && lp && !lp.reconnecting) { lp.hp = lp.maxHp; lp.armor = lp.maxArmor; lp.downed = false; lp.dead = false; }
          DS.sim.updateFX(); acc -= C.DT; steps++;
        }
        updateVisualFXLists(dt);
        const st = DS.state.stats || {};
        if ((st.kills || 0) > lastTrackedKills) { lastTrackedKills = st.kills; triggerHitmarker(true); }
        else if ((st.damageDealt || 0) > lastTrackedDmg) { lastTrackedDmg = st.damageDealt; triggerHitmarker(false); }
        if ((DS.state.wave || 1) > lastTrackedWave && !DS.state.matchEnded) { triggerWaveFanfare(lastTrackedWave); lastTrackedWave = DS.state.wave; }
        if (steps > 0) DS.ui.updateHUD();
      }
      renderGame();
    } else {
      lastWasRunning = false;
      renderMenuBackdrop(ts);
    }
    animateOpenShowcases(ts);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  setInterval(() => {
    if (!document.hidden || !DS.fx.running || DS.fx.paused || DS.net.mode !== 'host') return;
    if (performance.now() - lastRafTime < 80) return;
    for (let i = 0; i < 3; i++) DS.sim.step();
    DS.net.sendSnapshot();
  }, 50);
})();
