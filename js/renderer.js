(() => {
  'use strict';
  const DS = window.DS;
  const { VIEW_W, VIEW_H, WORLD_W, FLOOR_HEIGHT, Y_SQUASH, Z_SCALE, WEAPONS, drawPixelText } = DS;

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d', { alpha: false });
  ctx.imageSmoothingEnabled = false;

  const lightCanvas = document.createElement('canvas');
  lightCanvas.width = VIEW_W;
  lightCanvas.height = VIEW_H;
  const lightCtx = lightCanvas.getContext('2d');

  const worldToScreen = (wx, wy, wz) => [
    VIEW_W * 0.5 + (wx - DS.renderState.cam.x),
    VIEW_H * 0.5 + (wy - DS.renderState.cam.y) * Y_SQUASH - (wz - DS.renderState.cam.z * 0.55) * Z_SCALE
  ];

  function draw25DBox(rx, ry, rw, rh, bz, hz, tc, fc, sc) {
    const [sx, syt] = worldToScreen(rx, ry, bz + hz);
    const [, syb] = worldToScreen(rx, ry + rh, bz);
    const [, syft] = worldToScreen(rx, ry + rh, bz + hz);
    const px = Math.round(sx);
    const pyt = Math.round(syt);
    const pw = Math.round(rw);
    const pht = Math.max(1, Math.round(syft - syt));
    const phf = Math.max(1, Math.round(syb - syft));
    ctx.fillStyle = fc; ctx.fillRect(px, pyt + pht, pw, phf);
    ctx.fillStyle = tc; ctx.fillRect(px, pyt, pw, pht);
    ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.fillRect(px, pyt + pht - 1, pw, 1);
    if (sc) { ctx.fillStyle = sc; ctx.fillRect(px + pw - 2, pyt, 2, pht + phf); }
  }

  function drawWallBlock(w, dim = 1) {
    const bz = w.floor * FLOOR_HEIGHT;
    if (w.kind === 'car_police') {
      draw25DBox(w.x, w.y, w.w, w.h, bz, w.heightZ, '#2f3b4d', '#1c232e', '#141922');
      const [sx, sy] = worldToScreen(w.x + 12, w.y + 4, bz + w.heightZ);
      ctx.fillStyle = '#d4dde8'; ctx.fillRect(Math.round(sx), Math.round(sy), 18, 8);
      ctx.fillStyle = '#4888d4'; ctx.fillRect(Math.round(sx) + 6, Math.round(sy) + 2, 3, 4);
      ctx.fillStyle = '#d64545'; ctx.fillRect(Math.round(sx) + 9, Math.round(sy) + 2, 3, 4);
    } else if (w.kind === 'car_burned') draw25DBox(w.x, w.y, w.w, w.h, bz, w.heightZ, '#4a352c', '#2c1f1a', '#1b1412');
    else if (w.kind === 'barrier')       draw25DBox(w.x, w.y, w.w, w.h, bz, w.heightZ, '#7e8691', '#535a64', '#40464f');
    else if (w.kind === 'sandbag')       draw25DBox(w.x, w.y, w.w, w.h, bz, w.heightZ, '#9b8662', '#6e5e44', '#554834');
    else if (w.kind === 'crate')         draw25DBox(w.x, w.y, w.w, w.h, bz, w.heightZ, '#8a6842', '#5f462b', '#473420');
    else if (w.kind === 'ac_unit')       draw25DBox(w.x, w.y, w.w, w.h, bz, w.heightZ, '#788492', '#4f5966', '#3c444f');
    else if (w.kind === 'rubble')        draw25DBox(w.x, w.y, w.w, w.h, bz, w.heightZ, '#646870', '#44474e', '#32353b');
    else if (w.kind === 'ledge' || w.kind === 'ledge_low') draw25DBox(w.x, w.y, w.w, w.h, bz, w.heightZ, '#747c88', '#4d545e', '#3a3f48');
    else draw25DBox(
      w.x, w.y, w.w, w.h, bz, w.heightZ,
      dim < 1 ? '#575e69' : (DS.gameState.mapId === 'bunker' ? '#525864' : '#6c7482'),
      dim < 1 ? '#3b4049' : (DS.gameState.mapId === 'bunker' ? '#343944' : '#4a515d'),
      '#2c313b'
    );
  }

  function drawStairwellSteps(st) {
    const steps = 7;
    const sh = st.h / steps;
    for (let i = 0; i < steps; i++) {
      draw25DBox(st.x + 2, st.y + i * sh, st.w - 4, sh + 1, st.floorLow * FLOOR_HEIGHT + (1 - i / steps) * FLOOR_HEIGHT - 3, 3, '#8892a2', '#525a68', null);
    }
    const [mx, my] = worldToScreen(st.x + st.w * 0.5, st.y + st.h * 0.5, (st.floorLow + 0.55) * FLOOR_HEIGHT);
    ctx.fillStyle = 'rgba(229,169,60,0.9)';
    ctx.fillRect(Math.round(mx) - 4, Math.round(my) - 1, 8, 2);
    ctx.fillRect(Math.round(mx) - 2, Math.round(my) - 3, 4, 2);
  }

  function drawStreetGround() {
    if (DS.gameState.mapId === 'bunker') {
      ctx.fillStyle = '#13161c'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      const [bx, by] = worldToScreen(40, 40, 0);
      ctx.fillStyle = '#2a2e38'; ctx.fillRect(Math.round(bx), Math.round(by), 720, Math.round(460 * Y_SQUASH));
      const [hx, hy] = worldToScreen(300, 175, 0);
      ctx.fillStyle = '#343a47'; ctx.fillRect(Math.round(hx), Math.round(hy), 200, Math.round(190 * Y_SQUASH));
      ctx.fillStyle = '#222630';
      for (let x = 80; x < 740; x += 40) {
        const [gx] = worldToScreen(x, 40, 0);
        ctx.fillRect(Math.round(gx), Math.round(by), 1, Math.round(460 * Y_SQUASH));
      }
      return;
    }
    const M = DS.MAIN_BLDG, O = DS.OUTPOST, SB = DS.SKYBRIDGE;
    ctx.fillStyle = '#252932'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    const [swx, swy] = worldToScreen(150, 40, 0);
    ctx.fillStyle = '#3d424d'; ctx.fillRect(Math.round(swx), Math.round(swy), 440, Math.round(202 * Y_SQUASH));
    const [ox, oy] = worldToScreen(220, 330, 0);
    ctx.fillStyle = '#3d424d'; ctx.fillRect(Math.round(ox), Math.round(oy), 300, Math.round(165 * Y_SQUASH));
    const [rdx, rdy] = worldToScreen(0, 240, 0);
    ctx.fillStyle = '#1d2027'; ctx.fillRect(Math.round(rdx), Math.round(rdy), WORLD_W, Math.round(92 * Y_SQUASH));
    const [shx, shy] = worldToScreen(SB.x, SB.y + 4, 0);
    ctx.fillStyle = 'rgba(8,10,14,0.35)'; ctx.fillRect(Math.round(shx), Math.round(shy), SB.w, Math.round((SB.h - 8) * Y_SQUASH));
    ctx.fillStyle = '#b58d38';
    for (let x = 20; x < WORLD_W; x += 48) {
      const [lx, ly] = worldToScreen(x, 286, 0);
      ctx.fillRect(Math.round(lx), Math.round(ly), 22, 2);
    }
    const [bx, by] = worldToScreen(M.x, M.y, 0);
    ctx.fillStyle = '#323742'; ctx.fillRect(Math.round(bx), Math.round(by), M.w, Math.round(M.h * Y_SQUASH));
    const [opx, opy] = worldToScreen(O.x, O.y, 0);
    ctx.fillStyle = '#2d3542'; ctx.fillRect(Math.round(opx), Math.round(opy), O.w, Math.round(O.h * Y_SQUASH));
  }

  function drawBuildingSlab(f) {
    const M = DS.MAIN_BLDG, O = DS.OUTPOST, SB = DS.SKYBRIDGE;
    const bz = f * FLOOR_HEIGHT;
    const [bx, by] = worldToScreen(M.x, M.y, bz);
    const bh = Math.round(M.h * Y_SQUASH);
    ctx.fillStyle = '#393f4b'; ctx.fillRect(Math.round(bx), Math.round(by) + bh, M.w, 4);
    ctx.fillStyle = f === 1 ? '#444b59' : '#4e5666'; ctx.fillRect(Math.round(bx), Math.round(by), M.w, bh);
    const stM = f === 1 ? DS.STAIRWELLS[0] : DS.STAIRWELLS[1];
    const [hx, hy] = worldToScreen(stM.x, stM.y, bz);
    ctx.fillStyle = '#1d2129'; ctx.fillRect(Math.round(hx), Math.round(hy), stM.w, Math.round(stM.h * Y_SQUASH));
    if (f === 1) {
      const [skx, sky] = worldToScreen(SB.x, SB.y, bz);
      const skh = Math.round(SB.h * Y_SQUASH);
      ctx.fillStyle = '#2e3440'; ctx.fillRect(Math.round(skx), Math.round(sky) + skh, SB.w, 3);
      ctx.fillStyle = '#535b6b'; ctx.fillRect(Math.round(skx), Math.round(sky), SB.w, skh);
      const [ox, oy] = worldToScreen(O.x, O.y, bz);
      const oh = Math.round(O.h * Y_SQUASH);
      ctx.fillStyle = '#363d4a'; ctx.fillRect(Math.round(ox), Math.round(oy) + oh, O.w, 4);
      ctx.fillStyle = '#404a5c'; ctx.fillRect(Math.round(ox), Math.round(oy), O.w, oh);
      const stO = DS.STAIRWELLS[2];
      const [ohx, ohy] = worldToScreen(stO.x, stO.y, bz);
      ctx.fillStyle = '#1d2129'; ctx.fillRect(Math.round(ohx), Math.round(ohy), stO.w, Math.round(stO.h * Y_SQUASH));
    }
  }

  function drawRoofRect(r, z, tc) {
    const [rx, ry] = worldToScreen(r.x - 4, r.y - 4, z);
    const rw = r.w + 8;
    const rh = Math.round((r.h + 8) * Y_SQUASH);
    ctx.fillStyle = '#2c313b'; ctx.fillRect(Math.round(rx), Math.round(ry), rw, rh);
    ctx.fillStyle = '#3d4452'; ctx.fillRect(Math.round(rx) + 8, Math.round(ry) + 8, rw - 16, rh - 16);
    ctx.fillStyle = tc; ctx.fillRect(Math.round(rx), Math.round(ry) + rh, rw, 5);
  }

  function drawShadow(x, y, z, rx, ry) {
    const [sx, sy] = worldToScreen(x, y, z);
    ctx.fillStyle = 'rgba(8,10,14,0.48)';
    ctx.beginPath();
    ctx.ellipse(Math.round(sx), Math.round(sy) + 1, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawPlayer(p) {
    const SC = DS.SPRITE_CACHE;
    const [sx, sy] = worldToScreen(p.x, p.y, p.z);
    const ix = Math.round(sx), iy = Math.round(sy);
    drawShadow(p.x, p.y, p.z, 5.5, 3);
    if (p.downed) {
      ctx.strokeStyle = 'rgba(235,70,70,0.85)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(ix, iy + 1, 9, 5, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#c43b3b'; ctx.fillRect(ix - 5, iy - 5, 10, 5);
      if (p.reviveProgress > 0) {
        ctx.fillStyle = '#111'; ctx.fillRect(ix - 7, iy - 13, 14, 2);
        ctx.fillStyle = '#35c46b'; ctx.fillRect(ix - 7, iy - 13, Math.round(p.reviveProgress * 14), 2);
      }
      drawPixelText(ctx, `REV ${Math.ceil(p.bleedTimer)}S`, ix, iy - 22, '#ff7878');
      return;
    }
    const mv = Math.hypot(p.vx, p.vy) > 10;
    const ss = Math.sin(p.stridePhase);
    const pose = !mv ? 0 : (ss >= 0 ? 1 : 2);
    const bc = mv ? -Math.abs(ss) * 1.2 : 0;
    const br = !mv ? Math.sin(DS.gameState.time * 4.2) * 0.55 : 0;
    ctx.drawImage(SC.lower.soldier[DS.angleToIdx(p.legsAngle)][pose], ix - 14, Math.round(iy - 20 + bc));
    ctx.drawImage(SC.upper[p.classId][p.activeSlot === 1 ? 'shotgun' : 'default'][DS.angleToIdx(p.upperAngle)], Math.round(ix - 14 + p.leanX), Math.round(iy - 20 + bc + br + p.leanY));
    if (p.overdriveTimer > 0) {
      ctx.strokeStyle = 'rgba(72,201,255,0.75)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(ix, iy + 1, 7, 4, 0, 0, Math.PI * 2); ctx.stroke();
    }
    if (p.hitFlash > 0) {
      ctx.fillStyle = 'rgba(255,70,70,0.55)'; ctx.fillRect(ix - 4, iy - 15, 8, 12);
    }
    drawPixelText(ctx, p.name, ix, iy - 26, p.id === DS.net.localPlayerId ? '#ffe07d' : '#9dd4ff');
  }

  function drawZombie(z) {
    const SC = DS.SPRITE_CACHE;
    const [sx, sy] = worldToScreen(z.x, z.y, z.z);
    const ix = Math.round(sx), iy = Math.round(sy);
    const isB = z.type.startsWith('boss_');
    const isT = z.type === 'tank';
    if (z.state === 'brute_charge_windup') {
      const [tx, ty] = worldToScreen(z.x + z.lungeDirX * 110, z.y + z.lungeDirY * 110, z.z + 2);
      ctx.save(); ctx.strokeStyle = 'rgba(255,55,55,0.85)'; ctx.setLineDash([4, 3]); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(ix, iy - 2); ctx.lineTo(tx, ty); ctx.stroke(); ctx.restore();
    }
    drawShadow(z.x, z.y, z.z, isB ? 9.5 : isT ? 7.5 : 5, isB ? 5 : isT ? 4 : 2.8);
    const mv = Math.hypot(z.vx, z.vy) > 4;
    const ss = Math.sin(z.stridePhase);
    const pose = !mv ? 0 : (ss >= 0 ? 1 : 2);
    const bc = mv ? -Math.abs(ss) : Math.sin(DS.gameState.time * 3 + z.id) * 0.4;
    let wx = 0, wy = 0;
    if (z.state === 'windup' || z.state === 'brute_charge_windup' || z.state === 'stalker_dash_windup') {
      wx = -z.lungeDirX * 2; wy = -z.lungeDirY * 1.2 - 1;
    } else if (z.state === 'overlord_slam_windup') wy = -3;
    const hf = isB ? 18 : isT ? 16 : 14;
    const bo = isB ? 27 : isT ? 23 : 20;
    const la = isB ? SC.lower.boss : isT ? SC.lower.tank : SC.lower.zombie;
    const uo = SC.upper[z.type] || SC.upper.walker;
    ctx.drawImage(la[DS.angleToIdx(z.angle)][pose], ix - hf, Math.round(iy - bo + bc));
    ctx.drawImage((z.hitFlash > 0 ? uo.flash : uo.normal)[DS.angleToIdx(z.upperAngle)], Math.round(ix - hf + wx), Math.round(iy - bo + bc + wy));
    if (z.slowTimer > 0) {
      ctx.fillStyle = 'rgba(130,235,255,0.35)';
      ctx.fillRect(ix - 5, iy - (isB ? 22 : 16), 10, isB ? 18 : 13);
    }
    if (z.state === 'windup' || z.state === 'brute_charge_windup' || z.state === 'overlord_slam_windup' || z.state === 'stalker_dash_windup') {
      ctx.fillStyle = '#ff4444'; ctx.fillRect(ix - 2, iy - (isB ? 22 : 15), 4, 2);
    } else if (z.state === 'spit_windup' || z.state === 'queen_spit_windup') {
      ctx.fillStyle = '#88ff66'; ctx.fillRect(ix - 2, iy - (isB ? 22 : 15), 4, 2);
    }
    if (isT && z.hp < z.maxHp) {
      ctx.fillStyle = '#111'; ctx.fillRect(ix - 7, iy - 24, 14, 2);
      ctx.fillStyle = '#e04646'; ctx.fillRect(ix - 7, iy - 24, Math.max(1, Math.round((z.hp / z.maxHp) * 14)), 2);
    }
  }

  function drawTurret(t) {
    const SC = DS.SPRITE_CACHE;
    const [sx, sy] = worldToScreen(t.x, t.y, t.z);
    const ix = Math.round(sx), iy = Math.round(sy);
    drawShadow(t.x, t.y, t.z, 5.5, 3);
    ctx.drawImage(SC.turretBase, ix - 12, iy - 17);
    ctx.drawImage(SC.turretHead[DS.angleToIdx(t.angle)], ix - 12, iy - 17);
    if (t.hitFlash > 0) { ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fillRect(ix - 4, iy - 13, 8, 8); }
    ctx.fillStyle = '#111'; ctx.fillRect(ix - 6, iy - 18, 12, 2);
    ctx.fillStyle = '#35c46b'; ctx.fillRect(ix - 6, iy - 18, Math.max(1, Math.round((t.hp / t.maxHp) * 12)), 2);
  }

  function drawPickup(pk) {
    const SC = DS.SPRITE_CACHE;
    const bz = pk.z + 2 + Math.sin(pk.bob) * 1.6;
    drawShadow(pk.x, pk.y, pk.z, 5, 2.8);
    const [sx, sy] = worldToScreen(pk.x, pk.y, bz);
    const ix = Math.round(sx), iy = Math.round(sy);
    if (pk.type === 'weapon_crate') {
      if (pk.ttl < 10 && Math.floor(pk.ttl * 6) % 2 === 0) return;
      ctx.fillStyle = 'rgba(72,201,255,0.25)'; ctx.fillRect(ix - 7, iy - 11, 14, 12);
      ctx.drawImage(SC.crate, ix - 10, iy - 14);
      const f = Math.max(0, pk.ttl / pk.maxTtl);
      ctx.fillStyle = '#111'; ctx.fillRect(ix - 7, iy - 16, 14, 2);
      ctx.fillStyle = pk.ttl < 12 ? '#ff5e57' : '#48c9ff';
      ctx.fillRect(ix - 7, iy - 16, Math.max(1, Math.round(f * 14)), 2);
      drawPixelText(ctx, WEAPONS[pk.weaponKey].short, ix, iy - 23, '#9ef5ff', 'rgba(8,10,15,0.75)');
    } else if (pk.type === 'medkit') {
      ctx.fillStyle = '#e8eef5'; ctx.fillRect(ix - 4, iy - 5, 8, 5);
      ctx.fillStyle = '#d93d43'; ctx.fillRect(ix - 1, iy - 4, 2, 3);
      ctx.fillRect(ix - 2, iy - 3, 4, 1);
    } else if (pk.type === 'candle') {
      ctx.fillStyle = 'rgba(255,180,70,0.25)'; ctx.fillRect(ix - 5, iy - 9, 10, 10);
      ctx.drawImage(SC.candle, ix - 7, iy - 10);
      drawPixelText(ctx, 'CANDLE', ix, iy - 17, '#ffd480', 'rgba(8,10,15,0.75)');
    }
  }

  function renderFloorContents(f) {
    const gs = DS.gameState;
    const rs = DS.renderState;
    const SC = DS.SPRITE_CACHE;
    const al = rs.floorAlphas[f];
    if (al <= 0.02) return;
    const lp = gs.players.find(pl => pl.id === DS.net.localPlayerId) || gs.players[0];
    const ea = (f === 1 && lp && lp.floor === 0 && al > 0.9) ? 0.92 : al;
    ctx.save();
    if (ea < 0.99) ctx.globalAlpha = ea;
    if (f === 0) drawStreetGround();
    else drawBuildingSlab(f);

    for (const d of rs.decals) {
      if (d.floor !== f) continue;
      const [dx, dy] = worldToScreen(d.x, d.y, d.z);
      ctx.fillStyle = d.color;
      ctx.fillRect(Math.round(dx - d.r * 0.5), Math.round(dy - d.r * 0.3), d.r, Math.max(2, Math.round(d.r * 0.6)));
    }
    for (const ap of gs.acidPools) {
      if (ap.floor !== f) continue;
      const [ax, ay] = worldToScreen(ap.x, ap.y, ap.floor * FLOOR_HEIGHT);
      ctx.fillStyle = 'rgba(108,235,84,0.34)';
      ctx.beginPath(); ctx.ellipse(Math.round(ax), Math.round(ay), ap.radius, ap.radius * Y_SQUASH, 0, 0, Math.PI * 2); ctx.fill();
    }
    for (const m of gs.mortars) {
      if (m.floor !== f) continue;
      const [mx, my] = worldToScreen(m.x, m.y, m.floor * FLOOR_HEIGHT);
      const fr = 1 - m.timer / m.maxTimer;
      ctx.strokeStyle = 'rgba(255,68,68,0.85)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(Math.round(mx), Math.round(my), m.radius, m.radius * Y_SQUASH, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = 'rgba(255,68,68,0.28)';
      ctx.beginPath(); ctx.ellipse(Math.round(mx), Math.round(my), m.radius * fr, m.radius * fr * Y_SQUASH, 0, 0, Math.PI * 2); ctx.fill();
    }
    for (const ms of gs.medStations) {
      if (ms.floor !== f) continue;
      const [mx, my] = worldToScreen(ms.x, ms.y, ms.z);
      ctx.strokeStyle = `rgba(53,196,107,${(1 - ms.pulse) * 0.7})`; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(Math.round(mx), Math.round(my), ms.radius * ms.pulse, ms.radius * ms.pulse * Y_SQUASH, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(53,196,107,0.38)';
      ctx.beginPath(); ctx.ellipse(Math.round(mx), Math.round(my), ms.radius, ms.radius * Y_SQUASH, 0, 0, Math.PI * 2); ctx.stroke();
    }
    for (const sw of rs.shockwaves) {
      if (sw.floor !== f) continue;
      const [wx, wy] = worldToScreen(sw.x, sw.y, sw.z + 4);
      ctx.strokeStyle = sw.color; ctx.globalAlpha = ea * sw.alpha; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(Math.round(wx), Math.round(wy), sw.r, sw.r * Y_SQUASH, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = ea;
    }
    for (const st of DS.STAIRWELLS) if (st.floorLow === f) drawStairwellSteps(st);
    ctx.fillStyle = '#d9b45b';
    for (const c of rs.casings) {
      if (Math.abs(c.floorZ - f * FLOOR_HEIGHT) > 2) continue;
      const [cx, cy] = worldToScreen(c.x, c.y, c.z);
      ctx.fillRect(Math.round(cx), Math.round(cy), 1, 1);
    }

    const dl = [];
    for (const w of DS.FLOOR_WALLS[f] || []) dl.push({ sortY: w.y + w.h, fn: () => drawWallBlock(w, f < (lp ? lp.floor : 0) ? 0.8 : 1) });
    const oc = DS.getOverclockPos(gs.mapId);
    if (f === oc.floor) {
      dl.push({
        sortY: oc.y,
        fn: () => {
          drawShadow(oc.x, oc.y, 0, 7.5, 4);
          const [ox, oy] = worldToScreen(oc.x, oc.y, 0);
          ctx.drawImage(SC.overclock, Math.round(ox) - 14, Math.round(oy) - 20);
          drawPixelText(ctx, 'OVERCLOCK', Math.round(ox), Math.round(oy) - 25, '#5ce1ff');
        }
      });
    }
    for (const bz of gs.braziers) if (bz.floor === f) {
      dl.push({
        sortY: bz.y,
        fn: () => {
          drawShadow(bz.x, bz.y, 0, 5, 2.8);
          const [bx, by] = worldToScreen(bz.x, bz.y, 0);
          const ix = Math.round(bx), iy = Math.round(by);
          ctx.drawImage(SC.brazier, ix - 10, iy - 14);
          if (bz.litTimer > 0) {
            const fl = Math.sin(gs.time * 18 + bz.id) * 1.5;
            ctx.fillStyle = '#ff8c28'; ctx.fillRect(ix - 3, iy - 16, 6, 5);
            ctx.fillStyle = '#ffe675'; ctx.fillRect(ix - 2, Math.round(iy - 17 + fl * 0.5), 4, 3);
            drawPixelText(ctx, `${Math.ceil(bz.litTimer)}S`, ix, iy - 23, '#ffd480');
          }
        }
      });
    }
    for (const cd of gs.candles) if (cd.floor === f) {
      dl.push({
        sortY: cd.y,
        fn: () => {
          const [cx, cy] = worldToScreen(cd.x, cd.y, 0);
          const ix = Math.round(cx), iy = Math.round(cy);
          ctx.drawImage(SC.candle, ix - 7, iy - 10);
          if (cd.lit) {
            ctx.fillStyle = '#ffaa33'; ctx.fillRect(ix - 1, iy - 11, 2, 3);
            ctx.fillStyle = '#fff3a8'; ctx.fillRect(ix, iy - 12, 1, 2);
            drawPixelText(ctx, `${Math.ceil(cd.litTimer)}S`, ix, iy - 18, '#ffe088');
          } else drawPixelText(ctx, 'UNLIT', ix, iy - 17, '#9aa8ba');
        }
      });
    }
    for (const cn of gs.coins) if (cn.floor === f) {
      dl.push({
        sortY: cn.y,
        fn: () => {
          const bz = cn.z + 1 + Math.abs(Math.sin(cn.bob)) * 2;
          const [cx, cy] = worldToScreen(cn.x, cn.y, bz);
          ctx.drawImage(SC.coin, Math.round(cx) - 6, Math.round(cy) - 8);
        }
      });
    }
    for (const br of gs.barrels) if (!br.dead && !br.exploded && br.floor === f) {
      dl.push({
        sortY: br.y,
        fn: () => {
          drawShadow(br.x, br.y, br.z, 4.5, 2.6);
          const [bx, by] = worldToScreen(br.x, br.y, br.z);
          ctx.drawImage(SC.barrel, Math.round(bx) - 11, Math.round(by) - 16);
        }
      });
    }
    for (const pk of gs.pickups) if (pk.floor === f) dl.push({ sortY: pk.y, fn: () => drawPickup(pk) });
    for (const ms of gs.medStations) if (ms.floor === f) {
      dl.push({
        sortY: ms.y,
        fn: () => {
          const [mx, my] = worldToScreen(ms.x, ms.y, ms.z);
          ctx.drawImage(SC.medStation, Math.round(mx) - 12, Math.round(my) - 16);
        }
      });
    }
    for (const t of gs.turrets) if (t.floor === f) dl.push({ sortY: t.y, fn: () => drawTurret(t) });
    for (const z of gs.zombies) if (z.floor === f) dl.push({ sortY: z.y, fn: () => drawZombie(z) });
    for (const pl of gs.players) if (!pl.dead && pl.floor === f) dl.push({ sortY: pl.y, fn: () => drawPlayer(pl) });
    dl.sort((a, b) => a.sortY - b.sortY);
    for (let i = 0; i < dl.length; i++) dl[i].fn();

    for (const b of gs.bullets) {
      if (b.floor !== f) continue;
      const [bx1, by1] = worldToScreen(b.prevX, b.prevY, b.prevZ);
      const [bx2, by2] = worldToScreen(b.x, b.y, b.z);
      if (b.kind === 'flame') {
        const t = b.life / b.maxLife;
        ctx.fillStyle = t > 0.65 ? '#fff3a8' : t > 0.35 ? '#ff9d2e' : '#e03e1a';
        ctx.fillRect(Math.round(bx2) - 1, Math.round(by2) - 1, t > 0.5 ? 2 : 3, t > 0.5 ? 2 : 3);
      } else if (b.kind === 'cryo') {
        ctx.fillStyle = '#bff8ff'; ctx.fillRect(Math.round(bx2) - 1, Math.round(by2) - 1, 3, 3);
      } else if (b.kind === 'plasma') {
        ctx.fillStyle = '#5ce1ff'; ctx.fillRect(Math.round(bx2) - 1, Math.round(by2) - 1, 3, 3);
        ctx.fillStyle = '#fff'; ctx.fillRect(Math.round(bx2), Math.round(by2), 1, 1);
      } else if (b.kind === 'rocket' || b.kind === 'grenade') {
        ctx.strokeStyle = b.color; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(bx1, by1); ctx.lineTo(bx2, by2); ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.fillRect(Math.round(bx2) - 1, Math.round(by2) - 1, 2, 2);
      } else {
        ctx.strokeStyle = b.color; ctx.lineWidth = (b.pierce > 1 || (b.tier || 0) >= 3) ? 2 : 1;
        ctx.beginPath(); ctx.moveTo(bx1, by1); ctx.lineTo(bx2, by2); ctx.stroke();
      }
    }
    for (const ep of gs.enemyProjectiles) {
      if (ep.floor !== f) continue;
      const [ex, ey] = worldToScreen(ep.x, ep.y, ep.z);
      ctx.fillStyle = '#8aff59'; ctx.fillRect(Math.round(ex) - 2, Math.round(ey) - 2, 4, 4);
      ctx.fillStyle = '#ebffd9'; ctx.fillRect(Math.round(ex) - 1, Math.round(ey) - 1, 2, 2);
    }
    for (const mf of rs.muzzleFlashes) {
      if (mf.floor !== f) continue;
      const [fx, fy] = worldToScreen(mf.x, mf.y, mf.z);
      ctx.fillStyle = mf.color; ctx.fillRect(Math.round(fx) - 2, Math.round(fy) - 2, 4, 4);
      ctx.fillStyle = '#fff'; ctx.fillRect(Math.round(fx) - 1, Math.round(fy) - 1, 2, 2);
    }
    for (const ex of rs.explosions) {
      if (ex.floor !== f) continue;
      const [xx, xy] = worldToScreen(ex.x, ex.y, ex.z + 4);
      const fr = ex.life / ex.maxLife;
      ctx.fillStyle = `rgba(255,130,40,${fr * 0.65})`;
      ctx.beginPath(); ctx.ellipse(Math.round(xx), Math.round(xy), ex.r, ex.r * Y_SQUASH, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = `rgba(255,240,150,${fr})`; ctx.lineWidth = 2; ctx.stroke();
    }
    ctx.restore();
  }

  function carveCircleLight(lx, ly, r, strength = 1) {
    const g = lightCtx.createRadialGradient(lx, ly, 1, lx, ly, r);
    g.addColorStop(0, `rgba(255,255,255,${strength})`);
    g.addColorStop(0.6, `rgba(255,255,255,${strength * 0.55})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    lightCtx.fillStyle = g;
    lightCtx.beginPath(); lightCtx.arc(lx, ly, r, 0, Math.PI * 2); lightCtx.fill();
  }

  function carveFlashlightCone(sx, sy, ang, len, spread) {
    const g = lightCtx.createRadialGradient(sx, sy, 4, sx, sy, len);
    g.addColorStop(0, 'rgba(255,255,255,0.98)');
    g.addColorStop(0.7, 'rgba(255,255,255,0.75)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    lightCtx.fillStyle = g;
    lightCtx.beginPath(); lightCtx.moveTo(sx, sy); lightCtx.arc(sx, sy, len, ang - spread, ang + spread); lightCtx.closePath(); lightCtx.fill();
  }

  function renderLightingAndWeather() {
    const gs = DS.gameState;
    const rs = DS.renderState;
    const isBunker = gs.mapId === 'bunker';
    const isRainStorm = (gs.mapId === 'city' && gs.wave >= 11 && rs.running);
    if (!isBunker && !isRainStorm) return;

    lightCtx.globalCompositeOperation = 'source-over';
    lightCtx.clearRect(0, 0, VIEW_W, VIEW_H);
    lightCtx.fillStyle = isBunker ? 'rgba(2,3,6,0.97)' : 'rgba(6,10,18,0.54)';
    lightCtx.fillRect(0, 0, VIEW_W, VIEW_H);
    lightCtx.globalCompositeOperation = 'destination-out';

    for (const pl of gs.players) {
      if (pl.dead) continue;
      const [px, py] = worldToScreen(pl.x, pl.y, pl.z + 8);
      carveCircleLight(px, py + 4, isBunker ? 14 : 22, isBunker ? 0.78 : 0.85);
      if (!pl.downed) carveFlashlightCone(px, py, pl.upperAngle, isBunker ? 118 : 105, 0.46);
    }
    const oc = DS.getOverclockPos(gs.mapId);
    const [ocx, ocy] = worldToScreen(oc.x, oc.y, 10);
    carveCircleLight(ocx, ocy, 24, 0.65);

    for (const mf of rs.muzzleFlashes) { const [fx, fy] = worldToScreen(mf.x, mf.y, mf.z); carveCircleLight(fx, fy, 17, 0.85); }
    for (const el of rs.explosionLights) { const [ex, ey] = worldToScreen(el.x, el.y, el.z + 4); carveCircleLight(ex, ey, el.r, Math.min(1, (el.life / el.maxLife) * 1.4)); }
    for (const b of gs.bullets) if (b.kind === 'flame') { const [bx, by] = worldToScreen(b.x, b.y, b.z); carveCircleLight(bx, by, 42, 0.92); }
    for (const bm of rs.beams) {
      const [x1, y1] = worldToScreen(bm.x1, bm.y1, bm.z1);
      const [x2, y2] = worldToScreen(bm.x2, bm.y2, bm.z2);
      carveCircleLight((x1 + x2) * 0.5, (y1 + y2) * 0.5, 40, 0.8);
    }
    for (const bz of gs.braziers) if (bz.litTimer > 0) {
      const [bx, by] = worldToScreen(bz.x, bz.y, 8);
      carveCircleLight(bx, by, 62 + Math.sin(gs.time * 14 + bz.id) * 4, 0.96);
    }
    for (const cd of gs.candles) if (cd.lit) {
      const [cx, cy] = worldToScreen(cd.x, cd.y, 4);
      carveCircleLight(cx, cy, 46 + Math.sin(gs.time * 16 + cd.id) * 3, 0.92);
    }
    if (isRainStorm) {
      for (const [lx, ly] of [[115, 235], [255, 235], [425, 235], [585, 235], [235, 335], [495, 335]]) {
        if (Math.sin(gs.time * 23 + lx) > -0.88) {
          const [sx, sy] = worldToScreen(lx, ly, 18);
          carveCircleLight(sx, sy, 42, 0.88);
        }
      }
    }
    ctx.drawImage(lightCanvas, 0, 0);

    if (isBunker) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const bz of gs.braziers) if (bz.litTimer > 0) {
        const [bx, by] = worldToScreen(bz.x, bz.y, 8);
        ctx.fillStyle = 'rgba(255,120,30,0.12)'; ctx.beginPath(); ctx.arc(bx, by, 48, 0, Math.PI * 2); ctx.fill();
      }
      for (const cd of gs.candles) if (cd.lit) {
        const [cx, cy] = worldToScreen(cd.x, cd.y, 4);
        ctx.fillStyle = 'rgba(255,140,40,0.12)'; ctx.beginPath(); ctx.arc(cx, cy, 34, 0, Math.PI * 2); ctx.fill();
      }
      for (const b of gs.bullets) if (b.kind === 'flame') {
        const [bx, by] = worldToScreen(b.x, b.y, b.z);
        ctx.fillStyle = 'rgba(255,130,30,0.14)'; ctx.beginPath(); ctx.arc(bx, by, 28, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
      for (const z of gs.zombies) {
        const [zx, zy] = worldToScreen(z.x, z.y, z.z + 13);
        const ix = Math.round(zx + Math.cos(z.upperAngle) * 2);
        const iy = Math.round(zy + Math.sin(z.upperAngle) * 1.2);
        ctx.fillStyle = (z.type === 'spitter' || z.type === 'boss_queen') ? '#7eff66' : z.type.startsWith('boss_') ? '#ffaa22' : '#ff3838';
        ctx.fillRect(ix - 1, iy, 1, 1); ctx.fillRect(ix + 1, iy, 1, 1);
      }
    }
    if (isRainStorm) {
      ctx.strokeStyle = 'rgba(155,195,255,0.42)'; ctx.lineWidth = 1;
      ctx.beginPath();
      for (const rd of rs.rainDrops) {
        ctx.moveTo(Math.round(rd.x), Math.round(rd.y));
        ctx.lineTo(Math.round(rd.x - 2), Math.round(rd.y + 5));
      }
      ctx.stroke();
    }
  }

  function renderFrame() {
    const gs = DS.gameState;
    const rs = DS.renderState;
    ctx.save();
    if (rs.shake > 0.1) {
      ctx.translate(
        Math.round((Math.random() - 0.5) * rs.shake * 2),
        Math.round((Math.random() - 0.5) * rs.shake * 2)
      );
    }
    renderFloorContents(0);
    renderFloorContents(1);
    renderFloorContents(2);
    for (const bm of rs.beams) {
      const [x1, y1] = worldToScreen(bm.x1, bm.y1, bm.z1);
      const [x2, y2] = worldToScreen(bm.x2, bm.y2, bm.z2);
      ctx.save();
      ctx.globalAlpha = bm.life / bm.maxLife;
      ctx.strokeStyle = bm.color; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.restore();
    }
    if (gs.mapId === 'city') {
      if (rs.mainRoofAlpha > 0.03) {
        ctx.save(); ctx.globalAlpha = rs.mainRoofAlpha; drawRoofRect(DS.MAIN_BLDG, 3 * FLOOR_HEIGHT, '#1a1e26'); ctx.restore();
      }
      if (rs.outpostRoofAlpha > 0.03) {
        ctx.save(); ctx.globalAlpha = rs.outpostRoofAlpha; drawRoofRect(DS.OUTPOST, 2 * FLOOR_HEIGHT, '#202736'); ctx.restore();
      }
    }
    for (const pt of rs.particles) {
      const [px, py] = worldToScreen(pt.x, pt.y, pt.z);
      ctx.fillStyle = pt.color;
      ctx.fillRect(Math.round(px), Math.round(py), pt.size, pt.size);
    }
    renderLightingAndWeather();
    for (const pg of gs.pings) {
      const [px, py] = worldToScreen(pg.x, pg.y, pg.z + 4);
      const pulse = 1 + Math.sin(gs.time * 10) * 0.25;
      if (px >= 6 && px <= VIEW_W - 6 && py >= 6 && py <= VIEW_H - 6) {
        ctx.strokeStyle = '#48c9ff'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.ellipse(Math.round(px), Math.round(py), 8 * pulse, 5 * pulse, 0, 0, Math.PI * 2); ctx.stroke();
        drawPixelText(ctx, `PING:${pg.loc}`, Math.round(px), Math.round(py) - 14, '#9ef5ff');
      } else {
        const ang = Math.atan2(py - VIEW_H * 0.5, px - VIEW_W * 0.5);
        const ex = Math.max(12, Math.min(VIEW_W - 12, VIEW_W * 0.5 + Math.cos(ang) * 142));
        const ey = Math.max(14, Math.min(VIEW_H - 14, VIEW_H * 0.5 + Math.sin(ang) * 72));
        ctx.fillStyle = '#48c9ff'; ctx.fillRect(Math.round(ex) - 2, Math.round(ey) - 2, 5, 5);
        drawPixelText(ctx, pg.loc, Math.round(ex), Math.round(ey) - 10, '#9ef5ff');
      }
    }
    if (rs.running && !rs.paused && !rs.isTouch && !DS.settings.autoAim && rs.mouseActive) {
      const mx = Math.round(DS.input.mouseScreenX);
      const my = Math.round(DS.input.mouseScreenY);
      ctx.fillStyle = 'rgba(229,169,60,0.92)';
      ctx.fillRect(mx - 4, my, 3, 1); ctx.fillRect(mx + 2, my, 3, 1);
      ctx.fillRect(mx, my - 4, 1, 3); ctx.fillRect(mx, my + 2, 1, 3);
    }
    ctx.restore();
  }

  Object.assign(DS, { canvas, ctx, lightCanvas, lightCtx, worldToScreen, renderFrame });
})();
